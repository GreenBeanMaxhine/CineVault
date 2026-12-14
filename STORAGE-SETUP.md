# CineVault Storage Dashboard — first-stage integration

## Included
- `storage.html`, `storage.css`, `storage.js`: standalone professional admin page.
- `index.html`: adds **Tools → Storage Dashboard** to the existing admin tools menu.
- `sw.js`: updates the offline shell to cache the new dashboard assets.
- Existing CineVault data, styles, app logic, TV data, and features are included under the filenames referenced by `index.html`.

## Important status
This is the separate dashboard UI and navigation integration. Google OAuth, live account storage, persistent upload history, and actual uploads are **not active yet**. The page intentionally shows an unconfigured-backend notice instead of inventing storage numbers or claiming uploads succeeded.

## Required backend contract
Deploy a secure same-origin Cloudflare Worker/API under `/api/storage` implementing:
- `GET /overview` → `{ accounts: [{ email, displayName, storageUsedBytes, storageQuotaBytes }], recentUploads: [{ fileName, status }], uploadsThisMonth }`
- `GET /google/connect` → `{ authorizationUrl }` after creating a CSRF-protected OAuth state and PKCE challenge.
- `POST /uploads` → accept `multipart/form-data` with a `file` field, stream/resume upload to an authorized Drive, verify Drive metadata, persist the file ID and owner-account ID, then return `{ status, fileId }`.

The Worker must keep OAuth client secrets and refresh tokens server-side (for example, encrypted Durable Object/D1 storage or another secure server-side store). Do not put client secrets or refresh tokens in `storage.js`, `app.js`, GitHub Pages, or browser localStorage. Use least-privilege Google Drive scopes, CSRF protection, session authentication, upload size/type checks, rate limits, and resumable upload handling. Add an explicit disconnect/revoke endpoint before enabling account removal.

## Google storage note
Separate Google accounts retain separate quotas; shared folders do not pool quotas. The dashboard should report each account independently and must follow Google account and Drive policies. Only upload media you own or are authorized to store.

## Deploy
1. Copy all files in this folder to the same directory as your existing CineVault `index.html` on GitHub Pages.
2. Keep your existing `logo.png` in the repository (it was not among the uploaded source files). Keep the filenames exactly as supplied (`index.html`, `styles.css`, `app.js`, `data.js`, `features.js`, `tv-shows-data.js`, `sw.js`, `manifest.webmanifest`).
3. Add the Cloudflare Worker and configure its `/api/storage/*` route on the same origin (or change the `API` constant in `storage.js` to your trusted API origin and configure CORS/cookies correctly).
4. Configure Google OAuth consent screen and redirect URI to the Worker callback. Do not commit credentials.

The current dashboard page is safe to preview before the backend exists; the account and upload controls remain inactive until the API responds successfully.
