# FairGrade AI

Role-based group project progress tracker and equitable AI grading assistant for primary and secondary classrooms.

## Local Development

```bash
npm install
npm run dev
```

## Docker (Local Test)

```bash
docker build -t fairgrade-ai .
docker run -p 8080:8080 fairgrade-ai
```

Then open `http://localhost:8080`.

## Deploy to Google Cloud Run

```bash
gcloud run deploy fairgrade-ai \
  --source . \
  --region us-central1 \
  --allow-unauthenticated
```

## Push to GitHub & Auto-Deploy

1. Create a new repository on GitHub (e.g. `fairgrade-ai`).
2. Push this repo:
   ```bash
   git remote add origin https://github.com/<your-username>/fairgrade-ai.git
   git branch -M main
   git push -u origin main
   ```
3. To enable automatic Cloud Run deploys from `.github/workflows/deploy-cloud-run.yml`, add `GCP_SA_KEY` in **Settings → Secrets and variables → Actions** (and optionally `GCP_REGION` variable, defaulting to `us-central1`).
