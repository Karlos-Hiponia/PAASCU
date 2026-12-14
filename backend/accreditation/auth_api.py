from django.conf import settings
from django.contrib.auth import logout
from django.http import HttpResponseRedirect, JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from allauth.socialaccount.providers.google.views import oauth2_login

from .api import require_authenticated


def google_auth_configured():
    return bool(
        settings.GOOGLE_CLIENT_ID
        and settings.GOOGLE_CLIENT_SECRET
        and settings.GOOGLE_ALLOWED_DOMAIN
    )


@require_GET
def auth_config(request):
    return JsonResponse(
        {
            "google_sign_in_enabled": google_auth_configured(),
            "allowed_domain": settings.GOOGLE_ALLOWED_DOMAIN or None,
        }
    )


@require_GET
def google_login_start(request):
    if not google_auth_configured():
        return HttpResponseRedirect("/?auth_error=config")
    return oauth2_login(request)


@require_GET
@ensure_csrf_cookie
def csrf_token(request):
    return JsonResponse({"csrfToken": get_token(request)})


@require_POST
@require_authenticated
def sign_out(request):
    logout(request)
    return JsonResponse({"signed_out": True})
