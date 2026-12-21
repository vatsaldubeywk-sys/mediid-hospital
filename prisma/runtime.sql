-- Run as the owner in a dedicated MediID database after creating the mediid_api login.
GRANT USAGE ON SCHEMA public TO mediid_api;
GRANT SELECT ON "Doctor", "Hospital" TO mediid_api;
GRANT SELECT, UPDATE, INSERT ON "DoctorSlot" TO mediid_api;
GRANT SELECT, INSERT, UPDATE ON "Patient", "Proof", "Appointment", "Admission", "AmbulanceRequest" TO mediid_api;
GRANT SELECT, INSERT, UPDATE ("name","phone") ON "User" TO mediid_api;
GRANT SELECT, INSERT, DELETE ON "Enrollment","Session" TO mediid_api;
GRANT SELECT, INSERT ON "AuditLog" TO mediid_api;
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['User','Enrollment','Proof','Session','Patient','Doctor','DoctorSlot','Hospital','Appointment','Admission','AmbulanceRequest','AuditLog'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS api_only ON public.%I',tbl);
    EXECUTE format('CREATE POLICY api_only ON public.%I TO mediid_api USING (true) WITH CHECK (true)',tbl);
  END LOOP;
END $$;
