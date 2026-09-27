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

## Activity Source Architecture

CodeStreak is evolving from a VS Code-only tracking tool into a multi-source developer intelligence platform.
Currently, CodeStreak natively receives activity from VS Code, but the backend is designed to accept multiple sources through a generic `CodingActivity` architecture.

```text
VS Code ─────┐
GitHub ──────┤
LeetCode ────┤ (Planned)
             ▼
      Activity Source
             ▼
     Activity Normalizer
             ▼
       CodeStreak API
             ▼
    MongoDB (CodingActivity)
```

### Projects Intelligence

The **Projects** page unifies developer project data securely across multiple sources without unsafe automatic merging or fabricating duration.

- **VS Code →** Contributes `coding time`, `session count`, and `languages` based on accurate `Session` telemetry.
- **GitHub →** Contributes `activity count`, `commit count`, and metadata based on exact webhook/polling occurrences. 
- **Aggregation →** CodeStreak dynamically groups intelligence on the backend allowing robust analytics (multi-source filtering, 366-day paginated limits, language composition, recent activity dates). **GitHub commits are explicitly never converted into fake coding duration**.

- **Generic Representation:** Raw activity objects are parsed by source-specific adapters (`VSCodeActivitySource`) and transformed via the `ActivityNormalizer` into a standardized `CodingActivity`.
- **User Isolation & Privacy:** The normalization layer strips all secrets, forces user-ownership verification, and guarantees no source code leaves the normalization boundary.
- **Idempotency:** A unique composite constraint (`userId` + `source` + `sourceActivityId`) ensures duplicate events from any external platform are safely ignored.

## GitHub Integration

CodeStreak supports connecting a GitHub account to automatically track your commits. 

**Architecture & Reliability:**
- CodeStreak initiates a standard OAuth web flow asking for `repo` and `read:user` scopes, secured with CSRF state protection.
- The `Integration` model securely stores the GitHub access token server-side (`select: false` to prevent accidental leakage). Tokens are never exposed to the frontend or included in error messages.
- The user can trigger a manual sync which securely paginates through commit data from accessible repositories for a bounded **rolling 30-day UTC window**.
- **Idempotency:** Commit SHA guarantees duplicate syncs never pollute the database.
- **Graceful Fault Tolerance:** Fetching handles GitHub rate limits and revoked authorizations appropriately (429/403) by surfacing exact errors to the UI and skipping inaccessible repositories individually without aborting the entire sync process.
- **Disconnect:** The user can disconnect at any time, which securely destroys the `Integration` document and token while safely preserving all historical `CodingActivity`.

**Environment Setup:**
To enable GitHub integration locally, configure your GitHub OAuth application and add the following to `apps/backend/.env`:
* `GITHUB_CLIENT_ID`: Your GitHub OAuth App Client ID
* `GITHUB_CLIENT_SECRET`: Your GitHub OAuth App Client Secret
* `GITHUB_CALLBACK_URL`: `http://localhost:5173/integrations/github/callback`

## Unified Analytics (Phase 9.4)

CodeStreak features a unified analytics engine (`GET /api/analytics`) that aggregates data from both the active tracker (VS Code) and passive sources (GitHub). 

**Important Data Distinctions:**
- **VS Code:** Duration-based metrics are calculated strictly from active `Session` records.
- **GitHub:** Commits are considered discrete activity events (counted in `CodingActivity`). CodeStreak strictly avoids fabricating arbitrary coding time for GitHub commits, maintaining analytic credibility. Commit activity contributes to "total activities" but NOT "coding duration".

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

## Unified Activity Timeline

CodeStreak provides a consolidated timeline of all developer activity across sources (e.g., VS Code, GitHub) via:
* `GET /api/activity`

**Features:**
* **Authentication:** Requires `Authorization: Bearer <token>` and enforces strict isolation using `req.user.userId`.
* **Pagination:** Supports `page` (default `1`) and `limit` (default `20`, max `100`).
* **Filtering:** Supports `source` (`VSCODE`, `GITHUB`, `LEETCODE`) and date ranges (`startDate`, `endDate`).
* **Privacy:** Tokens and OAuth credentials are never returned.

**Example Response:**
```json
{
  "success": true,
  "data": {
    "activities": [
      {
        "id": "64abcd1234567890",
        "source": "GITHUB",
        "activityType": "COMMIT",
        "startedAt": "2026-09-25T14:30:00Z",
        "title": "Fix authentication middleware",
        "projectName": "codestreak"
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 1,
      "totalPages": 1
    }
  }
}
```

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
