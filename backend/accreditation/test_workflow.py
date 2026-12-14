import json
import tempfile
from pathlib import Path
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings

from .ai_review import AIReviewError, run_ai_review
from .models import (
    AccreditationRecord,
    AcademicProgram,
    Area,
    ClaimFinding,
    ClaimJudgment,
    College,
    CollegeAssignment,
    Criterion,
    EvidenceVersion,
    Standard,
    SubArea,
    SubmissionAttempt,
    SurveyInstrument,
    SurveyInstrumentVersion,
    UserRole,
)


class AccreditationWorkflowTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.college_a = College.objects.create(code="CCS", name="Computer Studies")
        self.college_b = College.objects.create(code="NUR", name="Nursing")
        self.program_a = AcademicProgram.objects.create(
            college=self.college_a,
            code="IT",
            name="Information Technology",
        )
        self.program_b = AcademicProgram.objects.create(
            college=self.college_b,
            code="NUR",
            name="Nursing",
        )
        instrument = SurveyInstrument.objects.create(
            code="SYNTHETIC",
            name="Synthetic test instrument",
        )
        self.version = SurveyInstrumentVersion.objects.create(
            instrument=instrument,
            version_number="1",
            title="Synthetic Version 1",
            is_published=True,
        )
        area = Area.objects.create(
            instrument_version=self.version,
            code="A1",
            title="Synthetic area",
        )
        sub_area = SubArea.objects.create(area=area, code="A1.1", title="Synthetic sub-area")
        standard = Standard.objects.create(
            sub_area=sub_area,
            code="S1",
            title="Synthetic standard",
        )
        self.criterion = Criterion.objects.create(
            standard=standard,
            code="C1",
            title="Synthetic required criterion",
            description="Test-only wording; not an official PAASCU criterion.",
        )
        self.record_a = AccreditationRecord.objects.create(
            academic_program=self.program_a,
            instrument_version=self.version,
            cycle="2026 synthetic cycle",
        )
        self.record_b = AccreditationRecord.objects.create(
            academic_program=self.program_b,
            instrument_version=self.version,
            cycle="2026 synthetic cycle",
        )
        self.college_user = user_model.objects.create_user(
            username="college-a",
            password="test-password",
        )
        UserRole.objects.create(user=self.college_user, role=UserRole.Role.COLLEGE)
        CollegeAssignment.objects.create(user=self.college_user, college=self.college_a)
        self.other_college_user = user_model.objects.create_user(
            username="college-b",
            password="test-password",
        )
        UserRole.objects.create(
            user=self.other_college_user,
            role=UserRole.Role.COLLEGE,
        )
        CollegeAssignment.objects.create(
            user=self.other_college_user,
            college=self.college_b,
        )
        self.sqmo_user = user_model.objects.create_user(
            username="sqmo",
            password="test-password",
        )
        UserRole.objects.create(user=self.sqmo_user, role=UserRole.Role.SQMO)
        self.admin_user = user_model.objects.create_user(
            username="admin",
            password="test-password",
        )
        UserRole.objects.create(user=self.admin_user, role=UserRole.Role.ADMIN)
        self.client = Client()
        media = tempfile.TemporaryDirectory(prefix="paascu-workflow-tests-")
        self.addCleanup(media.cleanup)
        media_settings = override_settings(MEDIA_ROOT=Path(media.name))
        media_settings.enable()
        self.addCleanup(media_settings.disable)

    def post_json(self, url, payload):
        return self.client.post(
            url,
            data=json.dumps(payload),
            content_type="application/json",
        )

    def start_draft(self):
        self.client.force_login(self.college_user)
        response = self.post_json(
            "/api/submissions/",
            {"record_id": self.record_a.id, "criterion_id": self.criterion.id},
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()["id"]

    def save_narrative(self, submission_id, narrative):
        response = self.client.patch(
            f"/api/submissions/{submission_id}/draft/",
            data=json.dumps({"narrative": narrative}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200, response.content)
        return response.json()

    def upload_evidence(self, submission_id, label, content, filename="evidence.txt"):
        response = self.client.post(
            f"/api/submissions/{submission_id}/evidence/",
            {
                "label": label,
                "file": SimpleUploadedFile(filename, content.encode("utf-8")),
            },
        )
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def submit(self, submission_id):
        response = self.client.post(f"/api/submissions/{submission_id}/submit/")
        self.assertEqual(response.status_code, 201, response.content)
        return response.json()

    def verify_finding(self, submission_id, finding, accept_ai=True, rating=None, reason=""):
        return self.post_json(
            f"/api/submissions/{submission_id}/findings/{finding['id']}/judgment/",
            {"accept_ai": accept_ai, "rating": rating, "reason": reason},
        )

    def decide(self, submission_id, decision, **extra):
        return self.post_json(
            f"/api/submissions/{submission_id}/decision/",
            {"decision": decision, **extra},
        )

    def test_missing_required_criterion_is_counted_until_approved(self):
        self.client.force_login(self.college_user)
        missing = self.client.get("/api/readiness/?program_id=%s" % self.program_a.id)
        self.assertEqual(missing.status_code, 200)
        self.assertEqual(missing.json()["readiness"]["applicable"], 1)
        self.assertEqual(missing.json()["readiness"]["approved"], 0)
        self.assertEqual(missing.json()["rows"][0]["status"], "missing")

        submission_id = self.start_draft()
        draft = self.client.get(f"/api/submissions/{submission_id}/").json()
        self.assertEqual(draft["status"], "draft")
        self.assertEqual(draft["criterion"]["id"], self.criterion.id)
        matrix = self.client.get("/api/readiness/?program_id=%s" % self.program_a.id).json()
        self.assertEqual(matrix["readiness"]["applicable"], 1)
        self.assertEqual(matrix["rows"][0]["status"], "draft")

    def test_scope_without_required_criteria_is_not_configured(self):
        self.criterion.is_required = False
        self.criterion.save(update_fields=["is_required"])
        self.client.force_login(self.college_user)
        response = self.client.get(
            "/api/readiness/?program_id=%s" % self.program_a.id
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["readiness"]["label"], "Not configured")
        self.assertEqual(response.json()["rows"], [])

    def test_ai_review_return_resubmit_and_claim_verification_gate_approval(self):
        submission_id = self.start_draft()
        narrative = (
            "The IT program maintains tutoring support for every student "
            "through weekly faculty clinics."
        )
        self.save_narrative(submission_id, narrative)
        first_evidence = self.upload_evidence(
            submission_id,
            "Tutoring policy",
            "The IT program maintains tutoring support.",
        )
        first_attempt = self.submit(submission_id)["current_attempt"]
        self.assertEqual(first_attempt["ai_status"], "complete")
        self.assertTrue(first_attempt["ai_simulated"])
        self.assertEqual(len(first_attempt["findings"]), 1)
        finding = first_attempt["findings"][0]
        self.assertEqual(finding["ai_rating"], ClaimFinding.Rating.PARTIALLY_SUPPORTED)
        self.assertEqual(finding["citations"][0]["id"], first_evidence["id"])
        self.assertEqual(finding["citations"][0]["status"], "for_review")

        denied_college_decision = self.decide(submission_id, "approve")
        self.assertEqual(denied_college_decision.status_code, 403)
        self.client.force_login(self.admin_user)
        denied_admin_decision = self.decide(submission_id, "approve")
        self.assertEqual(denied_admin_decision.status_code, 403)
        self.client.force_login(self.sqmo_user)
        blocked = self.decide(submission_id, "approve")
        self.assertEqual(blocked.status_code, 409)
        no_reason = self.verify_finding(
            submission_id,
            finding,
            accept_ai=False,
            rating=ClaimFinding.Rating.SUPPORTED,
        )
        self.assertEqual(no_reason.status_code, 400)
        corrected = self.verify_finding(
            submission_id,
            finding,
            accept_ai=False,
            rating=ClaimFinding.Rating.SUPPORTED,
            reason="The policy excerpt supports the claim.",
        )
        self.assertEqual(corrected.status_code, 201)
        judgment = ClaimJudgment.objects.get(finding_id=finding["id"])
        self.assertEqual(judgment.reviewer, self.sqmo_user)
        self.assertEqual(judgment.rating, ClaimFinding.Rating.SUPPORTED)
        self.assertTrue(judgment.reviewed_at)
        returned = self.decide(
            submission_id,
            "return",
            feedback="Clarify the support coverage with updated evidence.",
        )
        self.assertEqual(returned.status_code, 200)
        self.assertEqual(returned.json()["status"], "returned")

        comparison_before = self.client.get(
            f"/api/submissions/{submission_id}/comparison/"
        ).json()
        self.assertFalse(comparison_before["available"])
        self.client.force_login(self.college_user)
        self.save_narrative(
            submission_id,
            "The IT program maintains tutoring support for every student "
            "through weekly faculty clinics and reviewed follow-up.",
        )
        second_evidence = self.upload_evidence(
            submission_id,
            "Tutoring policy",
            "The IT program provides tutoring support and reviewed follow-up.",
            filename="updated-evidence.txt",
        )
        self.assertEqual(second_evidence["version_number"], 2)
        second_attempt = self.submit(submission_id)["current_attempt"]
        self.assertEqual(second_attempt["attempt_number"], 2)
        self.assertEqual(
            second_attempt["previous_attempt_id"],
            first_attempt["id"],
        )
        self.assertEqual(
            SubmissionAttempt.objects.filter(submission_id=submission_id).count(),
            2,
        )
        self.client.force_login(self.sqmo_user)
        comparison = self.client.get(
            f"/api/submissions/{submission_id}/comparison/"
        ).json()
        self.assertTrue(comparison["available"])
        self.assertEqual(comparison["previous_feedback"], "Clarify the support coverage with updated evidence.")
        self.assertTrue(comparison["narrative_changes"])
        self.assertEqual(comparison["evidence_changes"][0]["type"], "replaced")
        self.assertEqual(
            comparison["evidence_changes"][0]["old"]["id"],
            first_evidence["id"],
        )
        self.assertEqual(
            comparison["evidence_changes"][0]["new"]["id"],
            second_evidence["id"],
        )
        self.assertEqual(
            ClaimJudgment.objects.get(finding_id=finding["id"]).rating,
            ClaimFinding.Rating.SUPPORTED,
        )

        blocked = self.decide(submission_id, "approve")
        self.assertEqual(blocked.status_code, 409)
        latest_finding = second_attempt["findings"][0]
        verified = self.verify_finding(submission_id, latest_finding, accept_ai=True)
        self.assertEqual(verified.status_code, 201)
        approved = self.decide(submission_id, "approve")
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(approved.json()["status"], "approved")
        self.assertEqual(
            approved.json()["current_attempt"]["comparison"],
            {
                "reviewed": 1,
                "agreements": 1,
                "corrections": 0,
                "label": "AI–SQMO agreement",
            },
        )
        readiness = self.client.get(
            "/api/readiness/?program_id=%s" % self.program_a.id
        ).json()
        self.assertEqual(readiness["readiness"]["approved"], 1)
        self.assertEqual(readiness["readiness"]["applicable"], 1)
        self.assertEqual(readiness["rows"][0]["ai_status"], "complete")

    def test_ai_failure_can_be_retried_without_changing_submission_status(self):
        submission_id = self.start_draft()
        self.save_narrative(submission_id, "The IT program has an advising policy.")
        original_run = run_ai_review
        calls = {"count": 0}

        def fail_once(attempt, user):
            calls["count"] += 1
            if calls["count"] == 1:
                raise AIReviewError("provider unavailable")
            return original_run(attempt, user)

        with patch("accreditation.workflow_api.run_ai_review", side_effect=fail_once):
            failed = self.submit(submission_id)
            self.assertEqual(failed["status"], "for_review")
            self.assertEqual(failed["current_attempt"]["ai_status"], "failed")
            self.assertEqual(failed["current_attempt"]["ai_error"], "AI review failed. Retry the check before SQMO approval.")
            self.client.force_login(self.sqmo_user)
            blocked = self.decide(submission_id, "approve")
            self.assertEqual(blocked.status_code, 409)
            retried = self.client.post(f"/api/submissions/{submission_id}/ai/retry/")
            self.assertEqual(retried.status_code, 200)
            self.assertEqual(retried.json()["status"], "for_review")
            self.assertEqual(retried.json()["current_attempt"]["ai_status"], "complete")
        self.assertEqual(retried.json()["current_attempt"]["findings"][0]["ai_rating"], "insufficient_evidence")

    def test_college_scope_blocks_submission_and_old_file_download_by_id(self):
        submission_id = self.start_draft()
        self.save_narrative(submission_id, "A synthetic narrative claim.")
        evidence = self.upload_evidence(
            submission_id,
            "Policy",
            "A synthetic excerpt.",
        )
        self.client.force_login(self.other_college_user)
        self.assertEqual(
            self.client.get(f"/api/submissions/{submission_id}/").status_code,
            404,
        )
        self.assertEqual(
            self.client.get(evidence["download_url"]).status_code,
            404,
        )

    def test_instrument_version_and_previous_attempts_remain_immutable(self):
        submission_id = self.start_draft()
        self.save_narrative(submission_id, "The IT program documents its processes.")
        self.submit(submission_id)
        self.assertEqual(
            self.record_a.instrument_version_id,
            self.version.id,
        )
        next_version = SurveyInstrumentVersion.objects.create(
            instrument=self.version.instrument,
            version_number="2",
            title="Synthetic Version 2",
            is_published=True,
        )
        next_record = AccreditationRecord.objects.create(
            academic_program=self.program_a,
            instrument_version=next_version,
            cycle="2027 synthetic cycle",
        )
        submission = self.client.get(f"/api/submissions/{submission_id}/").json()
        self.assertEqual(submission["record"]["instrument_version"]["id"], self.version.id)
        self.assertEqual(submission["attempts"][0]["attempt_number"], 1)
        self.assertEqual(next_record.instrument_version_id, next_version.id)
        old_version_rows = self.client.get(
            f"/api/readiness/?version_id={self.version.id}&program_id={self.program_a.id}"
        ).json()["rows"]
        self.assertEqual(len(old_version_rows), 1)
        self.assertEqual(old_version_rows[0]["instrument_version"]["id"], self.version.id)

    def test_unauthenticated_readiness_is_denied(self):
        self.assertEqual(self.client.get("/api/readiness/").status_code, 401)


class WorkflowCsrfTests(TestCase):
    def test_workflow_mutation_requires_csrf_token(self):
        user = get_user_model().objects.create_user(
            username="csrf-college",
            password="test-password",
        )
        UserRole.objects.create(user=user, role=UserRole.Role.COLLEGE)
        client = Client(enforce_csrf_checks=True)
        client.force_login(user)
        response = client.post(
            "/api/submissions/",
            data=json.dumps({"record_id": 1, "criterion_id": 1}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 403)
