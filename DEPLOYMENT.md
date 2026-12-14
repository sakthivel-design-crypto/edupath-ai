# EduPath AI production deployment

This project deploys as two services: the Vite client on Vercel and the Express API on Render. It uses SQLite and private resume files, so the Render API requires a persistent disk and must run as a single instance. This guide configures deployment but does not deploy the project.

## Before deploying

- Push the project to a Git provider that both platforms can access. The repository root contains `render.yaml`; the Vercel project uses `client` as its root directory.
- Use Node.js 22.12 or newer for both projects.
- Decide on the production Vercel origin (for example, `https://edupath.example.com`) before configuring CORS and Firebase.
- The production Firebase project must have Google sign-in enabled. Add the Vercel production domain under Firebase Authentication's authorized domains and configure the matching OAuth consent/client settings in Google Cloud.
- Restrict the Firebase Web API key to the required Firebase APIs and website referrers. Firebase Web SDK values are public client configuration compiled into the browser; never put Firebase Admin credentials, Gemini keys, or other server secrets in a `VITE_` variable.

## Environment variables

### Vercel (`client`)

Set these for the Production environment (and separately for Preview if using preview deployments):

| Variable | Required | Value |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Yes | Full Render API URL ending in `/api`, e.g. `https://edupath-ai-api.onrender.com/api` |
| `VITE_FIREBASE_API_KEY` | Yes | Firebase Web app API key (public client configuration) |
| `VITE_FIREBASE_AUTH_DOMAIN` | Yes | Firebase Web app auth domain |
| `VITE_FIREBASE_PROJECT_ID` | Yes | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Yes | Firebase Web app storage bucket value |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Yes | Firebase Web app sender ID |
| `VITE_FIREBASE_APP_ID` | Yes | Firebase Web app ID |

These six Firebase values come from the Firebase console's Web app configuration. They are intentionally browser-visible and are not Admin credentials. Do not configure Admin service-account JSON, Gemini API keys, or ID tokens in Vercel client variables.

### Render (`server`)

The root `render.yaml` defines the web service, start/build commands, health check, and persistent disk. Enter these values when creating/syncing the Blueprint or in the Render service's Environment settings:

| Variable | Required | Value |
| --- | --- | --- |
| `CORS_ORIGINS` | Yes | Comma-separated exact browser origins, with scheme and no path; e.g. `https://edupath.example.com` |
| `FIREBASE_PROJECT_ID` | Yes | The same Firebase project ID used by the client |
| `GOOGLE_APPLICATION_CREDENTIALS` | Yes on Render | Absolute path to the Firebase Admin service-account Secret File, e.g. `/etc/secrets/firebase-admin.json` |
| `GEMINI_API_KEY` | Optional | Server-only Gemini key to enable Gemini-powered features |
| `GEMINI_MODEL` | Optional | Gemini model name; defaults to `gemini-2.5-flash` |

Render supplies `PORT`. The Blueprint sets `NODE_ENV=production`, `HOST=0.0.0.0`, `DATABASE_PATH=/var/data/edupath.sqlite`, and `RESUME_STORAGE_DIR=/var/data/private-resumes`. Keep the database and resume directory on the mounted disk. The server verifies Firebase ID tokens using Firebase Admin's Application Default Credentials; on Render, upload the service-account JSON through the service's **Secret Files** UI and set `GOOGLE_APPLICATION_CREDENTIALS` to its absolute path. Never commit or paste the service-account JSON into this repository, Blueprint, logs, or client variables. Grant the account only the Firebase permissions needed for token verification.

The other `server/.env.example` entries (demo thresholds, grading rules, optional resume-role overrides, and upload limit) have code defaults and only need deployment values when those options are intentionally customized. Do not use demo scoring/eligibility defaults as official institutional policy.

## Deploy the frontend to Vercel

1. Import the Git repository as a Vercel project and set **Root Directory** to `client`.
2. Use Node.js `22.x` or newer (at least `22.12.0`). `client/vercel.json` sets `npm ci`, `npm run build`, `dist`, and a single-page-app fallback for client-side routes.
3. Add all required Vercel variables above to Production. Set `VITE_API_BASE_URL` to the Render service origin plus `/api`; Vite embeds these values at build time, so redeploy after changing them.
4. Add the exact Vercel production origin to Render's `CORS_ORIGINS` value. Add a preview origin only if required; do not use `*` or a broad preview-domain wildcard.
5. Add the deployed Vercel domain to Firebase Authentication's authorized domains. Confirm Google sign-in succeeds and the API returns `200` from `/api/health`.

## Deploy the API to Render

1. Create a Blueprint from the repository root and review `render.yaml`. The service uses `server` as its root, `npm ci` as its build command, and `npm start` as its start command.
2. Use a paid Render instance that supports a persistent disk. Keep the configured disk mounted at `/var/data`, retain a single API instance, and do not scale horizontally: SQLite is a single-writer, local-file database.
3. Set `CORS_ORIGINS` to the exact Vercel origin(s), `FIREBASE_PROJECT_ID` to the production Firebase project, and add the Firebase Admin service-account JSON as a Render Secret File. Set `GOOGLE_APPLICATION_CREDENTIALS` to that file's absolute path. Never put private key contents in normal environment variables or source control.
4. Optionally add `GEMINI_API_KEY` as a Render-only secret if Gemini features are wanted. Without it, rule-based features remain available and Gemini-only requests report that the service is not configured.
5. Deploy and verify the Render health check at `/api/health`, then verify authenticated requests from the deployed frontend. Do not test by disabling Firebase authentication or broadening CORS.

## Persistence, backups, and operational limits

- Render's local filesystem is ephemeral unless backed by a persistent disk. The Blueprint places both SQLite and resume uploads on `/var/data`; without the disk, records and uploaded resumes can disappear on restart or deploy.
- A Render disk is attached to one instance, so SQLite does not support horizontal scaling or multiple API instances. For multi-instance growth, migrate to a managed relational database and durable object storage before scaling.
- Configure and periodically test a backup/export process for `/var/data/edupath.sqlite` and `/var/data/private-resumes`. Back up SQLite using its online backup API or a quiesced/consistent copy; do not copy only the main database file while WAL writes are active. Restrict backups because student records and resumes are sensitive personal data.
- Existing local `server/data` files are ignored by Git and are not migrated by this deployment setup. Import any data deliberately using a secured, tested migration process.
- Monitor disk capacity, service health, dependency/runtime updates, and Firebase credential rotation. Keep the service-account file private and replace it promptly if it is ever exposed.

## Local commands

From `client`, `npm ci` then `npm run build` performs the production TypeScript/Vite build. From `server`, `npm ci` then `npm start` starts the API; `npm test` runs the API tests. Copy the relevant `.env.example` files to local ignored env files and use local-only credentials for development.
