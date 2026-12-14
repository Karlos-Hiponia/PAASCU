from django.core.management.base import BaseCommand
from django.db import transaction

from accreditation.models import (
    AcademicProgram,
    AccreditationRecord,
    Area,
    College,
    Criterion,
    Standard,
    SubArea,
    SurveyInstrument,
    SurveyInstrumentVersion,
)


class Command(BaseCommand):
    help = "Seeds repeatable Computer Studies demo accreditation data."

    @transaction.atomic
    def handle(self, *args, **options):
        college, _ = College.objects.get_or_create(
            code="CCS",
            defaults={"name": "College of Computer Studies"},
        )

        instrument, _ = SurveyInstrument.objects.get_or_create(
            code="PAASCU-DEMO",
            defaults={
                "name": "PAASCU Accreditation Demo Instrument",
                "description": "Clearly labeled sample instrument for local development.",
            },
        )
        instrument_version, _ = SurveyInstrumentVersion.objects.get_or_create(
            instrument=instrument,
            version_number="DEMO-1.0",
            defaults={
                "title": "Computer Studies Demo Instrument - Version 1",
                "is_published": True,
            },
        )

        area, _ = Area.objects.get_or_create(
            instrument_version=instrument_version,
            code="SAMPLE-A",
            defaults={
                "title": "Sample Area A",
                "description": "Clearly labeled demo area; not an official PAASCU criterion.",
            },
        )
        sub_area, _ = SubArea.objects.get_or_create(
            area=area,
            code="SAMPLE-A1",
            defaults={
                "title": "Sample Sub-Area A1",
                "description": "Clearly labeled demo sub-area.",
            },
        )
        standard, _ = Standard.objects.get_or_create(
            sub_area=sub_area,
            code="SAMPLE-S1",
            defaults={
                "title": "Sample Standard 1",
                "description": "Sample development data only.",
            },
        )
        Criterion.objects.get_or_create(
            standard=standard,
            code="SAMPLE-C1",
            defaults={
                "title": "Sample Criterion: Evidence Alignment",
                "description": (
                    "A clearly labeled sample criterion for testing the data model "
                    "and future AI/document workflows."
                ),
                "is_sample": True,
            },
        )

        programs = [
            ("IT", "Information Technology"),
            ("IS", "Information Systems"),
            ("CS", "Computer Science"),
            ("EMC", "Entertainment and Multimedia Computing"),
        ]
        for code, name in programs:
            program, _ = AcademicProgram.objects.get_or_create(
                college=college,
                code=code,
                defaults={"name": name},
            )
            AccreditationRecord.objects.get_or_create(
                academic_program=program,
                cycle="Initial demo cycle",
                defaults={
                    "instrument_version": instrument_version,
                    "notes": "Repeatable demo accreditation record.",
                },
            )

        self.stdout.write(
            self.style.SUCCESS(
                "Computer Studies demo data seeded: CCS, 4 programs, "
                "1 instrument version, 1 sample hierarchy, 1 sample criterion."
            )
        )
