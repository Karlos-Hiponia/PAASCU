from urllib.parse import parse_qs, urlparse

from django.contrib.auth import get_user_model
from django.conf import settings
from django.test import Client, RequestFactory, TestCase, override_settings
from django.urls import resolve

from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.models import SocialAccount, SocialApp, SocialLogin
from allauth.socialaccount.providers.google.provider import GoogleProvider

from .adapters import InstitutionalGoogleAdapter
from .models import (
    AcademicProgram,
    AccreditationRecord,
    College,
    CollegeAssignment,
    SurveyInstrument,
    SurveyInstrumentVersion,
    UserRole,
)


class AccreditationAccessTests(TestCase):
    def setUp(self):
        self.college_a = College.objects.create(code="CCS-A", name="Computer Studies A")
        self.college_b = College.objects.create(code="CCS-B", name="Computer Studies B")
        self.program_a = AcademicProgram.objects.create(
            college=self.college_a,
            code="IT",
            name="Information Technology",
        )
        self.program_b = AcademicProgram.objects.create(
            college=self.college_b,
            code="IS",
            name="Information Systems",
        )
        instrument = SurveyInstrument.objects.create(
            code="TEST-INSTRUMENT",
            name="Synthetic Test Instrument",
        )
        version = SurveyInstrumentVersion.objects.create(
            instrument=instrument,
            version_number="TEST-1",
            title="Synthetic Test Version",
            is_published=True,
        )
        self.record_a = AccreditationRecord.objects.create(
            academic_program=self.program_a,
            instrument_version=version,
            notes="College A synthetic record",
        )
        self.record_b = AccreditationRecord.objects.create(
            academic_program=self.program_b,
            instrument_version=version,
            notes="College B synthetic record",
        )

        user_model = get_user_model()
        self.college_user = user_model.objects.create_user(
            username="college-a",
            password="test-password",
        )
        UserRole.objects.create(user=self.college_user, role=UserRole.Role.COLLEGE)
        CollegeAssignment.objects.create(
            user=self.college_user,
            college=self.college_a,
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

    def test_unauthenticated_users_cannot_read_protected_records(self):
        for url in (
            "/api/me/",
            "/api/accreditation-records/",
            f"/api/accreditation-records/{self.record_a.id}/",
        ):
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, 401)

    def test_college_user_is_limited_to_assigned_college_records(self):
        self.client.force_login(self.college_user)

        list_response = self.client.get("/api/accreditation-records/")
        self.assertEqual(list_response.status_code, 200)
        ids = {item["id"] for item in list_response.json()["results"]}
        self.assertEqual(ids, {self.record_a.id})
        self.assertEqual(
            self.client.get(
                f"/api/accreditation-records/{self.record_a.id}/"
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.get(
                f"/api/accreditation-records/{self.record_b.id}/"
            ).status_code,
            404,
        )

    def test_sqmo_can_read_records_across_colleges(self):
        self.client.force_login(self.sqmo_user)
        response = self.client.get("/api/accreditation-records/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            {item["id"] for item in response.json()["results"]},
            {self.record_a.id, self.record_b.id},
        )
        me = self.client.get("/api/me/").json()
        self.assertEqual(me["role"], "sqmo")
        self.assertTrue(me["can_approve_submissions"])

    def test_admin_role_alone_does_not_grant_sqmo_approval_authority(self):
        self.client.force_login(self.admin_user)
        me = self.client.get("/api/me/").json()
        self.assertEqual(me["role"], "admin")
        self.assertFalse(me["can_approve_submissions"])
        self.assertEqual(
            self.client.get("/api/accreditation-records/").status_code,
            200,
        )


class InstitutionalGoogleAuthTests(TestCase):
    def setUp(self):
        user_model = get_user_model()
        self.user = user_model.objects.create_user(
            username="unassigned-school-user",
            email="staff@school.edu",
            password="test-password",
        )

    def make_sociallogin(self, email="staff@school.edu", email_verified=True):
        user = get_user_model()(username=email, email=email)
        account = SocialAccount(
            provider="google",
            uid=email,
            extra_data={
                "email": email,
                "email_verified": email_verified,
            },
        )
        return SocialLogin(user=user, account=account)

    @override_settings(GOOGLE_ALLOWED_DOMAIN="school.edu")
    def test_google_claim_and_allauth_email_verification_requirements(self):
        provider = GoogleProvider(
            RequestFactory().get("/accounts/google/login/callback/"),
            app=SocialApp(provider="google", name="Synthetic test provider"),
        )
        school_email = provider.extract_email_addresses(
            {
                "email": "staff@school.edu",
                "email_verified": True,
            }
        )
        external_email = provider.extract_email_addresses(
            {
                "email": "staff@outside.edu",
                "email_verified": False,
            }
        )
        self.assertTrue(school_email[0].verified)
        self.assertFalse(external_email[0].verified)
        self.assertEqual(settings.ACCOUNT_EMAIL_VERIFICATION, "mandatory")
        self.assertEqual(settings.SOCIALACCOUNT_EMAIL_VERIFICATION, "mandatory")

    @override_settings(
        GOOGLE_ALLOWED_DOMAIN="school.edu",
        GOOGLE_CLIENT_ID="test-client-id",
        GOOGLE_CLIENT_SECRET="test-client-secret",
    )
    def test_permitted_verified_google_account_is_accepted_without_role(self):
        sociallogin = self.make_sociallogin()
        adapter = InstitutionalGoogleAdapter()
        adapter.pre_social_login(
            RequestFactory().get("/accounts/google/login/callback/"),
            sociallogin,
        )
        self.assertFalse(sociallogin.user.pk)
        self.assertFalse(
            UserRole.objects.filter(user__email="staff@school.edu").exists()
        )

    @override_settings(
        GOOGLE_ALLOWED_DOMAIN="school.edu",
        GOOGLE_CLIENT_ID="test-client-id",
        GOOGLE_CLIENT_SECRET="test-client-secret",
    )
    def test_unverified_google_account_is_rejected(self):
        with self.assertRaises(ImmediateHttpResponse) as raised:
            InstitutionalGoogleAdapter().pre_social_login(
                RequestFactory().get("/accounts/google/login/callback/"),
                self.make_sociallogin(email_verified=False),
            )
        self.assertEqual(raised.exception.response.status_code, 302)
        self.assertIn("auth_error=unverified", raised.exception.response.url)

    @override_settings(
        GOOGLE_ALLOWED_DOMAIN="school.edu",
        GOOGLE_CLIENT_ID="test-client-id",
        GOOGLE_CLIENT_SECRET="test-client-secret",
    )
    def test_account_outside_configured_domain_is_rejected(self):
        with self.assertRaises(ImmediateHttpResponse) as raised:
            InstitutionalGoogleAdapter().pre_social_login(
                RequestFactory().get("/accounts/google/login/callback/"),
                self.make_sociallogin(email="staff@outside.edu"),
            )
        self.assertEqual(raised.exception.response.status_code, 302)
        self.assertIn("auth_error=domain", raised.exception.response.url)

    @override_settings(
        GOOGLE_ALLOWED_DOMAIN="",
        GOOGLE_CLIENT_ID="test-client-id",
        GOOGLE_CLIENT_SECRET="test-client-secret",
    )
    def test_missing_allowed_domain_disables_sign_in(self):
        response = self.client.get("/api/auth/config/")
        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["google_sign_in_enabled"])

        start_response = self.client.get("/accounts/google/login/")
        self.assertEqual(start_response.status_code, 302)
        self.assertEqual(start_response.url, "/?auth_error=config")

        with self.assertRaises(ImmediateHttpResponse) as raised:
            InstitutionalGoogleAdapter().pre_social_login(
                RequestFactory().get("/accounts/google/login/callback/"),
                self.make_sociallogin(),
            )
        self.assertEqual(raised.exception.response.status_code, 503)

    @override_settings(
        GOOGLE_ALLOWED_DOMAIN="school.edu",
        GOOGLE_CLIENT_ID="test-client-id",
        GOOGLE_CLIENT_SECRET="test-client-secret",
        SOCIALACCOUNT_PROVIDERS={
            "google": {
                "SCOPE": ["openid", "email", "profile"],
                "AUTH_PARAMS": {"prompt": "select_account"},
                "APP": {
                    "client_id": "test-client-id",
                    "secret": "test-client-secret",
                    "key": "",
                },
            }
        },
    )
    def test_google_login_uses_browser_callback_and_oauth_state(self):
        response = self.client.get(
            "/accounts/google/login/",
            HTTP_HOST="127.0.0.1:5173",
        )
        self.assertEqual(response.status_code, 302)
        parsed_url = urlparse(response.url)
        params = parse_qs(parsed_url.query)
        self.assertEqual(parsed_url.netloc, "accounts.google.com")
        self.assertEqual(
            params["redirect_uri"][0],
            "http://127.0.0.1:5173/accounts/google/login/callback/",
        )
        self.assertTrue(params["state"][0])

        callback = self.client.get(
            "/accounts/google/login/callback/?code=synthetic-code&state=invalid",
            HTTP_HOST="127.0.0.1:5173",
        )
        self.assertNotEqual(callback.status_code, 500)
        self.assertNotIn("_auth_user_id", self.client.session)

    def test_unassigned_signed_in_user_gets_access_pending_state(self):
        self.client.force_login(self.user)
        response = self.client.get("/api/me/")
        self.assertEqual(response.status_code, 200)
        self.assertIsNone(response.json()["role"])
        self.assertTrue(response.json()["access_pending"])
        records = self.client.get("/api/accreditation-records/")
        self.assertEqual(records.status_code, 200)
        self.assertEqual(records.json()["count"], 0)

    def test_sign_out_requires_csrf_and_clears_session(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        csrf_response = client.get("/api/auth/csrf/")
        csrf_token_value = csrf_response.json()["csrfToken"]

        self.assertEqual(client.post("/api/auth/logout/").status_code, 403)
        signed_out = client.post(
            "/api/auth/logout/",
            HTTP_X_CSRFTOKEN=csrf_token_value,
        )
        self.assertEqual(signed_out.status_code, 200)
        self.assertTrue(signed_out.json()["signed_out"])
        self.assertEqual(client.get("/api/me/").status_code, 401)

    def test_google_callback_route_is_registered(self):
        match = resolve("/accounts/google/login/callback/")
        self.assertEqual(match.url_name, "google_callback")
