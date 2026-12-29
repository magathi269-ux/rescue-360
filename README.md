# RESCUE360

**An intelligent post-crash alert and response coordination prototype** for the Road Safety Innovation Challenge and Hackathon 2027 — Emergency Care that Saves Crash Victims.

RESCUE360 demonstrates an alert journey from a possible impact or manual SOS to a confirmed receipt and acknowledgement. It is a **local simulation**, not an emergency service. No real calls, SMS, notifications, dispatch, live GPS, or motion-sensor access are implemented.

## What's included

- Responsive React road-user interface: manual demo SOS, sample motion traces, 10-second false-alarm cancellation window, simulated fresh/stale/missing GPS, fictional landmark and mock recipient.
- Local pending queue that survives browser reloads; automatic retry while the app is open and the backend is reachable; one UUID per incident prevents duplicate server records.
- Four explicit states: **Pending** (device saved), **Sent** (server accepted), **Received** (mock recipient confirms), and **Acknowledged** (mock recipient responds). Receipt does not mean help is on the way.
- React mock responder workspace with inbox, status filter, incident details, receipt and acknowledgement actions.
- Python/FastAPI API with SQLite storage, input validation, transactional idempotency, and monotonic status transitions.
- Production web build with an app-shell service worker (API calls are never cached).
- Capacitor configuration and dependencies for optional Android packaging; Android device testing and native platform generation are not included.

## Architecture

    React road user ── local persistent pending queue
              │
              │  POST /api/incidents (same UUID on retry)
              ▼
    Python FastAPI ── SQLite incident records and event history
              ▲
              │  GET list / PATCH status
    React mock responder dashboard

Device storage uses browser localStorage in this MVP. SQLite is used on the backend, rather than a native SQLite queue. Both components run on your own computer; no API key or paid service is needed.

## Run on Windows (VS Code)

Install Python 3.11+ and Node.js 22+ first. If using the ZIP, extract it and open the rescue-360 folder in VS Code. On Windows you can double-click start-backend.bat, wait for the server to start, and then double-click start-frontend.bat. Alternatively, when the source has been pushed to GitHub, clone the repository:

    git clone https://github.com/magathi269-ux/rescue-360.git
    cd rescue-360
    code .

**Terminal 1 — backend (from the repository root)**

    python -m venv .venv
    .venv\Scripts\python.exe -m pip install -r backend\requirements.txt
    .venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000

**Terminal 2 — frontend**

    cd frontend
    npm ci
    npm run dev

Open http://127.0.0.1:5173/ in your browser. The API docs are at http://127.0.0.1:8000/docs. For the separate mock responder view, open another tab at http://127.0.0.1:5173/#responder.

### Demonstration
1. Select the normal motion or pothole-like trace and run it; no alert should be created.
2. Run the simulated impact trace, then cancel within 10 seconds. No incident should be created.
3. Select missing GPS and simulate offline. Send a demo SOS; its status remains Pending.
4. Turn the offline simulation off. The same incident ID is retried and becomes Sent when accepted.
5. On the Responder tab, confirm receipt. The road-user screen shows Received.
6. Click Acknowledge demo alert. The road-user screen shows Acknowledged.
7. Repeat with stale GPS. The old fix time and uncertainty are visible.

All scenarios are fictional. Never perform crash tests, test while driving, or rely on this software during a real emergency.

### Build the web app

    cd frontend
    npm run build
    npm run preview

Open http://127.0.0.1:4173/. Keep the backend running. Once loaded online, the production app shell can be opened from cache if connectivity is lost. A pending queue is not a guarantee of offline delivery.

### Optional Android packaging

The React frontend includes Capacitor 8 configuration, the Android dependency, and the CLI. The web version is the tested prototype. To prepare an Android wrapper in a supported Android Studio environment:

    cd frontend
    npm ci
    npm run build
    npx cap add android
    npx cap sync android
    npx cap open android

The native wrapper requires a reachable, local/trusted HTTPS demo API endpoint at build time (set VITE_API_BASE to its origin). The web development proxy is not available in native builds. Do not open the unauthenticated demo API to the internet or use real incident information. Secure native API connectivity and Android testing are future work. No APK is supplied.

## Testing

From the repo root:

    python -m unittest backend.test_main -v

From frontend:

    npm test
    npm run build

For the DOM integration test, start the API on port 8000 with an empty disposable database, build the frontend, then run:

    node scripts/test-ui.mjs

The optional Playwright browser test is in tests/browser_demo.py (requires Python playwright, installed Chromium, running API and Vite). Run only with a disposable database. The current build was tested with Python unit tests, Node unit tests, and a DOM integration test against a real local FastAPI instance. The DOM integration test verified persisted-queue reload as well as delivery and acknowledgement. Full graphical browser testing could not run in this environment, and Android testing remains unverified.

## Prototype limitations and next steps

- The simulated motion threshold is a demonstration rule, not a trained or validated crash-detection model. Actual acceleration readings may vary with device, mount, road and motion.
- Fictional coordinates and names only. No location permissions or real recipient data are collected.
- Browser storage may be cleared; retries run while the app is open. Native background execution and durable device SQLite storage are not implemented.
- No authentication, external messaging provider or emergency service integration. Keep the API bound to loopback and use a temporary database; no real incidents.
- A real-world pilot would require consent, authorized response partners, security controls, hardware testing and independent validation. No claims about response times, crash detection accuracy, or lives saved are made.

## API routes

| Method | Route | Purpose |
|---|---|---|
| GET | /api/health | Demo API availability |
| POST | /api/incidents | Create incident or retry same ID |
| GET | /api/incidents | List mock incidents |
| GET | /api/incidents/{id} | Retrieve status and history |
| PATCH | /api/incidents/{id}/status | Explicit receipt or acknowledgement |

The project follows the proposal's simulation-first scope.
