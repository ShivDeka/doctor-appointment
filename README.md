# CarePoint — Mini Doctor Appointment System (Problem C)

A serverless Doctor Appointment web application built with **React + TypeScript + Vite** and **AWS Serverless** (**Cognito + API Gateway HTTP API + AWS Lambda + DynamoDB + S3** — no EC2).

---

## Pages & Routes

1. **Login (`/`)** — [src/pages/Login.tsx](src/pages/Login.tsx)
   - Email + password Sign In, Create Account, 6-digit email OTP verification, and Forgot Password reset powered by **Amazon Cognito** (`aws-amplify/auth`).
2. **Dashboard (`/dashboard` & `/admin`)** — [src/pages/Dashboard.tsx](src/pages/Dashboard.tsx)
   - Overview stat cards (`Total`, `Booked`, `Confirmed`, `Completed`).
   - Live search (patient, doctor, or appointment ID), status filter, and **10 records per page** pagination.
   - View uploaded ID Proof via pre-signed S3 URL, edit appointment, delete appointment (`admin` / `doctor`), and **Seed 200 Records** (`admin` only).
3. **Add / Edit Appointment (`/add-appointment`, `/edit/:id`)** — [src/pages/AddEdit.tsx](src/pages/AddEdit.tsx)
   - Book new appointments or update existing ones, enforce valid status transitions, add prescriptions after confirmation, and upload ID Proof (PDF/JPG, max 2 MB) directly to S3.
4. **Access Denied (`/unauthorized`)** — [src/pages/Unauthorized.tsx](src/pages/Unauthorized.tsx)
   - Displayed when a non-admin user attempts to access `/admin`.

---

## Architecture & Tech Stack

- **Frontend:** React 19, TypeScript, Vite, React Router DOM v7, `aws-amplify` v6, `lucide-react`
- **Authentication:** Amazon Cognito User Pool (`cognito:groups`: `patient`, `doctor`, `admin`)
- **API Layer:** Amazon API Gateway (HTTP API) with Cognito JWT Authorizer
- **Compute:** AWS Lambda (Node.js 20.x/22.x) — [backend/lambda/index.mjs](backend/lambda/index.mjs)
- **Database:** Amazon DynamoDB (`CarePointAppointments`, partition key `pk`)
- **File Storage:** Amazon S3 (private bucket accessed via Lambda-generated pre-signed `PUT`/`GET` URLs)

---

## How All 5 Mandatory Traps Are Handled

| Trap | Requirement | Implementation |
| --- | --- | --- |
| **1. No Duplicate** | 1 doctor, 1 slot, 1 patient — no double booking; return `"Slot Not Available"` | Atomic DynamoDB `TransactWriteCommand` writes both `APT#<id>` and a slot lock item `SLOT#<doctor>#<date>#<slot>` with `ConditionExpression: "attribute_not_exists(pk)"`. Collisions return HTTP `409` `"Slot Not Available"`. Cancelled/deleted/rescheduled appointments release the old lock transactionally. |
| **2. No Negative** | Prevent negative values & invalid dates | Both frontend and Lambda reject `fee < 0` (`"Consultation fee cannot be negative."`), past appointment dates, and `page < 1` / `limit < 1`. |
| **3. Role Check** | Normal user typing `/admin` sees `'Access Denied'` | `ProtectedRoute` inspects Cognito `cognito:groups` from the ID token and redirects non-admin users on `/admin` to `/unauthorized` (`Access Denied`). Lambda also verifies JWT `cognito:groups` before allowing confirm, complete, prescribe, delete, or `/admin/*` calls. |
| **4. Status Flow** | `Booked → Confirmed → Completed / Cancelled` (no jump); Prescription only after `Confirmed` | Both frontend and Lambda enforce `ALLOWED_TRANSITIONS` (`Booked` cannot jump directly to `Completed`; `Completed` and `Cancelled` are terminal) and reject non-empty prescriptions unless status is `Confirmed` or `Completed`. |
| **5. Search + Pagination + Upload** | 200 records, 10/page + ID Proof (max 2 MB, PDF/JPG) | `GET /appointments` supports `search`, `status`, `page`, and `limit=10`. `POST /admin/seed` (and [backend/seed/seed.mjs](backend/seed/seed.mjs)) seeds 200 records. `POST /upload-url` validates `<= 2 MB` and `application/pdf` / `image/jpeg` before issuing an S3 pre-signed upload URL. |

---

## API Endpoints

All routes require `Authorization: Bearer <Cognito ID Token>`:

- `GET /appointments?search=&status=&page=1&limit=10` — Search, filter, stats, and pagination
- `POST /appointments` — Book appointment (with atomic slot lock)
- `GET /appointments/{id}` — Get single appointment
- `PUT /appointments/{id}` — Update details, status flow, or prescription
- `DELETE /appointments/{id}` — Delete appointment and release slot lock (`admin` / `doctor`)
- `POST /upload-url` — Generate S3 pre-signed `PUT` URL (PDF/JPG, max 2 MB)
- `GET /upload-url?key=...` — Generate S3 pre-signed `GET` URL to view ID Proof
- `GET /admin/overview` — Admin role check endpoint
- `POST /admin/seed` — Seed 200 sample appointments (`admin` only)

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env` from `.env.example`:**
   ```env
   VITE_AWS_REGION=ap-southeast-2
   VITE_COGNITO_USER_POOL_ID=your_user_pool_id
   VITE_COGNITO_USER_POOL_CLIENT_ID=your_app_client_id
   VITE_API_BASE_URL=https://your-api-id.execute-api.ap-southeast-2.amazonaws.com
   ```
3. **Run development server:**
   ```bash
   npm run dev
   ```
4. **Build for production:**
   ```bash
   npm run build
   ```

---

## Deployment Notes

- SPA fallback rewrites are included in [vercel.json](vercel.json) and [public/_redirects](public/_redirects) so refreshing `/dashboard`, `/admin`, or `/edit/:id` never returns `404`.
- Set the four `VITE_*` environment variables in your hosting provider (Vercel, Netlify, or AWS Amplify Hosting) before deploying.

---

## Time Log

- Update with your start/end screenshot duration (e.g. `I took X hours` if total time exceeded 6 hours).
