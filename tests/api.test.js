import { test, expect, beforeAll, afterAll, vi } from "vitest";
import request from "supertest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server/app.js";
import { connect } from "../server/db.js";
import { seed } from "../prisma/seed.js";
import { requireRole } from "../server/auth.js";
import { redFlag, firstAid } from "../server/emergency.js";
import { patientCode, code, profile } from "../server/schemas.js";

let app, db, close, dir, patient, doctor, reception, other;
const mid = "MID-7K3F-92QX";
async function login(key) {
  const agent = request.agent(app);
  await agent
    .post("/api/auth/login")
    .send({ email: key + "@mediid.test", password: "Demo@1234" })
    .expect(200);
  return agent;
}
beforeAll(async () => {
  const connection = await connect("memory://");
  db = connection.db;
  close = connection.close;
  dir = await mkdtemp(join(tmpdir(), "mediid-"));
  await seed(db);
  await seed(db);
  app = createApp(db, dir);
  patient = await login("patient");
  doctor = await login("doctor");
  reception = await login("reception");
  other = await login("patient2");
}, 60000);
afterAll(async () => {
  await close?.();
  if (dir) await rm(dir, { recursive: true, force: true });
});

test("seed and generators", async () => {
  expect(await db.patient.count()).toBe(5);
  expect(await db.doctor.count()).toBe(4);
  expect(await db.doctorSlot.count()).toBe(192);
  expect(code.parse(patientCode())).toMatch(/^MID-/);
  expect(profile.safeParse({ bpSystolic: -1 }).success).toBe(false);
  expect(() => requireRole(null)).toThrow();
  expect(() => requireRole({ role: "PATIENT" }, "DOCTOR")).toThrow();
});
test("registration, ownership and logout", async () => {
  const a = request.agent(app);
  await a.get("/api/patients/me").expect(401);
  const form = {
    name: "Test Person",
    dob: "2000-02-10",
    email: "test@example.com",
    password: "demo-pass1",
    consent: true,
  };
  await a
    .post("/api/auth/register")
    .send({ ...form, role: "DOCTOR" })
    .expect(400);
  await a
    .post("/api/auth/register")
    .send({ ...form, consent: false })
    .expect(400);
  const r = await a.post("/api/auth/register").send(form).expect(201);
  expect(r.body.data.role).toBe("PATIENT");
  await a.post("/api/auth/register").send(form).expect(409);
  await a.get("/api/admissions").expect(403);
  await a.put("/api/patients/me").send({ bloodGroup: "O-" }).expect(200);
  expect((await a.get("/api/patients/me")).body.data.bloodGroup).toBe("O-");
  await a.post("/api/auth/logout").expect(200);
  await a.get("/api/patients/me").expect(401);
});
test("proof validation and authenticated download", async () => {
  const path = "/api/patients/me/id-proof";
  await patient
    .post(path)
    .attach("file", Buffer.from("bad"), "bad.png")
    .expect(400);
  await patient
    .post(path)
    .attach("file", Buffer.alloc(2097153), "big.jpg")
    .expect(400);
  const r = await patient
    .post(path)
    .attach("file", Buffer.from("%PDF-1.4\n%%EOF"), "test.pdf")
    .expect(200);
  const url = r.body.data.govIdUrl;
  await other.get(url).expect(403);
  await patient.get(url).expect(200);
  await reception.get(url).expect(200);
});
test("lookup audit and admission lifecycle", async () => {
  const url = "/api/patients/lookup?code=" + mid;
  await patient.get(url).expect(403);
  await doctor.get(url).expect(403);
  await reception.get(url).expect(200);
  expect(await db.auditLog.count({ where: { action: "VIEW_PATIENT" } })).toBe(
    1,
  );
  const body = { reason: "Demo admission", patientCode: mid };
  const a = await reception.post("/api/admissions").send(body).expect(201);
  await reception.post("/api/admissions").send(body).expect(409);
  await doctor.get(url).expect(200);
  await reception
    .patch("/api/admissions/" + a.body.data.id + "/discharge")
    .expect(200);
  await doctor.get(url).expect(403);
  expect((await reception.get("/api/admissions")).body.data).toEqual([]);
});
test("booking conflict, doctor access, rescheduling, acceptance, cancellation and release", async () => {
  const doc = (await patient.get("/api/doctors")).body.data[0];
  const post = {
    reason: "Check up",
    slotId: doc.slots[0].id,
    doctorId: doc.id,
  };
  const a = await patient.post("/api/appointments").send(post).expect(201);
  await other.post("/api/appointments").send(post).expect(409);
  expect(
    (await db.doctorSlot.findUnique({ where: { id: post.slotId } })).booked,
  ).toBe(true);
  await doctor.get("/api/patients/lookup?code=" + mid).expect(200);
  const url = "/api/appointments/" + a.body.data.id;
  await other.patch(url).send({ status: "CANCELLED" }).expect(403);
  await doctor
    .patch(url)
    .send({ status: "RESCHEDULED", slotId: doc.slots[1].id })
    .expect(200);
  await doctor.patch(url).send({ status: "ACCEPTED" }).expect(200);
  await patient.patch(url).send({ status: "CANCELLED" }).expect(200);
  expect(await db.doctorSlot.count({ where: { booked: true } })).toBe(0);
  const b = await other.post("/api/appointments").send(post).expect(201);
  await doctor
    .patch("/api/appointments/" + b.body.data.id)
    .send({ status: "REJECTED" })
    .expect(200);
});
test("red flags run offline and configured prompts use health context", async () => {
  for (const text of [
    "Chest pain and sweating",
    "seizure",
    "face droop",
    "trouble breathing",
    "severe burns",
    "suspected poisoning",
    "unconscious",
    "severe bleeding",
    "slurred speech",
  ])
    expect(redFlag(text)).toBe(true);
  const r = await patient
    .post("/api/first-aid")
    .send({ message: "Chest pain and sweating" })
    .expect(200);
  expect(r.body.data.emergency).toBe(true);
  await expect(firstAid({ message: "test" }, {}, {})).rejects.toMatchObject({
    status: 503,
  });
  const mock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(
      Response.json({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    reply: "Demo",
                    steps: [],
                    emergency: false,
                  }),
                },
              ],
            },
          },
        ],
      }),
    );
  try {
    const reply = await firstAid(
      { message: "test" },
      { allergies: ["Penicillin"] },
      { AI_API_KEY: "fake", AI_MODEL: "demo" },
    );
    expect(mock.mock.calls[0][1].body).toContain("Penicillin");
    expect(reply.reply).toContain("See a doctor");
  } finally {
    mock.mockRestore();
  }
});
test("location and manual address, ownership and ordered dispatch", async () => {
  await patient.post("/api/ambulance").send({ symptoms: "Test" }).expect(400);
  for (const location of [{ lat: 13, lng: 77 }, { address: "Demo street" }]) {
    const a = await patient
      .post("/api/ambulance")
      .send({ symptoms: "Test", ...location })
      .expect(201);
    const path = "/api/ambulance/" + a.body.data.id;
    await other.get(path).expect(404);
    await reception.patch(path).send({ status: "CLOSED" }).expect(409);
    for (const status of ["DISPATCHED", "ARRIVED", "CLOSED"])
      await reception.patch(path).send({ status }).expect(200);
    expect((await patient.get(path)).body.data.status).toBe("CLOSED");
  }
});
