from django.utils import timezone


def get_year(request):
    """Expose the current year to every template as {{ year }}."""
    return {"year": timezone.localdate().year}
