"""Home-page contact form: a three-step project enquiry.

    Step 1  What do you need?      one of SERVICES ("Other" asks for a short note)
    Step 2  How big is it?         one of PROJECT_SIZES
    Step 3  Name + WhatsApp number (normalised to E.164)

The page's JavaScript mirrors these rules for instant feedback
(static/js/index.js, "Lead form"), but this module is the enforcement: the
view runs every submission through ``clean_lead`` before any email is sent.
Nothing is stored; the view emails the cleaned lead (see email.py).

Public API:
    clean_lead(data)                 -> (Lead | None, {field: message})
    normalise_whatsapp(iso, raw)     -> (Phone | None, error | None)
    SERVICES, PROJECT_SIZES, COUNTRIES, DEFAULT_COUNTRY, STEP_OF_FIELD
"""

import re
from collections import namedtuple
from dataclasses import dataclass

from .spam_filter import contains_link

# ---------------------------------------------------------------------------
# Choices. The template renders these, so a label or hint changed here
# changes on the page and in the email together.
# ---------------------------------------------------------------------------

# value: what the form posts; phrase: how the email talks about it
# ("Priya is looking for a website").
Choice = namedtuple("Choice", "value label hint icon phrase")

SERVICES = (
    Choice("website", "Website", "A new site or web app", "fa-globe", "a website"),
    Choice("software", "Software", "Custom software or internal tools", "fa-code", "custom software"),
    Choice("redesign", "Redesign", "Refresh an existing site or app", "fa-wand-magic-sparkles", "a redesign"),
    Choice("hosting", "Hosting services", "Hosting, domains and deployment", "fa-server", "hosting services"),
    Choice("mobile_app", "Mobile app", "An Android or iOS app", "fa-mobile-screen", "a mobile app"),
    Choice("other", "Other", "Something else", "fa-ellipsis", "something else"),
)
OTHER = "other"

# icon here is the number of filled pips (1-3) in the size scale graphic.
PROJECT_SIZES = (
    Choice("small", "Small", "A landing page, a fix or a single feature", 1, "a small project"),
    Choice("medium", "Medium", "A multi-page site, an MVP or a few connected features", 2, "a medium-sized project"),
    Choice("large", "Large scale", "A full platform, many integrations or ongoing work", 3, "a large-scale project"),
)

_SERVICE_BY_VALUE = {c.value: c for c in SERVICES}
_SIZE_BY_VALUE = {c.value: c for c in PROJECT_SIZES}

NAME_MAX_LENGTH = 100
OTHER_NOTE_MAX_LENGTH = 120
# Generous: "+91 (0) 98765-43210" is 19. Anything far past this is junk.
PHONE_RAW_MAX_LENGTH = 30

# Which step of the form each field lives on, so the JavaScript (and the
# no-JS page) can send the visitor back to the step that needs fixing.
STEP_OF_FIELD = {
    "service": 1,
    "service_other": 1,
    "size": 2,
    "name": 3,
    "whatsapp": 3,
    "form": 3,
}

# ---------------------------------------------------------------------------
# Country dial codes for the WhatsApp number.
#
# lengths: (min, max) digits of the national number (after the country code,
# without the trunk 0), set only where every number in the country fits, so
# a real number is never refused. None means "any plausible length".
# keep_zero: the leading 0 is part of the number abroad too (Italy), so it
# must not be dropped as a trunk prefix.
#
# Not listed? The visitor types the full number with a leading +, which is
# accepted for any country code.
# ---------------------------------------------------------------------------

Country = namedtuple("Country", "iso name dial lengths example keep_zero")


def _c(iso, name, dial, lengths=None, example="", keep_zero=False):
    return Country(iso, name, dial, lengths, example, keep_zero)


# Shown first in the picker: where most enquiries come from.
COMMON_COUNTRIES = (
    _c("IN", "India", "91", (10, 10), "98765 43210"),
    _c("US", "United States", "1", (10, 10), "201 555 0123"),
    _c("GB", "United Kingdom", "44", (9, 10), "7400 123456"),
    _c("AE", "United Arab Emirates", "971", (8, 9), "50 123 4567"),
    _c("CA", "Canada", "1", (10, 10), "506 234 5678"),
    _c("AU", "Australia", "61", (9, 9), "412 345 678"),
)

OTHER_COUNTRIES = (
    _c("AF", "Afghanistan", "93", (9, 9)),
    _c("AR", "Argentina", "54", (10, 11)),
    _c("AT", "Austria", "43"),
    _c("BH", "Bahrain", "973", (8, 8)),
    _c("BD", "Bangladesh", "880", (8, 10)),
    _c("BE", "Belgium", "32", (8, 9)),
    _c("BT", "Bhutan", "975", (7, 8)),
    _c("BR", "Brazil", "55", (10, 11)),
    _c("CL", "Chile", "56", (9, 9)),
    _c("CN", "China", "86"),
    _c("CO", "Colombia", "57", (10, 10)),
    _c("CZ", "Czechia", "420", (9, 9)),
    _c("DK", "Denmark", "45", (8, 8)),
    _c("EG", "Egypt", "20", (8, 10)),
    _c("FI", "Finland", "358"),
    _c("FR", "France", "33", (9, 9)),
    _c("DE", "Germany", "49"),
    _c("GH", "Ghana", "233", (9, 9)),
    _c("GR", "Greece", "30", (10, 10)),
    _c("HK", "Hong Kong", "852", (8, 8)),
    _c("ID", "Indonesia", "62"),
    _c("IE", "Ireland", "353", (7, 9)),
    _c("IL", "Israel", "972", (8, 9)),
    _c("IT", "Italy", "39", keep_zero=True),
    _c("JP", "Japan", "81", (9, 10)),
    _c("KE", "Kenya", "254", (9, 9)),
    _c("KW", "Kuwait", "965", (8, 8)),
    _c("MY", "Malaysia", "60", (8, 10)),
    _c("MV", "Maldives", "960", (7, 7)),
    _c("MX", "Mexico", "52", (10, 10)),
    _c("NP", "Nepal", "977", (8, 10)),
    _c("NL", "Netherlands", "31", (9, 9)),
    _c("NZ", "New Zealand", "64", (8, 10)),
    _c("NG", "Nigeria", "234", (8, 10)),
    _c("NO", "Norway", "47", (8, 8)),
    _c("OM", "Oman", "968", (8, 8)),
    _c("PK", "Pakistan", "92", (9, 10)),
    _c("PH", "Philippines", "63", (8, 10)),
    _c("PL", "Poland", "48", (9, 9)),
    _c("PT", "Portugal", "351", (9, 9)),
    _c("QA", "Qatar", "974", (8, 8)),
    _c("RO", "Romania", "40", (9, 9)),
    _c("RU", "Russia", "7", (10, 10)),
    _c("SA", "Saudi Arabia", "966", (8, 9)),
    _c("SG", "Singapore", "65", (8, 8)),
    _c("ZA", "South Africa", "27", (9, 9)),
    _c("KR", "South Korea", "82", (8, 10)),
    _c("ES", "Spain", "34", (9, 9)),
    _c("LK", "Sri Lanka", "94", (9, 9)),
    _c("SE", "Sweden", "46"),
    _c("CH", "Switzerland", "41", (9, 9)),
    _c("TW", "Taiwan", "886", (8, 9)),
    _c("TZ", "Tanzania", "255", (9, 9)),
    _c("TH", "Thailand", "66", (8, 9)),
    _c("TR", "Turkey", "90", (10, 10)),
    _c("UG", "Uganda", "256", (9, 9)),
    _c("UA", "Ukraine", "380", (9, 9)),
    _c("VN", "Vietnam", "84", (9, 10)),
)

COUNTRIES = COMMON_COUNTRIES + OTHER_COUNTRIES
DEFAULT_COUNTRY = "IN"
_COUNTRY_BY_ISO = {c.iso: c for c in COUNTRIES}
# Country codes are prefix-free, so at most one code can start a number.
# Where two countries share a code (+1, +7) the first listed one wins; they
# share the same number rules anyway.
_COUNTRY_BY_DIAL = {}
for _country in COUNTRIES:
    _COUNTRY_BY_DIAL.setdefault(_country.dial, _country)

# E.164: at most 15 digits including the country code.
E164_MAX_DIGITS = 15
# Fallbacks when the country's own length is unknown.
NATIONAL_MIN_DIGITS = 6
INTERNATIONAL_MIN_DIGITS = 7

# Separators people type inside phone numbers; removed before parsing.
_PHONE_SEPARATORS_RE = re.compile(r"[\s().\-/]")
# ASCII digits only ([0-9], not \d, which also takes other scripts' digits
# that a wa.me link cannot use). Matches the browser-side check.
_PHONE_SHAPE_RE = re.compile(r"\+?[0-9]+")

PHONE_REQUIRED = "Please enter your WhatsApp number."
PHONE_CHARACTERS = "Please use digits only. Spaces, dashes and a leading + are fine."
PHONE_COUNTRY = "Please choose your country code."
PHONE_TOO_SHORT = "That number looks too short. Please enter the full number."
PHONE_TOO_LONG = "That number looks too long. Please check it."
PHONE_BAD_CODE = "Country codes never start with 0. Please check the number."


@dataclass(frozen=True)
class Phone:
    dial: str           # country code digits, "" when unknown
    national: str       # the rest of the number
    country_name: str   # "" when the code is not in COUNTRIES

    @property
    def digits(self):
        """Digits only, country code first: what wa.me links want."""
        return f"{self.dial}{self.national}"

    @property
    def e164(self):
        return f"+{self.digits}"

    @property
    def display(self):
        """Human-friendly: "+91 98765 43210", "+1 415 555 0123"."""
        if not self.dial:
            return self.e164
        n = self.national
        if self.dial == "91" and len(n) == 10:
            n = f"{n[:5]} {n[5:]}"
        elif self.dial == "1" and len(n) == 10:
            n = f"{n[:3]} {n[3:6]} {n[6:]}"
        return f"+{self.dial} {n}"


def _digit_rule_error(country, count):
    low, high = country.lengths
    expected = f"{low}" if low == high else f"{low} to {high}"
    return (
        f"{country.name} numbers have {expected} digits after +{country.dial}. "
        f"You entered {count}."
    )


def _finish(country, national):
    """Validate a national number against its country and build the Phone."""
    if country.lengths:
        low, high = country.lengths
        if not low <= len(national) <= high:
            return None, _digit_rule_error(country, len(national))
    elif len(national) < NATIONAL_MIN_DIGITS:
        return None, PHONE_TOO_SHORT
    if len(country.dial) + len(national) > E164_MAX_DIGITS:
        return None, PHONE_TOO_LONG
    return Phone(country.dial, national, country.name), None


def _strip_trunk(country, national):
    return national if country.keep_zero else national.lstrip("0")


def normalise_whatsapp(country_iso, raw):
    """Turn what the visitor typed into a checked international number.

    Returns ``(Phone, None)`` or ``(None, user_facing_error)``.

    Accepted shapes, all ending up as +919876543210 for India:
        98765 43210 / 098765-43210 / (98765) 43210   with the picker on India
        919876543210                                 code typed without the +
        +91 98765 43210 / 0091 98765 43210           any picker value: the
                                                     typed code wins
    """
    raw = (raw or "").strip()
    if not raw:
        return None, PHONE_REQUIRED
    if len(raw) > PHONE_RAW_MAX_LENGTH:
        return None, PHONE_TOO_LONG

    compact = _PHONE_SEPARATORS_RE.sub("", raw)
    if not _PHONE_SHAPE_RE.fullmatch(compact):
        return None, PHONE_CHARACTERS

    # A typed international prefix (+ or 00) overrides the picker.
    international = None
    if compact.startswith("+"):
        international = compact[1:]
    elif compact.startswith("00"):
        international = compact[2:]

    if international is not None:
        if not international:
            return None, PHONE_TOO_SHORT
        if international[0] == "0":
            return None, PHONE_BAD_CODE
        for size in (1, 2, 3):
            country = _COUNTRY_BY_DIAL.get(international[:size])
            if country:
                national = _strip_trunk(country, international[size:])
                return _finish(country, national)
        # A code not in our table: accept any plausible E.164 number.
        if len(international) < INTERNATIONAL_MIN_DIGITS:
            return None, PHONE_TOO_SHORT
        if len(international) > E164_MAX_DIGITS:
            return None, PHONE_TOO_LONG
        return Phone("", international, ""), None

    country = _COUNTRY_BY_ISO.get((country_iso or "").strip().upper())
    if not country:
        return None, PHONE_COUNTRY

    national = _strip_trunk(country, compact)
    # The country code typed without a "+", e.g. 919876543210 with India
    # picked. Only stripped when what is left is the right length, so a real
    # national number that happens to start with the same digits is kept.
    if (
        country.lengths
        and national.startswith(country.dial)
        and not country.lengths[0] <= len(national) <= country.lengths[1]
    ):
        rest = _strip_trunk(country, national[len(country.dial):])
        if country.lengths[0] <= len(rest) <= country.lengths[1]:
            national = rest
    return _finish(country, national)


# ---------------------------------------------------------------------------
# The whole submission.
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class Lead:
    service: Choice
    service_note: str   # only for "Other"; "" otherwise
    size: Choice
    name: str
    phone: Phone

    @property
    def first_name(self):
        return self.name.split()[0]

    @property
    def service_label(self):
        """"Website", or "Other: a Shopify plugin" when Other was picked."""
        if self.service.value == OTHER and self.service_note:
            return f"Other: {self.service_note}"
        return self.service.label

    @property
    def service_phrase(self):
        """How a sentence refers to the request ("a website")."""
        if self.service.value == OTHER and self.service_note:
            return f"“{self.service_note}”"
        return self.service.phrase


def _squash(value):
    """Trim and collapse all whitespace (newlines included) to single spaces.

    Keeps names one line, which also keeps them safe in the email subject.
    """
    return " ".join((value or "").split())


def clean_lead(data):
    """Validate a posted enquiry.

    *data* is any mapping with .get (request.POST). Returns ``(Lead, {})``
    when everything is fine, or ``(None, errors)`` where *errors* maps each
    bad field to a user-facing message, in step order.
    """
    errors = {}

    service = _SERVICE_BY_VALUE.get((data.get("service") or "").strip())
    note = ""
    if not service:
        errors["service"] = "Please choose what you need."
    elif service.value == OTHER:
        note = _squash(data.get("service_other"))
        if not note:
            errors["service_other"] = "Please tell me briefly what you need."
        elif len(note) > OTHER_NOTE_MAX_LENGTH:
            errors["service_other"] = (
                f"Please keep this under {OTHER_NOTE_MAX_LENGTH} characters. "
                "We can go into detail on WhatsApp."
            )
        elif contains_link(note):
            errors["service_other"] = (
                "Please describe it without links or URLs. "
                "You can share links after we connect."
            )

    size = _SIZE_BY_VALUE.get((data.get("size") or "").strip())
    if not size:
        errors["size"] = "Please choose how big the project is."

    name = _squash(data.get("name"))
    if not name:
        errors["name"] = "Please enter your name."
    elif len(name) > NAME_MAX_LENGTH:
        errors["name"] = f"Please keep your name under {NAME_MAX_LENGTH} characters."
    elif not any(ch.isalpha() for ch in name):
        errors["name"] = "Please enter your name."
    elif contains_link(name):
        errors["name"] = "Please enter a real name without any links or URLs."

    phone, phone_error = normalise_whatsapp(
        data.get("whatsapp_country"), data.get("whatsapp")
    )
    if phone_error:
        errors["whatsapp"] = phone_error

    if errors:
        return None, errors
    return Lead(service=service, service_note=note, size=size, name=name, phone=phone), {}


def countries_for_js():
    """The dial-code table in the shape index.js reads (via json_script)."""
    return [
        {
            "iso": c.iso,
            "name": c.name,
            "dial": c.dial,
            "min": c.lengths[0] if c.lengths else None,
            "max": c.lengths[1] if c.lengths else None,
            "example": c.example,
            "keepZero": c.keep_zero,
        }
        for c in COUNTRIES
    ]
