import difflib
import json
import mimetypes
import re

from django.db.models import Max
from django.http import FileResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_http_methods

from .access import assigned_college_ids, get_user_role, visible_accreditation_records
from .ai_review import AIReviewError, mark_ai_review_failed, run_ai_review
from .api import require_authenticated
from .models import (
    AIReviewRun,
    AttemptEvidence,
    ClaimFinding,
    ClaimJudgment,
    Criterion,
    CriterionSubmission,
    EvidenceItem,
    EvidenceVersion,
    SubmissionAttempt,
    SurveyInstrumentVersion,
)


MAX_EVIDENCE_BYTES = 20 * 1024 * 1024
ALLOWED_WORKFLOW_ROLES = {"college", "sqmo"}


def _role_name(user):
    role = get_user_role(user)
    return role.role if role else None


def _workflow_access(user):
    role = _role_name(user)
    if role not in ALLOWED_WORKFLOW_ROLES:
        return None, JsonResponse({"detail": "Workflow access is not permitted."}, status=403)
    return role, None


def _json_body(request):
    try:
        payload = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None, JsonResponse({"detail": "Request body must be valid JSON."}, status=400)
    if not isinstance(payload, dict):
        return None, JsonResponse({"detail": "Request body must be a JSON object."}, status=400)
    return payload, None


def _visible_submissions(user):
    role = _role_name(user)
    queryset = CriterionSubmission.objects.select_related(
        "record__academic_program__college",
        "record__instrument_version__instrument",
        "criterion__standard__sub_area__area",
        "current_attempt",
    )
    if role == "sqmo":
        return queryset
    if role == "college":
        return queryset.filter(
            record__academic_program__college_id__in=assigned_college_ids(user)
        )
    return queryset.none()


def _submission_for_user(request, submission_id):
    role, error = _workflow_access(request.user)
    if error:
        return None, role, error
    submission = _visible_submissions(request.user).filter(id=submission_id).first()
    if submission is None:
        return None, role, JsonResponse(
            {"detail": "Submission not found."},
            status=404,
        )
    return submission, role, None


def _evidence_payload(version, status=None):
    return {
        "id": version.id,
        "item_id": version.evidence_item_id,
        "label": version.evidence_item.label,
        "version_number": version.version_number,
        "filename": version.original_filename,
        "excerpt": version.readable_excerpt,
        "page": version.page,
        "is_readable": version.is_readable,
        "status": status or version.status,
        "download_url": f"/api/evidence/{version.id}/download/",
    }


def _finding_payload(finding):
    judgment = getattr(finding, "judgment", None)
    return {
        "id": finding.id,
        "claim_index": finding.claim_index,
        "claim": finding.claim_text,
        "ai_rating": finding.rating,
        "ai_rating_label": finding.get_rating_display(),
        "explanation": finding.explanation,
        "simulated": finding.simulated,
        "citations": [
            {
                **_evidence_payload(
                    citation.evidence_version,
                    status=EvidenceVersion.Status.FOR_REVIEW,
                ),
                "excerpt": citation.excerpt,
                "page": citation.page,
            }
            for citation in finding.citations.select_related(
                "evidence_version__evidence_item"
            )
        ],
        "judgment": (
            {
                "rating": judgment.rating,
                "rating_label": judgment.get_rating_display(),
                "accepted_ai_rating": judgment.accepted_ai_rating,
                "reason": judgment.reason,
                "reviewer": judgment.reviewer.get_username(),
                "reviewer_id": judgment.reviewer_id,
                "reviewed_at": judgment.reviewed_at.isoformat(),
            }
            if judgment
            else None
        ),
    }


def _attempt_payload(attempt):
    evidence_links = list(
        attempt.evidence_links.select_related(
            "evidence_version__evidence_item"
        ).order_by("evidence_version__evidence_item__label")
    )
    current_run = attempt.current_ai_run
    findings = (
        [
            _finding_payload(finding)
            for finding in current_run.findings.select_related(
                "judgment__reviewer"
            ).prefetch_related("citations__evidence_version__evidence_item")
        ]
        if current_run
        else []
    )
    reviewed = [finding for finding in findings if finding["judgment"]]
    agreements = sum(
        finding["judgment"]["accepted_ai_rating"] for finding in reviewed
    )
    return {
        "id": attempt.id,
        "attempt_number": attempt.attempt_number,
        "previous_attempt_id": attempt.previous_attempt_id,
        "narrative": attempt.narrative,
        "status": attempt.status,
        "ai_status": attempt.ai_status,
        "ai_error": attempt.ai_error,
        "ai_simulated": bool(current_run and current_run.simulated),
        "submitted_at": attempt.submitted_at.isoformat(),
        "submitted_by": (
            attempt.submitted_by.get_username() if attempt.submitted_by else None
        ),
        "reviewed_at": attempt.reviewed_at.isoformat() if attempt.reviewed_at else None,
        "reviewed_by": (
            attempt.reviewed_by.get_username() if attempt.reviewed_by else None
        ),
        "return_feedback": attempt.return_feedback,
        "evidence": [
            _evidence_payload(link.evidence_version, link.status_at_submission)
            for link in evidence_links
        ],
        "evidence_warning": (
            "Missing"
            if not evidence_links
            else (
                "Unreadable evidence linked"
                if any(not link.evidence_version.is_readable for link in evidence_links)
                else None
            )
        ),
        "findings": findings,
        "comparison": {
            "reviewed": len(reviewed),
            "agreements": agreements,
            "corrections": len(reviewed) - agreements,
            "label": "AI–SQMO agreement",
        },
    }


def _submission_payload(submission):
    current = submission.current_attempt
    attempts = submission.attempts.select_related(
        "submitted_by",
        "reviewed_by",
        "current_ai_run",
    ).order_by("attempt_number")
    return {
        "id": submission.id,
        "status": submission.status,
        "draft_narrative": submission.draft_narrative,
        "record": {
            "id": submission.record_id,
            "cycle": submission.record.cycle,
            "college": {
                "id": submission.record.academic_program.college_id,
                "code": submission.record.academic_program.college.code,
                "name": submission.record.academic_program.college.name,
            },
            "program": {
                "id": submission.record.academic_program_id,
                "code": submission.record.academic_program.code,
                "name": submission.record.academic_program.name,
            },
            "instrument_version": {
                "id": submission.record.instrument_version_id,
                "title": submission.record.instrument_version.title,
                "version_number": submission.record.instrument_version.version_number,
            },
        },
        "criterion": {
            "id": submission.criterion_id,
            "code": submission.criterion.code,
            "title": submission.criterion.title,
            "description": submission.criterion.description,
            "is_sample": submission.criterion.is_sample,
        },
        "draft_evidence": [
            _evidence_payload(version)
            for version in submission.draft_evidence.select_related("evidence_item")
        ],
        "current_attempt": _attempt_payload(current) if current else None,
        "attempts": [_attempt_payload(attempt) for attempt in attempts],
        "can_edit": submission.status in (
            CriterionSubmission.Status.DRAFT,
            CriterionSubmission.Status.RETURNED,
        ),
    }


def _int_filter(request, name):
    value = request.GET.get(name)
    if value in (None, ""):
        return None, None
    try:
        return int(value), None
    except ValueError:
        return None, JsonResponse(
            {"detail": f"{name} must be an integer."},
            status=400,
        )


@require_GET
@require_authenticated
def readiness_matrix(request):
    role, error = _workflow_access(request.user)
    if error:
        return error

    records = visible_accreditation_records(request.user).select_related(
        "academic_program__college",
        "instrument_version__instrument",
    )
    cycle = request.GET.get("cycle")
    if cycle:
        records = records.filter(cycle=cycle)
    for query_name, field in (
        ("version_id", "instrument_version_id"),
        ("college_id", "academic_program__college_id"),
        ("program_id", "academic_program_id"),
    ):
        value, parse_error = _int_filter(request, query_name)
        if parse_error:
            return parse_error
        if value is not None:
            records = records.filter(**{field: value})

    area_id, error = _int_filter(request, "area_id")
    if error:
        return error
    sub_area_id, error = _int_filter(request, "sub_area_id")
    if error:
        return error

    rows = []
    for record in records.distinct():
        criteria = Criterion.objects.filter(
            standard__sub_area__area__instrument_version_id=record.instrument_version_id,
            is_required=True,
        ).select_related("standard__sub_area__area")
        if area_id is not None:
            criteria = criteria.filter(standard__sub_area__area_id=area_id)
        if sub_area_id is not None:
            criteria = criteria.filter(standard__sub_area_id=sub_area_id)
        for criterion in criteria:
            submission = (
                CriterionSubmission.objects.filter(record=record, criterion=criterion)
                .select_related("current_attempt")
                .first()
            )
            attempt = submission.current_attempt if submission else None
            rows.append(
                {
                    "record_id": record.id,
                    "cycle": record.cycle,
                    "college": {
                        "id": record.academic_program.college_id,
                        "code": record.academic_program.college.code,
                        "name": record.academic_program.college.name,
                    },
                    "program": {
                        "id": record.academic_program_id,
                        "code": record.academic_program.code,
                        "name": record.academic_program.name,
                    },
                    "instrument_version": {
                        "id": record.instrument_version_id,
                        "code": record.instrument_version.instrument.code,
                        "version_number": record.instrument_version.version_number,
                        "title": record.instrument_version.title,
                    },
                    "area": {
                        "id": criterion.standard.sub_area.area_id,
                        "code": criterion.standard.sub_area.area.code,
                        "title": criterion.standard.sub_area.area.title,
                    },
                    "sub_area": {
                        "id": criterion.standard.sub_area_id,
                        "code": criterion.standard.sub_area.code,
                        "title": criterion.standard.sub_area.title,
                    },
                    "standard": criterion.standard.code,
                    "criterion": {
                        "id": criterion.id,
                        "code": criterion.code,
                        "title": criterion.title,
                        "is_sample": criterion.is_sample,
                    },
                    "status": submission.status if submission else "missing",
                    "ai_status": attempt.ai_status if attempt else "not_run",
                    "submission_id": submission.id if submission else None,
                    "attempt_id": attempt.id if attempt else None,
                    "can_start_draft": role == "college" and submission is None,
                }
            )

    applicable_count = len(rows)
    approved_count = sum(row["status"] == CriterionSubmission.Status.APPROVED for row in rows)
    filters_records = list(records.distinct())
    version_ids = {record.instrument_version_id for record in filters_records}
    areas = list(
        SurveyInstrumentVersion.objects.filter(id__in=version_ids)
        .values_list(
            "areas__id",
            "areas__code",
            "areas__title",
            "areas__instrument_version_id",
        )
    )
    area_ids = {row[0] for row in areas if row[0] is not None}
    sub_areas = list(
        Criterion.objects.filter(standard__sub_area__area_id__in=area_ids)
        .values_list(
            "standard__sub_area_id",
            "standard__sub_area__code",
            "standard__sub_area__title",
            "standard__sub_area__area_id",
        )
        .distinct()
    )
    colleges = {
        (record.academic_program.college_id, record.academic_program.college.name)
        for record in filters_records
    }
    programs = {
        (record.academic_program_id, record.academic_program.code, record.academic_program.name)
        for record in filters_records
    }
    versions = {
        (
            record.instrument_version_id,
            record.instrument_version.version_number,
            record.instrument_version.title,
        )
        for record in filters_records
    }
    cycles = sorted({record.cycle for record in filters_records})
    return JsonResponse(
        {
            "readiness": (
                {
                    "approved": approved_count,
                    "applicable": applicable_count,
                    "percent": round(100 * approved_count / applicable_count),
                    "label": f"{approved_count} of {applicable_count} required criteria approved",
                }
                if applicable_count
                else {"approved": 0, "applicable": 0, "percent": None, "label": "Not configured"}
            ),
            "rows": rows,
            "filters": {
                "cycles": cycles,
                "colleges": [{"id": item[0], "name": item[1]} for item in sorted(colleges)],
                "programs": [
                    {"id": item[0], "code": item[1], "name": item[2]}
                    for item in sorted(programs)
                ],
                "versions": [
                    {"id": item[0], "version_number": item[1], "title": item[2]}
                    for item in sorted(versions)
                ],
                "areas": [
                    {
                        "id": item[0],
                        "code": item[1],
                        "title": item[2],
                        "version_id": item[3],
                    }
                    for item in areas
                    if item[0] is not None
                ],
                "sub_areas": [
                    {
                        "id": item[0],
                        "code": item[1],
                        "title": item[2],
                        "area_id": item[3],
                    }
                    for item in sub_areas
                ],
            },
        }
    )


@require_http_methods(["POST"])
@csrf_protect
@require_authenticated
def create_submission(request):
    role, error = _workflow_access(request.user)
    if error:
        return error
    if role != "college":
        return JsonResponse({"detail": "Only College users can create drafts."}, status=403)
    body, error = _json_body(request)
    if error:
        return error
    try:
        record_id = int(body["record_id"])
        criterion_id = int(body["criterion_id"])
    except (KeyError, TypeError, ValueError):
        return JsonResponse(
            {"detail": "record_id and criterion_id are required integers."},
            status=400,
        )

    record = visible_accreditation_records(request.user).filter(id=record_id).first()
    if record is None:
        return JsonResponse({"detail": "Accreditation record not found."}, status=404)
    criterion = Criterion.objects.filter(
        id=criterion_id,
        standard__sub_area__area__instrument_version_id=record.instrument_version_id,
    ).first()
    if criterion is None:
        return JsonResponse(
            {"detail": "Criterion is not part of this record's assigned instrument version."},
            status=400,
        )
    submission, created = CriterionSubmission.objects.get_or_create(
        record=record,
        criterion=criterion,
        defaults={"updated_by": request.user},
    )
    if not created:
        return JsonResponse(
            {"detail": "A submission already exists for this criterion.", "submission_id": submission.id},
            status=409,
        )
    return JsonResponse(_submission_payload(submission), status=201)


@require_GET
@require_authenticated
def submission_detail(request, submission_id):
    submission, _role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    return JsonResponse(_submission_payload(submission))


@require_http_methods(["PATCH"])
@csrf_protect
@require_authenticated
def update_submission_draft(request, submission_id):
    submission, role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    if role != "college":
        return JsonResponse({"detail": "Only College users can edit drafts."}, status=403)
    if submission.status not in (
        CriterionSubmission.Status.DRAFT,
        CriterionSubmission.Status.RETURNED,
    ):
        return JsonResponse({"detail": "This submission is not editable."}, status=409)
    body, error = _json_body(request)
    if error:
        return error
    narrative = body.get("narrative")
    if not isinstance(narrative, str):
        return JsonResponse({"detail": "narrative must be a string."}, status=400)
    submission.draft_narrative = narrative
    submission.updated_by = request.user
    submission.save(update_fields=["draft_narrative", "updated_by", "updated_at"])
    return JsonResponse(_submission_payload(submission))


@require_http_methods(["POST"])
@csrf_protect
@require_authenticated
def upload_evidence(request, submission_id):
    submission, role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    if role != "college":
        return JsonResponse({"detail": "Only College users can upload evidence."}, status=403)
    if submission.status not in (
        CriterionSubmission.Status.DRAFT,
        CriterionSubmission.Status.RETURNED,
    ):
        return JsonResponse({"detail": "Evidence can only be uploaded to a draft."}, status=409)
    uploaded = request.FILES.get("file")
    label = request.POST.get("label", "").strip()
    if not uploaded or not label:
        return JsonResponse({"detail": "A file and evidence label are required."}, status=400)
    if len(label) > 255:
        return JsonResponse({"detail": "Evidence labels must be 255 characters or fewer."}, status=400)
    if uploaded.size > MAX_EVIDENCE_BYTES:
        return JsonResponse({"detail": "Evidence files must be 20 MB or smaller."}, status=413)

    excerpt = request.POST.get("excerpt", "").strip()
    page_value = request.POST.get("page", "").strip()
    try:
        page = int(page_value) if page_value else None
        if page is not None and page < 1:
            raise ValueError
    except ValueError:
        return JsonResponse({"detail": "page must be a positive integer."}, status=400)
    item, _created = EvidenceItem.objects.get_or_create(
        submission=submission,
        label=label,
    )
    latest = item.versions.aggregate(max_version=Max("version_number"))["max_version"] or 0
    is_readable = bool(excerpt)
    if not excerpt and uploaded.name.casefold().endswith(".txt"):
        try:
            excerpt = uploaded.read(100_000).decode("utf-8").strip()
            is_readable = bool(excerpt)
        except UnicodeDecodeError:
            excerpt = ""
            is_readable = False
        finally:
            uploaded.seek(0)
    version = EvidenceVersion.objects.create(
        evidence_item=item,
        version_number=latest + 1,
        file=uploaded,
        original_filename=re.sub(r"[\r\n]", "_", uploaded.name)[:255],
        readable_excerpt=excerpt,
        page=page,
        is_readable=is_readable,
        uploaded_by=request.user,
    )
    previous_versions = list(
        submission.draft_evidence.filter(evidence_item=item).exclude(id=version.id)
    )
    if previous_versions:
        submission.draft_evidence.remove(*previous_versions)
    submission.draft_evidence.add(version)
    submission.updated_by = request.user
    submission.save(update_fields=["updated_by", "updated_at"])
    return JsonResponse(_evidence_payload(version), status=201)


@require_http_methods(["DELETE"])
@csrf_protect
@require_authenticated
def remove_draft_evidence(request, submission_id, version_id):
    submission, role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    if role != "college":
        return JsonResponse({"detail": "Only College users can edit draft evidence."}, status=403)
    if submission.status not in (
        CriterionSubmission.Status.DRAFT,
        CriterionSubmission.Status.RETURNED,
    ):
        return JsonResponse({"detail": "Evidence can only be removed from a draft."}, status=409)
    version = submission.draft_evidence.filter(id=version_id).first()
    if version is None:
        return JsonResponse({"detail": "Evidence version not found."}, status=404)
    submission.draft_evidence.remove(version)
    return JsonResponse({"removed": True})


@require_http_methods(["POST"])
@csrf_protect
@require_authenticated
def submit_draft(request, submission_id):
    submission, role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    if role != "college":
        return JsonResponse({"detail": "Only College users can submit."}, status=403)
    if submission.status not in (
        CriterionSubmission.Status.DRAFT,
        CriterionSubmission.Status.RETURNED,
    ):
        return JsonResponse({"detail": "This submission cannot be submitted."}, status=409)
    narrative = submission.draft_narrative.strip()
    if not narrative:
        return JsonResponse({"detail": "Add a narrative before submitting."}, status=400)
    previous = submission.current_attempt
    if previous and previous.status != SubmissionAttempt.Status.RETURNED:
        return JsonResponse(
            {"detail": "Only a returned submission can be resubmitted."},
            status=409,
        )
    attempt = SubmissionAttempt.objects.create(
        submission=submission,
        attempt_number=(previous.attempt_number + 1 if previous else 1),
        previous_attempt=previous,
        narrative=narrative,
        status=SubmissionAttempt.Status.FOR_REVIEW,
        submitted_by=request.user,
    )
    evidence_versions = list(
        submission.draft_evidence.select_related("evidence_item").all()
    )
    for version in evidence_versions:
        version.status = EvidenceVersion.Status.FOR_REVIEW
        version.save(update_fields=["status", "updated_at"])
        AttemptEvidence.objects.create(
            attempt=attempt,
            evidence_version=version,
            status_at_submission=EvidenceVersion.Status.FOR_REVIEW,
        )
    submission.status = CriterionSubmission.Status.FOR_REVIEW
    submission.current_attempt = attempt
    submission.updated_by = request.user
    submission.save(
        update_fields=["status", "current_attempt", "updated_by", "updated_at"]
    )
    try:
        run_ai_review(attempt, request.user)
    except AIReviewError:
        mark_ai_review_failed(attempt, request.user)
    submission.refresh_from_db()
    return JsonResponse(_submission_payload(submission), status=201)


@require_GET
@require_authenticated
def review_queue(request):
    role, error = _workflow_access(request.user)
    if error:
        return error
    if role != "sqmo":
        return JsonResponse({"detail": "Only SQMO reviewers can access the review queue."}, status=403)
    submissions = _visible_submissions(request.user).filter(
        status=CriterionSubmission.Status.FOR_REVIEW
    )
    return JsonResponse(
        {
            "count": submissions.count(),
            "results": [
                _submission_payload(submission)
                for submission in submissions.order_by("updated_at")
            ],
        }
    )


@require_http_methods(["POST"])
@csrf_protect
@require_authenticated
def retry_ai_review(request, submission_id):
    submission, role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    if role != "sqmo":
        return JsonResponse({"detail": "Only SQMO reviewers can retry AI review."}, status=403)
    attempt = submission.current_attempt
    if (
        submission.status != CriterionSubmission.Status.FOR_REVIEW
        or not attempt
        or attempt.ai_status != SubmissionAttempt.AIStatus.FAILED
    ):
        return JsonResponse({"detail": "AI review is not in a retryable state."}, status=409)
    try:
        run_ai_review(attempt, request.user)
    except AIReviewError:
        mark_ai_review_failed(attempt, request.user)
    submission.refresh_from_db()
    return JsonResponse(_submission_payload(submission))


@require_http_methods(["POST"])
@csrf_protect
@require_authenticated
def judge_finding(request, submission_id, finding_id):
    submission, role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    if role != "sqmo":
        return JsonResponse({"detail": "Only SQMO reviewers can verify findings."}, status=403)
    attempt = submission.current_attempt
    if (
        submission.status != CriterionSubmission.Status.FOR_REVIEW
        or not attempt
        or attempt.ai_status != SubmissionAttempt.AIStatus.COMPLETE
        or not attempt.current_ai_run
        or attempt.current_ai_run.status != AIReviewRun.Status.COMPLETE
    ):
        return JsonResponse({"detail": "A completed AI check is required before verification."}, status=409)
    finding = attempt.current_ai_run.findings.filter(
        id=finding_id,
        is_material=True,
    ).first()
    if finding is None:
        return JsonResponse({"detail": "Finding not found."}, status=404)
    if hasattr(finding, "judgment"):
        return JsonResponse({"detail": "This finding has already been verified."}, status=409)
    body, error = _json_body(request)
    if error:
        return error
    accept_ai = body.get("accept_ai") is True
    if accept_ai:
        rating = finding.rating
        reason = ""
    else:
        rating = body.get("rating")
        reason = body.get("reason", "")
        if not isinstance(reason, str):
            return JsonResponse({"detail": "Correction reason must be text."}, status=400)
        reason = reason.strip()
        valid_ratings = {choice[0] for choice in ClaimFinding.Rating.choices}
        if not isinstance(rating, str) or rating not in valid_ratings or rating == finding.rating:
            return JsonResponse(
                {"detail": "Choose a different valid rating to correct the AI finding."},
                status=400,
            )
        if len(reason) < 5:
            return JsonResponse(
                {"detail": "A short reason of at least five characters is required for a correction."},
                status=400,
            )
    judgment = ClaimJudgment.objects.create(
        finding=finding,
        rating=rating,
        accepted_ai_rating=accept_ai,
        reason=reason,
        reviewer=request.user,
    )
    return JsonResponse(
        {
            "finding_id": finding.id,
            "ai_rating": finding.rating,
            "judgment": {
                "rating": judgment.rating,
                "accepted_ai_rating": judgment.accepted_ai_rating,
                "reason": judgment.reason,
                "reviewer": judgment.reviewer.get_username(),
                "reviewed_at": judgment.reviewed_at.isoformat(),
            },
        },
        status=201,
    )


@require_http_methods(["POST"])
@csrf_protect
@require_authenticated
def decide_submission(request, submission_id):
    submission, role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    if role != "sqmo":
        return JsonResponse({"detail": "Only authorized SQMO reviewers can decide submissions."}, status=403)
    attempt = submission.current_attempt
    if (
        submission.status != CriterionSubmission.Status.FOR_REVIEW
        or not attempt
    ):
        return JsonResponse({"detail": "This submission is not awaiting a decision."}, status=409)
    body, error = _json_body(request)
    if error:
        return error
    decision = body.get("decision")
    if decision == "return":
        feedback = body.get("feedback", "")
        if not isinstance(feedback, str):
            return JsonResponse({"detail": "Return feedback must be text."}, status=400)
        feedback = feedback.strip()
        if len(feedback) < 5:
            return JsonResponse({"detail": "Return feedback of at least five characters is required."}, status=400)
        attempt.status = SubmissionAttempt.Status.RETURNED
        attempt.return_feedback = feedback
        submission.status = CriterionSubmission.Status.RETURNED
        submission.draft_narrative = attempt.narrative
        submission.draft_evidence.set(attempt.evidence_versions.all())
        for version in attempt.evidence_versions.all():
            version.status = EvidenceVersion.Status.RETURNED
            version.save(update_fields=["status", "updated_at"])
    elif decision == "approve":
        if (
            attempt.ai_status != SubmissionAttempt.AIStatus.COMPLETE
            or not attempt.current_ai_run
            or attempt.current_ai_run.status != AIReviewRun.Status.COMPLETE
        ):
            return JsonResponse(
                {"detail": "A completed AI check is required before approval."},
                status=409,
            )
        unjudged = attempt.current_ai_run.findings.filter(
            is_material=True
        ).exclude(judgment__isnull=False).exists()
        if unjudged:
            return JsonResponse(
                {"detail": "Verify every material finding before approval."},
                status=409,
            )
        attempt.status = SubmissionAttempt.Status.APPROVED
        submission.status = CriterionSubmission.Status.APPROVED
        for version in attempt.evidence_versions.all():
            version.status = EvidenceVersion.Status.APPROVED
            version.save(update_fields=["status", "updated_at"])
    else:
        return JsonResponse({"detail": "decision must be 'return' or 'approve'."}, status=400)
    attempt.reviewed_by = request.user
    attempt.reviewed_at = timezone.now()
    attempt.save(
        update_fields=[
            "status",
            "return_feedback",
            "reviewed_by",
            "reviewed_at",
            "updated_at",
        ]
    )
    submission.updated_by = request.user
    submission.save(
        update_fields=[
            "status",
            "draft_narrative",
            "updated_by",
            "updated_at",
        ]
    )
    return JsonResponse(_submission_payload(submission))


def _normalize_claim(value):
    return " ".join(re.findall(r"[a-z0-9]+", value.casefold()))


def _attempt_evidence_map(attempt):
    if not attempt:
        return {}
    return {
        link.evidence_version.evidence_item_id: link.evidence_version
        for link in attempt.evidence_links.select_related(
            "evidence_version__evidence_item"
        )
    }


def _comparison_payload(submission):
    current = submission.current_attempt
    previous = current.previous_attempt if current else None
    if not current or not previous or previous.status != SubmissionAttempt.Status.RETURNED:
        return {
            "available": False,
            "detail": "A returned previous attempt is required for comparison.",
        }
    matcher = difflib.SequenceMatcher(
        a=previous.narrative.splitlines(),
        b=current.narrative.splitlines(),
        autojunk=False,
    )
    narrative_changes = [
        {
            "type": operation,
            "old_text": "\n".join(previous.narrative.splitlines()[i1:i2]),
            "new_text": "\n".join(current.narrative.splitlines()[j1:j2]),
        }
        for operation, i1, i2, j1, j2 in matcher.get_opcodes()
        if operation != "equal"
    ]
    old_evidence = _attempt_evidence_map(previous)
    new_evidence = _attempt_evidence_map(current)
    evidence_changes = []
    for item_id in sorted(set(old_evidence) | set(new_evidence)):
        old_version = old_evidence.get(item_id)
        new_version = new_evidence.get(item_id)
        if old_version and new_version and old_version.id != new_version.id:
            change_type = "replaced"
        elif new_version:
            if old_version:
                continue
            change_type = "added"
        else:
            change_type = "removed"
        evidence_changes.append(
            {
                "type": change_type,
                "label": (new_version or old_version).evidence_item.label,
                "old": _evidence_payload(old_version) if old_version else None,
                "new": _evidence_payload(new_version) if new_version else None,
            }
        )
    old_findings = (
        list(previous.current_ai_run.findings.select_related("judgment"))
        if previous.current_ai_run
        else []
    )
    new_findings = (
        list(current.current_ai_run.findings.select_related("judgment"))
        if current.current_ai_run
        else []
    )
    old_by_claim = {_normalize_claim(finding.claim_text): finding for finding in old_findings}
    new_by_claim = {_normalize_claim(finding.claim_text): finding for finding in new_findings}
    matched, old_unmatched, new_unmatched = [], [], []
    for claim_key, old_finding in old_by_claim.items():
        new_finding = new_by_claim.get(claim_key)
        if new_finding:
            matched.append(
                {
                    "claim": new_finding.claim_text,
                    "old_rating": old_finding.rating,
                    "new_rating": new_finding.rating,
                    "rating_changed": old_finding.rating != new_finding.rating,
                }
            )
        else:
            old_unmatched.append(old_finding.claim_text)
    for claim_key, finding in new_by_claim.items():
        if claim_key not in old_by_claim:
            new_unmatched.append(finding.claim_text)
    return {
        "available": True,
        "previous_attempt": _attempt_payload(previous),
        "current_attempt": _attempt_payload(current),
        "college_response": current.narrative,
        "previous_feedback": previous.return_feedback,
        "narrative_changes": narrative_changes,
        "evidence_changes": evidence_changes,
        "matched_claims": matched,
        "removed_claims": old_unmatched,
        "new_claims": new_unmatched,
    }


@require_GET
@require_authenticated
def submission_comparison(request, submission_id):
    submission, _role, error = _submission_for_user(request, submission_id)
    if error:
        return error
    return JsonResponse(_comparison_payload(submission))


@require_GET
@require_authenticated
def download_evidence(request, version_id):
    role, error = _workflow_access(request.user)
    if error:
        return error
    version = (
        EvidenceVersion.objects.select_related(
            "evidence_item__submission__record__academic_program"
        )
        .filter(id=version_id)
        .first()
    )
    if version is None:
        return JsonResponse({"detail": "Evidence file not found."}, status=404)
    college_id = version.evidence_item.submission.record.academic_program.college_id
    if role == "college" and college_id not in assigned_college_ids(request.user):
        return JsonResponse({"detail": "Evidence file not found."}, status=404)
    try:
        file_handle = version.file.open("rb")
    except FileNotFoundError:
        return JsonResponse({"detail": "Evidence file is unavailable."}, status=404)
    content_type = mimetypes.guess_type(version.original_filename)[0] or "application/octet-stream"
    return FileResponse(
        file_handle,
        as_attachment=True,
        filename=version.original_filename,
        content_type=content_type,
    )
