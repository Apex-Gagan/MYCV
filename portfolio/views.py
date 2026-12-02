from datetime import datetime, timedelta, timezone

from django.http import Http404, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.urls import reverse
from django.views import View

from email_validator import EmailNotValidError, validate_email

from .email import send_email
from .models import *
from .spam_filter import contains_link, screen_submission


def is_valid_email_address(email):
    try:
        # validate and get normalized email (lowercase, unicode normalized)
        validate_email(email, check_deliverability=False)
        return True
    except EmailNotValidError:
        return False


class Home(View):
    def get(self, request):
        try:
            projects = Project.objects.all()
            # Newest role first for the experience list.
            experiences = Experience.objects.all().order_by("-start_date")

            data = {"projects": projects, "experiences": experiences}

            return render(request, "index.html", data)
        except Exception as e:
            return JsonResponse({"error": str(e)}, status=500)

    def post(self, request):

        """Contact form: validate, email the lead, persist nothing."""
        name = (request.POST.get("name") or "").strip()
        email = (request.POST.get("email") or "").strip()
        message = (request.POST.get("message") or "").strip()

        if not name:
            return self._field_error("name", "Please enter your name.")
        if not email or not is_valid_email_address(email):
            return self._field_error("email", "Please enter a valid email address.")
        if not message:
            return self._field_error("message", "Please enter a message.")

        # Spam gate: reject links/URLs and SEO/promotional outreach before we
        # spend an email on it. See portfolio/spam_filter.py for the policy.
        spam = screen_submission(name=name, message=message)
        if spam:
            field, reason = spam
            return self._field_error(field, reason)

        sent = send_email(
            subject_field="Lead",
            name=name,
            message_body=message,
            sender_email=email,
        )
        if not sent:
            return JsonResponse(
                {
                    "status": "error",
                    "field": "form",
                    "message": "Could not send your message right now. Please try again shortly.",
                },
                status=502,
            )

        return JsonResponse({"status": "success"}, status=200)

    @staticmethod
    def _field_error(field, message):
        # `field` stays the plain body text so older clients keep working.
        return JsonResponse(
            {"status": "error", "field": field, "message": message}, status=400
        )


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
