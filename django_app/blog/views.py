import logging
import re
import smtplib

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import login
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import redirect_to_login
from django.core.files.storage import default_storage
from django.core.mail import BadHeaderError, EmailMessage
from django.db import IntegrityError, transaction
from django.db.models import Count, IntegerField, OuterRef, Subquery, Value
from django.db.models.functions import Coalesce
from django.http import FileResponse, Http404, HttpResponseNotAllowed
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_http_methods, require_POST

from .forms import CommentForm, ContactForm, PostForm, ProfileForm, RegistrationForm, email_is_registered
from .models import Category, Post, Profile

logger = logging.getLogger(__name__)


def uploaded_image(request, filename):
    match = re.fullmatch(r"([a-f0-9]{32})\.(png|jpe?g|gif)", filename)
    if not match:
        raise Http404

    image_name = f"images/{filename}"
    if not (
        Profile.objects.filter(image=image_name).exists()
        or Post.objects.filter(image=image_name).exists()
    ):
        raise Http404

    try:
        image = default_storage.open(image_name)
    except FileNotFoundError:
        raise Http404 from None

    extension = match.group(2)
    content_type = "image/jpeg" if extension in {"jpg", "jpeg"} else f"image/{extension}"
    return FileResponse(image, content_type=content_type)


def home(request):
    likes = Post.likes.through.objects.filter(post_id=OuterRef("pk")).order_by().values("post_id").annotate(
        total=Count("pk"),
    ).values("total")
    dislikes = Post.dislikes.through.objects.filter(post_id=OuterRef("pk")).order_by().values("post_id").annotate(
        total=Count("pk"),
    ).values("total")
    posts = Post.objects.select_related("author", "category").annotate(
        like_count=Coalesce(Subquery(likes, output_field=IntegerField()), Value(0)),
        dislike_count=Coalesce(Subquery(dislikes, output_field=IntegerField()), Value(0)),
    )
    mine = request.GET.get("mine") == "1"
    if mine:
        if not request.user.is_authenticated:
            return redirect_to_login(request.get_full_path())
        posts = posts.filter(author=request.user)
    categories = Category.objects.filter(post__isnull=False)
    if mine:
        categories = categories.filter(post__author=request.user)
    category_id = request.GET.get("category")
    category = None
    if category_id:
        if not category_id.isascii() or not category_id.isdigit() or len(category_id) > 18:
            raise Http404("Category not found.")
        category = get_object_or_404(Category, pk=category_id)
        posts = posts.filter(category=category)
    return render(request, "blog/home.html", {
        "posts": posts, "categories": categories.distinct(), "selected_category": category, "mine": mine,
    })


def register(request):
    form = RegistrationForm(request.POST if request.method == "POST" else None)
    if request.method == "POST" and form.is_valid():
        try:
            user = form.save()
        except IntegrityError:
            if not email_is_registered(form.cleaned_data["email"]):
                raise
            form.add_error("email", "An account with this email already exists.")
        else:
            login(request, user)
            return redirect("home")
    return render(request, "blog/form.html", {"form": form, "title": "Register", "submit_label": "Sign up"})


def post_detail(request, pk):
    post = get_object_or_404(Post.objects.select_related("author", "category"), pk=pk)
    return render(request, "blog/post.html", {
        "post": post,
        "comments": post.comments.select_related("author"),
        "comment_form": CommentForm(),
        "liked": request.user.is_authenticated and post.likes.filter(pk=request.user.pk).exists(),
        "disliked": request.user.is_authenticated and post.dislikes.filter(pk=request.user.pk).exists(),
    })


@login_required
def create_post(request):
    form = PostForm(request.POST if request.method == "POST" else None, request.FILES or None)
    if request.method == "POST" and form.is_valid():
        post = form.save(commit=False)
        post.author = request.user
        post.save()
        return redirect("post_detail", pk=post.pk)
    return render(request, "blog/form.html", {"form": form, "title": "Create post", "submit_label": "Post"})


@login_required
def delete_post(request, pk):
    post = get_object_or_404(Post, pk=pk, author=request.user)
    if request.method == "POST":
        post.delete()
        return redirect("home")
    if request.method != "GET":
        return HttpResponseNotAllowed(["GET", "POST"])
    return render(request, "blog/delete_post.html", {"post": post})


@login_required
@require_POST
def add_comment(request, pk):
    post = get_object_or_404(Post.objects.select_related("author", "category"), pk=pk)
    form = CommentForm(request.POST)
    if form.is_valid():
        comment = form.save(commit=False)
        comment.post = post
        comment.author = request.user
        comment.save()
        return redirect("post_detail", pk=pk)
    return render(request, "blog/post.html", {
        "post": post,
        "comments": post.comments.select_related("author"),
        "comment_form": form,
        "liked": post.likes.filter(pk=request.user.pk).exists(),
        "disliked": post.dislikes.filter(pk=request.user.pk).exists(),
    }, status=400)


@login_required
@require_POST
def toggle_like(request, pk):
    with transaction.atomic():
        post = get_object_or_404(Post.objects.select_for_update(), pk=pk)
        if post.likes.filter(pk=request.user.pk).exists():
            post.likes.remove(request.user)
        else:
            post.dislikes.remove(request.user)
            post.likes.add(request.user)
    return redirect("post_detail", pk=pk)


@login_required
@require_POST
def toggle_dislike(request, pk):
    with transaction.atomic():
        post = get_object_or_404(Post.objects.select_for_update(), pk=pk)
        if post.dislikes.filter(pk=request.user.pk).exists():
            post.dislikes.remove(request.user)
        else:
            post.likes.remove(request.user)
            post.dislikes.add(request.user)
    return redirect("post_detail", pk=pk)


@login_required
def profile(request):
    profile, _ = Profile.objects.get_or_create(user=request.user)
    form = ProfileForm(request.POST if request.method == "POST" else None, request.FILES or None, instance=profile)
    if request.method == "POST" and form.is_valid():
        form.save()
        messages.success(request, "Your profile has been updated.")
        return redirect("profile")
    return render(request, "blog/profile.html", {
        "profile": profile,
        "form": form,
        "editing": request.method == "POST" or request.GET.get("edit") == "1",
    })


@require_http_methods(["GET", "POST"])
def contact(request):
    configured = bool(settings.EMAIL_HOST and settings.DEFAULT_FROM_EMAIL and settings.CONTACT_EMAIL_TO)
    form = ContactForm(request.POST if request.method == "POST" else None)
    if request.method == "POST":
        if not configured:
            return render(request, "blog/contact.html", {
                "form": form, "configured": False,
            }, status=503)
        if form.is_valid():
            data = form.cleaned_data
            email = EmailMessage(
                subject=data["subject"],
                body=f"From: {data['name']}\nEmail: {data['email']}\n\n{data['message']}",
                from_email=settings.DEFAULT_FROM_EMAIL,
                to=[settings.CONTACT_EMAIL_TO],
                reply_to=[data["email"]],
            )
            try:
                sent = email.send()
            except (OSError, smtplib.SMTPException, BadHeaderError):
                logger.error("Contact message delivery failed.")
                form.add_error(None, "Could not send your message. Please try again later.")
            else:
                if sent == 1:
                    messages.success(request, "Your message has been sent.")
                    return redirect("contact")
                logger.error("Contact message was not accepted by the email backend.")
                form.add_error(None, "Could not send your message. Please try again later.")
            return render(request, "blog/contact.html", {"form": form, "configured": True}, status=503)
    return render(request, "blog/contact.html", {"form": form, "configured": configured})
