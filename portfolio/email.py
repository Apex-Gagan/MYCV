"""Contact-form mail delivery.

The contact form is send-only: nothing is persisted. Each enquiry (a cleaned
``lead_form.Lead``) is rendered into an HTML (+ plain-text) email and handed
to the SMTP backend configured from the environment (``EMAIL_HOST_USER`` /
``EMAIL_HOST_PASSWORD``). The visitor leaves a WhatsApp number instead of an
email address, so the email's main button opens a WhatsApp chat with them.
"""

import logging
from urllib.parse import quote

from django.conf import settings
from django.core.mail import EmailMultiAlternatives, get_connection
from django.template.loader import render_to_string
from django.utils import timezone

from .lead_form import OTHER

logger = logging.getLogger(__name__)

# Every lead lands in this inbox, regardless of who sent it.
CONTACT_RECEIVER = getattr(
    settings, "CONTACT_RECEIVER_EMAIL", "softwaredeveloper@gagandeepsingh.in"
)


def whatsapp_url(lead):
    """wa.me link that opens a chat with the lead, with a first reply drafted."""
    text = (
        f"Hi {lead.first_name}, Gagandeep here. Thanks for reaching out "
        f"about {lead.service_phrase} on my portfolio. "
        "When would be a good time to talk?"
    )
    return f"https://wa.me/{lead.phone.digits}?text={quote(text)}"


def lead_subject(lead):
    return f"New enquiry: {lead.service.label} · {lead.size.label} — {lead.name}"


def send_lead_email(lead):
    """Render and deliver one enquiry.

    Returns True when the message was handed to the SMTP server, False otherwise.
    """
    context = {
        "lead": lead,
        "name": lead.name,
        "first_name": lead.first_name,
        "service_label": lead.service_label,
        # "Other" has no fixed description: the visitor's note is the label.
        "service_hint": "" if lead.service.value == OTHER else lead.service.hint,
        "size_label": lead.size.label,
        "size_hint": lead.size.hint,
        "summary": f"{lead.name} is looking for {lead.service_phrase}, {lead.size.phrase}.",
        "phone_display": lead.phone.display,
        "phone_e164": lead.phone.e164,
        "phone_country": lead.phone.country_name,
        "whatsapp_url": whatsapp_url(lead),
        # settings.TIME_ZONE is UTC, so label it rather than leave it ambiguous
        "received_at": timezone.localtime().strftime("%d %b %Y, %I:%M %p %Z"),
    }

    text_body = render_to_string("emails/contact_lead.txt", context)
    html_body = render_to_string("emails/contact_lead.html", context)

    sender = settings.EMAIL_HOST_USER or settings.DEFAULT_FROM_EMAIL
    connection = None
    try:
        connection = get_connection()
        email = EmailMultiAlternatives(
            subject=lead_subject(lead),
            body=text_body,
            from_email=f"GDSP Portfolio Lead <{sender}>",
            to=[CONTACT_RECEIVER],
            connection=connection,
        )
        email.attach_alternative(html_body, "text/html")
        email.send(fail_silently=False)
        return True
    except Exception:
        logger.exception("Contact form email could not be delivered")
        return False
    finally:
        if connection is not None:
            try:
                connection.close()
            except Exception:
                pass
