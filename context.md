# CodeVerse project context and handoff

This is a handoff for a developer or AI continuing the project. It describes the local state observed on **2026-12-10**, not a guarantee of what is published remotely. Read [README.md](README.md) first for setup, [ARCHITECTURE.md](ARCHITECTURE.md) for implementation details, and [TESTING.md](TESTING.md) for verification.

## Project and history

CodeVerse is a blogging site. It originally used Java/JSP and MySQL. Earlier work adapted that version to Spring Boot; subsequently the working project became Django with SQLite. The visible record does not establish how or why the Django conversion happened, so do not assume there is an automatic Java-to-Django migration.

The current desired behavior is the familiar site workflow: category browsing, signup/login, posting with an optional image, profile management, reactions, comments, logout and contact. Keep changes small, respect existing data and avoid system-wide installation.

## Current working-tree and data status

- The active implementation is `django_app`, using Django and SQLite. The migration was committed locally to `main` as `ad30445`; the push was rejected because the saved GitHub credential was invalid. The commit is not on `origin/main` until authentication is repaired and a push succeeds.
- The user approved removing the old Java/Maven application and pushing the Django replacement to `main`. Preserve the legacy removal as part of that migration. A fresh clone only contains committed and pushed changes.
- The default local database is `django_app/db.sqlite3`; `CODEVERSE_DB_PATH` can select another file. Docker uses a separate volume. Uploaded media has its own path and is not included in the database. Both database and media are ignored by Git.
- On 2026-12-10, the user approved deletion of the default `django_app/db.sqlite3` file. It was deleted and its absence verified; the app, migration files, uploads and backups were retained. No MySQL software was removed. Re-run `manage.py migrate` following [README.md](README.md) to create a fresh database when needed; it will not contain the deleted users or posts.
- Before deletion, the local database was backed up and migrated through `blog.0004_post_dislikes` after explicit approval. SQLite integrity and **record counts** for existing users, posts, likes, comments and categories matched the backup afterward; that comparison was not a byte-for-byte data audit. The pre-migration backup is in the local session workspace, not the repository, and may not include later changes; arrange a durable private backup if needed.
- Earlier inspection found users but no posts in the selected SQLite database. This is a historical observation, not a claim about its present contents.

## Features implemented

| Feature | Behavior |
| --- | --- |
| Home | Latest posts first; category filter; authenticated user's **Posts by me**, combinable with a category. |
| Registration and login | Registration lowercases email, stores it as username and email, hashes the password and creates a profile. Login lowercases the entered email. |
| Posts | Authenticated users create posts; category, code and image are optional. Missing images use the bundled default. Authors can confirm and delete their own posts. Deletion removes related comments and reactions but does not delete uploaded image files. |
| Reactions | Separate likes and dislikes; selecting the other switches the reaction, selecting the current one clears it. Existing likes were preserved by the migration. |
| Comments | Authenticated users can submit validated comments saved in SQLite. |
| Profile and logout | View/edit details and image, change password while logged in, and log out. |
| Contact | Public form uses configured SMTP, a configured sender/recipient and visitor Reply-To. Missing configuration disables delivery; failures are reported without logging message contents. |

Three starter category labels from the old navigation were seeded without replacing existing categories. They are **not** a recovery of the complete original category table.

## Decisions and known gaps

- Old MySQL accounts, blogs, images and the complete category table were not imported, and original Disqus comments were not imported. The old schema/data location was not established. Do not tell users their old credentials or posts are available in SQLite.
- The old application stored passwords in plaintext. Do not copy them as Django password hashes. A safe data migration and account reset plan needs separate design and approval.
- Signup and profile forms normalize email and reject case-insensitive matches against existing usernames or email addresses. Display names may repeat; users sign in by email. A database-level unique constraint on `User.email` is not configured, so direct database edits or some admin-created records can bypass the form-level check.
- SMTP needs the user's provider configuration and was tested with an in-memory or mocked backend, not a real provider. The public form has no rate limiting or spam protection.
- Uploaded files are retained after post deletion. A missing file referenced by a post is different from a post with no image, and is not automatically recovered.
- This is a development setup, not a production deployment. Django's development server, debug settings and Docker configuration need replacement or hardening before public use.
- Explicit `DJANGO_PRODUCTION=true` rejects debug and enables HTTPS redirects and secure session/CSRF cookies. It cannot detect a public deployment if omitted; TLS, trusted proxy configuration and other deployment hardening remain separate work.
- A historical source version contained a hard-coded database credential. If still valid, the owner should rotate it; Git history may retain it. Do not reproduce it in documentation, logs or tests.

## Verification and next steps

- A subsequent security review found no confirmed vulnerabilities in the documented local setup, but identified conditional production risks from public debug mode and insecure cookies over HTTP. With user approval, explicit production mode and HTTPS/cookie protections were added; they do not replace production deployment hardening.
- The home page reaction-count query was optimized without a schema change. In one isolated SQLite workload with 100 likes and 100 dislikes, measured database work decreased from about 691,200 to 1,700 virtual-machine instructions. This is a local synthetic measurement, not a production benchmark.
- After those changes, 21 Django tests passed and the migration consistency check found no changes; two focused tests were rerun after refining them. The default local database remained absent.
- On 2026-12-10, a source-only ZIP was created and extracted into a disposable directory on the **same Windows machine**. A new virtual environment installed dependencies from the local pip cache; a fresh SQLite database migrated successfully, Django's system check passed, `makemigrations --check --dry-run` found no changes, and all 19 automated tests passed.
- Against that isolated copy, browser checks covered signup, duplicate registration, login/logout, password change, category and own-post filters, post creation with default and uploaded images, likes/dislikes, comments, profile editing, disabled unconfigured contact, author deletion and rejection of another user's deletion. Database integrity and selected persisted records and uploaded media were checked. The original default database remained absent.
- This was not a test on the target machine. Real SMTP delivery, Docker, the GitHub-hosted CI run, admin UI, a full visual/accessibility audit and old-data migration were not verified in this transfer check. An internet-only dependency installation was not proven because pip used its cache. See [TESTING.md](TESTING.md).
- User approval was obtained separately for the existing SQLite migration and the local server was stopped first. Continue to back up and obtain approval before modifying an existing database or shared infrastructure.
- The user chose a free Render portfolio demo using SQLite. `render.yaml` is intended for a disposable deployment; data and uploads may disappear, and Free services do not provide Shell access to create an admin user. Do not describe this as suitable for real user data.
- The local database and virtual environment remain ignored and must not be committed. Never expose secrets, user databases or media. The previous Java code may contain a credential in earlier Git history; deleting the files does not remove that history, so rotate the credential if it was real and remains valid.
- Do not commit or expose secrets, user databases or media. Do not create/push a PR or alter shared infrastructure without the user's explicit approval.

## Handoff workflow

1. Inspect the current worktree and relevant files; do not assume this snapshot remains current.
2. Identify the selected database and media paths. Never replace or reset an existing database to make tests pass.
3. Use the project-local environment and isolated tests. For an existing database, stop writers, back up database and media, inspect the migration plan, and get approval before applying it.
4. Keep documentation and focused tests consistent with behavior changes. Report what was tested and what remains unverified.
