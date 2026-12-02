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
        self.assertContains(res, "data-bento")
        self.assertContains(res, "Have a project in mind")
        self.assertContains(res, "/static/js/bits.")
