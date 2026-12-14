from django.conf import settings
from django.http import HttpResponse, HttpResponseRedirect

from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter


class InstitutionalGoogleAdapter(DefaultSocialAccountAdapter):
    def pre_social_login(self, request, sociallogin):
        if not settings.GOOGLE_ALLOWED_DOMAIN:
            raise ImmediateHttpResponse(
                HttpResponse(
                    "Google sign-in is unavailable until "
                    "GOOGLE_ALLOWED_DOMAIN is configured.",
                    status=503,
                )
            )

        if not settings.GOOGLE_CLIENT_ID or not settings.GOOGLE_CLIENT_SECRET:
            raise ImmediateHttpResponse(
                HttpResponse(
                    "Google sign-in is unavailable until OAuth credentials are configured.",
                    status=503,
                )
            )

        if sociallogin.account.provider != "google":
            self._reject("provider")

        extra_data = sociallogin.account.extra_data
        email = (sociallogin.user.email or extra_data.get("email") or "").strip()
        email_verified = extra_data.get("email_verified") is True
        allowed_domain = settings.GOOGLE_ALLOWED_DOMAIN.casefold()

        if not email_verified:
            self._reject("unverified")

        if "@" not in email:
            self._reject("domain")

        email_domain = email.rsplit("@", 1)[1].casefold()
        if email_domain != allowed_domain:
            self._reject("domain")

    @staticmethod
    def _reject(reason):
        raise ImmediateHttpResponse(
            HttpResponseRedirect(f"/?auth_error={reason}")
        )
