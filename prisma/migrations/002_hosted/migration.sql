ALTER TABLE "User" ALTER COLUMN "password" DROP NOT NULL, ADD COLUMN "supabaseId" TEXT;
CREATE UNIQUE INDEX "User_supabaseId_key" ON "User"("supabaseId");
CREATE TABLE "Enrollment" (
  "digest" TEXT PRIMARY KEY,
  "supabaseId" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE TABLE "Proof" (
  "patientId" TEXT PRIMARY KEY REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "content" BYTEA NOT NULL CHECK (octet_length("content") <= 2097152),
  "extension" TEXT NOT NULL CHECK ("extension" IN ('jpg','png','pdf'))
);
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Enrollment_expiresAt_idx" ON "Enrollment"("expiresAt");
CREATE INDEX "Appointment_patientId_startsAt_idx" ON "Appointment"("patientId", "startsAt");
CREATE INDEX "Admission_hospitalId_dischargedAt_idx" ON "Admission"("hospitalId", "dischargedAt");
CREATE INDEX "Admission_patientId_idx" ON "Admission"("patientId");
CREATE INDEX "AmbulanceRequest_patientId_createdAt_idx" ON "AmbulanceRequest"("patientId", "createdAt");
CREATE INDEX "AmbulanceRequest_hospitalId_createdAt_idx" ON "AmbulanceRequest"("hospitalId", "createdAt");
CREATE INDEX "Doctor_hospitalId_idx" ON "Doctor"("hospitalId");
CREATE INDEX "User_hospitalId_idx" ON "User"("hospitalId");
-- Supabase clients have no direct data access. The API authenticates and authorizes all requests.
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['User','Enrollment','Proof','Session','Patient','Doctor','DoctorSlot','Hospital','Appointment','Admission','AmbulanceRequest','AuditLog','_prisma_migrations'] LOOP
    IF to_regclass(format('public.%I',tbl)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tbl);
      EXECUTE format('REVOKE ALL ON TABLE public.%I FROM PUBLIC',tbl);
      IF EXISTS (SELECT FROM pg_roles WHERE rolname='anon') THEN
        EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated',tbl);
      END IF;
    END IF;
  END LOOP;
END $$;
