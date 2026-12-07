# Maha Care Hospital Management & Appointment Booking System

A full-stack Hospital Management and Appointment Booking web application built with **HTML, CSS, JavaScript**, **Node.js**, **Express.js**, and **SQLite**.

## Project Structure

```text
Hospital/
├── package.json
├── .env.example
├── README.md
├── backend/
│   ├── server.js
│   ├── database/
│   │   ├── db.js
│   │   ├── initDb.js
│   │   ├── schema.sql
│   │   └── seed.js
│   ├── middleware/
│   │   ├── auth.js
│   │   └── errorHandler.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── patientRoutes.js
│   │   ├── doctorRoutes.js
│   │   ├── appointmentRoutes.js
│   │   └── adminRoutes.js
│   └── utils/
│       ├── slots.js
│       └── validators.js
└── frontend/
    ├── index.html                 # Patient Login
    ├── register.html              # Patient Registration
    ├── dashboard.html             # Patient Dashboard
    ├── doctors.html               # View Doctors & Availability
    ├── book-appointment.html      # Appointment Booking
    ├── appointment-history.html   # Patient Appointment History
    ├── profile.html               # Patient Profile
    ├── admin-login.html           # Admin Login
    ├── admin-dashboard.html       # Admin Management Console
    ├── css/
    │   └── styles.css
    └── js/
        ├── api.js
        ├── auth.js
        ├── register.js
        ├── dashboard.js
        ├── doctors.js
        ├── book-appointment.js
        ├── appointment-history.js
        ├── profile.js
        ├── admin-login.js
        └── admin-dashboard.js
```

## Installation & Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. (Optional) Configure environment variables by copying `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

3. Initialize and seed the SQLite database with sample records:
   ```bash
   npm run seed
   ```
   *(To reset and re-seed from scratch, run `node backend/database/seed.js --force`.)*

4. Start the server:
   ```bash
   npm start
   ```

5. Open the application in your browser at your configured server or deployment URL:
   - Patient Login: `/` (or `/index.html`)
   - Patient Registration: `/register.html`
   - Doctor Login: `/doctor-login.html` (or `/doctor`)
   - Admin Login: `/admin-login.html` (or `/admin`)

## Sample Database Credentials

### Registered Patients (Password: `Patient@1234`)
- `aarav.sharma@example.com` (has sample upcoming and completed appointments)
- `sophia.martinez@example.com` (has sample approved and cancelled appointments)
- `liam.oconnor@example.com` (has a pending appointment)
- `emma.wilson@example.com` (has 0 appointments — useful for testing `"No Appointment History"`)

### Doctors (Password: `Doctor@1234`)
- `e.carter@medicare.com` (Dr. Evelyn Carter — Cardiology)
- `n.brooks@medicare.com` (Dr. Nathan Brooks — Cardiology)
- `p.nair@medicare.com` (Dr. Priya Nair — Neurology)
- `d.kim@medicare.com` (Dr. Daniel Kim — Orthopedics)
- `h.abbott@medicare.com` (Dr. Hannah Abbott — Pediatrics)
- `l.vance@medicare.com` (Dr. Lucas Vance — Dermatology)

### Administrators (Password: `Admin@1234`)
- `admin@medicare.com`
- `ops.admin@medicare.com`

## REST API Endpoints

### Patient & Auth
- `POST /register/` — Register a new patient account (hashes password with bcrypt & sets JWT cookie)
- `POST /login/` — Authenticate patient (sets `httpOnly` JWT cookie & returns token)
- `POST /logout/` — Clear auth cookies
- `GET /dashboard/` — Patient dashboard stats & upcoming appointments
- `GET /departments/` — List hospital departments
- `GET /doctors/` — List doctors with optional `department_id`, `availability`, and `search` filters
- `GET /doctors/:id/` — Doctor details & optional `?date=YYYY-MM-DD` slot schedule
- `POST /appointments/` — Book a conflict-free appointment for the authenticated patient
- `GET /appointments/history/` — Authenticated patient's appointment history
- `GET /profile/` — Authenticated patient's profile
- `PUT /profile/` — Update authenticated patient's profile

### Admin (Requires Admin JWT)
- `POST /admin/login/` — Authenticate administrator
- `GET /admin/dashboard/` — Hospital summary metrics
- `GET /admin/patients/` — List all registered patients
- `POST /admin/patients/` — Register a new patient record
- `PUT /admin/patients/:id/` — Update a patient record
- `DELETE /admin/patients/:id/` — Delete a patient record
- `GET /admin/appointments/` — List all appointments across patients & doctors
- `PUT /admin/appointments/:id/` — Approve, cancel, complete, or update appointment status & notes (requires administrative notes)
- `POST /admin/doctors/` — Add a new doctor
- `PUT /admin/doctors/:id/` — Update doctor details & availability
- `DELETE /admin/doctors/:id/` — Delete a doctor

### Doctor Portal (Requires Doctor JWT)
- `POST /doctor/login/` — Authenticate doctor
- `GET /doctor/dashboard/` — Doctor profile & appointment counts
- `GET /doctor/appointments/` — List appointments assigned to the logged-in doctor
- `PUT /doctor/appointments/:id/cancel/` — Cancel an appointment assigned to the logged-in doctor
