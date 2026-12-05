# FairGrade AI

Role-based group project progress tracker, Google Classroom inspector, and equitable Gemini grading assistant for primary and secondary classrooms.

## Features

- **Google Sign-In & Role Onboarding**: Dedicated login gate supporting Firebase Auth, standalone Google Identity Services (GIS) OAuth, or instant hackathon demo sign-in, followed by Teacher vs. Student account selection.
- **Role-Based Access Control (RBAC)**:
  - **Teachers** manage multiple project rooms, connect **Google Classroom** (`courses`, `courseWork`, `students`, `studentSubmissions`) to inspect attached Google Slides/Docs, run Gemini grading reports, adjust rubric sliders, override final grades, and export CSV/printable reports.
  - **Students** join a teacher's project room via Room Code or direct invite URL (`?room=CODE`), claim a project role, submit voice/text check-ins with Gemini proof verification, and never see Teacher Grading Reports or other students' private scores.
- **Atomic Room Sync**: Uses Firestore transactions (with recursive `undefined` sanitization) for cross-device sync and `BroadcastChannel` + `localStorage` fallback for multi-tab demos.

## Enable Real Google Sign-In & Google Classroom (Free, No Billing Card Needed)

1. Open [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Under **APIs & Services → Library**, enable:
   - **Google Classroom API**
   - **Google Drive API**
   - **Google Slides API**
3. Under **APIs & Services → OAuth consent screen**:
   - Choose **External**, fill in App Name (`FairGrade AI`), Support Email, and Developer Contact Email.
   - Add Test Users (your teacher/student Gmail accounts) while in Testing mode.
4. Under **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Authorized JavaScript origins: add `https://fairgrade-ai.vercel.app` (and `http://localhost:5173` for local dev).
5. Copy the generated Client ID (`...apps.googleusercontent.com`) and either:
   - Paste it in the app via **Google Auth & Cloud Setup**, or
   - Add `VITE_GOOGLE_CLIENT_ID` in **Vercel → Project Settings → Environment Variables** and redeploy.
6. *(Optional — Cross-Device Room Sync)* Create a free [Firebase](https://console.firebase.google.com/) project, enable **Authentication → Google** (add `fairgrade-ai.vercel.app` to Authorized Domains) and **Cloud Firestore** (deploy `firestore.rules`), and set `VITE_FIREBASE_CONFIG`.

## Local Development

```bash
npm install
npm run dev
```

## Docker & Cloud Run

```bash
docker build -t fairgrade-ai .
docker run -p 8080:8080 fairgrade-ai
```

```bash
gcloud run deploy fairgrade-ai \
  --source . \
  --region us-central1 \
  --allow-unauthenticated
```
