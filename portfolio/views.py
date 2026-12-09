from datetime import datetime, timedelta, timezone

from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views import View

from .email import send_lead_email
from .lead_form import (
    COMMON_COUNTRIES,
    DEFAULT_COUNTRY,
    NAME_MAX_LENGTH,
    OTHER,
    OTHER_COUNTRIES,
    OTHER_NOTE_MAX_LENGTH,
    PROJECT_SIZES,
    SERVICES,
    STEP_OF_FIELD,
    clean_lead,
    countries_for_js,
)
from .models import *
from .spam_filter import contains_link, screen_submission


class Home(View):
    """The home page, and the contact form it carries.

    The contact form is a three-step enquiry (what / how big / name +
    WhatsApp, see lead_form.py). Nothing is stored: a valid enquiry is
    emailed to the site owner. The page's JavaScript posts FormData with an
    ``X-Requested-With: XMLHttpRequest`` header and gets JSON back:
    ``{"status": "success", ...}`` or ``{"status": "error", "field",
    "message", "errors": {field: message}}``. A plain form post (JavaScript
    off or not loaded) gets a page instead: the form re-rendered with every
    error, or a redirect to ``/?sent=1#contact``. Nobody lands on raw JSON.
    """

    template_name = "index.html"

    def get(self, request):
        try:
            return self._render(request, lead_sent=request.GET.get("sent") == "1")
        except Exception as e:
            return JsonResponse({"error": str(e)}, status=500)

    def post(self, request):
        wants_json = request.headers.get("X-Requested-With") == "XMLHttpRequest"

        # Honeypot: real visitors never see this field, bots fill everything.
        # Answer as if it worked so the bot moves on, but send nothing.
        if (request.POST.get("website") or "").strip():
            return self._success(wants_json)

        lead, errors = clean_lead(request.POST)
        if errors:
            return self._errors(request, wants_json, errors, status=400)

        if not send_lead_email(lead):
            return self._errors(
                request,
                wants_json,
                {"form": "Could not send your enquiry right now. Please try again shortly."},
                status=502,
            )

        return self._success(wants_json, lead)

    @staticmethod
    def _success(wants_json, lead=None):
        if not wants_json:
            return redirect(f"{reverse('home')}?sent=1#contact")
        data = {"status": "success"}
        if lead is not None:
            data.update(first_name=lead.first_name, whatsapp=lead.phone.display)
        return JsonResponse(data, status=200)

    def _errors(self, request, wants_json, errors, status):
        field, message = next(iter(errors.items()))
        if wants_json:
            return JsonResponse(
                {"status": "error", "field": field, "message": message, "errors": errors},
                status=status,
            )
        return self._render(request, values=request.POST, errors=errors, status=status)

    def _render(self, request, values=None, errors=None, lead_sent=False, status=200):
        errors = errors or {}
        values = values or {}
        data = {
            "projects": Project.objects.all(),
            # Newest role first for the experience list.
            "experiences": Experience.objects.all().order_by("-start_date"),
            "lead_services": SERVICES,
            "lead_sizes": PROJECT_SIZES,
            "lead_other": OTHER,
            "lead_common_countries": COMMON_COUNTRIES,
            "lead_other_countries": OTHER_COUNTRIES,
            "lead_countries_js": countries_for_js(),
            "lead_name_max": NAME_MAX_LENGTH,
            "lead_other_max": OTHER_NOTE_MAX_LENGTH,
            # Re-populates the inputs after a plain (non-JS) post is rejected.
            "lead_values": {
                "service": values.get("service", ""),
                "service_other": values.get("service_other", ""),
                "size": values.get("size", ""),
                "name": values.get("name", ""),
                "whatsapp": values.get("whatsapp", ""),
                "whatsapp_country": values.get("whatsapp_country") or DEFAULT_COUNTRY,
            },
            "lead_errors": errors,
            # The step to open on: the first one with an error.
            "lead_step": min((STEP_OF_FIELD.get(f, 3) for f in errors), default=1),
            "lead_sent": lead_sent,
        }
        return render(request, self.template_name, data, status=status)


class project_Details(View):
    def get(self, request, slug):
        try:
            project = Project.objects.get(slug=slug)

            image_url = project.image_url
            data = {
                "project": project,
                # og:image must be absolute. `build_absolute_uri` leaves a full
                # URL untouched and only prefixes host/scheme onto the
                # static-relative paths that legacy rows still hold.
                "og_image": (
                    request.build_absolute_uri(image_url) if image_url else ""
                ),
                "skills": [
                    tool.strip()
                    for tool in project.tools_used.split(",")
                    if tool.strip()
                ],
                # "More case studies" grid at the foot of the page.
                "more_projects": Project.objects.exclude(pk=project.pk).order_by("pk")[:3],
            }
            return render(request, "project.html", data)

        except Exception:
            raise Http404("Project not found")


# Testimonial limits. Server-side enforcement; the form mirrors them with
# maxlength attributes for instant feedback.
FEEDBACK_MIN_LENGTH = 10
FEEDBACK_MAX_LENGTH = 1500
TESTIMONIAL_FIELD_MAX = 120


class ClientFeedbackForm(View):
    """/client-feedback-form: collect a client's feedback into Testimonial.

    GET renders the form. The page's JavaScript posts FormData with an
    ``X-Requested-With: XMLHttpRequest`` header and gets JSON back in the same
    shape as the contact form ({"status": "success"} or {"status": "error",
    "field", "message"}), so it can put each error against the right input.
    A plain form post (JavaScript off, blocked, or not loaded) gets a normal
    page instead: the form re-rendered with the error, or a redirect to the
    testimonials page on success. Nobody ever lands on raw JSON.
    """

    template_name = "client_feedback_form.html"

    def get(self, request):
        return render(request, self.template_name, self._context())

    def post(self, request):
        wants_json = request.headers.get("X-Requested-With") == "XMLHttpRequest"

        # Honeypot: real visitors never see this field, bots fill everything.
        # Answer as if it worked so the bot moves on, but store nothing.
        if (request.POST.get("website") or "").strip():
            return self._success(wants_json)

        values = {
            "name": (request.POST.get("name") or "").strip(),
            "designation": (request.POST.get("designation") or "").strip(),
            "company": (request.POST.get("company") or "").strip(),
            "feedback": (request.POST.get("feedback") or "").strip(),
        }

        error = self._validate(values)
        if error:
            field, message = error
            if wants_json:
                return JsonResponse(
                    {"status": "error", "field": field, "message": message}, status=400
                )
            return render(
                request,
                self.template_name,
                self._context(values=values, error_field=field, error_message=message),
                status=400,
            )

        Testimonial.objects.create(**values)
        return self._success(wants_json)

    @staticmethod
    def _success(wants_json):
        if wants_json:
            return JsonResponse({"status": "success"}, status=200)
        return redirect(f"{reverse('client-testimonials')}?thanks=1")

    @staticmethod
    def _validate(values):
        """Return ``(field, message)`` for the first problem, or None."""
        name = values["name"]
        feedback = values["feedback"]

        if not name:
            return "name", "Please enter your name."
        for field, label in (
            ("name", "Name"),
            ("designation", "Designation"),
            ("company", "Company"),
        ):
            value = values[field]
            if len(value) > TESTIMONIAL_FIELD_MAX:
                return field, f"{label} must be {TESTIMONIAL_FIELD_MAX} characters or fewer."
            if contains_link(value):
                return field, f"Please enter a real {label.lower()} without any links or URLs."

        if not feedback:
            return "feedback", "Please write your feedback."
        if len(feedback) < FEEDBACK_MIN_LENGTH:
            return "feedback", "Please write a little more, at least a sentence."
        if len(feedback) > FEEDBACK_MAX_LENGTH:
            return (
                "feedback",
                f"Your feedback is too long. Please keep it under {FEEDBACK_MAX_LENGTH} characters.",
            )

        # Same link / promo-spam policy as the contact form. The screen reports
        # the body as "message"; here that input is called "feedback".
        spam = screen_submission(name=name, message=feedback)
        if spam:
            field, reason = spam
            return ("feedback" if field == "message" else field), reason
        return None

    @staticmethod
    def _context(values=None, error_field=None, error_message=None):
        return {
            "feedback_min": FEEDBACK_MIN_LENGTH,
            "feedback_max": FEEDBACK_MAX_LENGTH,
            "field_max": TESTIMONIAL_FIELD_MAX,
            # Re-populates the inputs after a plain (non-JS) post is rejected.
            "values": values or {},
            "error_field": error_field,
            "error_message": error_message,
        }


class ClientTestimonials(View):
    """/client-testimonials: every published testimonial, newest first."""

    def get(self, request):
        testimonials = Testimonial.objects.filter(is_published=True)
        return render(
            request,
            "client_testimonials.html",
            {
                "testimonials": testimonials,
                # Set by the feedback form's non-JS redirect after a save.
                "thanks": request.GET.get("thanks") == "1",
            },
        )


class Robots(View):
    def get(self, request):
        content = (
            "User-agent: *\n"
            "Disallow: /admin/\n"
            "Allow: /\n"
            "Sitemap: https://www.gagandeepsingh.in/sitemap.xml\n"
        )

        return HttpResponse(content, content_type="text/plain")


class SecurityTxt(View):
    """RFC 9116 security.txt — where to report a vulnerability.

    Expires is generated one year out on every request so the file never goes
    stale (RFC 9116 requires a future Expires date).
    """

    def get(self, request):
        expires = (datetime.now(timezone.utc) + timedelta(days=365)).strftime(
            "%Y-%m-%dT%H:%M:%SZ"
        )
        content = (
            "Contact: mailto:softwaredeveloper@gagandeepsingh.in\n"
            f"Expires: {expires}\n"
            "Preferred-Languages: en\n"
            "Canonical: https://www.gagandeepsingh.in/.well-known/security.txt\n"
        )
        return HttpResponse(content, content_type="text/plain; charset=utf-8")
