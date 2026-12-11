from django.contrib import admin

from .models import Category, Post, Profile

admin.site.register([Category, Post, Profile])
