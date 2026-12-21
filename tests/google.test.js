import { it, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import { connect } from "../server/db.js";
import { randomUUID } from "node:crypto";

let app, db, close, verifiedGoogle;
const subject = {
  id: randomUUID(),
  email: "test@example.org",
  email_confirmed_at: new Date().toISOString(),
  identities: [{ provider: "google" }],
  app_metadata: { provider: "google" },
  user_metadata: { role: "RECEPTION" },
};
beforeAll(async () => {
  vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "sb_publishable_test");
  vi.stubEnv("APP_ORIGIN", "http://localhost:3000");
  const { createApp } = await import("../server/app.js");
  verifiedGoogle = (await import("../server/google.js")).verifiedGoogle;
  const connection = await connect("memory://");
  db = connection.db;
  close = connection.close;
  app = createApp(db);
}, 90000);
afterAll(async () => {
  vi.unstubAllEnvs();
  await close?.();
});
it("does not accept unverified email, other providers or reserved identities", () => {
  expect(verifiedGoogle({ ...subject, email_confirmed_at: null })).toBeNull();
  expect(
    verifiedGoogle({ ...subject, app_metadata: { provider: "email" } }),
  ).toBeNull();
  expect(
    verifiedGoogle({ ...subject, email: "doctor@mediid.test" }),
  ).toBeNull();
  expect(verifiedGoogle(subject)).toEqual({
    supabaseId: subject.id,
    email: subject.email,
  });
});
it("keeps PKCE credentials server-side and restricts Google enrollment to patients", async () => {
  const original = globalThis.fetch;
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, options) => {
      if (!String(url).startsWith("https://example.supabase.co/"))
        return original(url, options);
      if (String(url).endsWith("/settings"))
        return Response.json({ external: { google: true } });
      if (String(url).includes("/token?")) {
        expect(JSON.parse(options.body).code_verifier.length).toBeGreaterThan(
          20,
        );
        return Response.json({
          access_token: "test",
          refresh_token: "test",
          expires_in: 3600,
          token_type: "bearer",
          user: subject,
        });
      }
      if (String(url).includes("/logout"))
        return new Response(null, { status: 204 });
      return Response.json(subject);
    });
  try {
    const agent = request.agent(app);
    const cb = "/api/auth/google/callback?code=testcode1234";
    await agent.get(cb).expect("Location", "/login?issue=cancelled");
    const r = await agent.get("/api/auth/google").expect(302);
    expect(r.headers.location).toContain("code_challenge=");
    expect(r.headers["set-cookie"][0]).toContain("HttpOnly");
    await agent.get(cb).expect("Location", "/google/finish");
    const form = {
      name: "Fictional Patient",
      dob: "1999-02-14",
      consent: true,
    };
    await agent
      .post("/api/auth/google/finish")
      .send({ ...form, role: "DOCTOR" })
      .expect(400);
    await agent
      .post("/api/auth/google/finish")
      .send({ ...form, consent: false })
      .expect(400);
    const user = await agent
      .post("/api/auth/google/finish")
      .send(form)
      .expect(201);
    expect(user.body.data.role).toBe("PATIENT");
    await agent.post("/api/auth/google/finish").send(form).expect(401);
    await agent.post("/api/auth/logout").expect(200);
    await agent.get("/api/auth/google").expect(302);
    await agent.get(cb).expect("Location", "/patient/dashboard");
    expect(await db.user.count()).toBe(1);
  } finally {
    mock.mockRestore();
  }
}, 30000);
