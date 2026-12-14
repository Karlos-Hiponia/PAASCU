from django.http import JsonResponse
from django.views.decorators.http import require_GET

from .access import (
    assigned_college_ids,
    can_approve_submissions,
    get_user_role,
    visible_accreditation_records,
)


def require_authenticated(view):
    def wrapped(request, *args, **kwargs):
        if not request.user.is_authenticated:
            return JsonResponse(
                {"detail": "Authentication required."},
                status=401,
            )
        return view(request, *args, **kwargs)

    wrapped.__name__ = getattr(view, "__name__", "wrapped")
    return wrapped


@require_GET
@require_authenticated
def current_user(request):
    assignment = get_user_role(request.user)
    role = assignment.role if assignment else None
    college_ids = assigned_college_ids(request.user)

    colleges = []
    if college_ids:
        from .models import College

        colleges = [
            {"id": college.id, "code": college.code, "name": college.name}
            for college in College.objects.filter(id__in=college_ids).order_by("name")
        ]

    return JsonResponse(
        {
            "id": request.user.id,
            "username": request.user.get_username(),
            "is_staff": request.user.is_staff,
            "role": role,
            "college_ids": college_ids,
            "colleges": colleges,
            "can_approve_submissions": can_approve_submissions(request.user),
            "access_pending": role is None
            or (role == "college" and not college_ids),
        }
    )


def accreditation_record_payload(record):
    return {
        "id": record.id,
        "college": {
            "id": record.academic_program.college_id,
            "code": record.academic_program.college.code,
            "name": record.academic_program.college.name,
        },
        "academic_program": {
            "id": record.academic_program_id,
            "code": record.academic_program.code,
            "name": record.academic_program.name,
        },
        "instrument_version": {
            "id": record.instrument_version_id,
            "instrument_code": record.instrument_version.instrument.code,
            "version_number": record.instrument_version.version_number,
            "title": record.instrument_version.title,
        },
        "notes": record.notes,
        "created_at": record.created_at.isoformat(),
        "updated_at": record.updated_at.isoformat(),
    }


@require_GET
@require_authenticated
def accreditation_records(request):
    records = visible_accreditation_records(request.user).select_related(
        "academic_program__college",
        "instrument_version__instrument",
    )
    return JsonResponse(
        {
            "count": records.count(),
            "results": [
                accreditation_record_payload(record)
                for record in records
            ],
        }
    )


@require_GET
@require_authenticated
def accreditation_record_detail(request, record_id):
    records = visible_accreditation_records(request.user).select_related(
        "academic_program__college",
        "instrument_version__instrument",
    )
    record = records.filter(id=record_id).first()
    if record is None:
        return JsonResponse(
            {"detail": "Accreditation record not found."},
            status=404,
        )
    return JsonResponse(accreditation_record_payload(record))
