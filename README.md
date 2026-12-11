# CodeVerse

CodeVerse is a blogging website built with Python, Django, Bootstrap and SQLite. You can sign up, write and filter posts, upload images, comment, like or dislike posts, and manage your profile. The contact form can send email after SMTP is configured.

**Start here:**

- This file: installation, database, running the site and troubleshooting.
- [Project and AI handoff](context.md): history, current state, decisions and outstanding work.
- [Developer guide](ARCHITECTURE.md): how requests, data and files fit together.
- [Testing guide](TESTING.md): automated tests and a manual feature checklist.
- [Django directory guide](django_app/README.md): quick links when working inside the app.

> **Important for a new clone:** The Django replacement and Render configuration are in the current local working tree. A fresh GitHub clone will not include them until the pending commits have been pushed. Confirm that `django_app\manage.py` exists and that you have the intended commit before continuing.

## 1. What you need

- Git and Python **3.14**. Python 3.14 was used for development and CI; other versions have not been verified here.
- Internet access to download the Python packages in `django_app\requirements.txt`: Django 5.2 and Pillow.
- A terminal, a browser, and optionally VS Code. Docker Desktop is optional.
- SQLite is included with Python; **no separate database server, MySQL installation, or administrator access is required** for a normal local setup. Install Python and Git for your user if they are not already available.

Use your own user account and a local virtual environment. Do not copy someone else's `.venv`: create a new one on each machine.

## 2. Get the project

### Transfer a ZIP to another Windows system

Because the Django work is currently uncommitted, a GitHub clone may not include it. Create a ZIP from your **current working files**, not from GitHub, and check its contents before sending it. Include:

- The complete `django_app` source directory, including `manage.py`, `requirements.txt`, `codeverse`, `blog` (including `migrations`, `templates` and `static`), `Dockerfile`, `compose.yaml`, `.gitignore`, `.dockerignore` and its README.
- The root `README.md`, `context.md`, `ARCHITECTURE.md`, `TESTING.md` and, if you want CI configuration, `.github\workflows\django.yml`.

Exclude `.venv` directories, `.git`, `__pycache__`, `.pyc`, SQLite database and journal files, `media`, backups and any files containing secrets or credentials. Hidden files may need to be enabled in File Explorer. Review the ZIP before sharing: the current Git working tree is not a curated release, and ignored files can still be included by a ZIP tool. The current default SQLite database was deleted; migration files are source code and **must be included** to create a new database.

On the other Windows system, extract the ZIP into a folder you can write to, open that folder in VS Code, and give the other AI `context.md` and `README.md`. Open PowerShell in the extracted folder, run `cd django_app`, and continue with step 3. The other system needs its own Python, virtual environment, environment settings and database. Do not copy this machine's virtual environment. This source-only transfer creates a fresh database and does not restore old users, posts, images or credentials.

### Or clone a published version

In PowerShell, choose a folder where you can write files:

```powershell
git clone https://github.com/Jas-raj/CodeVerse.git
cd CodeVerse
```

Open the folder in VS Code if desired. The steps below use `django_app` as the working directory. Check that the current Django changes are present as explained above.

```powershell
cd django_app
python --version
```

If `python` is unavailable, install Python for your user, reopen the terminal, and retry. The Windows Python launcher `py -3.14` can be used instead of `python` if it is available.

## 3. Create an isolated environment and install dependencies

From `django_app`:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

These packages are installed in the project virtual environment, not system-wide. The commands below invoke its Python directly, so activating the environment or changing PowerShell execution policy is unnecessary. In VS Code, select `django_app\.venv\Scripts\python.exe` as the Python interpreter.

## 4. Configure the local application

Django requires a secret key. For a **temporary local development session**, generate one without displaying it:

```powershell
$env:DJANGO_SECRET_KEY = & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(50))"
$env:DJANGO_DEBUG = "true"
```

These variables apply only to this PowerShell window and its child processes. In a new window, set them again before running management commands or the server. Generating a new key invalidates existing sessions and other signed data. To keep sessions across restarts, supply the **same key** from a secure local secret store or protected environment configuration instead. Never commit or share the key, credentials, database or uploads.

The default allowed hosts are `localhost` and `127.0.0.1`. The site below is intended for your own machine, not public deployment.

## 5. Create or connect the SQLite database

By default the database is `django_app\db.sqlite3`. If `CODEVERSE_DB_PATH` is set in the process environment, it selects a different SQLite file instead. Django will use the selected path, not an old MySQL database or a Docker volume automatically. Make sure you know which database you are using before applying migrations.

For a **new empty local database**, run:

```powershell
.\.venv\Scripts\python.exe manage.py migrate
```

This creates the database and tables and adds three starter categories: `HTML/CSS/`, `Java/Python/C/C++` and `Data Structures`. A migration is a recorded database schema or data change. For an **existing database**, stop the app and back up the database and uploads first; check its path and migration plan before applying changes:

```powershell
.\.venv\Scripts\python.exe manage.py showmigrations
.\.venv\Scripts\python.exe manage.py migrate --plan
```

Once the backup and plan are verified, run `manage.py migrate` as above. Do not delete the database to fix a migration error.

### Create an administrator

```powershell
.\.venv\Scripts\python.exe manage.py createsuperuser
```

Follow the prompts privately. For compatibility with the site's email login, enter a **lowercase email address as both the username and email**. The password is not displayed while typing. The administrator is separate from ordinary signup and can use `/admin/` to manage users, categories, posts and profiles.

### Where is the data?

| Item | Default location |
| --- | --- |
| Users, password hashes, categories, posts, reactions and comments | `django_app\db.sqlite3` |
| Uploaded post and profile pictures | `django_app\media\images\` |
| Default post image, logo and stylesheet | `django_app\blog\static\blog\` |

The database, uploads and virtual environment are ignored by Git. A new clone or a new Docker volume starts with its own data. To move an existing installation, transfer a **consistent, private backup** of both its SQLite database and media directory through an approved secure method, then verify the target paths and migrate. Do not put these files in the repository.

### Back up your local SQLite database

Stop the server and ensure no other process is writing to the database. From `django_app`, this uses SQLite's backup API, verifies the backup, and puts it outside the repository in a `CodeVerseBackups` folder in your user home. It uses `CODEVERSE_DB_PATH` if set; otherwise it backs up `db.sqlite3`. It does not back up `media`.

```powershell
@'
import os
import sqlite3
from datetime import datetime
from pathlib import Path

source = Path(os.environ.get("CODEVERSE_DB_PATH", "db.sqlite3")).resolve()
if not source.is_file():
    raise SystemExit("Database not found. Check CODEVERSE_DB_PATH and your working directory.")
directory = Path.home() / "CodeVerseBackups"
directory.mkdir(exist_ok=True)
destination = directory / ("codeverse-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".sqlite3")
with destination.open("xb"):
    pass
with sqlite3.connect(source.as_uri() + "?mode=ro", uri=True) as original:
    with sqlite3.connect(destination) as backup:
        original.backup(backup)
        if backup.execute("PRAGMA integrity_check").fetchone() != ("ok",):
            raise SystemExit("Backup integrity check failed. Do not migrate.")
print("Verified database backup:", destination)
'@ | .\.venv\Scripts\python.exe -
```

Separately copy the selected `media` directory to a private backup location while the app is stopped. If `CODEVERSE_MEDIA_ROOT` is set, that directory is used instead of `django_app\media`. Restrict access to both backups: they contain user data. Verify your backup and restore procedure before relying on them.

### View your data

Start the site as described below, open `http://127.0.0.1:8000/admin/`, and log in with the superuser. Select **Users**, **Categories**, **Posts** or **Profiles** to inspect records. Django stores passwords as hashes, not readable original passwords; never share hashes or credentials. Comments and reactions are stored in SQLite but are not separately registered in this admin interface. For database-level inspection, use a trusted SQLite viewer on a **backup copy**, not the active database; do not modify records unless you understand the consequences.

## 6. Run and check the site

From `django_app`, with the environment variables from step 4 set:

```powershell
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

Open `http://127.0.0.1:8000/`. Sign up with a new email, create a post, and try the category filter, **Posts by me**, reactions and comments. Only the author can delete a post, after confirmation. Use **Profile** to edit your details and change your password, and **Log out** to end the session. Press `Ctrl+C` in the server terminal to stop it. See [TESTING.md](TESTING.md) for a full checklist.

To start again later, open PowerShell in `django_app`, set the secret and debug variables as in step 4, then run the server command. The existing database and uploads remain unless you change their paths or remove them.

## 7. Optional: configure contact email

The form is unavailable until `EMAIL_HOST`, `DEFAULT_FROM_EMAIL` and `CONTACT_EMAIL_TO` are set for the application process. Obtain these values from your mail provider. `DEFAULT_FROM_EMAIL` must be a sender the provider permits. The visitor's email is used as Reply-To, and mail is sent to the configured recipient.

| Variable | Purpose |
| --- | --- |
| `EMAIL_HOST` | SMTP server hostname |
| `EMAIL_PORT` | SMTP port; default `587` |
| `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` | Credentials, if the provider requires them |
| `DEFAULT_FROM_EMAIL` | Authorized sender address |
| `CONTACT_EMAIL_TO` | Recipient address |
| `EMAIL_USE_TLS`, `EMAIL_USE_SSL` | Defaults: `true`, `false` for STARTTLS; never enable both |

Set these in a secure environment configuration for the same process that runs the app. For example, on a trusted local machine you can set non-secret values in your PowerShell window and enter a password without displaying it:

```powershell
$env:EMAIL_HOST = Read-Host "SMTP host"
$env:DEFAULT_FROM_EMAIL = Read-Host "Authorized sender address"
$env:CONTACT_EMAIL_TO = Read-Host "Contact recipient address"
$env:EMAIL_HOST_USER = Read-Host "SMTP username, if required"
$smtpPassword = Read-Host "SMTP password, if required" -AsSecureString
$env:EMAIL_HOST_PASSWORD = [System.Net.NetworkCredential]::new("", $smtpPassword).Password
Remove-Variable smtpPassword
```

For a provider using SSL instead of STARTTLS, set its port and `EMAIL_USE_TLS=false`, `EMAIL_USE_SSL=true`. Restart the server after changing settings. Environment variables can be read by the process and by sufficiently privileged users; use a trusted machine and secure secret management. Do not commit credentials or paste them into logs or chats. A real submission sends an actual email and depends on the external provider. The public form has **no spam or rate limiting**; add abuse protection before public exposure.

## Optional: macOS or Linux

After cloning and entering `django_app`, use a local virtual environment. Python 3.14 was tested; no system-wide package install is needed.

```sh
python3.14 -m venv .venv
./.venv/bin/python -m pip install -r requirements.txt
export DJANGO_SECRET_KEY="$(./.venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(50))')"
export DJANGO_DEBUG=true
./.venv/bin/python manage.py migrate
./.venv/bin/python manage.py createsuperuser
./.venv/bin/python manage.py runserver 127.0.0.1:8000
```

These commands create or migrate the selected database, so back up an existing one first. The generated key is temporary, as described above. Shell syntax differs from PowerShell.

## Optional: Docker

From `django_app`, with Docker Desktop running and `DJANGO_SECRET_KEY` set in the current terminal:

```powershell
docker compose run --rm web python manage.py migrate
docker compose run --rm web python manage.py createsuperuser
docker compose up --build
```

Docker uses its own `codeverse-data` volume for the database and uploads, **not** the host's default SQLite file. The commands above change that volume; back up existing volume data before migrating it. Stop with `Ctrl+C`. Do not remove the volume if you want to keep its data. Compose passes the optional email settings into the container; Docker administrators can inspect its environment, including credentials. Use only a trusted local machine. Compose defaults to `DJANGO_DEBUG=true` for local development; it is configurable but is not a production deployment.

## Optional: Render portfolio demo with SQLite

The root `render.yaml` defines a Render Blueprint for a **disposable portfolio demo**. Its `django_app/build.sh` installs dependencies and collects static files; the Blueprint start command runs migrations, seeds seven sample posts (including a custom cover image), and then launches Gunicorn. If the Render service is Docker-based, the `django_app/Dockerfile` runs the same startup steps; Docker service settings do not use the Blueprint's `startCommand`. Both configurations keep SQLite and serve collected static files with WhiteNoise.

1. Push the project to GitHub. In Render, choose **New > Blueprint**, connect `Jas-raj/CodeVerse`, select `main`, and apply the Blueprint.
2. The service uses `django_app` as its root directory. Render generates `DJANGO_SECRET_KEY`; production mode is enabled and debug mode is disabled. The app adds Render's exact service hostname to its allowed hosts and CSRF trusted origins.
3. Open the service's `onrender.com` URL to browse the sample posts and test category filters. After signing in, the **Posts by me** filter shows posts created by that account.

This Blueprint uses Render's **Free** plan. Its filesystem is ephemeral: the SQLite database and uploaded media can be lost when the service spins down, restarts or redeploys. The startup command recreates the seven sample posts and the custom cover image when needed, but visitor accounts and posts may be lost. Do not use this deployment for real users or data you need to keep. Free Render services do not provide Shell access, so you cannot create a Django superuser there; normal signup works, but `/admin/` will not have an admin account.

For retained SQLite data, Render requires a paid service with a persistent disk. Mount the disk at `/var/data`, set `CODEVERSE_DB_PATH=/var/data/db.sqlite3` and `CODEVERSE_MEDIA_ROOT=/var/data/media`, and create the admin with `python manage.py createsuperuser` from the service Shell. Keep a single service instance and maintain private backups; SQLite on a local disk is not suitable for scaling to multiple instances.

This is a public demonstration setup, not a fully hardened production deployment. Review abuse protection, backups, email settings and the hosting provider's limits before inviting real users.

## Production security setting

`DJANGO_PRODUCTION=true` rejects `DJANGO_DEBUG=true`, redirects HTTP requests to HTTPS, and marks session and CSRF cookies `Secure`. Its default is `false`, so local HTTP development continues to work. A value other than `true` or `false` is rejected. For production, explicitly set `DJANGO_PRODUCTION=true` and `DJANGO_DEBUG=false` in the server's environment.

This setting cannot detect a public deployment when it is omitted, and it does not provide TLS or make the included development server or Compose configuration production-ready. Configure HTTPS and a production server separately. Behind a TLS-terminating proxy, securely configure the trusted proxy and Django's scheme handling before enabling redirects, or redirect loops may occur; do not blindly trust client-provided forwarding headers. Review Django's deployment checklist, host restrictions, static/media hosting, backups and abuse protection before public use.

## Troubleshooting

| Problem | Check |
| --- | --- |
| `Set DJANGO_SECRET_KEY` | Set the key in the same terminal before each command. |
| `No module named django` | Use `.venv\Scripts\python.exe` and install the requirements in that environment. |
| Missing table or pending migration | Confirm the actual database path, back it up, inspect `showmigrations` and the plan, then migrate it. |
| Categories, users or posts are missing | Confirm `CODEVERSE_DB_PATH`, whether you are using Docker, and whether this is a fresh database. Old MySQL data is not automatically imported. |
| Login fails for an old account | Old MySQL accounts were not migrated. New site accounts use the lowercased email as username. |
| Images do not appear | Check the selected media directory, its contents and local `DJANGO_DEBUG=true`. A missing post image uses the bundled default. |
| Port 8000 is in use | Stop only your own server or select another local port, for example `runserver 127.0.0.1:8001`. |
| Contact unavailable or delivery fails | Check the SMTP variables and provider; do not expose credentials while troubleshooting. |

The original MySQL users, posts, uploads, complete category table and Disqus comments have not been imported. A safe migration, including an appropriate password reset, requires separate planning. `runserver` and the Docker setup are for development only; public deployment requires production security, HTTPS, static/media hosting and backups. An earlier source version contained a hard-coded database credential: if real and still valid, follow the owner's rotation process; deleting a file does not erase Git history.
