# CodeStreak Backend API

The Express + TypeScript + MongoDB backend that stores and retrieves coding sessions produced by the CodeStreak VS Code extension.

---

## 1. What the Backend Does

- Receives completed coding sessions from the VS Code extension via `POST /api/sessions`
- Stores session metadata (start time, end time, duration, project name, languages) in MongoDB
- Handles duplicate sessions idempotently — the extension can safely retry sending the same session
- Provides paginated session retrieval
- Reports database connection health via `GET /api/health`
- **Never** stores source code, file contents, absolute paths, keystrokes, terminal commands, or credentials

---

## 2. Prerequisites

- **Node.js** v18 or later
- **npm** v9 or later
- **MongoDB** v6 or later (running locally or a MongoDB Atlas URI)

> **Tests do not require a real MongoDB installation.** The test suite uses `mongodb-memory-server` (an in-memory MongoDB) that downloads and runs automatically.

---

## 3. Installation

```bash
cd apps/backend
npm install
```

---

## 4. Environment Variables

Copy `.env.example` to `.env` and adjust values:

```bash
cp .env.example .env
```

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/codestreak
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
```

| Variable      | Default                                    | Description                              |
|---------------|--------------------------------------------|------------------------------------------|
| `PORT`        | `5000`                                     | Port the Express server listens on       |
| `MONGODB_URI` | `mongodb://localhost:27017/codestreak`     | MongoDB connection string                |
| `NODE_ENV`    | `development`                              | `development` or `production`            |
| `CORS_ORIGIN` | `*`                                        | Allowed CORS origin for the dashboard    |

---

## 5. How to Start MongoDB Locally

**Option A — MongoDB Community Server**

1. Download and install from https://www.mongodb.com/try/download/community
2. Start MongoDB:
   ```bash
   mongod --dbpath /data/db
   ```

**Option B — Docker**

```bash
docker run -d -p 27017:27017 --name codestreak-mongo mongo:7
```

**Option C — MongoDB Atlas (Cloud)**

1. Create a free cluster at https://cloud.mongodb.com
2. Copy the connection string into your `.env`:
   ```
   MONGODB_URI=mongodb+srv://user:pass@cluster.mongodb.net/codestreak
   ```

---

## 6. How to Start the Backend

**Development (hot reload):**

```bash
npm run dev
```

**Production:**

```bash
npm run build
npm start
```

The server will log:
```
[Database] MongoDB Connected: localhost
[Server] CodeStreak Backend running on port 5000 in development mode
```

If MongoDB is unavailable, the server exits with a descriptive error. It never pretends to be connected.

---

## 7. API Endpoints

### GET /api/health

Returns current API and database status.

**Response:**
```json
{
  "success": true,
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-09-13T10:00:00.000Z",
  "environment": "development"
}
```

`database` values: `"connected"` | `"disconnected"` | `"connecting"` | `"disconnecting"`

---

### POST /api/sessions

Records a completed coding session. Idempotent — re-sending the same `sessionId` returns the existing record with HTTP 200 instead of creating a duplicate.

**Request Body:**
```json
{
  "sessionId": "session-abc123",
  "startTime": "2026-09-13T10:00:00.000Z",
  "endTime": "2026-09-13T10:35:00.000Z",
  "durationSeconds": 2100,
  "projectName": "CodeStreak",
  "workspaceName": "codestreak-workspace",
  "language": "typescript",
  "languages": ["typescript", "javascript"]
}
```

**Responses:**
- `201 Created` — session recorded successfully
- `200 OK` — duplicate `sessionId` (session already exists, no duplicate created)
- `400 Bad Request` — validation error

---

### GET /api/sessions

Returns a paginated list of sessions, newest first.

**Query Parameters:**
- `page` (default: `1`)
- `limit` (default: `20`, max: `100`)

**Response:**
```json
{
  "success": true,
  "data": {
    "sessions": [...],
    "pagination": {
      "page": 1,
      "limit": 20,
      "total": 42,
      "totalPages": 3
    }
  }
}
```

---

### GET /api/sessions/:sessionId

Returns a single session by its `sessionId` string.

**Responses:**
- `200 OK` — session found
- `404 Not Found` — session does not exist

---

## 8. Example Session Request

```bash
curl -X POST http://localhost:5000/api/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "session-abc123",
    "startTime": "2026-09-13T10:00:00.000Z",
    "endTime": "2026-09-13T10:35:00.000Z",
    "durationSeconds": 2100,
    "projectName": "MyProject",
    "workspaceName": "my-workspace",
    "languages": ["typescript"]
  }'
```

---

## 9. How to Run Tests

```bash
npm test
```

Tests use `mongodb-memory-server` — no local MongoDB installation needed. `mongodb-memory-server` downloads the MongoDB binary on first run (this may take a minute on initial setup).

**Test coverage:**
- Health endpoint structure
- Session creation (valid payload)
- Duplicate `sessionId` handling (idempotent)
- Validation rejections (missing fields, invalid timestamps, negative duration, endTime before startTime)
- Pagination
- Single session retrieval + 404 for missing IDs
- Privacy: verifies no source code, document text, or local paths in stored documents

---

## 10. Current Limitations

The following features are intentionally NOT implemented in Phase 3:

- ❌ **Authentication** — no JWT, no login, no signup (Phase 4)
- ❌ **Extension sync** — the VS Code extension does not yet POST to this backend (Phase 5)
- ❌ **Dashboard** — no React frontend (Phase 6)
- ❌ **Analytics / Streaks** — no streak calculation or daily stats (Phase 7)
- ❌ **User accounts** — `userId` field exists in the schema for future use but is not required
- ❌ **Rate limiting** — no per-IP or per-user rate limiting
- ❌ **HTTPS / TLS** — development server only; use a reverse proxy (nginx, Caddy) in production

The backend is designed as a clean foundation for these later phases.

## 11. Export API

CodeStreak supports secure, user-scoped data exports via `GET /api/export`.

* **Formats:** CSV and JSON
* **Scope:** Exports are strictly scoped to the authenticated user's `userId`.
* **History Limits:** Respects the user's current subscription entitlement (`EntitlementService`). FREE (30 days), DEVELOPER (365 days), PRO/BUILDER (unlimited).
* **Semantics:** 
  * VS Code coding duration is correctly preserved from `Session`.
  * GitHub and LeetCode activity events correctly represent 0 seconds duration (duration is not fabricated).

**Example:**
`GET /api/export?format=json&from=2026-09-01&to=2026-09-30&source=VSCODE`
