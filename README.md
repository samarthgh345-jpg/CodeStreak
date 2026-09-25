# CodeStreak

**Status:** CodeStreak is feature-complete for the current scope and deployment-prepared. Live MongoDB end-to-end validation is pending until a reachable MongoDB instance is available.

CodeStreak is a coding-consistency tracker that logs active coding sessions directly from your editor. It monitors your daily programming activity to help you maintain consistency and analyze your coding patterns over time.

## Architecture

The system is organized into a monorepo consisting of three main components communicating via a REST API:

```text
                    CODESTREAK
                        │
          ┌─────────────┴─────────────┐
          │                           │
          ▼                           ▼
    VS Code Extension            Web Dashboard
          │                           │
    ActivityTracker              AuthContext
          │                           │
    SessionManager              ProtectedRoute
          │                           │
          ▼                           ▼
       SyncService              REST API Client
          │                           │
          └────────────┬──────────────┘
                       ▼
                  JWT Bearer
                       │
                       ▼
                Express Backend
                       │
              ┌────────┴────────┐
              │                 │
              ▼                 ▼
          Auth/User          Sessions
              │                 │
              └────────┬────────┘
                       ▼
                    MongoDB
                       │
                       ▼
                  Statistics
                       │
                       ▼
                  Dashboard
```

## Repository Structure

```text
apps/
├── extension/    # VS Code extension for tracking editor activity
├── backend/      # Express.js REST API
└── web/          # React + Vite Dashboard
```

## Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd apps/backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and configure your local environment (especially `MONGODB_URI` and `JWT_SECRET`).
4. Start the development server:
   ```bash
   npm run dev
   ```

## Web Setup

1. Navigate to the web directory:
   ```bash
   cd apps/web
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and configure your API URL if not using the default `http://localhost:5000`.
4. Start the frontend:
   ```bash
   npm run dev
   ```

## Extension Setup

1. Navigate to the extension directory:
   ```bash
   cd apps/extension
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Compile the extension (for VS Code testing):
   ```bash
   npm run compile
   ```
   Or use F5 in VS Code to run and debug the extension.

## Environment Variables

**Backend (`apps/backend/.env`)**
* `PORT`: API Port (default 5000)
* `MONGODB_URI`: MongoDB connection string
* `JWT_SECRET`: Secure string for JWT signing
* `JWT_EXPIRES_IN`: Expiration time for tokens (e.g., `7d`)
* `CORS_ORIGIN`: Allowed origins for the web dashboard (e.g., `http://localhost:5173`)
* `NODE_ENV`: Standard environment indicator (`development`, `production`, `test`)

**Web (`apps/web/.env.local`)**
* `VITE_API_BASE_URL`: Base URL of the backend API

## Authentication

CodeStreak uses **JWT Bearer authentication**.
Clients receive a JWT upon login/registration, which must be attached to the `Authorization: Bearer <token>` header for all protected API requests.

## Sync

The VS Code Extension handles synchronization resiliently:
* **Local Queue:** Sessions are stored locally if the backend is unreachable.
* **Authenticated Synchronization:** Uses the VS Code SecretStorage to safely store JWTs.
* **Retries:** Employs bounded exponential backoff.
* **401 Behavior:** Gracefully halts syncing without dropping the queue if authentication is missing or invalid.
* **Idempotent Session Handling:** Prevents duplicate session insertion via unique `sessionId` metadata.

## Core Streak Engine

CodeStreak dynamically computes user coding streaks from underlying session activity using:
* `GET /api/sessions/streak`

**Streak Semantics:**
* **Authentication:** Requires `Authorization: Bearer <token>` and enforces isolation via `req.user.userId`.
* **UTC Calendar Days:** All session timestamps are normalized to UTC boundary dates for consistency.
* **Current Streak:** The consecutive number of UTC days you've coded, continuing through today or yesterday. Drops to `0` if two consecutive midnights pass with no activity.
* **Longest Streak:** The maximum consecutive sequence of coding days recorded historically.
* **Coding Days:** The total number of unique days the user has recorded a valid session.

## Coding Activity Insights

The platform aggregates user session data to provide actionable coding insights via:
* `GET /api/sessions/insights`

Insights feature dynamic daily activity charts, language breakdowns, and project statistics bounded by optional `startDate` and `endDate` query parameters.

## Security

The platform implements strict defensive measures:
* **Helmet:** Safe HTTP header defaults.
* **Rate Limiting:** Protects login/registration endpoints against brute force attacks.
* **Zod Validation:** Safely bounds all incoming API request lengths and data sizes.
* **Body-size limit:** Enforces a strict `100kb` limit on JSON parsing.
* **Ownership Checks:** Session data is strictly isolated using `req.user.userId` attached by the protected JWT middleware.
* **Production Error Masking:** Unhandled exceptions hide server/database internals when `NODE_ENV=production`.
* **CORS Restrictions:** Restricts external origins natively.
* **Privacy-first Tracking:** The extension sends metadata only. Source code, file contents, and absolute paths are never extracted or transmitted.

## Known Limitations

1. **MongoDB E2E Blocked:** Real MongoDB E2E testing is currently environment-blocked on local setups lacking a native MongoDB binary download capability.
2. **JWT Storage:** `localStorage` is used to store the JWT on the web frontend, which remains a known XSS security consideration.
3. **NPM Audit:** Minor/Transitive dependencies (`tar`, `esbuild`) harbor reported vulnerabilities but are maintained at their current versions to prevent breaking architectural changes.

## Deployment & Live E2E Validation Checklist

The final live verification requires an actual MongoDB environment. The following must be performed manually:

**Configuration:**
- [ ] MongoDB available (or reachable MongoDB URI provided)
- [ ] Production `MONGODB_URI` configured
- [ ] Strong `JWT_SECRET` configured
- [ ] JWT expiration configured
- [ ] `CORS_ORIGIN` configured
- [ ] Web API URL configured
- [ ] Extension backend URL configured

**System Verification:**
- [ ] Backend starts successfully (fails clearly if MongoDB is unreachable)
- [ ] `GET /api/health` works (liveness)
- [ ] `GET /api/health/ready` works (readiness requires MongoDB connection)

**E2E Workflow & Security:**
- [ ] Register a new test user
- [ ] Login and verify JWT authentication
- [ ] Verify `/api/auth/me`
- [ ] Create a coding session
- [ ] Verify the session is persisted
- [ ] Fetch the user's sessions, statistics, streak, and coding insights
- [ ] Login through the VS Code extension
- [ ] Generate/queue a coding session in the extension
- [ ] Sync the session
- [ ] Verify the session reaches MongoDB
- [ ] Verify dashboard reflects the persisted data
- [ ] Logout
- [ ] Login again and confirm persisted data is still available
- [ ] Verify another user's data cannot be accessed

**Security Checklist:**
- [ ] Authenticated endpoints reject missing/invalid JWT
- [ ] Users cannot access another user's sessions (cross-user isolation)
- [ ] Session creation cannot spoof userId
- [ ] Passwords are never returned
- [ ] JWT secrets are never exposed
- [ ] Source code/path metadata is not uploaded
- [ ] Production CORS is restricted
- [ ] Rate limiting remains enabled
- [ ] Helmet remains enabled
- [ ] Request validation (Zod) remains enabled
