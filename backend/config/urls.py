from django.contrib import admin
from django.urls import include
from django.http import JsonResponse
from django.urls import path
from django.views.decorators.http import require_GET
from accreditation.api import (
    accreditation_record_detail,
    accreditation_records,
    current_user,
)
from accreditation.auth_api import (
    auth_config,
    csrf_token,
    google_login_start,
    sign_out,
)
from accreditation.workflow_api import (
    create_submission,
    decide_submission,
    download_evidence,
    judge_finding,
    readiness_matrix,
    remove_draft_evidence,
    retry_ai_review,
    review_queue,
    submission_comparison,
    submission_detail,
    submit_draft,
    update_submission_draft,
    upload_evidence,
)
from accreditation.user_management_api import manage_users, update_user_access


@require_GET
def health(request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path(
        "accounts/google/login/",
        google_login_start,
        name="google_login_start",
    ),
    path("accounts/", include("allauth.urls")),
    path("api/health/", health, name="health"),
    path("api/auth/config/", auth_config, name="auth-config"),
    path("api/auth/csrf/", csrf_token, name="auth-csrf"),
    path("api/auth/logout/", sign_out, name="auth-logout"),
    path("api/me/", current_user, name="current-user"),
    path("api/admin/users/", manage_users, name="user-management"),
    path(
        "api/admin/users/<int:user_id>/",
        update_user_access,
        name="user-access-update",
    ),
    path(
        "api/accreditation-records/",
        accreditation_records,
        name="accreditation-records",
    ),
    path(
        "api/accreditation-records/<int:record_id>/",
        accreditation_record_detail,
        name="accreditation-record-detail",
    ),
    path("api/readiness/", readiness_matrix, name="readiness-matrix"),
    path("api/submissions/", create_submission, name="create-submission"),
    path(
        "api/submissions/<int:submission_id>/",
        submission_detail,
        name="submission-detail",
    ),
    path(
        "api/submissions/<int:submission_id>/draft/",
        update_submission_draft,
        name="submission-draft",
    ),
    path(
        "api/submissions/<int:submission_id>/evidence/",
        upload_evidence,
        name="submission-evidence",
    ),
    path(
        "api/submissions/<int:submission_id>/evidence/<int:version_id>/",
        remove_draft_evidence,
        name="submission-evidence-remove",
    ),
    path(
        "api/submissions/<int:submission_id>/submit/",
        submit_draft,
        name="submission-submit",
    ),
    path("api/review-queue/", review_queue, name="review-queue"),
    path(
        "api/submissions/<int:submission_id>/ai/retry/",
        retry_ai_review,
        name="ai-review-retry",
    ),
    path(
        "api/submissions/<int:submission_id>/findings/<int:finding_id>/judgment/",
        judge_finding,
        name="claim-judgment",
    ),
    path(
        "api/submissions/<int:submission_id>/decision/",
        decide_submission,
        name="submission-decision",
    ),
    path(
        "api/submissions/<int:submission_id>/comparison/",
        submission_comparison,
        name="submission-comparison",
    ),
    path(
        "api/evidence/<int:version_id>/download/",
        download_evidence,
        name="evidence-download",
    ),
]
