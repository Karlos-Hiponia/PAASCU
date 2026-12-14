from django.db.models import QuerySet

from .models import AccreditationRecord, UserRole


def get_user_role(user):
    if not user or not user.is_authenticated:
        return None
    return getattr(user, "accreditation_role", None)


def assigned_college_ids(user):
    if not user or not user.is_authenticated:
        return []
    return list(
        user.college_assignments.values_list("college_id", flat=True)
    )


def can_approve_submissions(user):
    assignment = get_user_role(user)
    return bool(
        assignment
        and assignment.role == UserRole.Role.SQMO
        and assignment.is_sqmo_reviewer
    )


def visible_accreditation_records(user) -> QuerySet:
    if not user or not user.is_authenticated:
        return AccreditationRecord.objects.none()

    assignment = get_user_role(user)
    if not assignment:
        return AccreditationRecord.objects.none()

    if assignment.role in (UserRole.Role.ADMIN, UserRole.Role.SQMO):
        return AccreditationRecord.objects.all()

    college_ids = assigned_college_ids(user)
    if not college_ids:
        return AccreditationRecord.objects.none()

    return AccreditationRecord.objects.filter(
        academic_program__college_id__in=college_ids
    )
