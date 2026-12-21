# MediID plan review and roadmap

## Plan summary

The review demo connects three tasks through one patient ID. A patient enters a reusable health profile, a doctor receives and manages appointment requests, and reception retrieves the same information during admission. First-aid chat and a simulated ambulance tracker demonstrate emergency handoff. The plan defers real dispatch, national health ID integrations, claims, federation and mobile apps.

## Delivery status

| Plan phase | Local result | Review evidence |
| --- | --- | --- |
| 0–1 Setup and data | React, Express, Prisma, PostgreSQL schema and repeatable seed | Two hospitals, four doctors, five fictional patients, one receptionist |
| 2–3 Accounts and profile | Role restrictions, patient registration, medical details, health ID, QR and protected files | Login, wrong-role checks, reload, file limits and access tests |
| 4 Admissions | ID lookup, camera option, staff audit, admit, list and discharge | Browser tests passed for typed lookup and a simulated camera feed. API audit assertions passed. Physical camera check pending |
| 5 Appointments | Slot filtering, booking, accept, reject, reschedule, complete and cancel | Browser acceptance plus API conflict and slot release tests |
| 6 First aid | Offline red-flag detection, optional Gemini and browser speech input | Keyword and mocked provider tests. Live model and microphone checks pending |
| 7 Ambulance | GPS or address, reception queue and patient tracker | Browser tests with simulated GPS permissions, polling and sequential dispatch |
| 8 Review | Demo access, responsive styling, automated tests and runbook | Desktop and 360 px checks. See README for device testing |
| 9 Hosting | Pending an approved hosting target and access | No public URL. Local files and in-process limits require adaptation for serverless hosting |

## Missing requirements and next milestones

The plan leaves the following decisions open. Each row gives a proposed owner and an observable condition for completion.

| Priority | Open question | Proposed owner and acceptance condition |
| --- | --- | --- |
| Before public sharing | Who verifies a patient or staff member, corrects duplicate profiles and recovers accounts? | Product and hospital operations define proof review, identity matching, staff provisioning, deactivation and recovery. Test each role with a disabled account. |
| Before public sharing | Which profiles may staff open, for how long, and under what consent? What happens to minors and proxies? | Hospital privacy lead approves an access matrix, consent withdrawal, retention, export, correction, deletion and exception handling. Test cross-hospital denial, expired relationships and audited emergency access. |
| Before public sharing | Where are documents, backups and logs stored? Who reviews access? | Engineering validates private storage, malware screening, encryption, restore procedures, audited access review, rate limits, monitoring and incident response. Protect the demo with restricted access and remove shared credentials before any real deployment. |
| Before clinical evaluation | Who owns first-aid wording and escalation? Can external providers process the information? | Clinical and privacy leads approve test cases for missed emergencies, ambiguous language, dangerous advice, refusals, provider outages, accessibility and localized alternatives. Keep real callers separate from simulations. |
| Before a hospital pilot | How should routing, bed capacity, transfers, cancellations and no-shows work? | Operations defines facility selection, queues, bed inventory, scheduling exceptions, reschedule confirmation, handover and notification rules. Test collisions and offline recovery. |
| Before a hospital pilot | What scale, uptime, device and accessibility targets must be met? | Engineering and users agree on response time, load, recovery objectives, language support and accessibility. Run load tests, keyboard and screen-reader checks and a physical device pilot. |

## Suggested sequence

1. **Review demo** — Run the README walkthrough with synthetic data. Test the camera and microphone on intended devices. Configure a test model if needed. Verify any ABHA comparisons against current official sources before presenting them.
2. **Private staging** — Choose a host and database, implement durable proof storage, restrict access and migrate a dedicated test database. Test a backup restore, failed deployment rollback and all three roles over HTTPS.
3. **Pilot readiness** — Complete the access, consent, operational and clinical milestones above. Obtain the participating hospital’s sign-off on a limited, monitored pilot.
4. **Future integrations** — Scope real dispatch, ABHA/ABDM, insurance and cross-facility exchange separately. Require provider agreements, sandbox verification and incident handling before enabling any live connection.
