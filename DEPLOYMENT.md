# MediID hosted training service

This release is for synthetic information and supervised demonstrations. It has no clinical clearance. Do not use it for actual admissions or emergency calls.

## Hosting

- One Node.js 24 web service on Render in Singapore serves the built React frontend and Express API. The service binds to the supplied PORT. Check [database readiness](https://mediid-hospital.onrender.com/healthz) after deployment.
- A dedicated Supabase project in Mumbai holds records and proof files. Connect through the session pooler on port 5432 with sslmode=verify-full and sslrootcert=prisma/supabase-ca.crt. The connection URL belongs in Render's secret settings.
- Run migrations as a separate administrator before the app starts. Use Prisma migrate deploy with a verified connection. For a new installation, create a NOINHERIT login named mediid_api with a generated password, apply prisma/runtime.sql, and use that login for DATABASE_URL. It must not own tables, bypass row-level security or have schema creation rights.
- Bootstrap the fictional facilities with the exported seed function in prisma/seed.js and a map of distinct random passwords for reception, doctor, doctor2, doctor3 and doctor4. Keep them in a private credential store. The seed command with local sample passwords refuses remote databases.
- Provision the application environment in the Render dashboard. Set HOSTED=true, SECURE_COOKIE=true, NODE_ENV=production, NODE_VERSION to a supported Node 24 release, DATABASE_URL, SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Never put the database owner password, a Supabase service-role key or a Google client secret in the browser.
- Build with `npm ci --include=dev && npm run lint && npm run typecheck && npm run build`. Start with `npm start`. Check the deployed commit against main. The supplied GitHub Actions example is inactive. Run npm test, npm audit and npm run e2e before releasing changes.

## Google sign-in

1. Create a Google Cloud OAuth client of type Web application. Set its authorized redirect URI to the Supabase project URL followed by `/auth/v1/callback`. Configure consent, audience and test accounts as required. Follow the [Supabase provider instructions](https://supabase.com/docs/guides/auth/social-login/auth-google).
2. Enable the Google provider in Supabase Authentication and store the client ID and secret there. Use the hosted app origin as the Supabase site URL. Allow the exact application callback `https://mediid-hospital.onrender.com/api/auth/google/callback` for this deployment. Use the corresponding origin for any other deployment.
3. The app checks provider availability for up to a minute at a time. Reload the login page after activation. Select Continue with Google and complete consent and a date of birth on the first visit. Sign out and back in to confirm the same patient ID is retained. Existing password accounts must use their original sign-in method. Staff roles cannot be claimed by email matching.
4. An authorization code and a browser-bound PKCE verifier are exchanged on the server. The server checks the verified Google identity with Supabase, ends that Supabase session and issues a separate MediID session. Supabase logout alone does not revoke an existing app session.

## Operational boundaries

- The first-aid model requires AI_API_KEY and AI_MODEL. Without both, general replies stay offline. The local keyword check still produces the simulated emergency option. The separate telephone link is real.
- IP rate limits are in memory for this single instance. Plan a shared limit store before scaling. Establish recovery and account lockout policies, staff MFA, user deprovisioning, clinical review, malware scanning, patient-access review, load tests, backups and retention controls before any pilot.
- A release smoke test can leave clearly marked fictional discharge and closed dispatch history. Do not delete audit records as routine cleanup.
- If a release fails, check the health endpoint, deployment status, TLS and database permissions. Roll back to a known compatible commit. Review schema compatibility before reverting application versions. No automated destructive database rollback is included.
