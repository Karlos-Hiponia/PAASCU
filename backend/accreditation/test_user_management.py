import json

from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from .models import (
    AcademicProgram,
    AccreditationRecord,
    College,
    CollegeAssignment,
    SurveyInstrument,
    SurveyInstrumentVersion,
    UserRole,
)


class UserManagementApiTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.ccs = College.objects.create(code="CCS", name="College of Computer Studies")
        self.nursing = College.objects.create(code="NUR", name="College of Nursing")
        self.it_program = AcademicProgram.objects.create(
            college=self.ccs,
            code="IT",
            name="Information Technology",
        )
        self.nursing_program = AcademicProgram.objects.create(
            college=self.nursing,
            code="NUR",
            name="Nursing",
        )
        instrument = SurveyInstrument.objects.create(
            code="USER-MGMT-TEST",
            name="Synthetic user management test instrument",
        )
        version = SurveyInstrumentVersion.objects.create(
            instrument=instrument,
            version_number="1",
            title="Synthetic Version",
        )
        self.ccs_record = AccreditationRecord.objects.create(
            academic_program=self.it_program,
            instrument_version=version,
        )
        self.nursing_record = AccreditationRecord.objects.create(
            academic_program=self.nursing_program,
            instrument_version=version,
        )
        self.admin = user_model.objects.create_user(
            username="access-admin",
            email="access-admin@example.invalid",
            password="test-password",
        )
        UserRole.objects.create(user=self.admin, role=UserRole.Role.ADMIN)
        self.pending_user = user_model.objects.create_user(
            username="pending-college",
            email="pending@example.invalid",
            first_name="Pending",
            last_name="College",
            password="test-password",
        )
        self.college_user = user_model.objects.create_user(
            username="college-user",
            email="college@example.invalid",
            password="test-password",
        )
        UserRole.objects.create(user=self.college_user, role=UserRole.Role.COLLEGE)
        self.sqmo_user = user_model.objects.create_user(
            username="reviewer",
            email="reviewer@example.invalid",
            password="test-password",
        )
        UserRole.objects.create(user=self.sqmo_user, role=UserRole.Role.SQMO)

    def patch_access(self, client, user_id, role, college_ids):
        return client.patch(
            f"/api/admin/users/{user_id}/",
            data=json.dumps({"role": role, "college_ids": college_ids}),
            content_type="application/json",
        )

    def test_admin_assigns_and_revokes_college_access_with_record_scope(self):
        admin_client = Client()
        admin_client.force_login(self.admin)
        listing = admin_client.get("/api/admin/users/?pending=true&q=pending")
        self.assertEqual(listing.status_code, 200)
        result = listing.json()
        self.assertEqual(result["count"], 1)
        self.assertEqual(result["results"][0]["id"], self.pending_user.id)
        self.assertEqual(result["results"][0]["access_status"], "pending")
        self.assertEqual(result["results"][0]["name"], "Pending College")

        assigned = self.patch_access(
            admin_client,
            self.pending_user.id,
            UserRole.Role.COLLEGE,
            [self.ccs.id],
        )
        self.assertEqual(assigned.status_code, 200, assigned.content)
        self.assertEqual(assigned.json()["role"], UserRole.Role.COLLEGE)
        self.assertEqual(assigned.json()["access_status"], "active")
        self.assertEqual(assigned.json()["colleges"][0]["code"], "CCS")
        self.assertFalse(assigned.json()["access_pending"])

        college_client = Client()
        college_client.force_login(self.pending_user)
        me = college_client.get("/api/me/")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["role"], "college")
        self.assertFalse(me.json()["access_pending"])
        visible = college_client.get("/api/accreditation-records/")
        self.assertEqual(visible.status_code, 200)
        self.assertEqual(
            {item["id"] for item in visible.json()["results"]},
            {self.ccs_record.id},
        )
        self.assertEqual(
            college_client.get(
                f"/api/accreditation-records/{self.nursing_record.id}/"
            ).status_code,
            404,
        )

        removed = self.patch_access(
            admin_client,
            self.pending_user.id,
            UserRole.Role.COLLEGE,
            [],
        )
        self.assertEqual(removed.status_code, 200, removed.content)
        self.assertEqual(removed.json()["access_status"], "pending")
        self.assertEqual(
            removed.json()["pending_reason"],
            "Assign at least one college to enable College access.",
        )

        pending_me = college_client.get("/api/me/")
        self.assertEqual(pending_me.status_code, 200)
        self.assertTrue(pending_me.json()["access_pending"])
        no_records = college_client.get("/api/accreditation-records/")
        self.assertEqual(no_records.status_code, 200)
        self.assertEqual(no_records.json()["results"], [])

        revoked = self.patch_access(
            admin_client,
            self.pending_user.id,
            None,
            [],
        )
        self.assertEqual(revoked.status_code, 200)
        self.assertIsNone(revoked.json()["role"])
        self.assertTrue(revoked.json()["access_pending"])

    def test_college_and_sqmo_cannot_use_management_endpoints(self):
        for user in (self.college_user, self.sqmo_user):
            client = Client()
            client.force_login(user)
            with self.subTest(role=user.accreditation_role.role):
                listing = client.get("/api/admin/users/")
                self.assertEqual(listing.status_code, 403)
                update = self.patch_access(
                    client,
                    self.pending_user.id,
                    UserRole.Role.COLLEGE,
                    [self.ccs.id],
                )
                self.assertEqual(update.status_code, 403)
        self.assertFalse(
            UserRole.objects.filter(user=self.pending_user).exists()
        )
        self.assertFalse(
            CollegeAssignment.objects.filter(user=self.pending_user).exists()
        )

    def test_management_requires_auth_and_csrf(self):
        self.assertEqual(Client().get("/api/admin/users/").status_code, 401)
        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.force_login(self.admin)
        response = self.patch_access(
            csrf_client,
            self.pending_user.id,
            UserRole.Role.COLLEGE,
            [self.ccs.id],
        )
        self.assertEqual(response.status_code, 403)
        self.assertFalse(
            UserRole.objects.filter(user=self.pending_user).exists()
        )

    def test_admin_cannot_change_own_role_or_django_staff_flags(self):
        self.admin.is_staff = True
        self.admin.is_superuser = True
        self.admin.save(update_fields=["is_staff", "is_superuser"])
        client = Client()
        client.force_login(self.admin)
        response = self.patch_access(
            client,
            self.admin.id,
            UserRole.Role.SQMO,
            [],
        )
        self.assertEqual(response.status_code, 403)
        self.admin.refresh_from_db()
        self.assertTrue(self.admin.is_staff)
        self.assertTrue(self.admin.is_superuser)
        self.assertEqual(self.admin.accreditation_role.role, UserRole.Role.ADMIN)
        self.assertFalse(self.admin.accreditation_role.can_approve_submissions)

    def test_django_superuser_without_paascu_admin_role_is_not_authorized(self):
        user = get_user_model().objects.create_superuser(
            username="django-only-superuser",
            email="django-only@example.invalid",
            password="test-password",
        )
        client = Client()
        client.force_login(user)
        self.assertEqual(client.get("/api/admin/users/").status_code, 403)
