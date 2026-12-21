# MediID

A full-stack JavaScript hospital admission demo. Patients maintain a reusable profile, show a QR card at reception, book a doctor and try first-aid and ambulance workflows. Use fictional records, contacts, files and messages only. All demo users share the same database.

## Start locally

Use Node.js 24 with npm. In PowerShell, from this folder, run the following on a fresh copy.

```powershell
npm.cmd ci
npm.cmd run dev
```

Open [MediID](http://127.0.0.1:3000). On the prepared computer, dependencies are already installed. If the link works, the app is already running. Run a single server per local data directory. To stop a foreground server, press Ctrl+C. The dev command builds the browser bundle on startup. Restart it after code changes.

For the background instance, identify the listener with `Get-NetTCPConnection -LocalPort 3000 -State Listen`, verify its OwningProcess belongs to MediID in Task Manager, then stop that specific process before restarting. The logs are server.log and error.log.

Without a DATABASE_URL, the app uses embedded PostgreSQL (PGlite) in ./data, applies the initial migration automatically and seeds the demo on startup. No cloud database or .env file is needed. Records and files persist across restarts. The first build can take a moment. If npm is blocked by PowerShell execution policy, use npm.cmd as shown above.

## Review walkthrough

Use the three demo cards on the home page or sign in with any of these accounts. The shared fictional password is `Demo@1234`. Use separate browser profiles or private windows to see different roles simultaneously. Tabs in one browser profile share a session.

| Role | Account | First action |
| --- | --- | --- |
| Patient | patient@mediid.test | Open your ID card, then edit the medical section and save |
| Doctor | doctor@mediid.test | Open pending requests, read the patient summary and accept |
| Reception | reception@mediid.test | Use the sample ID shortcut to look up Aarav Mehta |

1. Register a new fictional patient or use the sample ID `MID-7K3F-92QX`. Scan or copy the QR code. Profile changes are saved one section at a time.
2. Under Appointments, book City General Hospital, General Medicine, Dr. Priya Nair. Choose a time in India Standard Time and add a reason.
3. Sign in as the doctor. Check the allergy chips and accept, reject or reschedule. The patient view refreshes every ten seconds. The other doctors use doctor2, doctor3 and doctor4 at mediid.test.
4. In Reception, look up the ID, enter the admission reason and optionally a ward. Admit and then discharge. The Discharged tab keeps the record. Each staff profile lookup creates a VIEW_PATIENT audit event.
5. In First aid, try the fictional phrase “Chest pain and sweating”. The urgent banner works without a model key. Use Call ambulance (demo) to send a simulated request. The telephone link opens the device dialer and must never be used for testing.
6. As reception, move the request through Dispatched, Arrived and Closed. The patient tracker follows the changes. No real ambulance is sent.

## Configuration

Copy .env.example to .env only when changing defaults. Never commit .env, uploads or data.

| Setting | Purpose |
| --- | --- |
| PORT | Defaults to 3000 on loopback |
| DATA_DIR | Optional local PostgreSQL folder, defaults to ./data |
| UPLOAD_DIR | Private proof files, defaults to ./uploads |
| AI_API_KEY and AI_MODEL | Configure both to enable Gemini for non-urgent chat. Use a model that supports JSON responses via generateContent. Without them, the app shows an offline message. |
| DATABASE_URL | Optional connection string for a separate PostgreSQL demo database |
| SECURE_COOKIE | Set true when serving over HTTPS |

Chat submissions can send the last ten messages, allergies and conditions to Gemini if enabled. Browser speech recognition can use an external speech service. The map link opens OpenStreetMap with shared coordinates. Use only invented information. AI-generated text has no clinical validation and the keyword check can miss emergencies. See [India’s emergency response service](https://www.mha.gov.in/scheme/dial-112-emergency-response-support-system-erss) for real emergencies.

## Checks

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
npm.cmd run e2e
```

TypeScript checks plain JavaScript via checkJs. Vitest and Supertest run on an in-memory database with a temporary upload folder. Playwright uses the built frontend and starts a second Express instance on 3198 with isolated data and AI disabled. On Windows it uses installed Edge. On other systems run `npx playwright install chromium` first. Screenshots appear under test-results.

### Manual device checks

- At 360 px, check navigation, long names, form validation and table rows. Verify that the keyboard does not hide the submit button.
- On a device with a camera, allow access, scan a second screen displaying the QR and check that the code matches. Block camera permission and try typed lookup.
- Test browser location allowed with simulated coordinates and denied with a fictional address. Confirm the map appears only with coordinates. Verify manual entry remains selected if permission is delayed.
- In a browser with speech input, check microphone consent and transcription. Confirm typed input remains usable without access.
- With a test model key and fictional messages only, verify Gemini connectivity, the emergency banner and failure handling. Clinical review is required before any real use.

## External PostgreSQL and deployment preparation

For a **dedicated demo database**, set DATABASE_URL in .env and run these commands. Migrations modify the selected database. Only seed an isolated demo environment. The local server must be stopped before running a separate seed against the same embedded database.

```powershell
npx.cmd prisma migrate deploy
npm.cmd run seed
npm.cmd run build
npm.cmd start
```

Prisma Studio can inspect an external PostgreSQL database via `npx.cmd prisma studio`. The embedded database is in-process. Tests verify its seeded rows and audit events directly.

The server currently binds to loopback. A persistent Node host can put it behind an HTTPS reverse proxy preserving Host. Configure secure cookies and durable, private upload storage. A Vercel deployment would also need a serverless entry, shared rate limiting and a private object store. Do not publish this shared demo with real information. See [the review and roadmap](ROADMAP.md) and [implementation decisions](DECISIONS.md).
