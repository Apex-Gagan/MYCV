from django.contrib import admin
from .models import *

# Register your models here.
admin.site.register(Project)
admin.site.register(Contact)
admin.site.register(Experience)


@admin.register(Testimonial)
class TestimonialAdmin(admin.ModelAdmin):
    list_display = ("name", "designation", "company", "is_published", "created_at")
    list_filter = ("is_published", "created_at")
    list_editable = ("is_published",)
    search_fields = ("name", "designation", "company", "feedback")
    readonly_fields = ("created_at",)
    ordering = ("-created_at",)
