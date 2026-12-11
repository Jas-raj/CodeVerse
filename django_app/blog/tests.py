import os
from io import BytesIO, StringIO
from importlib import import_module
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import urlopen

from PIL import Image
from django.apps import apps
from django.contrib.staticfiles.testing import StaticLiveServerTestCase
from django.contrib.auth.models import User
from django.core import mail
from django.core.exceptions import ImproperlyConfigured
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.db import IntegrityError, connection
from django.templatetags.static import static
from django.test import Client, TestCase, override_settings
from django.urls import reverse

from .models import Category, Comment, Post, Profile


class StylesheetTests(StaticLiveServerTestCase):
    def test_stylesheet_is_served(self):
        with urlopen(f"{self.live_server_url}/static/blog/style.css") as response:
            self.assertEqual(response.status, 200)
            self.assertIn(b".codeverse-nav", response.read())


class DemoContentCommandTests(TestCase):
    def test_seed_command_creates_seven_visible_posts_once(self):
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            call_command("seed_demo_content", stdout=StringIO())
            call_command("seed_demo_content", stdout=StringIO())

            posts = Post.objects.filter(author__username="codeverse-demo-author")
            self.assertEqual(posts.count(), 7)
            self.assertFalse(posts.first().author.is_active)
            self.assertFalse(posts.first().author.has_usable_password())

            image_post = posts.get(title="Designing a Page That Adapts to Every Screen")
            self.assertTrue(image_post.image)
            image_response = self.client.get(image_post.image.url)
            self.assertEqual(image_response.status_code, 200)
            self.assertEqual(image_response["Content-Type"], "image/jpeg")
            image_response.close()

            response = self.client.get(reverse("home"))
            for post in posts:
                self.assertContains(response, post.title)
            self.assertNotContains(response, "Data Structures")
            self.assertNotContains(response, "HTML/CSS/")

    def test_seeded_posts_work_with_category_and_mine_filters(self):
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media):
            call_command("seed_demo_content", stdout=StringIO())
            posts = Post.objects.filter(author__username="codeverse-demo-author")
            all_titles = set(posts.values_list("title", flat=True))

            for category in Category.objects.filter(post__author__username="codeverse-demo-author").distinct():
                matching_titles = set(posts.filter(category=category).values_list("title", flat=True))
                response = self.client.get(reverse("home"), {"category": category.pk})
                for title in matching_titles:
                    self.assertContains(response, title)
                for title in all_titles - matching_titles:
                    self.assertNotContains(response, title)

            user = User.objects.create_user(username="reader", password="Safe-password-456!")
            python_category = Category.objects.get(name="Python")
            own_post = Post.objects.create(
                author=user, category=python_category, title="My Python Notes", content="My post."
            )
            self.client.force_login(user)
            response = self.client.get(reverse("home"), {
                "mine": "1",
                "category": python_category.pk,
            })
            self.assertContains(response, own_post.title)
            self.assertNotContains(response, "Python Lists and Tuples: Pick the Right Sequence")
            self.assertNotContains(response, "Designing a Page That Adapts to Every Screen")
            self.assertContains(response, f'href="?category={python_category.pk}&amp;mine=1"')
            self.assertEqual(list(response.context["categories"]), [python_category])


class CodeVerseFlowTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="writer@example.com", email="writer@example.com", password="Safe-password-983!"
        )
        self.category = Category.objects.create(name="Python")

    def test_registration_hashes_password_and_email_login_is_case_insensitive(self):
        response = self.client.post(reverse("register"), {
            "email": "New@Example.com",
            "name": "New writer",
            "gender": "female",
            "about": "Hello",
            "password1": "Strong-password-873!",
            "password2": "Strong-password-873!",
        })
        self.assertRedirects(response, reverse("home"))
        user = User.objects.get(username="new@example.com")
        self.assertNotEqual(user.password, "Strong-password-873!")
        self.assertTrue(user.check_password("Strong-password-873!"))
        self.assertEqual(user.profile.about, "Hello")
        self.client.post(reverse("logout"))
        response = self.client.post(reverse("login"), {
            "username": "NEW@example.com", "password": "Strong-password-873!"
        })
        self.assertRedirects(response, reverse("home"))

    def test_duplicate_email_is_rejected(self):
        response = self.client.post(reverse("register"), {
            "email": "WRITER@example.com", "name": "Duplicate",
            "password1": "Strong-password-873!", "password2": "Strong-password-873!",
        })
        self.assertContains(response, "An account with this email already exists.")
        self.assertEqual(User.objects.count(), 1)

    def test_registration_allows_repeated_names_with_unique_emails(self):
        self.user.first_name = "Same Name"
        self.user.save()
        response = self.client.post(reverse("register"), {
            "email": "new@example.com", "name": "Same Name",
            "password1": "Strong-password-873!", "password2": "Strong-password-873!",
        })
        self.assertRedirects(response, reverse("home"))
        self.assertEqual(User.objects.filter(first_name="Same Name").count(), 2)

    def test_duplicate_email_is_rejected_when_it_differs_from_existing_username(self):
        User.objects.create_user(
            username="legacy-account", email="legacy@example.com", password="Safe-password-983!"
        )
        response = self.client.post(reverse("register"), {
            "email": "LEGACY@example.com", "name": "Another Name",
            "password1": "Strong-password-873!", "password2": "Strong-password-873!",
        })
        self.assertContains(response, "An account with this email already exists.")
        self.assertEqual(User.objects.count(), 2)

    def test_registration_reports_duplicate_email_conflict_during_save(self):
        def create_conflicting_account(form, commit=True):
            email = form.cleaned_data["email"]
            User.objects.create_user(username=email, email=email, password="Safe-password-983!")
            raise IntegrityError("UNIQUE constraint failed: auth_user.username")

        with patch("blog.views.RegistrationForm.save", autospec=True, side_effect=create_conflicting_account):
            response = self.client.post(reverse("register"), {
                "email": "race@example.com", "name": "Race",
                "password1": "Strong-password-873!", "password2": "Strong-password-873!",
            })
        self.assertContains(response, "An account with this email already exists.")
        self.assertTrue(User.objects.filter(username="race@example.com").exists())

    def test_post_category_and_like_flow(self):
        self.assertEqual(self.client.get(reverse("create_post")).status_code, 302)
        self.client.force_login(self.user)
        response = self.client.post(reverse("create_post"), {
            "title": "First post", "content": "<script>alert(1)</script>",
            "code": "print('hello')", "category": self.category.pk,
        })
        post = Post.objects.get()
        self.assertRedirects(response, reverse("post_detail", args=[post.pk]))
        self.assertEqual(post.author, self.user)
        self.assertContains(self.client.get(reverse("home"), {"category": self.category.pk}), "First post")
        self.assertEqual(self.client.get(reverse("home"), {"category": "invalid"}).status_code, 404)
        self.assertEqual(self.client.get(reverse("home"), {"category": "9" * 100}).status_code, 404)
        self.assertContains(self.client.get(reverse("post_detail", args=[post.pk])), "&lt;script&gt;")
        self.assertEqual(self.client.get(reverse("toggle_like", args=[post.pk])).status_code, 405)
        self.client.post(reverse("toggle_like", args=[post.pk]))
        self.assertTrue(post.likes.filter(pk=self.user.pk).exists())
        self.client.post(reverse("toggle_like", args=[post.pk]))
        self.assertFalse(post.likes.exists())

    def test_category_navigation_filters_posts_and_marks_selection(self):
        other_category = Category.objects.create(name="Java")
        Post.objects.create(author=self.user, category=self.category, title="Python post", content="Text")
        Post.objects.create(author=self.user, category=other_category, title="Java post", content="Text")

        response = self.client.get(reverse("home"), {"category": self.category.pk})
        self.assertContains(response, "Python post")
        self.assertNotContains(response, "Java post")
        self.assertContains(response, f'href="?category={self.category.pk}" aria-current="page"')
        self.assertContains(response, "Welcome To CodeVerse")
        self.assertContains(response, static("blog/style.css"))

        self.client.force_login(self.user)
        response = self.client.get(reverse("home"))
        self.assertContains(response, "Python post")
        self.assertContains(response, "Java post")
        self.assertNotContains(response, "Welcome To CodeVerse")
        self.assertContains(response, 'href="/" aria-current="page"')

    def test_profile_update_and_existing_image(self):
        with TemporaryDirectory() as media, override_settings(MEDIA_ROOT=media, DEBUG=False):
            self.client.force_login(self.user)
            image = BytesIO()
            Image.new("RGB", (2, 2)).save(image, format="PNG")
            response = self.client.post(reverse("profile"), {
                "name": "Writer", "email": "NEW@example.com", "gender": "female",
                "about": "Bio", "image": SimpleUploadedFile("avatar.png", image.getvalue(), "image/png"),
            })
            self.assertRedirects(response, reverse("profile"), fetch_redirect_response=False)
            self.user.refresh_from_db()
            self.assertEqual(self.user.username, "new@example.com")
            self.assertTrue(self.user.profile.image.name.endswith(".png"))
            response = self.client.get(reverse("profile"))
            self.assertContains(response, self.user.profile.image.url)
            image_response = self.client.get(self.user.profile.image.url)
            self.assertEqual(image_response.status_code, 200)
            self.assertEqual(image_response["Content-Type"], "image/png")
            image_response.close()
            self.assertContains(response, "Your profile has been updated.")
            self.assertContains(response, "Bio")
            response = self.client.post(reverse("profile"), {
                "name": "Writer", "email": "new@example.com", "gender": "female", "about": "Updated"
            })
            self.assertRedirects(response, reverse("profile"))
            self.user.profile.refresh_from_db()
            self.assertEqual(self.user.profile.about, "Updated")
            self.assertTrue(self.user.profile.image)
            self.assertContains(self.client.get(reverse("profile")), "Updated")

    def test_profile_displays_details_and_opens_edit_form(self):
        self.user.first_name = "Writer Name"
        self.user.save()
        Profile.objects.create(user=self.user, gender="female", about="Writing about Python")
        self.assertEqual(self.client.get(reverse("profile")).status_code, 302)
        self.client.force_login(self.user)

        response = self.client.get(reverse("profile"))
        for value in ("Writer Name", "writer@example.com", "female", "Writing about Python", "Registered", "Edit profile"):
            self.assertContains(response, value)
        self.assertContains(response, "profile-avatar")
        self.assertNotContains(response, 'name="email"')

        response = self.client.get(reverse("profile"), {"edit": "1"})
        self.assertContains(response, 'name="email"')
        self.assertContains(response, "Save changes")
        self.assertContains(response, "Change password")

    def test_invalid_profile_edit_keeps_form_and_saved_details(self):
        self.client.force_login(self.user)
        Profile.objects.create(user=self.user, about="Original")
        response = self.client.post(reverse("profile"), {
            "name": "", "email": "not-an-email", "about": "Changed",
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "Enter a valid email address")
        self.assertContains(response, 'name="email"')
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "writer@example.com")
        self.assertEqual(self.user.profile.about, "Original")

    def test_invalid_images_and_csrf_are_rejected(self):
        self.client.force_login(self.user)
        response = self.client.post(reverse("create_post"), {
            "title": "Post", "content": "Text",
            "image": SimpleUploadedFile("bad.png", b"not an image", "image/png"),
        })
        self.assertContains(response, "Upload a valid image")
        self.assertFalse(Post.objects.exists())
        image = BytesIO()
        Image.new("RGB", (2, 2)).save(image, format="PNG")
        response = self.client.post(reverse("create_post"), {
            "title": "Post", "content": "Text",
            "image": SimpleUploadedFile("large.png", image.getvalue() + b"x" * (5 * 1024 * 1024), "image/png"),
        })
        self.assertContains(response, "Images must be at most 5 MB.")
        self.assertFalse(Post.objects.exists())
        post = Post.objects.create(author=self.user, title="Test", content="Text")
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        self.assertEqual(client.post(reverse("toggle_like", args=[post.pk])).status_code, 403)
        self.assertFalse(post.likes.exists())

    def test_starter_categories_and_submit_labels_are_visible(self):
        response = self.client.get(reverse("register"))
        self.assertContains(response, ">Sign up</button>")
        self.assertContains(self.client.get(reverse("login")), ">Log in</button>")
        self.client.force_login(self.user)
        response = self.client.get(reverse("create_post"))
        for name in ("HTML/CSS/", "Java/Python/C/C++", "Data Structures"):
            self.assertContains(response, name)
        self.assertContains(response, ">Post</button>")

    def test_category_seed_preserves_existing_categories_and_is_repeatable(self):
        category = Category.objects.get(name="Data Structures")
        category.description = "Existing description"
        category.save()
        seed = import_module("blog.migrations.0003_starter_categories").add_starter_categories
        editor = SimpleNamespace(connection=connection)
        seed(apps, editor)
        seed(apps, editor)
        category.refresh_from_db()
        self.assertEqual(category.description, "Existing description")
        self.assertTrue(Category.objects.filter(name="Python").exists())
        self.assertEqual(Category.objects.filter(name="Data Structures").count(), 1)

    def test_comments_are_saved_validated_escaped_and_require_login(self):
        post = Post.objects.create(author=self.user, title="Test", content="Text")
        url = reverse("add_comment", args=[post.pk])
        self.assertEqual(self.client.post(url, {"content": "Hello"}).status_code, 302)
        self.assertFalse(Comment.objects.exists())
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(url).status_code, 405)
        self.assertEqual(self.client.post(url, {"content": "   "}).status_code, 400)
        self.assertEqual(self.client.post(url, {"content": "x" * 2001}).status_code, 400)
        self.assertFalse(Comment.objects.exists())
        response = self.client.post(url, {"content": "<script>alert(1)</script>"})
        self.assertRedirects(response, reverse("post_detail", args=[post.pk]))
        comment = Comment.objects.get()
        self.assertEqual(comment.author, self.user)
        self.assertEqual(comment.post, post)
        self.assertContains(self.client.get(reverse("post_detail", args=[post.pk])), "&lt;script&gt;")

        client = Client(enforce_csrf_checks=True)
        client.force_login(self.user)
        self.assertEqual(client.post(url, {"content": "Denied"}).status_code, 403)
        self.assertEqual(Comment.objects.count(), 1)

    def test_reactions_switch_toggle_and_display_counts(self):
        post = Post.objects.create(author=self.user, title="Test", content="Text")
        other = User.objects.create_user(username="other", password="Safe-password-456!")
        like_url = reverse("toggle_like", args=[post.pk])
        dislike_url = reverse("toggle_dislike", args=[post.pk])
        self.assertEqual(self.client.post(dislike_url).status_code, 302)
        self.assertFalse(post.dislikes.exists())
        self.client.force_login(self.user)
        url = reverse("post_detail", args=[post.pk])
        self.assertEqual(self.client.get(dislike_url).status_code, 405)
        post.likes.add(self.user, other)
        self.assertContains(self.client.get(url), 'aria-pressed="true">Like</button>')
        self.client.post(dislike_url)
        self.assertFalse(post.likes.filter(pk=self.user.pk).exists())
        self.assertTrue(post.dislikes.filter(pk=self.user.pk).exists())
        self.assertTrue(post.likes.filter(pk=other.pk).exists())
        self.assertContains(self.client.get(url), 'aria-pressed="true">Dislike</button>')
        self.assertContains(self.client.get(reverse("home")), "1 likes · 1 dislikes")
        self.client.post(dislike_url)
        self.assertFalse(post.dislikes.exists())
        self.client.post(dislike_url)
        self.client.post(like_url)
        self.assertTrue(post.likes.filter(pk=self.user.pk).exists())
        self.assertFalse(post.dislikes.exists())
        self.client.post(like_url)
        self.assertFalse(post.likes.filter(pk=self.user.pk).exists())
        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.force_login(self.user)
        self.assertEqual(csrf_client.post(dislike_url).status_code, 403)
        self.assertFalse(post.dislikes.exists())

    def test_posts_by_me_combines_with_category_and_requires_login(self):
        other = User.objects.create_user(username="other", password="Safe-password-456!")
        java = Category.objects.create(name="Java")
        Post.objects.create(author=self.user, category=self.category, title="My Python", content="Text")
        Post.objects.create(author=self.user, category=java, title="My Java", content="Text")
        Post.objects.create(author=other, category=self.category, title="Other Python", content="Text")
        url = reverse("home")
        self.assertEqual(self.client.get(url, {"mine": "1"}).status_code, 302)
        self.client.force_login(self.user)
        response = self.client.get(url, {"mine": "1"})
        self.assertContains(response, "My Python")
        self.assertContains(response, "My Java")
        self.assertNotContains(response, "Other Python")
        self.assertContains(response, f'href="?category={self.category.pk}&amp;mine=1"')
        response = self.client.get(url, {"mine": "1", "category": self.category.pk})
        self.assertContains(response, "My Python")
        self.assertNotContains(response, "My Java")
        self.assertNotContains(response, "Other Python")

    def test_home_reaction_counts_do_not_multiply(self):
        post = Post.objects.create(author=self.user, title="Test", content="Text")
        voters = [User.objects.create_user(username=f"voter{number}") for number in range(4)]
        post.likes.add(*voters[:2])
        post.dislikes.add(*voters[2:])
        self.assertContains(self.client.get(reverse("home")), "2 likes · 2 dislikes")

    def test_home_counts_avoid_reaction_join_fanout(self):
        post = Post.objects.create(author=self.user, title="Popular post", content="Text")
        voters = [User(username=f"voter{number}") for number in range(200)]
        User.objects.bulk_create(voters)
        post.likes.add(*voters[:100])
        post.dislikes.add(*voters[100:])
        Post.objects.create(author=self.user, title="No reactions", content="Text")
        one_like = Post.objects.create(author=self.user, title="One like", content="Text")
        one_like.likes.add(self.user)
        instructions = [0]

        def count_instructions():
            instructions[0] += 100
            return 0

        connection.ensure_connection()
        connection.connection.set_progress_handler(count_instructions, 100)
        try:
            response = self.client.get(reverse("home"))
        finally:
            connection.connection.set_progress_handler(None, 0)
        self.assertContains(response, "100 likes · 100 dislikes")
        self.assertContains(response, "0 likes · 0 dislikes")
        self.assertContains(response, "1 likes · 0 dislikes")
        self.assertLess(instructions[0], 200000)

    def test_production_settings_require_https_and_disable_debug(self):
        environment = {
            "DJANGO_SECRET_KEY": "test-only-settings-key",
            "DJANGO_PRODUCTION": "true",
            "DJANGO_DEBUG": "false",
            "EMAIL_USE_TLS": "true",
            "EMAIL_USE_SSL": "false",
        }
        settings_file = Path(__file__).resolve().parent.parent / "codeverse" / "settings.py"
        with patch.dict(os.environ, environment):
            production = run_path(settings_file)
            with patch.dict(os.environ, {"DJANGO_DEBUG": "true"}):
                with self.assertRaisesMessage(ImproperlyConfigured, "DJANGO_DEBUG must be false"):
                    run_path(settings_file)
            with patch.dict(os.environ, {"DJANGO_PRODUCTION": "invalid"}):
                with self.assertRaisesMessage(ImproperlyConfigured, "DJANGO_PRODUCTION must be true or false"):
                    run_path(settings_file)

        security = {name: production[name] for name in (
            "SECURE_SSL_REDIRECT", "SESSION_COOKIE_SECURE", "CSRF_COOKIE_SECURE",
        )}
        self.assertTrue(all(security.values()))
        with override_settings(**security):
            response = self.client.get(reverse("login"))
            self.assertEqual(response.status_code, 301)
            self.assertEqual(response["Location"], "https://testserver/login/")
            response = self.client.get(reverse("login"), secure=True)
            self.assertTrue(response.cookies["csrftoken"]["secure"])
            response = self.client.post(reverse("login"), {
                "username": "writer@example.com", "password": "Safe-password-983!",
            }, secure=True)
            self.assertTrue(response.cookies["sessionid"]["secure"])

        with patch.dict(os.environ, {**environment, "DJANGO_PRODUCTION": "false", "DJANGO_DEBUG": "true"}):
            local = run_path(settings_file)
        self.assertTrue(local["DEBUG"])
        self.assertFalse(local["SECURE_SSL_REDIRECT"])
        self.assertFalse(local["SESSION_COOKIE_SECURE"])
        self.assertFalse(local["CSRF_COOKIE_SECURE"])

    @override_settings(EMAIL_HOST="", DEFAULT_FROM_EMAIL="", CONTACT_EMAIL_TO="")
    def test_default_image_and_unconfigured_contact_form(self):
        post = Post.objects.create(author=self.user, title="No image", content="Text")
        for url in (reverse("home"), reverse("post_detail", args=[post.pk])):
            self.assertContains(self.client.get(url), static("blog/default-post.jpg"))
        response = self.client.get(reverse("contact"))
        for label in ("Your Name", "Your Email", "Subject", "Message", "Contact delivery is unavailable"):
            self.assertContains(response, label)
        self.assertContains(response, "<fieldset disabled>")
        self.assertEqual(self.client.post(reverse("contact"), {}).status_code, 503)

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        EMAIL_HOST="smtp.example.com", DEFAULT_FROM_EMAIL="sender@example.com",
        CONTACT_EMAIL_TO="contact@example.com",
    )
    def test_contact_validates_and_sends_to_configured_recipient(self):
        url = reverse("contact")
        data = {"name": "Reader", "email": "reader@example.com", "subject": "Hello", "message": "A message"}
        response = self.client.post(url, data)
        self.assertRedirects(response, url, fetch_redirect_response=False)
        self.assertContains(self.client.get(url), "Your message has been sent.")
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].from_email, "sender@example.com")
        self.assertEqual(mail.outbox[0].to, ["contact@example.com"])
        self.assertEqual(mail.outbox[0].reply_to, ["reader@example.com"])
        self.assertIn("A message", mail.outbox[0].body)
        for invalid in ({"email": "not-an-email"}, {"subject": "Hello\nBcc: other@example.com"}, {"message": ""}):
            response = self.client.post(url, {**data, **invalid})
            self.assertEqual(response.status_code, 200)
            self.assertTrue(response.context["form"].errors)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(Client(enforce_csrf_checks=True).post(url, data).status_code, 403)
        self.assertEqual(self.client.put(url).status_code, 405)

    @override_settings(EMAIL_HOST="smtp.example.com", DEFAULT_FROM_EMAIL="sender@example.com", CONTACT_EMAIL_TO="contact@example.com")
    def test_contact_reports_delivery_failure(self):
        data = {"name": "Reader", "email": "reader@example.com", "subject": "Hello", "message": "A message"}
        for outcome in (OSError("sensitive SMTP details"), 0):
            with self.subTest(outcome=type(outcome).__name__), patch("blog.views.EmailMessage.send") as send:
                if isinstance(outcome, Exception):
                    send.side_effect = outcome
                else:
                    send.return_value = outcome
                with self.assertLogs("blog.views", level="ERROR") as logs:
                    response = self.client.post(reverse("contact"), data)
                self.assertContains(response, "Could not send your message", status_code=503)
                self.assertNotIn("sensitive SMTP details", " ".join(logs.output))

    def test_only_author_can_confirm_and_delete_post(self):
        post = Post.objects.create(author=self.user, title="Author's post", content="Text")
        other = User.objects.create_user(username="other@example.com", password="Safe-password-456!")
        Comment.objects.create(post=post, author=other, content="A comment")
        post.likes.add(other)
        url = reverse("delete_post", args=[post.pk])
        detail = reverse("post_detail", args=[post.pk])

        self.assertNotContains(self.client.get(detail), "Delete post")
        self.assertEqual(self.client.post(url).status_code, 302)
        self.client.force_login(other)
        self.assertNotContains(self.client.get(detail), "Delete post")
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertEqual(self.client.post(url).status_code, 404)
        self.assertTrue(Post.objects.filter(pk=post.pk).exists())
        self.assertEqual(Comment.objects.filter(post=post).count(), 1)

        self.client.force_login(self.user)
        self.assertContains(self.client.get(detail), "Delete post")
        self.assertContains(self.client.get(url), "This cannot be undone.")
        self.assertTrue(Post.objects.filter(pk=post.pk).exists())
        self.assertEqual(self.client.put(url).status_code, 405)
        csrf_client = Client(enforce_csrf_checks=True)
        csrf_client.force_login(self.user)
        self.assertEqual(csrf_client.post(url).status_code, 403)
        self.assertTrue(Post.objects.filter(pk=post.pk).exists())
        self.assertRedirects(self.client.post(url), reverse("home"))
        self.assertFalse(Post.objects.filter(pk=post.pk).exists())
        self.assertFalse(Comment.objects.filter(post_id=post.pk).exists())
        self.assertFalse(other.liked_posts.filter(pk=post.pk).exists())
