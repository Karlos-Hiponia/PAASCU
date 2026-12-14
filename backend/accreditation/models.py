import uuid
from pathlib import Path

from django.db import models
from django.contrib.auth import get_user_model


class TimeStampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class College(TimeStampedModel):
    code = models.CharField(max_length=20, unique=True)
    name = models.CharField(max_length=255, unique=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class AcademicProgram(TimeStampedModel):
    college = models.ForeignKey(
        College,
        on_delete=models.PROTECT,
        related_name="academic_programs",
    )
    code = models.CharField(max_length=20)
    name = models.CharField(max_length=255)

    class Meta:
        ordering = ["college__name", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["college", "code"],
                name="unique_academic_program_code_per_college",
            )
        ]

    def __str__(self):
        return f"{self.code} - {self.name}"


class SurveyInstrument(TimeStampedModel):
    code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class SurveyInstrumentVersion(TimeStampedModel):
    instrument = models.ForeignKey(
        SurveyInstrument,
        on_delete=models.PROTECT,
        related_name="versions",
    )
    version_number = models.CharField(max_length=50)
    title = models.CharField(max_length=255)
    published_at = models.DateField(null=True, blank=True)
    is_published = models.BooleanField(default=False)

    class Meta:
        ordering = ["instrument__name", "version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["instrument", "version_number"],
                name="unique_instrument_version",
            )
        ]

    def __str__(self):
        return f"{self.instrument.code} {self.version_number}"


class Area(TimeStampedModel):
    instrument_version = models.ForeignKey(
        SurveyInstrumentVersion,
        on_delete=models.PROTECT,
        related_name="areas",
    )
    code = models.CharField(max_length=20)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["instrument_version", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["instrument_version", "code"],
                name="unique_area_code_per_instrument_version",
            )
        ]

    def __str__(self):
        return f"{self.code} - {self.title}"


class SubArea(TimeStampedModel):
    area = models.ForeignKey(
        Area,
        on_delete=models.PROTECT,
        related_name="sub_areas",
    )
    code = models.CharField(max_length=20)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["area__code", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["area", "code"],
                name="unique_sub_area_code_per_area",
            )
        ]

    def __str__(self):
        return f"{self.code} - {self.title}"


class Standard(TimeStampedModel):
    sub_area = models.ForeignKey(
        SubArea,
        on_delete=models.PROTECT,
        related_name="standards",
    )
    code = models.CharField(max_length=20)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["sub_area__code", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["sub_area", "code"],
                name="unique_standard_code_per_sub_area",
            )
        ]

    def __str__(self):
        return f"{self.code} - {self.title}"


class Criterion(TimeStampedModel):
    standard = models.ForeignKey(
        Standard,
        on_delete=models.PROTECT,
        related_name="criteria",
    )
    code = models.CharField(max_length=30)
    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    is_required = models.BooleanField(default=True)
    is_sample = models.BooleanField(default=False)

    class Meta:
        ordering = ["standard__code", "code"]
        constraints = [
            models.UniqueConstraint(
                fields=["standard", "code"],
                name="unique_criterion_code_per_standard",
            )
        ]

    def __str__(self):
        return f"{self.code} - {self.title}"


class AccreditationRecord(TimeStampedModel):
    academic_program = models.ForeignKey(
        AcademicProgram,
        on_delete=models.PROTECT,
        related_name="accreditation_records",
    )
    instrument_version = models.ForeignKey(
        SurveyInstrumentVersion,
        on_delete=models.PROTECT,
        related_name="accreditation_records",
    )
    cycle = models.CharField(max_length=100, default="Initial demo cycle")
    notes = models.TextField(blank=True)

    class Meta:
        ordering = ["academic_program__code", "instrument_version"]
        constraints = [
            models.UniqueConstraint(
                fields=["academic_program", "cycle"],
                name="unique_accreditation_record_program_cycle",
            )
        ]

    def __str__(self):
        return f"{self.academic_program.code} - {self.instrument_version}"


class CriterionSubmission(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        FOR_REVIEW = "for_review", "For Review"
        RETURNED = "returned", "Returned"
        APPROVED = "approved", "Approved"

    record = models.ForeignKey(
        AccreditationRecord,
        on_delete=models.PROTECT,
        related_name="criterion_submissions",
    )
    criterion = models.ForeignKey(
        Criterion,
        on_delete=models.PROTECT,
        related_name="submissions",
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    draft_narrative = models.TextField(blank=True)
    draft_evidence = models.ManyToManyField(
        "EvidenceVersion",
        related_name="draft_submissions",
        blank=True,
    )
    current_attempt = models.ForeignKey(
        "SubmissionAttempt",
        on_delete=models.SET_NULL,
        related_name="+",
        null=True,
        blank=True,
    )
    updated_by = models.ForeignKey(
        get_user_model(),
        on_delete=models.SET_NULL,
        related_name="updated_criterion_submissions",
        null=True,
        blank=True,
    )

    class Meta:
        ordering = ["record__academic_program__code", "criterion__code"]
        constraints = [
            models.UniqueConstraint(
                fields=["record", "criterion"],
                name="unique_submission_per_record_criterion",
            )
        ]

    def __str__(self):
        return f"{self.record} - {self.criterion.code} ({self.get_status_display()})"


def evidence_upload_path(instance, filename):
    suffix = Path(filename).suffix[:20]
    return f"evidence/{instance.evidence_item.submission_id}/{uuid.uuid4().hex}{suffix}"


class EvidenceItem(TimeStampedModel):
    submission = models.ForeignKey(
        CriterionSubmission,
        on_delete=models.CASCADE,
        related_name="evidence_items",
    )
    label = models.CharField(max_length=255)

    class Meta:
        ordering = ["label", "id"]
        constraints = [
            models.UniqueConstraint(
                fields=["submission", "label"],
                name="unique_evidence_label_per_submission",
            )
        ]

    def __str__(self):
        return self.label


class EvidenceVersion(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        FOR_REVIEW = "for_review", "For Review"
        RETURNED = "returned", "Returned"
        APPROVED = "approved", "Approved"

    evidence_item = models.ForeignKey(
        EvidenceItem,
        on_delete=models.CASCADE,
        related_name="versions",
    )
    version_number = models.PositiveIntegerField()
    file = models.FileField(upload_to=evidence_upload_path)
    original_filename = models.CharField(max_length=255)
    readable_excerpt = models.TextField(blank=True)
    page = models.PositiveIntegerField(null=True, blank=True)
    is_readable = models.BooleanField(default=False)
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )
    uploaded_by = models.ForeignKey(
        get_user_model(),
        on_delete=models.SET_NULL,
        related_name="uploaded_evidence_versions",
        null=True,
    )

    class Meta:
        ordering = ["evidence_item_id", "version_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["evidence_item", "version_number"],
                name="unique_evidence_item_version",
            )
        ]

    def __str__(self):
        return f"{self.original_filename} (v{self.version_number})"


class SubmissionAttempt(TimeStampedModel):
    class Status(models.TextChoices):
        FOR_REVIEW = "for_review", "For Review"
        RETURNED = "returned", "Returned"
        APPROVED = "approved", "Approved"

    class AIStatus(models.TextChoices):
        NOT_RUN = "not_run", "Not run"
        RUNNING = "running", "Running"
        COMPLETE = "complete", "Complete"
        FAILED = "failed", "Failed"

    submission = models.ForeignKey(
        CriterionSubmission,
        on_delete=models.CASCADE,
        related_name="attempts",
    )
    attempt_number = models.PositiveIntegerField()
    previous_attempt = models.ForeignKey(
        "self",
        on_delete=models.PROTECT,
        related_name="resubmissions",
        null=True,
        blank=True,
    )
    narrative = models.TextField()
    status = models.CharField(max_length=20, choices=Status.choices)
    ai_status = models.CharField(
        max_length=20,
        choices=AIStatus.choices,
        default=AIStatus.NOT_RUN,
    )
    ai_error = models.TextField(blank=True)
    current_ai_run = models.ForeignKey(
        "AIReviewRun",
        on_delete=models.SET_NULL,
        related_name="+",
        null=True,
        blank=True,
    )
    submitted_by = models.ForeignKey(
        get_user_model(),
        on_delete=models.SET_NULL,
        related_name="submitted_accreditation_attempts",
        null=True,
    )
    submitted_at = models.DateTimeField(auto_now_add=True)
    reviewed_by = models.ForeignKey(
        get_user_model(),
        on_delete=models.SET_NULL,
        related_name="reviewed_accreditation_attempts",
        null=True,
        blank=True,
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    return_feedback = models.TextField(blank=True)
    evidence_versions = models.ManyToManyField(
        EvidenceVersion,
        through="AttemptEvidence",
        related_name="submission_attempts",
        blank=True,
    )

    class Meta:
        ordering = ["submission_id", "attempt_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["submission", "attempt_number"],
                name="unique_submission_attempt_number",
            )
        ]

    def __str__(self):
        return f"{self.submission} · attempt {self.attempt_number}"


class AIReviewRun(TimeStampedModel):
    class Status(models.TextChoices):
        RUNNING = "running", "Running"
        COMPLETE = "complete", "Complete"
        FAILED = "failed", "Failed"

    attempt = models.ForeignKey(
        SubmissionAttempt,
        on_delete=models.CASCADE,
        related_name="ai_runs",
    )
    run_number = models.PositiveIntegerField()
    status = models.CharField(max_length=20, choices=Status.choices)
    simulated = models.BooleanField(default=True)
    error = models.TextField(blank=True)
    created_by = models.ForeignKey(
        get_user_model(),
        on_delete=models.SET_NULL,
        related_name="ai_review_runs",
        null=True,
    )
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["attempt_id", "run_number"]
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "run_number"],
                name="unique_ai_review_run_number",
            )
        ]


class AttemptEvidence(models.Model):
    attempt = models.ForeignKey(
        SubmissionAttempt,
        on_delete=models.CASCADE,
        related_name="evidence_links",
    )
    evidence_version = models.ForeignKey(
        EvidenceVersion,
        on_delete=models.PROTECT,
        related_name="attempt_links",
    )
    status_at_submission = models.CharField(max_length=20)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["attempt", "evidence_version"],
                name="unique_attempt_evidence_version",
            )
        ]


class ClaimFinding(TimeStampedModel):
    class Rating(models.TextChoices):
        SUPPORTED = "supported", "Supported"
        PARTIALLY_SUPPORTED = "partially_supported", "Partially Supported"
        INSUFFICIENT_EVIDENCE = "insufficient_evidence", "Insufficient Evidence"

    attempt = models.ForeignKey(
        SubmissionAttempt,
        on_delete=models.CASCADE,
        related_name="findings",
    )
    ai_run = models.ForeignKey(
        AIReviewRun,
        on_delete=models.CASCADE,
        related_name="findings",
    )
    claim_index = models.PositiveIntegerField()
    claim_text = models.TextField()
    rating = models.CharField(max_length=30, choices=Rating.choices)
    explanation = models.TextField()
    is_material = models.BooleanField(default=True)
    simulated = models.BooleanField(default=True)

    class Meta:
        ordering = ["claim_index"]
        constraints = [
            models.UniqueConstraint(
                fields=["ai_run", "claim_index"],
                name="unique_claim_finding_per_ai_run",
            )
        ]

    def __str__(self):
        return f"Attempt {self.attempt_id} claim {self.claim_index}"


class EvidenceCitation(models.Model):
    finding = models.ForeignKey(
        ClaimFinding,
        on_delete=models.CASCADE,
        related_name="citations",
    )
    evidence_version = models.ForeignKey(
        EvidenceVersion,
        on_delete=models.PROTECT,
        related_name="citations",
    )
    excerpt = models.TextField(blank=True)
    page = models.PositiveIntegerField(null=True, blank=True)

    class Meta:
        ordering = ["id"]
        constraints = [
            models.UniqueConstraint(
                fields=["finding", "evidence_version"],
                name="unique_finding_evidence_citation",
            )
        ]


class ClaimJudgment(TimeStampedModel):
    finding = models.OneToOneField(
        ClaimFinding,
        on_delete=models.CASCADE,
        related_name="judgment",
    )
    rating = models.CharField(max_length=30, choices=ClaimFinding.Rating.choices)
    accepted_ai_rating = models.BooleanField(default=False)
    reason = models.CharField(max_length=500, blank=True)
    reviewer = models.ForeignKey(
        get_user_model(),
        on_delete=models.PROTECT,
        related_name="claim_judgments",
    )
    reviewed_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Finding {self.finding_id}: {self.get_rating_display()}"


class UserRole(TimeStampedModel):
    class Role(models.TextChoices):
        ADMIN = "admin", "Admin"
        SQMO = "sqmo", "SQMO"
        COLLEGE = "college", "College"

    user = models.OneToOneField(
        get_user_model(),
        on_delete=models.CASCADE,
        related_name="accreditation_role",
    )
    role = models.CharField(max_length=20, choices=Role.choices)

    class Meta:
        ordering = ["role", "user__username"]

    def __str__(self):
        return f"{self.user.get_username()} - {self.get_role_display()}"

    @property
    def is_admin(self):
        return self.role == self.Role.ADMIN

    @property
    def is_sqmo_reviewer(self):
        return self.role == self.Role.SQMO

    @property
    def can_approve_submissions(self):
        return self.role == self.Role.SQMO


class CollegeAssignment(TimeStampedModel):
    user = models.ForeignKey(
        get_user_model(),
        on_delete=models.CASCADE,
        related_name="college_assignments",
    )
    college = models.ForeignKey(
        College,
        on_delete=models.CASCADE,
        related_name="user_assignments",
    )

    class Meta:
        ordering = ["college__name", "user__username"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "college"],
                name="unique_college_assignment",
            )
        ]

    def __str__(self):
        return f"{self.user.get_username()} - {self.college.name}"
