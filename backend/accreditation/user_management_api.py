import json
from functools import wraps

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_http_methods

from .api import require_authenticated
from .models import College, CollegeAssignment, UserRole


def require_paascu_admin(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        role = getattr(request.user, "accreditation_role", None)
        if not role or role.role != UserRole.Role.ADMIN:
            return JsonResponse(
                {"detail": "PAASCU Admin access is required."},
                status=403,
            )
        return view(request, *args, **kwargs)

    return wrapped


def user_access_payload(user):
    role = getattr(user, "accreditation_role", None)
    college_assignments = list(
        user.college_assignments.select_related("college").order_by("college__name")
    )
    colleges = [
        {
            "id": assignment.college_id,
            "code": assignment.college.code,
            "name": assignment.college.name,
        }
        for assignment in college_assignments
    ]
    role_name = role.role if role else None
    pending = role_name is None or (
        role_name == UserRole.Role.COLLEGE and not college_assignments
    )
    return {
        "id": user.pk,
        "username": user.get_username(),
        "email": user.email or "",
        "name": user.get_full_name().strip(),
        "role": role_name,
        "colleges": colleges,
        "access_status": "pending" if pending else "active",
        "access_pending": pending,
        "pending_reason": (
            "Assign a role to grant access."
            if role_name is None
            else (
                "Assign at least one college to enable College access."
                if role_name == UserRole.Role.COLLEGE and not college_assignments
                else ""
            )
        ),
    }


@require_GET
@require_authenticated
@require_paascu_admin
def manage_users(request):
    User = get_user_model()
    users = User.objects.prefetch_related(
        "college_assignments__college",
    ).select_related("accreditation_role")

    query = request.GET.get("q", "").strip()
    if len(query) > 200:
        return JsonResponse({"detail": "Search text must be 200 characters or fewer."}, status=400)
    if query:
        users = users.filter(
            Q(first_name__icontains=query)
            | Q(last_name__icontains=query)
            | Q(email__icontains=query)
            | Q(username__icontains=query)
        )

    pending = request.GET.get("pending", "all")
    if pending not in {"all", "true", "false"}:
        return JsonResponse(
            {"detail": "pending must be all, true, or false."},
            status=400,
        )
    pending_query = Q(accreditation_role__isnull=True) | Q(
        accreditation_role__role=UserRole.Role.COLLEGE,
        college_assignments__isnull=True,
    )
    if pending == "true":
        users = users.filter(pending_query)
    elif pending == "false":
        users = users.exclude(pending_query)

    users = users.distinct().order_by("email", "username")
    return JsonResponse(
        {
            "count": users.count(),
            "results": [user_access_payload(user) for user in users],
            "colleges": [
                {"id": college.id, "code": college.code, "name": college.name}
                for college in College.objects.order_by("name")
            ],
            "roles": [
                {"value": value, "label": label}
                for value, label in UserRole.Role.choices
            ],
        }
    )


@require_http_methods(["PATCH"])
@csrf_protect
@require_authenticated
@require_paascu_admin
def update_user_access(request, user_id):
    User = get_user_model()
    target = (
        User.objects.select_related("accreditation_role")
        .filter(pk=user_id)
        .first()
    )
    if target is None:
        return JsonResponse({"detail": "User not found."}, status=404)
    try:
        body = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"detail": "Request body must be valid JSON."}, status=400)
    if not isinstance(body, dict):
        return JsonResponse({"detail": "Request body must be a JSON object."}, status=400)
    if "role" not in body or "college_ids" not in body:
        return JsonResponse(
            {"detail": "Both role and college_ids are required."},
            status=400,
        )

    role = body["role"]
    allowed_roles = {value for value, _label in UserRole.Role.choices}
    if role is not None and (not isinstance(role, str) or role not in allowed_roles):
        return JsonResponse({"detail": "Choose a valid PAASCU role or null."}, status=400)
    college_ids = body["college_ids"]
    if not isinstance(college_ids, list) or any(
        type(college_id) is not int for college_id in college_ids
    ):
        return JsonResponse({"detail": "college_ids must be a list of integer IDs."}, status=400)
    if len(college_ids) != len(set(college_ids)):
        return JsonResponse({"detail": "Duplicate college IDs are not allowed."}, status=400)
    if role != UserRole.Role.COLLEGE and college_ids:
        return JsonResponse(
            {"detail": "College assignments can only be set for College users."},
            status=400,
        )
    if target.pk == request.user.pk:
        current_role = getattr(target, "accreditation_role", None)
        current_role_name = current_role.role if current_role else None
        if role != current_role_name:
            return JsonResponse(
                {"detail": "You cannot change your own PAASCU role here."},
                status=403,
            )

    available_colleges = list(
        College.objects.filter(id__in=college_ids).values_list("id", flat=True)
    )
    if set(available_colleges) != set(college_ids):
        return JsonResponse({"detail": "One or more selected colleges do not exist."}, status=400)

    with transaction.atomic():
        if role is None:
            UserRole.objects.filter(user=target).delete()
            college_ids = []
        else:
            assignment, created = UserRole.objects.get_or_create(
                user=target,
                defaults={"role": role},
            )
            if not created and assignment.role != role:
                assignment.role = role
                assignment.save(update_fields=["role", "updated_at"])

        current_assignments = target.college_assignments
        current_assignments.exclude(college_id__in=college_ids).delete()
        existing_ids = set(current_assignments.values_list("college_id", flat=True))
        CollegeAssignment.objects.bulk_create(
            [
                CollegeAssignment(user=target, college_id=college_id)
                for college_id in college_ids
                if college_id not in existing_ids
            ]
        )

    target.refresh_from_db()
    target = (
        User.objects.prefetch_related("college_assignments__college")
        .select_related("accreditation_role")
        .get(pk=target.pk)
    )
    return JsonResponse(user_access_payload(target))
