from pathlib import Path

from django.contrib.auth import get_user_model
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand, CommandError

from blog.models import Category, Post


DEMO_AUTHOR_USERNAME = "codeverse-demo-author"
DEMO_AUTHOR_EMAIL = "demo@codeverse.invalid"
DEMO_IMAGE_NAME = "images/28a3c5a9f38a4ae0a061b7841799f2d1.jpg"
DEMO_IMAGE_SOURCE = "demo-web-design.jpg"

DEMO_POSTS = (
    {
        "category": "Web Development",
        "description": "How a browser request becomes a Django page.",
        "title": "From Browser Request to Django Page",
        "content": (
            "A web page is the result of a small conversation. The browser requests a URL, "
            "Django matches it to a view, the view gathers data, and a template turns that "
            "data into HTML. Keeping those jobs separate makes a project easier to understand "
            "and change.\n\n"
            "For example, a view can load recent posts and pass them to a template. The "
            "template decides how to present them, while the model describes what a post "
            "contains. When something goes wrong, this structure gives you a clear place to "
            "start investigating."
        ),
        "code": (
            "def latest_posts(request):\n"
            "    posts = Post.objects.order_by('-created_at')[:5]\n"
            "    return render(request, 'blog/home.html', {'posts': posts})"
        ),
    },
    {
        "category": "Python",
        "description": "A practical guide to lists, tuples, and choosing between them.",
        "title": "Python Lists and Tuples: Pick the Right Sequence",
        "content": (
            "Lists and tuples both keep values in order. A list is useful when the collection "
            "will change, such as items a visitor adds to a reading list. A tuple is a good "
            "fit for a small fixed group of values, such as coordinates or a pair of dimensions.\n\n"
            "Choosing the type that matches your intent helps readers understand how the data "
            "should be used. You can still loop over either sequence in the same straightforward "
            "way."
        ),
        "code": (
            "tasks = ['read', 'practice', 'build']\n"
            "tasks.append('review')\n\n"
            "screen_size = (1440, 900)\n"
            "width, height = screen_size"
        ),
    },
    {
        "category": "Web Development",
        "description": "Why server-side validation matters even when a form looks correct.",
        "title": "Validate Form Data on the Server",
        "content": (
            "Browser checks make forms friendlier, but they are not a security boundary: "
            "requests can be sent without using the page at all. The server must validate "
            "every value before saving it.\n\n"
            "Django forms keep validation close to the fields that need it. They can reject "
            "missing or malformed input, show useful messages, and ensure invalid data never "
            "reaches the database. Keep the error clear so a visitor knows how to correct it."
        ),
        "code": (
            "class ContactForm(forms.Form):\n"
            "    email = forms.EmailField()\n"
            "    message = forms.CharField(max_length=2000)"
        ),
    },
    {
        "category": "APIs and Data",
        "description": "How APIs use JSON to exchange structured information.",
        "title": "APIs and JSON: A Simple Data Exchange",
        "content": (
            "An API lets two programs exchange information through a defined interface. "
            "Many web APIs send JSON, a text format made from objects, arrays, strings and "
            "numbers. The client can request a resource, and the server responds with data "
            "that the client can display or process.\n\n"
            "A good API response should be predictable. Use clear field names, return an "
            "appropriate status code, and handle missing or invalid input deliberately."
        ),
        "code": (
            "{\n"
            '  "title": "Getting started with APIs",\n'
            '  "published": true,\n'
            '  "tags": ["web", "beginner"]\n'
            "}"
        ),
    },
    {
        "category": "Databases",
        "description": "What migrations do and why they should be reviewed.",
        "title": "Database Migrations: Change Schemas Safely",
        "content": (
            "As an application grows, its data model changes too. A migration records a "
            "database schema change as a versioned step, so development, testing and deployment "
            "can apply the same change in a known order.\n\n"
            "Before applying a migration to important data, inspect what it will do and keep "
            "a backup. Schema migrations do not automatically create a backup, and a data "
            "migration should be written carefully so it can handle the records already present."
        ),
        "code": "python manage.py makemigrations\npython manage.py migrate",
    },
    {
        "category": "Developer Workflow",
        "description": "Small Git habits that make collaboration and troubleshooting easier.",
        "title": "A Clear Git Workflow for Small Projects",
        "content": (
            "A useful commit tells one small story: it groups related changes and explains "
            "their purpose. Before committing, inspect the changed files and run the relevant "
            "tests. This catches accidental edits and makes later troubleshooting easier.\n\n"
            "Keep secrets, local databases and uploaded files out of version control. Commit "
            "the code and migrations needed to recreate the application, not private or "
            "machine-specific data."
        ),
        "code": "git status\ngit diff --check\ngit add path/to/related-files\ngit commit -m \"Describe the change\"",
    },
    {
        "category": "Web Development",
        "description": "A visual introduction to responsive page layouts.",
        "title": "Designing a Page That Adapts to Every Screen",
        "content": (
            "A responsive page rearranges its content to suit the space available. Start "
            "with a clear reading order, use flexible widths, and let a grid move from one "
            "column on a phone to several columns on a larger screen.\n\n"
            "The best check is to try the page at different viewport sizes. Make sure text "
            "stays readable, controls remain easy to reach, and images do not force the page "
            "to scroll sideways."
        ),
        "code": (
            ".post-grid {\n"
            "    display: grid;\n"
            "    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));\n"
            "    gap: 1.5rem;\n"
            "}"
        ),
        "image": DEMO_IMAGE_NAME,
    },
)


class Command(BaseCommand):
    help = "Create repeatable sample posts for the public demo."

    def handle(self, *args, **options):
        User = get_user_model()
        author, created = User.objects.get_or_create(
            username=DEMO_AUTHOR_USERNAME,
            defaults={
                "email": DEMO_AUTHOR_EMAIL,
                "first_name": "CodeVerse Demo",
                "is_active": False,
            },
        )
        if not created and (
            author.email != DEMO_AUTHOR_EMAIL
            or author.is_active
            or author.is_staff
            or author.is_superuser
        ):
            raise CommandError(
                f"The reserved demo username {DEMO_AUTHOR_USERNAME!r} belongs to another account."
            )
        if created:
            author.set_unusable_password()
            author.save(update_fields=["password"])

        image_name = self.ensure_demo_image()
        created_count = 0
        for item in DEMO_POSTS:
            category, _ = Category.objects.get_or_create(
                name=item["category"],
                defaults={"description": item["description"]},
            )
            _, was_created = Post.objects.get_or_create(
                author=author,
                title=item["title"],
                defaults={
                    "category": category,
                    "content": item["content"],
                    "code": item["code"],
                    "image": image_name if item.get("image") else "",
                },
            )
            created_count += int(was_created)

        self.stdout.write(f"Demo content ready: {created_count} posts added.")

    def ensure_demo_image(self):
        if default_storage.exists(DEMO_IMAGE_NAME):
            return DEMO_IMAGE_NAME

        source_path = Path(__file__).resolve().parents[2] / "static" / "blog" / DEMO_IMAGE_SOURCE
        if not source_path.is_file():
            raise CommandError(f"Demo image is missing: {source_path}")

        with source_path.open("rb") as source:
            return default_storage.save(DEMO_IMAGE_NAME, ContentFile(source.read()))
