# GrandStay Hotel Management
GrandStay is a full-stack hotel operations system for room management, guest/customer records, reservations, payments, housekeeping, employees, drivers, reports, and audit logs.

The project has two deployable applications:

- **Django REST API** in `backend/`
- **React single-page application** in `frontend/`

## Technology Stack

### Frontend

- React 19
- React Router 7
- Vite 8
- Axios
- Recharts
- Lucide React
- Vitest and Testing Library
- Playwright

### Backend

- Python 3.13
- Django 5.2
- Django REST Framework
- Simple JWT
- django-filter
- django-cors-headers
- Pillow and ReportLab
- PostgreSQL with `dj-database-url` in production
- SQLite for local development
- Gunicorn and WhiteNoise for Render

## Architecture

```text
Browser
  |
  | HTTP/JSON
  v
React SPA (Vite)
  |
  | JWT access and refresh tokens
  v
Django REST Framework API
  |
  | Django ORM
  v
SQLite locally / PostgreSQL on Render
```

The frontend stores JWT access and refresh tokens in `localStorage`. Axios sends the access token as a Bearer header and refreshes it automatically when a request returns `401`.

The backend exposes REST resources with role-based permissions. Django groups control application roles:

- `Administrator`
- `Receptionist`
- `Housekeeping`

Superusers bypass application role checks. Individual users can belong to an application group in the Django admin.

## Repository Structure

```text
HotelManagement/
|-- backend/
|   |-- accounts/          Authentication, profiles, role permissions
|   |-- audit/             Audit events and audit middleware
|   |-- bookings/          Reservations, availability, check-in/check-out
|   |-- config/            Django settings, URLs, WSGI configuration
|   |-- core/              Dashboard API
|   |-- customers/         Guest/customer records
|   |-- departments/       Hotel departments
|   |-- drivers/           Driver records
|   |-- employees/         Employee records and housekeeping assignments
|   |-- housekeeping/      Cleaning tasks, inspections, and activity
|   |-- payments/          Payments, refunds, receipts, and ledgers
|   |-- reports/           Revenue, occupancy, and operational reports
|   |-- rooms/             Room inventory and room cleaning state
|   |-- integration_tests/ Cross-module authorization and lifecycle tests
|   |-- manage.py
|   `-- requirements.txt
|-- frontend/
|   |-- public/            Public static images
|   |-- src/
|   |   |-- api/           Axios configuration
|   |   |-- components/    Shared UI components
|   |   |-- context/       Authentication state
|   |   |-- layouts/       Dashboard layout
|   |   |-- pages/         Route-level application pages
|   |   |-- styles/        Application styles
|   |   |-- tests/         Vitest unit/component tests
|   |   `-- utils/         Role permission helpers
|   |-- e2e/               Playwright end-to-end tests
|   |-- package.json
|   `-- vite.config.js
|-- render.yaml            Render API, frontend, and PostgreSQL blueprint
`-- README.md
```

## Functionality

### Authentication and Roles

- JWT login and refresh
- Authenticated user profile
- Protected frontend routes
- Role-based backend permissions
- Automatic logout and login redirect when refresh authentication fails

Role access:

| Area | Administrator | Receptionist | Housekeeping |
|---|---|---|---|
| Dashboard | Yes | Yes | Yes |
| Rooms | Full access | Read access | Cleaning updates |
| Customers | Yes | Yes | No |
| Bookings | Yes | Yes | No |
| Payments | Yes | Record/view | No |
| Housekeeping | Full access | No | Start/complete work |
| Employees and departments | Yes | No | No |
| Drivers | Full access | Read access | No |
| Reports | Yes | No | No |
| Audit logs | Yes | No | No |

### Rooms

- Create, update, search, filter, and delete rooms
- Track room type, price, availability, and cleaning status
- Prevent occupancy and cleaning state changes that conflict with active bookings
- Require active housekeeping tasks to be resolved before cleaning a room as Clean

### Customers

- Add, view, edit, search, filter, and delete guests
- Store name, gender, email, phone, country, address, ID type, and ID number
- Support grid and table views
- Prevent deletion of records that are linked to booking history

### Bookings

- Create reservations for available rooms
- Calculate nights and booking totals
- Search available rooms by date and filters
- Reschedule reservations
- Cancel reservations
- Check guests in and out
- Generate PDF invoices
- Maintain room and housekeeping state across the booking lifecycle

### Payments

- Record booking payments
- Track payment methods and transaction references
- Calculate booking balances
- Prevent payments that exceed the outstanding balance
- Process refunds
- Generate PDF receipts
- Validate payment ledgers

### Housekeeping

- Create and assign cleaning tasks
- Track task status, priority, due dates, notes, and activity
- Reassign tasks and prevent an employee from being assigned too much active work
- Start and complete cleaning
- Perform inspections
- Automatically mark inspected rooms Clean
- Create checkout cleaning tasks automatically

### Operations and Reporting

- Departments and employee management
- Driver management
- Dashboard and operational statistics
- Revenue, occupancy, and report views
- Audit event logging and security/financial event records

## Backend API

The API uses JWT authentication and the `/api/` namespace.

| Resource | Base route |
|---|---|
| Login and refresh | `/api/auth/` |
| User profile | `/api/auth/profile/` |
| Dashboard | `/api/dashboard/` |
| Rooms | `/api/rooms/` |
| Customers | `/api/customers/` |
| Departments | `/api/departments/` |
| Employees | `/api/employees/` |
| Drivers | `/api/drivers/` |
| Bookings | `/api/bookings/` |
| Payments | `/api/payments/` |
| Housekeeping | `/api/housekeeping/` |
| Reports | `/api/reports/` |
| Audit logs | `/api/audit/` |

Use the Django admin for model-level administration:

```text
/admin/
```

Example login request:

```bash
curl -X POST http://127.0.0.1:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d "{\"username\":\"admin\",\"password\":\"your-password\"}"
```

## Local Setup

### Requirements

- Python 3.13
- Node.js 20 or newer
- npm

### 1. Clone the Repository

```bash
git clone https://github.com/Jas-raj/Codeverse.git
cd Codeverse/Downloads/HotelManagement/HotelManagement
```

Adjust the final `cd` path if you cloned the repository into a different location.

### 2. Set Up the Backend

Windows PowerShell:

```powershell
cd backend
python -m venv ..\.venv
..\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
copy .env.example .env
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

The backend runs at:

```text
http://127.0.0.1:8000/
```

The backend API runs at:

```text
http://127.0.0.1:8000/api/
```

Create application roles and assign them to users:

```bash
python manage.py shell
```

```python
from django.contrib.auth.models import Group, User

for name in ["Administrator", "Receptionist", "Housekeeping"]:
    Group.objects.get_or_create(name=name)

admin = User.objects.get(username="admin")
admin.groups.add(Group.objects.get(name="Administrator"))
```

Replace `admin` with the username created by `createsuperuser`.

### 3. Set Up the Frontend

Open a second terminal:

```powershell
cd frontend
npm install
```

Create `frontend/.env` if it does not exist:

```text
VITE_API_URL=http://127.0.0.1:8000/api/
```

Start Vite:

```powershell
npm run dev
```

The frontend normally runs at:

```text
http://localhost:5173/
```

## Backend Environment Variables

Environment variables are read by `backend/config/settings.py`.

| Variable | Local default | Purpose |
|---|---|---|
| `DJANGO_SECRET_KEY` | Development-only fallback | Django signing key |
| `DJANGO_DEBUG` | `True` | Enables/disables Django debug mode |
| `DJANGO_ALLOWED_HOSTS` | Empty; localhost is added in debug | Comma-separated allowed hosts |
| `CORS_ALLOWED_ORIGINS` | Localhost ports 5173 | Comma-separated frontend origins |
| `CSRF_TRUSTED_ORIGINS` | Empty | Comma-separated trusted origins |
| `DATABASE_URL` | Unset | PostgreSQL URL; unset uses SQLite |

For PostgreSQL locally:

```text
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
```

## Frontend Environment Variables

| Variable | Local value | Purpose |
|---|---|---|
| `VITE_API_URL` | `http://127.0.0.1:8000/api/` | Backend API base URL |

Vite environment variables must be present at build time.

## Database Setup

Local development uses `backend/db.sqlite3` when `DATABASE_URL` is not set.

Apply migrations:

```bash
cd backend
python manage.py migrate
```

Create migration files after model changes:

```bash
python manage.py makemigrations
python manage.py migrate
```

Check migrations and configuration:

```bash
python manage.py check
python manage.py makemigrations --check --dry-run
```

Production uses `DATABASE_URL` and PostgreSQL. Render migrations are run by the blueprint build command.

## Testing

### Backend

Run all Django tests:

```bash
cd backend
python manage.py test --verbosity 1
```

Run customer API tests:

```bash
python manage.py test customers --verbosity 2
```

### Frontend Unit Tests

```bash
cd frontend
npm run test:run
```

Coverage:

```bash
npm run test:coverage
```

### Frontend Production Build

```bash
cd frontend
npm run build
npm run preview
```

### Playwright

The repository includes Playwright E2E specifications. Use the scripts below after starting both applications:

```bash
cd frontend
npx playwright install
npm run test:e2e:headed
```

For the Playwright UI:

```bash
npm run test:e2e:ui
```

## Render Deployment

[render.yaml](render.yaml) defines:

- Django API web service
- Static React frontend
- PostgreSQL database
- Django migration and static collection commands

### Deploy with a Blueprint

1. Push the repository to GitHub.
2. Open Render and choose **New > Blueprint**.
3. Select the GitHub repository.
4. Approve creation of the API service, static site, and PostgreSQL database.
5. Set the environment variables requested by the blueprint:
   - `CORS_ALLOWED_ORIGINS`
   - `CSRF_TRUSTED_ORIGINS`
   - `VITE_API_URL`

Set origins with real deployed URLs, for example:

```text
CORS_ALLOWED_ORIGINS=https://grandstay-frontend.onrender.com
CSRF_TRUSTED_ORIGINS=https://grandstay-api.onrender.com,https://grandstay-frontend.onrender.com
VITE_API_URL=https://grandstay-api.onrender.com/api/
```

Update `DJANGO_ALLOWED_HOSTS` if the API service name or custom domain changes.

Render API build command:

```bash
pip install -r requirements.txt
python manage.py collectstatic --noinput
python manage.py migrate
```

Render API start command:

```bash
gunicorn config.wsgi:application
```

Render static frontend build command:

```bash
npm ci
npm run build
```

### Create the Production Admin

Open a Shell for the API service and run:

```bash
python manage.py createsuperuser
python manage.py shell
```

Then assign the administrator group:

```python
from django.contrib.auth.models import Group, User

group, _ = Group.objects.get_or_create(name="Administrator")
user = User.objects.get(username="admin")
user.groups.add(group)
```

## Operational Checks

API health:

```text
GET /
```

Expected response:

```json
{
  "message": "GrandStay Hotel Management API",
  "status": "Running"
}
```

Useful production checks:

```bash
python manage.py check
python manage.py showmigrations
python manage.py migrate --plan
python manage.py collectstatic --noinput
```

## Common Issues

### CORS errors

Set `CORS_ALLOWED_ORIGINS` to the exact frontend origin, including `https://` and no trailing path.

### Login redirects or 401 errors

Verify that:

- `VITE_API_URL` ends with `/api/`
- The backend JWT groups exist
- The user belongs to a valid Django group
- `DJANGO_ALLOWED_HOSTS` includes the API hostname

### Database connection failures

Verify `DATABASE_URL` in the Render API environment. The PostgreSQL database and API service must belong to the same Render blueprint or account.

### Static frontend routes return 404

Keep the SPA rewrite rule in `render.yaml`:

```yaml
- type: rewrite
  source: /*
  destination: /index.html
```

### Housekeeping cleaning status remains Dirty

A room cannot be marked Clean directly while an active housekeeping task exists. Complete the task and pass its inspection.

### A checkout creates a housekeeping task

This is expected behavior. Checkout processing creates an automatic checkout cleaning task for the released room.
