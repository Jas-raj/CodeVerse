# Testing CodeVerse

This guide separates automated checks from manual checks. Setup and environment variables are in [README.md](README.md); implementation details are in [ARCHITECTURE.md](ARCHITECTURE.md).

## Before testing

1. Use the correct project and local virtual environment. Run commands below from `django_app`.
2. Set `DJANGO_SECRET_KEY` in the same terminal as described in the setup guide. Do not print or share it.
3. Automated tests use Django's isolated test database and temporary media where needed; they do not intentionally modify your existing app database. The commands below additionally point database configuration at a unique temporary path.
4. Manual website actions **do change the selected database and uploads**. Use a disposable local database and test accounts, or obtain approval and back up existing data first. Never test deletion against someone else's real posts.

## Automated suite on Windows

In PowerShell:

```powershell
$previousDbPath = $env:CODEVERSE_DB_PATH
$env:CODEVERSE_DB_PATH = Join-Path $env:TEMP ("codeverse-test-" + [guid]::NewGuid().ToString("N") + ".sqlite3")
.\.venv\Scripts\python.exe manage.py test blog
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
if ($null -eq $previousDbPath) {
    Remove-Item Env:CODEVERSE_DB_PATH -ErrorAction SilentlyContinue
} else {
    $env:CODEVERSE_DB_PATH = $previousDbPath
}
```

Read each command's result: a successful test run ends in `OK`; the migration check should say `No changes detected`. The test runner creates and destroys its test database. A temporary file may remain at the selected temporary path after management checks; it is not the application database. Restoring the environment variable does not delete files.

To run one existing test:

```powershell
.\.venv\Scripts\python.exe manage.py test blog.tests.CodeVerseFlowTests.test_reactions_switch_toggle_and_display_counts
```

Set a temporary `CODEVERSE_DB_PATH` first as above if you need the extra isolation. On macOS or Linux, use `.venv/bin/python` in place of the Windows executable and set variables using your shell's syntax.

## Automated coverage

The suite in `blog/tests.py` exercises:

- Registration, hashed passwords, normal duplicate signup and case-insensitive email login.
- Post creation, categories, filtering, image validation and default image.
- Profile display/update, images and invalid input.
- Comments, escaping, validation, authentication and CSRF.
- Separate reaction toggling/switching, counts, authentication and CSRF.
- A bounded SQLite query-work check for homepage reaction counts, and production HTTPS redirect and secure-cookie settings.
- Own-post filtering and author-only deletion with confirmation.
- Contact configuration, validation, delivery success/failure and CSRF. Email is sent to an in-memory backend or mocked; the tests do **not** contact a real SMTP server.
- Starter category seeding and local stylesheet serving.

On 2026-12-10, a source-only ZIP was extracted on the same Windows machine, a new virtual environment was installed using pip's cache, and a fresh database migrated. All 19 tests passed, the system check passed, and no missing migrations were detected. Browser checks covered signup and duplicate signup, login/logout and password change, posts and both default/uploaded images, filters, reactions, comments, profile editing, disabled unconfigured contact, and author-only deletion. The isolated database integrity, selected persisted records and uploaded file were checked.

This does not prove installation on the other system or a fresh download without cached packages. Real SMTP, Docker, remote CI, admin UI, full visual/accessibility coverage, production security and old-data migration were not verified in that transfer check. Repeat the checks on the target machine.

## Manual checklist

Use a disposable local database. Start the server as in [README.md](README.md), open `http://127.0.0.1:8000/`, and use two test accounts where indicated.

| Area | Action | Expected result |
| --- | --- | --- |
| Home | Open the site before logging in. | Latest posts and category links appear; signup/login are available. |
| Signup | Sign up with a new email and a strong test password. | You reach home signed in. The profile exists. |
| Duplicate | Sign up again with the same email, including different letter case. | Normal registration rejects it. This does not cover every admin-created username/email mismatch. |
| Login/logout | Log out, then log in using the same email in different case. | Login succeeds; logout returns to home. |
| Post | Select **Do post**, choose a category, enter title/content, and submit without an image. | The post appears with the default image. |
| Upload | Create another post with a small PNG or JPEG; optionally try an invalid/oversized file. | Valid image appears; invalid image is rejected. |
| Category | Select a category on home. | Only posts in that category appear. |
| Own posts | Sign in as each test user and select **Posts by me**, then a category. | Only that user's posts are shown and the category combines with the filter. |
| Reactions | On a post, select Like, Dislike, then Dislike again. | Like switches to dislike, then the dislike clears; counts update. |
| Comments | Add a comment while signed in; try an empty comment. | Valid text appears; empty input is rejected. |
| Profile | View and edit details and picture, then change the password. | Saved details appear; login works with the new password. |
| Delete permission | View user A's post as user B. | The delete option is absent; B cannot delete A's post. |
| Delete own | As A, open A's test post, select delete, and confirm. | The post and its comments/reactions disappear. The uploaded file is retained. |
| Contact without SMTP | Open Contact without SMTP configuration. | The form explains that delivery is unavailable. |
| Contact with SMTP | Only with permission and a test mailbox, configure a provider and submit a test message. | A success message appears and the intended mailbox receives it. This sends a real external email. |
| Admin | Log in to `/admin/` with a local superuser and inspect a test category/post. | Records reflect the selected database. |

For checks involving CSRF, invalid requests or precise permissions, use the automated tests rather than trying to bypass browser protections.

## CI

The workflow in `.github/workflows/django.yml` installs dependencies on Python 3.14, checks migrations and runs Django tests on pushes and pull requests targeting `main`. It only runs once that workflow is committed and enabled in GitHub. Do not assume a local pass proves remote CI ran.

## Interpreting failures

- Missing secret or Django module: follow the environment setup in [README.md](README.md).
- Migration check reports changes: inspect the model change and migration files; do not automatically migrate a real database.
- `no such table`: check which database is selected and which migrations it has applied. Back up before changing an existing database.
- Port or static test failure: inspect the error and local environment; do not stop another user's process.
- Contact failure: automated tests do not validate provider credentials, networking or delivery. Never include credentials in a bug report.
