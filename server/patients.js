import { unlink } from "node:fs/promises";
import { resolve } from "node:path";
import multer from "multer";
import { z } from "zod";
import { guard, fail } from "./auth.js";
import { profile, code, id, short, required } from "./schemas.js";

const include = { user: { select: { name: true, email: true, phone: true } } };
export const summary = {
  select: {
    patientCode: true,
    allergies: true,
    conditions: true,
    bloodGroup: true,
    user: { select: { name: true, phone: true } },
  },
};
function expose({ govIdUrl, ...record }) {
  return {
    ...record,
    govIdUrl: govIdUrl
      ? "/api/patients/" + record.patientCode + "/id-proof"
      : null,
  };
}
const upload = multer({
  limits: { fileSize: 2 * 1024 * 1024 + 1, files: 1, fields: 0 },
}).single("file");
const types = [
  ["image/png", "png", "89504e470d0a1a0a"],
  ["image/jpeg", "jpg", "ffd8ff"],
  ["application/pdf", "pdf", "255044462d"],
];
export function patients(api, db, folder) {
  const self = guard("PATIENT"),
    desk = guard("RECEPTION");
  async function find(patientCode) {
    const p = await db.patient.findUnique({ where: { patientCode }, include });
    if (!p) fail(404, "No patient found for this ID.");
    return p;
  }
  async function allow(user, p, action) {
    if (user.role === "PATIENT") {
      if (user.patient.id !== p.id) fail(403, "Access denied.");
      return;
    }
    if (user.role === "DOCTOR") {
      const linked = await db.appointment.findFirst({
        where: {
          patientId: p.id,
          doctorId: user.doctor.id,
          status: { in: ["PENDING", "ACCEPTED", "RESCHEDULED", "COMPLETED"] },
        },
      });
      const admitted = await db.admission.findFirst({
        where: {
          patientId: p.id,
          hospitalId: user.doctor.hospitalId,
          dischargedAt: null,
        },
      });
      if (!linked && !admitted)
        fail(
          403,
          "An appointment or active admission at your hospital is required.",
        );
    }
    await db.auditLog.create({
      data: { actorId: user.id, targetId: p.id, action },
    });
  }
  api.get("/patients/me", self, async (req, res) => {
    res.json({ data: expose(await find(req.user.patient.patientCode)) });
  });
  api.put("/patients/me", self, async (req, res) => {
    const { name, phone, ...fields } = profile.parse(req.body);
    const p = await db.patient.update({
      where: { id: req.user.patient.id },
      data: { ...fields, user: { update: { name, phone } } },
      include,
    });
    res.json({ data: expose(p) });
  });
  api.post("/patients/me/id-proof", self, upload, async (req, res) => {
    const f = req.file;
    const match = types.find(
      ([mime, , magic]) =>
        f &&
        f.mimetype === mime &&
        f.buffer.subarray(0, magic.length / 2).toString("hex") === magic,
    );
    if (!match) fail(400, "Choose a JPG, PNG or PDF up to 2 MB.");
    const old = await find(req.user.patient.patientCode);
    const file = { extension: match[1], content: f.buffer };
    await db.patient.update({
      where: { id: old.id },
      data: {
        govIdUrl: "database",
        proof: { upsert: { create: file, update: file } },
      },
    });
    if (old.govIdUrl && /^[a-f0-9-]{36}\.(png|jpg|pdf)$/.test(old.govIdUrl))
      await unlink(resolve(folder, old.govIdUrl)).catch(() => {});
    res.json({ data: expose(await find(old.patientCode)) });
  });
  api.get(
    "/patients/:code/id-proof",
    guard("PATIENT", "DOCTOR", "RECEPTION"),
    async (req, res) => {
      const p = await find(code.parse(req.params.code));
      await allow(req.user, p, "VIEW_PROOF");
      if (!p.govIdUrl) fail(404, "No proof uploaded.");
      res.set("Content-Security-Policy", "default-src 'none'; sandbox");
      if (p.govIdUrl === "database") {
        const file = await db.proof.findUniqueOrThrow({
          where: { patientId: p.id },
        });
        return res
          .attachment("demo-proof." + file.extension)
          .send(Buffer.from(file.content));
      }
      if (!/^[a-f0-9-]{36}\.(png|jpg|pdf)$/.test(p.govIdUrl))
        fail(404, "No proof uploaded.");
      res.download(
        resolve(folder, p.govIdUrl),
        "demo-proof." + p.govIdUrl.split(".").pop(),
      );
    },
  );
  api.get(
    "/patients/lookup",
    guard("RECEPTION", "DOCTOR"),
    async (req, res) => {
      const p = await find(code.parse(req.query.code));
      await allow(req.user, p, "VIEW_PATIENT");
      res.json({ data: expose(p) });
    },
  );
  api.post("/admissions", desk, async (req, res) => {
    const input = z
      .strictObject({
        patientCode: code,
        hospitalId: id.optional(),
        ward: short.optional(),
        reason: required,
      })
      .parse(req.body);
    const hospitalId = req.user.hospital.id;
    if (input.hospitalId && input.hospitalId !== hospitalId)
      fail(403, "Wrong hospital.");
    const p = await find(input.patientCode);
    const data = await db.$transaction(async (tx) => {
      const record = await tx.admission.create({
        data: {
          hospitalId,
          admittedBy: req.user.id,
          patientId: p.id,
          activeKey: hospitalId + "-" + p.id,
          ward: input.ward,
          reason: input.reason,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: req.user.id,
          targetId: p.id,
          action: "CREATE_ADMISSION",
        },
      });
      return record;
    });
    res.status(201).json({ data });
  });
  api.get("/admissions", desk, async (req, res) => {
    const status = z
      .enum(["active", "discharged"])
      .default("active")
      .parse(req.query.status);
    const data = await db.admission.findMany({
      where: {
        hospitalId: req.user.hospital.id,
        dischargedAt: status === "active" ? null : { not: null },
      },
      include: { patient: summary },
      orderBy: { admittedAt: "desc" },
    });
    res.json({ data });
  });
  api.patch("/admissions/:id/discharge", desk, async (req, res) => {
    const data = await db.admission.update({
      where: {
        id: id.parse(req.params.id),
        hospitalId: req.user.hospital.id,
        dischargedAt: null,
      },
      data: { dischargedAt: new Date(), activeKey: null },
    });
    res.json({ data });
  });
}
