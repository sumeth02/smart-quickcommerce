# Google Cloud Auto-Deployment (No Docker)

Every push or pull-request merge into `main` on `sumeth02/smart-quickcommerce` automatically builds and deploys the app live to **Google Cloud Run** using **Google Cloud Build** and **Buildpacks** (no `Dockerfile`).

## How it works

1. [package.json](package.json) defines `"gcp-build": "npm --prefix client ci && npm --prefix client run build"` so Google Cloud Buildpacks installs client dependencies and builds `client/dist/` before running `npm start` (`node src/server.js`).
2. [src/app.js](src/app.js) serves the built React app (`client/dist`) for browser requests (`Accept: text/html`) alongside all `/api/*`, `/health`, `/version`, and `/info` endpoints.
3. [cloudbuild.yaml](cloudbuild.yaml) runs automatically on `main`:
   - Runs `npm ci`, `npm run lint`, and `npm run test:unit`.
   - Ensures the Artifact Registry repository (`smart-quickcommerce` in `europe-west1`) exists.
   - Builds the app with `gcr.io/k8s-skaffold/pack` (`gcr.io/buildpacks/builder:google-24`, no `Dockerfile`).
   - Deploys the new revision live to Cloud Run (`--allow-unauthenticated`).

## One-time Google Cloud setup

### 1. Enable APIs and grant Cloud Build permissions

Run in Google Cloud Shell (or local `gcloud`), replacing `YOUR_PROJECT_ID`:

```bash
export PROJECT_ID="YOUR_PROJECT_ID"
export REGION="europe-west1"

gcloud config set project "$PROJECT_ID"

gcloud services enable \
  cloudbuild.googleapis.com \
  run.googleapis.com \
  artifactregistry.googleapis.com

PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format="value(projectNumber)")
CB_SA="${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com"

for ROLE in roles/run.admin roles/iam.serviceAccountUser roles/artifactregistry.admin; do
  gcloud projects add-iam-policy-binding "$PROJECT_ID" \
    --member="serviceAccount:${CB_SA}" \
    --role="$ROLE"
done
```

> **Note:** If your Cloud Build trigger uses `${PROJECT_NUMBER}-compute@developer.gserviceaccount.com` instead of `@cloudbuild.gserviceaccount.com`, either select `${PROJECT_NUMBER}@cloudbuild.gserviceaccount.com` on the trigger or grant the three roles above to that service account.

### 2. Connect GitHub and create the `main` trigger

1. Open **Google Cloud Console → Cloud Build → Triggers**.
2. Click **Connect repository** → **GitHub** → select `sumeth02/smart-quickcommerce`.
3. Click **Create trigger**:
   - **Name:** `deploy-main-to-cloud-run`
   - **Event:** Push to a branch
   - **Source branch:** `^main$`
   - **Configuration:** Cloud Build configuration file (`cloudbuild.yaml`)

### 3. Set `MONGO_URI` on Cloud Run (required at startup)

Because [src/server.js](src/server.js) connects to MongoDB Atlas (`process.env.MONGO_URI`) on boot, set `MONGO_URI` once on the Cloud Run service (future Cloud Build deployments preserve existing env vars):

1. Open **Google Cloud Console → Cloud Run → `smart-quickcommerce`** (or run once after the first deploy):
   ```bash
   gcloud run services update smart-quickcommerce \
     --region=europe-west1 \
     --set-env-vars="MONGO_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/sqgs?retryWrites=true&w=majority"
   ```
2. In **MongoDB Atlas → Network Access**, allow access from `0.0.0.0/0` (since Cloud Run uses dynamic outbound IPs unless a VPC connector is configured).
