import re

from django.db import transaction
from django.utils import timezone

from .models import (
    AIReviewRun,
    ClaimFinding,
    EvidenceCitation,
    SubmissionAttempt,
)


class AIReviewError(Exception):
    pass


def _claims(narrative):
    return [
        claim.strip()
        for claim in re.split(r"(?<=[.!?])\s+|\n+", narrative)
        if claim.strip()
    ]


def _token_overlap(claim, excerpt):
    claim_tokens = set(re.findall(r"[a-z0-9]+", claim.casefold()))
    excerpt_tokens = set(re.findall(r"[a-z0-9]+", excerpt.casefold()))
    if not claim_tokens or not excerpt_tokens:
        return 0
    return len(claim_tokens & excerpt_tokens) / len(claim_tokens)


@transaction.atomic
def run_ai_review(attempt, user):
    run_number = attempt.ai_runs.count() + 1
    run = AIReviewRun.objects.create(
        attempt=attempt,
        run_number=run_number,
        status=AIReviewRun.Status.RUNNING,
        simulated=True,
        created_by=user,
    )
    attempt.current_ai_run = run
    attempt.ai_status = SubmissionAttempt.AIStatus.RUNNING
    attempt.ai_error = ""
    attempt.save(update_fields=["current_ai_run", "ai_status", "ai_error", "updated_at"])

    evidence = list(
        attempt.evidence_links.select_related("evidence_version").order_by(
            "evidence_version__evidence_item__label",
            "evidence_version__version_number",
        )
    )
    readable = [
        link.evidence_version
        for link in evidence
        if link.evidence_version.is_readable
        and link.evidence_version.readable_excerpt.strip()
    ]

    for index, claim in enumerate(_claims(attempt.narrative), start=1):
        ranked = sorted(
            (
                (_token_overlap(claim, item.readable_excerpt), item)
                for item in readable
            ),
            key=lambda match: match[0],
            reverse=True,
        )
        best_score, best_evidence = ranked[0] if ranked else (0, None)
        if not readable:
            rating = ClaimFinding.Rating.INSUFFICIENT_EVIDENCE
            explanation = (
                "No readable evidence was frozen with this attempt. "
                "This is a simulated advisory check."
            )
        elif best_score >= 0.6:
            rating = ClaimFinding.Rating.SUPPORTED
            explanation = (
                "The claim substantially overlaps the frozen evidence excerpt. "
                "This is a simulated advisory check."
            )
        elif best_score > 0:
            rating = ClaimFinding.Rating.PARTIALLY_SUPPORTED
            explanation = (
                "The frozen evidence excerpt overlaps only part of the claim. "
                "This is a simulated advisory check."
            )
        else:
            rating = ClaimFinding.Rating.INSUFFICIENT_EVIDENCE
            explanation = (
                "No frozen evidence excerpt clearly supports this claim. "
                "This is a simulated advisory check."
            )

        finding = ClaimFinding.objects.create(
            attempt=attempt,
            ai_run=run,
            claim_index=index,
            claim_text=claim,
            rating=rating,
            explanation=explanation,
            simulated=True,
        )
        if best_evidence and best_score > 0:
            EvidenceCitation.objects.create(
                finding=finding,
                evidence_version=best_evidence,
                excerpt=best_evidence.readable_excerpt,
                page=best_evidence.page,
            )

    run.status = AIReviewRun.Status.COMPLETE
    run.completed_at = timezone.now()
    run.save(update_fields=["status", "completed_at", "updated_at"])
    attempt.ai_status = SubmissionAttempt.AIStatus.COMPLETE
    attempt.save(update_fields=["ai_status", "updated_at"])
    return run


def mark_ai_review_failed(attempt, user):
    run_number = attempt.ai_runs.count() + 1
    run = AIReviewRun.objects.create(
        attempt=attempt,
        run_number=run_number,
        status=AIReviewRun.Status.FAILED,
        simulated=True,
        error="AI review failed. Retry the check before SQMO approval.",
        created_by=user,
        completed_at=timezone.now(),
    )
    attempt.current_ai_run = run
    attempt.ai_status = SubmissionAttempt.AIStatus.FAILED
    attempt.ai_error = run.error
    attempt.save(update_fields=["current_ai_run", "ai_status", "ai_error", "updated_at"])
    return run
