from django.contrib import admin

from .models import (
    AcademicProgram,
    AccreditationRecord,
    Area,
    College,
    Criterion,
    Standard,
    SubArea,
    SurveyInstrument,
    SurveyInstrumentVersion,
    CollegeAssignment,
    UserRole,
)


admin.site.register(College)
admin.site.register(AcademicProgram)
admin.site.register(SurveyInstrument)
admin.site.register(SurveyInstrumentVersion)
admin.site.register(Area)
admin.site.register(SubArea)
admin.site.register(Standard)
admin.site.register(Criterion)
admin.site.register(AccreditationRecord)
admin.site.register(UserRole)
admin.site.register(CollegeAssignment)
