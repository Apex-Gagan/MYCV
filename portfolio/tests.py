"""Tests for the client feedback form, the testimonials page and the pages
that carry the React Bits components (home services grid, case study page).

Run against SQLite so nothing touches the hosted database:

    $env:NEON_DB_DATABASE_URL='sqlite://:memory:'; $env:DJANGO_ENV='local'
    ./myenv/Scripts/python.exe manage.py test portfolio
"""

from django.test import TestCase
from django.urls import reverse

from .models import Project, Testimonial


class TestimonialModelTests(TestCase):
    def test_byline_joins_only_filled_parts(self):
        self.assertEqual(
            Testimonial(name="A", designation="CTO", company="Acme").byline, "CTO, Acme"
        )
        self.assertEqual(Testimonial(name="A", designation="CTO").byline, "CTO")
        self.assertEqual(Testimonial(name="A", company="Acme").byline, "Acme")
        self.assertEqual(Testimonial(name="A").byline, "")

    def test_default_ordering_is_newest_first(self):
        first = Testimonial.objects.create(name="First", feedback="x" * 20)
        second = Testimonial.objects.create(name="Second", feedback="y" * 20)
        self.assertEqual(list(Testimonial.objects.all()), [second, first])


class ClientFeedbackFormTests(TestCase):
    url = reverse("client-feedback-form")

    AJAX = {"X-Requested-With": "XMLHttpRequest"}

    def post(self, **data):
        """Post the way the page's JavaScript does (expects JSON back)."""
        return self.client.post(self.url, self.payload(**data), headers=self.AJAX)

    def post_plain(self, **data):
        """Post like a browser with no JavaScript (expects a page back)."""
        return self.client.post(self.url, self.payload(**data))

    @staticmethod
    def payload(**data):
        base = {
            "name": "Priya Sharma",
            "designation": "Founder",
            "company": "Acme Labs",
            "feedback": "Gagan rebuilt our Django backend and shipped on time.",
        }
        base.update(data)
        return base

    def test_get_renders_form(self):
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'id="feedbackForm"')
        self.assertContains(res, 'name="feedback"')
        self.assertContains(res, 'name="website"')  # honeypot present

    def test_valid_submission_is_stored(self):
        res = self.post()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "success"})
        t = Testimonial.objects.get()
        self.assertEqual(t.name, "Priya Sharma")
        self.assertEqual(t.designation, "Founder")
        self.assertEqual(t.company, "Acme Labs")
        self.assertTrue(t.is_published)
        self.assertIsNotNone(t.created_at)

    def test_optional_fields_may_be_blank(self):
        res = self.post(designation="", company="")
        self.assertEqual(res.status_code, 200)
        t = Testimonial.objects.get()
        self.assertEqual((t.designation, t.company), ("", ""))

    def test_name_is_required(self):
        res = self.post(name="   ")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["field"], "name")
        self.assertFalse(Testimonial.objects.exists())

    def test_feedback_is_required_and_has_a_minimum(self):
        res = self.post(feedback="")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["field"], "feedback")

        res = self.post(feedback="Great")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["field"], "feedback")
        self.assertFalse(Testimonial.objects.exists())

    def test_feedback_maximum_length(self):
        res = self.post(feedback="x" * 1501)
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["field"], "feedback")
        self.assertFalse(Testimonial.objects.exists())

    def test_links_are_rejected_everywhere(self):
        for field, value in (
            ("name", "Visit example.com"),
            ("designation", "CEO at www.acme.io"),
            ("company", "https://acme.example"),
            ("feedback", "Loved it, see my site at acme.com for more."),
        ):
            with self.subTest(field=field):
                res = self.post(**{field: value})
                self.assertEqual(res.status_code, 400)
                self.assertEqual(res.json()["field"], field)
        self.assertFalse(Testimonial.objects.exists())

    def test_promotional_spam_is_rejected(self):
        res = self.post(feedback="We offer SEO services to rank your website on Google.")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["field"], "feedback")
        self.assertFalse(Testimonial.objects.exists())

    def test_honeypot_drops_submission_silently(self):
        res = self.post(website="http://spam.example")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "success"})
        self.assertFalse(Testimonial.objects.exists())

    def test_whitespace_is_trimmed(self):
        self.post(name="  Priya  ", feedback="  A thoughtful, reliable developer.  ")
        t = Testimonial.objects.get()
        self.assertEqual(t.name, "Priya")
        self.assertEqual(t.feedback, "A thoughtful, reliable developer.")

    # Without JavaScript the browser submits the form itself: the visitor must
    # land on a page, never on raw JSON.
    def test_plain_post_success_redirects_to_testimonials(self):
        res = self.post_plain()
        self.assertEqual(res.status_code, 302)
        self.assertEqual(res["Location"], reverse("client-testimonials") + "?thanks=1")
        self.assertEqual(Testimonial.objects.count(), 1)

    def test_plain_post_error_rerenders_form_with_message(self):
        res = self.post_plain(name="Priya", feedback="see acme.com")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res["Content-Type"].split(";")[0], "text/html")
        self.assertContains(res, 'id="feedbackForm"', status_code=400)
        self.assertContains(res, "Please remove any website links", status_code=400)
        self.assertContains(res, 'value="Priya"', status_code=400)
        self.assertContains(res, ">see acme.com</textarea>", status_code=400)
        self.assertFalse(Testimonial.objects.exists())

    def test_plain_post_honeypot_redirects_without_saving(self):
        res = self.post_plain(website="http://spam.example")
        self.assertEqual(res.status_code, 302)
        self.assertFalse(Testimonial.objects.exists())


class ClientTestimonialsPageTests(TestCase):
    url = reverse("client-testimonials")

    def test_empty_state(self):
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, "No testimonials yet.")
        self.assertNotContains(res, "data-slider")

    def test_lists_published_newest_first(self):
        Testimonial.objects.create(name="Older Client", feedback="Solid work, delivered on time.")
        Testimonial.objects.create(name="Newer Client", company="Beta Co", feedback="Would hire again.")
        Testimonial.objects.create(
            name="Unpublished Person", feedback="Should not show.", is_published=False
        )

        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        body = res.content.decode()
        self.assertIn("data-slider", body)
        self.assertIn("Newer Client", body)
        self.assertIn("Beta Co", body)
        self.assertIn("Older Client", body)
        self.assertNotIn("Unpublished Person", body)
        self.assertNotIn("Should not show.", body)
        self.assertLess(body.index("Newer Client"), body.index("Older Client"))
        self.assertNotIn("No testimonials yet.", body)

    def test_thanks_notice_only_after_redirect(self):
        Testimonial.objects.create(name="Someone", feedback="Delivered exactly what we asked for.")
        self.assertNotContains(self.client.get(self.url), "Your feedback is saved and shown below.")
        self.assertContains(
            self.client.get(self.url + "?thanks=1"), "Your feedback is saved and shown below."
        )

    def test_feedback_is_escaped(self):
        Testimonial.objects.create(name="<b>x</b>", feedback="<script>alert(1)</script> was great")
        res = self.client.get(self.url)
        self.assertNotContains(res, "<script>alert(1)</script>")
        self.assertContains(res, "&lt;script&gt;")

    def test_nav_link_is_present_and_active(self):
        res = self.client.get(self.url)
        self.assertContains(res, 'class="nav__link is-active">Client testimonials')
        home = self.client.get(reverse("client-feedback-form"))
        self.assertContains(home, 'class="nav__link">Client testimonials')


def make_project(n):
    return Project.objects.create(
        title=f"Project {n}",
        short_description=f"Short description {n}",
        long_description=f"<p>Long description {n}</p>",
        image=f"https://example.com/{n}.png",
        live_link=f"https://example.com/{n}",
        tools_used="Python, Django, PostgreSQL, React",
        slug=f"project-{n}",
    )


class CaseStudyPageTests(TestCase):
    def test_more_case_studies_lists_other_projects_only(self):
        projects = [make_project(n) for n in range(1, 6)]
        res = self.client.get(reverse("project", args=[projects[0].slug]))
        self.assertEqual(res.status_code, 200)
        more = list(res.context["more_projects"])
        self.assertEqual(more, projects[1:4])
        self.assertContains(res, "More case studies")
        self.assertContains(res, 'href="/project/project-2"')
        self.assertNotContains(res, 'class="chroma__card" href="/project/project-1"')

    def test_single_project_has_no_more_section(self):
        project = make_project(1)
        res = self.client.get(reverse("project", args=[project.slug]))
        self.assertEqual(res.status_code, 200)
        self.assertNotContains(res, "More case studies")
        # The closing call to action is always there.
        self.assertContains(res, "Have a project in mind")


class HomePageTests(TestCase):
    def test_services_grid_and_cta_render(self):
        make_project(1)
        res = self.client.get(reverse("home"))
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'id="services"')
        self.assertContains(res, 'class="bento__grid"')
        self.assertContains(res, "Have a project in mind")
        self.assertContains(res, "/static/js/bits.")


# ---------------------------------------------------------------------------
# Contact form: the three-step project enquiry (lead_form.py, Home.post,
# email.py). Mail goes to Django's in-memory outbox during tests.
# ---------------------------------------------------------------------------

from unittest import mock

from django.core import mail
from django.test import SimpleTestCase, override_settings

from .lead_form import (
    COUNTRIES,
    PROJECT_SIZES,
    SERVICES,
    clean_lead,
    countries_for_js,
    normalise_whatsapp,
)


class WhatsAppNumberTests(SimpleTestCase):
    def ok(self, iso, raw, e164):
        phone, error = normalise_whatsapp(iso, raw)
        self.assertIsNone(error, f"{iso} {raw!r} was refused: {error}")
        self.assertEqual(phone.e164, e164, f"{iso} {raw!r}")
        return phone

    def bad(self, iso, raw, contains=""):
        phone, error = normalise_whatsapp(iso, raw)
        self.assertIsNone(phone, f"{iso} {raw!r} should be refused")
        self.assertIn(contains, error)
        return error

    def test_indian_numbers_in_every_common_shape(self):
        for raw in (
            "9876543210",
            "98765 43210",
            "98765-43210",
            "098765 43210",          # trunk 0
            "(98765) 43210",
            "919876543210",          # code typed without the +
            "91 98765 43210",
            "+91 98765 43210",
            "+91-98765-43210",
            "(+91) 98765 43210",
            "+91 098765 43210",      # trunk 0 after the code
            "0091 98765 43210",      # 00 international prefix
            " 98765\t43210 ",        # stray whitespace
        ):
            with self.subTest(raw=raw):
                self.ok("IN", raw, "+919876543210")

    def test_display_format(self):
        self.assertEqual(self.ok("IN", "9876543210", "+919876543210").display, "+91 98765 43210")
        self.assertEqual(self.ok("US", "4155550123", "+14155550123").display, "+1 415 555 0123")
        self.assertEqual(self.ok("GB", "07700 900123", "+447700900123").display, "+44 7700900123")

    def test_typed_country_code_beats_the_picker(self):
        phone = self.ok("US", "+91 98765 43210", "+919876543210")
        self.assertEqual(phone.country_name, "India")
        self.ok("IN", "+44 7700 900123", "+447700900123")

    def test_other_countries(self):
        self.ok("US", "(415) 555-0123", "+14155550123")
        self.ok("US", "1 415 555 0123", "+14155550123")     # NANP leading 1
        self.ok("CA", "506 234 5678", "+15062345678")
        self.ok("GB", "447700900123", "+447700900123")
        self.ok("IN", "+44 (0)7700 900123", "+447700900123")  # UK "(0)" habit
        self.ok("AE", "050 123 4567", "+971501234567")
        self.ok("AU", "0412 345 678", "+61412345678")
        self.ok("SG", "8123 4567", "+6581234567")
        self.ok("DE", "030 1234567", "+49301234567")         # no length rule

    def test_italy_keeps_its_leading_zero(self):
        self.ok("IT", "06 1234 5678", "+390612345678")
        self.ok("IN", "+39 06 1234 5678", "+390612345678")

    def test_unlisted_country_with_plus_is_accepted(self):
        phone = self.ok("IN", "+995 555 123 456", "+995555123456")  # Georgia
        self.assertEqual(phone.country_name, "")
        self.assertEqual(phone.display, "+995555123456")

    def test_wrong_length_names_the_rule(self):
        error = self.bad("IN", "98765 4321", "India numbers have 10 digits after +91")
        self.assertIn("You entered 9", error)
        self.bad("IN", "98765 432100", "You entered 11")
        self.bad("AE", "1234567", "8 to 9 digits")
        self.bad("IN", "+91 98765", "India")

    def test_refused_inputs(self):
        self.bad("IN", "", "Please enter your WhatsApp number")
        self.bad("IN", "   ", "Please enter your WhatsApp number")
        self.bad("IN", "98765abcde", "digits only")
        self.bad("IN", "call me", "digits only")
        self.bad("IN", "++919876543210", "digits only")
        self.bad("IN", "98765+43210", "digits only")
        self.bad("IN", "+", "digits only")
        self.bad("IN", "00", "too short")
        self.bad("IN", "+0 123 456 789", "never start with 0")
        self.bad("IN", "+995 12", "too short")
        self.bad("IN", "+9951234567890123", "too long")
        self.bad("IN", "9" * 31, "too long")
        self.bad("DE", "123", "too short")

    def test_non_ascii_digits_are_refused(self):
        # A wa.me link needs ASCII digits; the browser check refuses them too.
        self.bad("IN", "९८७६५४३२१०", "digits only")
        self.bad("IN", "９８７６５４３２１０", "digits only")

    def test_country_picker_value_is_checked(self):
        self.bad("XX", "9876543210", "choose your country code")
        self.bad("", "9876543210", "choose your country code")
        self.bad(None, "9876543210", "choose your country code")
        self.ok("in", "9876543210", "+919876543210")  # case-insensitive

    def test_country_table_is_consistent(self):
        isos = [c.iso for c in COUNTRIES]
        self.assertEqual(len(isos), len(set(isos)), "duplicate ISO code")
        for c in COUNTRIES:
            with self.subTest(country=c.iso):
                self.assertRegex(c.dial, r"^[1-9][0-9]{0,2}$")
                if c.lengths:
                    low, high = c.lengths
                    self.assertLessEqual(low, high)
                    self.assertLessEqual(len(c.dial) + high, 15)
        self.assertEqual(len(countries_for_js()), len(COUNTRIES))


def lead_payload(**data):
    base = {
        "service": "website",
        "service_other": "",
        "size": "medium",
        "name": "Priya Sharma",
        "whatsapp_country": "IN",
        "whatsapp": "98765 43210",
    }
    base.update(data)
    return base


class CleanLeadTests(SimpleTestCase):
    def test_valid_enquiry(self):
        lead, errors = clean_lead(lead_payload())
        self.assertEqual(errors, {})
        self.assertEqual(lead.service.value, "website")
        self.assertEqual(lead.size.value, "medium")
        self.assertEqual(lead.name, "Priya Sharma")
        self.assertEqual(lead.first_name, "Priya")
        self.assertEqual(lead.phone.e164, "+919876543210")
        self.assertEqual(lead.service_label, "Website")

    def test_every_service_and_size_is_accepted(self):
        for service in SERVICES:
            for size in PROJECT_SIZES:
                with self.subTest(service=service.value, size=size.value):
                    lead, errors = clean_lead(
                        lead_payload(service=service.value, size=size.value, service_other="A chatbot")
                    )
                    self.assertEqual(errors, {})

    def test_unknown_or_missing_choices(self):
        for service in ("", "hacking", "Website", None):
            with self.subTest(service=service):
                _, errors = clean_lead(lead_payload(service=service))
                self.assertIn("service", errors)
        for size in ("", "huge", "Small", None):
            with self.subTest(size=size):
                _, errors = clean_lead(lead_payload(size=size))
                self.assertIn("size", errors)

    def test_other_needs_a_short_link_free_note(self):
        _, errors = clean_lead(lead_payload(service="other", service_other="   "))
        self.assertEqual(list(errors), ["service_other"])

        _, errors = clean_lead(lead_payload(service="other", service_other="x" * 121))
        self.assertIn("under 120", errors["service_other"])

        _, errors = clean_lead(lead_payload(service="other", service_other="like acme.com"))
        self.assertIn("without links", errors["service_other"])

        lead, errors = clean_lead(lead_payload(service="other", service_other="  A  Shopify\nplugin "))
        self.assertEqual(errors, {})
        self.assertEqual(lead.service_note, "A Shopify plugin")
        self.assertEqual(lead.service_label, "Other: A Shopify plugin")

    def test_other_note_may_mention_seo(self):
        # The SEO-outreach vocabulary filter guards free-text messages; here
        # a real client may well need SEO work, so only links are refused.
        lead, errors = clean_lead(lead_payload(service="other", service_other="SEO for my store"))
        self.assertEqual(errors, {})

    def test_note_is_ignored_unless_other(self):
        lead, errors = clean_lead(lead_payload(service="website", service_other="see spam.com"))
        self.assertEqual(errors, {})
        self.assertEqual(lead.service_note, "")
        self.assertEqual(lead.service_label, "Website")

    def test_name_rules(self):
        for name, fragment in (
            ("", "enter your name"),
            ("   ", "enter your name"),
            ("12345", "enter your name"),
            ("---", "enter your name"),
            ("x" * 101, "under 100"),
            ("Visit acme.com", "without any links"),
            ("https://spam.example", "without any links"),
        ):
            with self.subTest(name=name):
                _, errors = clean_lead(lead_payload(name=name))
                self.assertIn(fragment, errors["name"])

    def test_names_from_any_script_are_fine(self):
        for name in ("ਗਗਨਦੀਪ ਸਿੰਘ", "José Núñez", "O'Brien-Smith", "李雷", "Dr. A. Kumar"):
            with self.subTest(name=name):
                lead, errors = clean_lead(lead_payload(name=name))
                self.assertEqual(errors, {})

    def test_name_whitespace_is_collapsed_to_one_line(self):
        lead, _ = clean_lead(lead_payload(name="  Priya \r\n  Sharma\t"))
        self.assertEqual(lead.name, "Priya Sharma")

    def test_all_errors_come_back_in_step_order(self):
        _, errors = clean_lead({})
        self.assertEqual(list(errors), ["service", "size", "name", "whatsapp"])


class ContactFormPageTests(TestCase):
    url = reverse("home")

    def test_form_renders_three_steps(self):
        res = self.client.get(self.url)
        self.assertEqual(res.status_code, 200)
        self.assertContains(res, 'id="contactForm"')
        self.assertContains(res, "data-lead")
        self.assertContains(res, 'data-step="1"')
        self.assertContains(res, 'data-step="2"')
        self.assertContains(res, 'data-step="3"')
        self.assertContains(res, 'role="progressbar"')
        for service in SERVICES:
            self.assertContains(res, f'name="service" value="{service.value}"')
        for size in PROJECT_SIZES:
            self.assertContains(res, f'name="size" value="{size.value}"')
        self.assertContains(res, 'name="whatsapp"')
        self.assertContains(res, '<option value="IN" selected>India (+91)</option>', html=True)
        self.assertContains(res, 'id="lead-countries"')
        self.assertContains(res, 'name="website"')  # honeypot
        self.assertContains(res, "csrfmiddlewaretoken")
        # The old single-step fields are gone.
        self.assertNotContains(res, 'name="email"')
        self.assertNotContains(res, 'name="message"')
        # Fresh page: nothing checked, no thank-you panel showing.
        self.assertNotContains(res, " checked")
        self.assertContains(res, 'data-lead-done tabindex="-1" hidden')

    def test_thank_you_panel_after_redirect(self):
        res = self.client.get(self.url + "?sent=1")
        self.assertContains(res, "data-lead-sent")
        self.assertContains(res, 'data-lead-done tabindex="-1">')
        self.assertContains(res, 'data-lead-steps hidden')


@override_settings(
    EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
    EMAIL_HOST_USER="leads@example.com",
)
class ContactFormSubmitTests(TestCase):
    url = reverse("home")
    AJAX = {"X-Requested-With": "XMLHttpRequest"}

    def post(self, **data):
        return self.client.post(self.url, lead_payload(**data), headers=self.AJAX)

    def post_plain(self, **data):
        return self.client.post(self.url, lead_payload(**data))

    # --- JavaScript path (JSON) ---

    def test_valid_enquiry_is_emailed(self):
        res = self.post()
        self.assertEqual(res.status_code, 200)
        self.assertEqual(
            res.json(),
            {"status": "success", "first_name": "Priya", "whatsapp": "+91 98765 43210"},
        )
        self.assertEqual(len(mail.outbox), 1)
        msg = mail.outbox[0]
        self.assertEqual(msg.subject, "New enquiry: Website · Medium — Priya Sharma")
        self.assertEqual(msg.to, ["softwaredeveloper@gagandeepsingh.in"])
        self.assertEqual(msg.from_email, "GDSP Portfolio Lead <leads@example.com>")
        self.assertEqual(msg.reply_to, [])  # no email address is collected

        text = msg.body
        self.assertIn("Priya Sharma is looking for a website, a medium-sized project.", text)
        self.assertIn("What they need:  Website", text)
        self.assertIn("Project size:    Medium", text)
        self.assertIn("WhatsApp:        +91 98765 43210 (India)", text)
        self.assertIn("https://wa.me/919876543210?text=Hi%20Priya%2C%20Gagandeep%20here.", text)
        self.assertIn("Or call: +919876543210", text)

        html, mimetype = msg.alternatives[0]
        self.assertEqual(mimetype, "text/html")
        self.assertIn("Message Priya on WhatsApp", html)
        self.assertIn('href="https://wa.me/919876543210?text=', html)
        self.assertIn('href="tel:+919876543210"', html)
        self.assertIn("Website", html)
        self.assertIn("Medium", html)

    def test_other_service_note_reaches_the_email(self):
        res = self.post(service="other", service_other="A Shopify plugin", size="small")
        self.assertEqual(res.status_code, 200)
        msg = mail.outbox[0]
        self.assertEqual(msg.subject, "New enquiry: Other · Small — Priya Sharma")
        self.assertIn("What they need:  Other: A Shopify plugin", msg.body)
        self.assertIn("is looking for “A Shopify plugin”, a small project.", msg.body)

    def test_invalid_enquiry_reports_every_error(self):
        res = self.client.post(self.url, {"size": "large"}, headers=self.AJAX)
        self.assertEqual(res.status_code, 400)
        data = res.json()
        self.assertEqual(data["status"], "error")
        self.assertEqual(data["field"], "service")
        self.assertEqual(data["message"], "Please choose what you need.")
        self.assertEqual(list(data["errors"]), ["service", "name", "whatsapp"])
        self.assertEqual(mail.outbox, [])

    def test_single_bad_field(self):
        for field, value in (
            ("service", "nope"),
            ("size", "gigantic"),
            ("name", ""),
            ("name", "www.spam.example"),
            ("whatsapp", "12345"),
            ("whatsapp", "not a number"),
            ("whatsapp_country", "ZZ"),
        ):
            with self.subTest(field=field, value=value):
                res = self.post(**{field: value})
                self.assertEqual(res.status_code, 400)
                expected = "whatsapp" if field == "whatsapp_country" else field
                self.assertEqual(res.json()["field"], expected)
        self.assertEqual(mail.outbox, [])

    def test_old_single_step_payload_is_refused(self):
        # A browser still holding the old page posts name/email/message.
        res = self.client.post(
            self.url,
            {"name": "Old", "email": "a@b.co", "message": "Hello there"},
            headers=self.AJAX,
        )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res.json()["field"], "service")
        self.assertEqual(mail.outbox, [])

    def test_honeypot_drops_submission_silently(self):
        res = self.post(website="http://spam.example")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json(), {"status": "success"})
        self.assertEqual(mail.outbox, [])

    def test_honeypot_wins_even_over_invalid_data(self):
        res = self.client.post(self.url, {"website": "x"}, headers=self.AJAX)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(mail.outbox, [])

    def test_mail_failure_is_reported(self):
        with mock.patch(
            "django.core.mail.backends.locmem.EmailBackend.send_messages",
            side_effect=OSError("smtp down"),
        ), self.assertLogs("portfolio.email", level="ERROR"):
            res = self.post()
        self.assertEqual(res.status_code, 502)
        self.assertEqual(res.json()["field"], "form")
        self.assertIn("Could not send", res.json()["message"])

    def test_html_email_escapes_visitor_text(self):
        res = self.post(name="Tom <b>& Jerry</b>", service="other", service_other="<script>x</script>")
        self.assertEqual(res.status_code, 200)
        msg = mail.outbox[0]
        html = msg.alternatives[0][0]
        self.assertNotIn("<script>x</script>", html)
        self.assertIn("&lt;script&gt;", html)
        self.assertIn("Tom &lt;b&gt;&amp; Jerry&lt;/b&gt;", html)
        # The plain-text part is not HTML: it shows exactly what was typed.
        self.assertIn("Tom <b>& Jerry</b>", msg.body)
        self.assertIn("Other: <script>x</script>", msg.body)

    def test_apostrophes_survive_in_plain_text(self):
        self.post(name="Anil D'Souza")
        msg = mail.outbox[0]
        self.assertIn("Name:            Anil D'Souza", msg.body)
        self.assertIn("Hi%20Anil%2C", msg.body)

    def test_multiline_name_cannot_break_the_subject(self):
        res = self.post(name="Bob\r\nBcc: victim@example.com")
        self.assertEqual(res.status_code, 200)
        subject = mail.outbox[0].subject
        self.assertNotIn("\n", subject)
        self.assertNotIn("\r", subject)
        self.assertEqual(mail.outbox[0].bcc, [])

    def test_international_number_in_email(self):
        self.post(whatsapp_country="IN", whatsapp="+44 7700 900123")
        msg = mail.outbox[0]
        self.assertIn("WhatsApp:        +44 7700900123 (United Kingdom)", msg.body)
        self.assertIn("https://wa.me/447700900123?text=", msg.body)

    def test_unlisted_country_has_no_country_label(self):
        self.post(whatsapp="+995 555 123 456")
        self.assertIn("WhatsApp:        +995555123456\n", mail.outbox[0].body)

    # --- No-JavaScript path (a normal form post) ---

    def test_plain_post_success_redirects_to_thank_you(self):
        res = self.post_plain()
        self.assertEqual(res.status_code, 302)
        self.assertEqual(res["Location"], reverse("home") + "?sent=1#contact")
        self.assertEqual(len(mail.outbox), 1)

    def test_plain_post_error_rerenders_page_with_answers_kept(self):
        res = self.post_plain(service="other", service_other="", size="large", name="Priya", whatsapp="123")
        self.assertEqual(res.status_code, 400)
        self.assertEqual(res["Content-Type"].split(";")[0], "text/html")
        self.assertContains(res, "Please tell me briefly what you need.", status_code=400)
        self.assertContains(res, "India numbers have 10 digits", status_code=400)
        self.assertContains(res, 'name="service" value="other" checked', status_code=400)
        self.assertContains(res, 'name="size" value="large" checked', status_code=400)
        self.assertContains(res, 'value="Priya"', status_code=400)
        self.assertContains(res, 'value="123"', status_code=400)
        # The script opens on the first step with an error.
        self.assertContains(res, 'data-lead-step="1"', status_code=400)
        self.assertEqual(mail.outbox, [])

    def test_plain_post_error_keeps_the_chosen_country(self):
        res = self.post_plain(whatsapp_country="AE", whatsapp="1")
        self.assertContains(
            res, '<option value="AE" selected>United Arab Emirates (+971)</option>', html=True, status_code=400
        )
        self.assertContains(res, 'data-lead-step="3"', status_code=400)

    def test_plain_post_reflected_values_are_escaped(self):
        res = self.post_plain(name='"><script>alert(1)</script>', whatsapp="x")
        self.assertEqual(res.status_code, 400)
        self.assertNotContains(res, "<script>alert(1)</script>", status_code=400)
        self.assertContains(res, "&quot;&gt;&lt;script&gt;", status_code=400)

    def test_plain_post_mail_failure_shows_form_error(self):
        with mock.patch("portfolio.views.send_lead_email", return_value=False):
            res = self.post_plain()
        self.assertEqual(res.status_code, 502)
        self.assertContains(res, "Could not send your enquiry", status_code=502)

    def test_plain_post_honeypot_redirects_without_sending(self):
        res = self.post_plain(website="http://spam.example")
        self.assertEqual(res.status_code, 302)
        self.assertEqual(mail.outbox, [])

    def test_csrf_is_enforced(self):
        client = self.client_class(enforce_csrf_checks=True)
        res = client.post(self.url, lead_payload(), headers=self.AJAX)
        self.assertEqual(res.status_code, 403)
        self.assertEqual(mail.outbox, [])
