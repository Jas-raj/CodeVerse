# CodeVerse developer guide

This guide explains the current Django implementation. For a beginner setup, use [README.md](README.md); for project history and limitations, see [context.md](context.md).

## How a request becomes a page

1. The browser requests a URL, such as `/posts/1/`.
2. `django_app/codeverse/urls.py` handles admin and authentication routes, then includes `blog/urls.py`.
3. `blog/urls.py` maps a URL to a function in `blog/views.py`.
4. The view checks permissions, uses forms for input validation and models for database operations, then renders a template or redirects.
5. Django combines the template with data and sends HTML to the browser. CSS and images are served as static assets; user uploads are media.

Examples: creating a post goes from `posts/new/` to `create_post`, `PostForm`, `Post`, and the post detail template. A reaction goes through a POST-only route and changes the corresponding many-to-many relation. Category filtering uses `?category=<id>`; `?mine=1` additionally restricts results to the signed-in author.

## Main files and folders

| Path | Purpose |
| --- | --- |
| `django_app/manage.py` | Django command entry point: migrate, runserver, test, and other management commands. |
| `django_app/requirements.txt` | Supported dependency ranges for Django and Pillow. |
| `django_app/codeverse/settings.py` | Apps, middleware, SQLite, authentication, static/media and environment-based settings, including SMTP. |
| `django_app/codeverse/urls.py` | Admin, login, logout, password change, blog routes and development media routing. |
| `django_app/codeverse/wsgi.py` | WSGI entry point for a compatible application server. |
| `django_app/blog/models.py` | Category, Post, Profile and Comment data models. Django supplies the User model. |
| `django_app/blog/forms.py` | Signup, email login, post, profile, comment and contact validation. |
| `django_app/blog/views.py` | Request handling, authorization, filtering, reactions, contact delivery and redirects. |
| `django_app/blog/urls.py` | Maps site paths to blog views. |
| `django_app/blog/admin.py` | Registers Category, Post and Profile with Django admin; Django provides User admin. |
| `django_app/blog/apps.py` | Django application configuration. |
| `django_app/blog/tests.py` | Automated flow and stylesheet tests. |
| `django_app/blog/migrations/` | Versioned database changes; applied migrations are recorded in the database. |
| `django_app/blog/templates/blog/` | Server-rendered HTML templates listed below. |
| `django_app/blog/static/blog/` | CSS, CodeVerse logo and default post image. |
| `django_app/compose.yaml`, `Dockerfile` | Local-development container and persistent data volume configuration. |
| `.github/workflows/django.yml` | CI configuration for Python 3.14, migration check and tests when committed and run by GitHub. |
| `django_app/.gitignore`, `.dockerignore` | Files excluded from Git and Docker build context respectively. |

`__init__.py` files mark Python packages. `.venv`, `db.sqlite3` and `media` are local runtime data, not source to copy into Git.

### Templates

| Template | Responsibility |
| --- | --- |
| `base.html` | Shared page structure, navigation, CSS and authentication links. |
| `home.html` | Banner, category and own-post filters, post cards and reaction counts. |
| `login.html` | Email login form. |
| `form.html` | Shared form layout for registration, post creation and password changes. |
| `post.html` | Post, author-only delete link, reactions and comments. |
| `delete_post.html` | Confirmation before author-only deletion. |
| `profile.html` | Profile display and editing. |
| `contact.html` | Contact form, configuration warning and delivery feedback. |

## Data model

- **User**: Django's built-in user, with a password hash. Signup uses the normalized email as both username and email. Django sessions maintain login state.
- **Profile**: one-to-one with a user; gender, about and optional image. The profile view creates a missing profile when needed.
- **Category**: unique name and optional description. A referenced category cannot be deleted while posts use it (`PROTECT`).
- **Post**: author, optional category, title, content, optional code/image and creation time. Posts sort newest first. Likes and dislikes are separate many-to-many relations to users.
- **Comment**: post, author, text and creation time. Comments sort oldest first.

Images are validated as PNG, JPEG or GIF with a maximum size of 5 MB and saved with generated names under the selected media root. An absent post image uses the bundled default image. Deleting a post cascades to its comments and reaction relationships, but not its uploaded file.

## Important workflows

- **Registration/login:** `RegistrationForm` validates data, saves user and profile atomically, and logs in the new user. The email check is against username, not every existing email field; see [context.md](context.md).
- **Creating/deleting:** `create_post` assigns the logged-in user as author. `delete_post` looks up by both post ID and current author; GET shows confirmation and POST deletes.
- **Reactions:** POST-only, login-protected views remove the opposite reaction when setting one and use a transaction. The home page calculates each reaction count in a separate correlated subquery, avoiding multiplying likes by dislikes.
- **Comments:** POST-only, login-protected; invalid input re-renders the detail page with errors. Django templates escape user content.
- **Contact:** A validated form is sent through Django email using a configured sender and recipient; the visitor is Reply-To. No contact messages are persisted by this view. The default SMTP transport and timeout are configured in settings.
- **Security basics:** Django's authentication, password validators and CSRF middleware are enabled. These are not a complete production security review; the public contact form has no abuse protection.

## Database migrations

| Migration | Purpose |
| --- | --- |
| `0001_initial` | Category, Post, Profile and likes. |
| `0002_comment` | Comment model. |
| `0003_starter_categories` | Adds three starter category labels if absent. |
| `0004_post_dislikes` | Adds a separate dislikes relation; it does not replace likes. |

Changing a model may require `makemigrations` followed by `migrate`. The first writes migration source files; the second changes the selected database. Review generated migrations and back up existing data before applying them. Use [TESTING.md](TESTING.md) to check migration consistency without targeting the real database.

## Configuration and deployment

`settings.py` reads `DJANGO_SECRET_KEY`, `DJANGO_DEBUG`, `DJANGO_PRODUCTION`, `DJANGO_ALLOWED_HOSTS`, `CODEVERSE_DB_PATH`, `CODEVERSE_MEDIA_ROOT` and the email variables documented in [README.md](README.md). Local `DEBUG=true` enables development media serving. Explicit production mode rejects debug and enables HTTPS redirects and secure session/CSRF cookies, but is not a complete deployment configuration. The Compose volume uses `/data` inside the container and is separate from the host database.

For production, plan HTTPS, a suitable server, secure cookies and secrets, allowed hosts, safe static/media hosting, backups, email reset and abuse controls. Do not treat the current dev server or container as a production deployment.
