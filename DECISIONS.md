# Implementation decisions

The project folder was empty. The implementation follows the requested JavaScript stack and the functional scope of the MediID plan.

| Area | Implementation and rationale |
| --- | --- |
| Runtime | One Node.js process serves the Vite-built React client and Express JSON API. Plain JavaScript, JSX and CSS keep the requested stack easy to inspect. ESLint and TypeScript checkJs provide automated checks. |
| Database | Prisma uses PostgreSQL. PGlite runs locally and Supabase hosts a separate database. Both initial migrations are supported locally. |
| Sessions | New patient passwords use bcrypt cost 12. Session token digests expire after one hour on Render and eight hours locally. Cookies use HttpOnly and SameSite=Lax with Secure required when hosted. Verified Google identities require consent at enrollment. |
| Authorization | Only patients can register. Reception can look up a code across the demo patient directory. Admissions and dispatch are scoped to the staff hospital. A doctor needs a pending, accepted, rescheduled or completed appointment or an active admission at their hospital. A receptionist viewing a profile alone does not grant every doctor access. Staff profile and proof reads are audited. |
| Identity | The QR only contains a random patient code. The patient card represents self-reported information. Uploading a file does not prove identity. No government ID number field is provided. Files are private downloads checked for MIME, signature and size, without malware scanning. |
| Scheduling | Slots are 30 minutes. Times display in IST. Startup refreshes today plus the next seven calendar dates and hides past slots. Atomic slot reservation and unique keys prevent double booking. Cancellation or rejection releases a slot and retains the old appointment time. Rescheduling reserves a new slot and releases the old one in one transaction. A doctor can confirm a reschedule or the patient can cancel. |
| Admissions | An active key prevents two open admissions for one patient at the same hospital. Discharge releases it. The seeded reception desk belongs to City General. |
| Ambulance | All simulated requests route to the first configured desk. An address substitutes for denied location. Missing coordinates stay null. Status changes are sequential. The separate phone link is real. |
| First aid | Red-flag phrases immediately return a fixed escalation. Other requests require explicit server-side Gemini configuration. Unexpected provider responses fail closed with an availability message. Chat is held in the current screen only. |
| Release | Render hosts a training service backed by Supabase. Source is public on GitHub. Live telephony, ABHA linking, claims processing, native apps and federation are out of scope. |
