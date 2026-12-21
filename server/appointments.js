import { z } from "zod";
import { guard, fail } from "./auth.js";
import { id, short, required } from "./schemas.js";
import { summary } from "./patients.js";

const physician = {
  include: { user: { select: { name: true } }, hospital: true },
};
async function reserve(tx, doctorId, slotId) {
  const claimed = await tx.doctorSlot.updateMany({
    where: {
      doctorId,
      id: slotId,
      booked: false,
      startsAt: { gt: new Date() },
    },
    data: { booked: true },
  });
  if (!claimed.count)
    fail(409, "That slot is unavailable. Choose another time.");
  return tx.doctorSlot.findUniqueOrThrow({ where: { id: slotId } });
}
export function appointments(api, db) {
  api.get("/hospitals", async (_req, res) =>
    res.json({
      data: await db.hospital.findMany({ orderBy: { name: "asc" } }),
    }),
  );
  api.get("/doctors", async (req, res) => {
    const where = z
      .strictObject({
        hospitalId: id.optional(),
        specialization: short.optional(),
      })
      .parse(req.query);
    const data = await db.doctor.findMany({
      where,
      orderBy: { id: "asc" },
      include: {
        ...physician.include,
        slots: {
          where: { booked: false, startsAt: { gt: new Date() } },
          orderBy: { startsAt: "asc" },
        },
      },
    });
    res.json({ data });
  });
  api.get("/appointments", guard("PATIENT", "DOCTOR"), async (req, res) => {
    const u = req.user;
    const where = u.patient
      ? { patientId: u.patient.id }
      : { doctorId: u.doctor.id };
    const data = await db.appointment.findMany({
      where,
      include: { patient: summary, doctor: physician },
      orderBy: { startsAt: "asc" },
    });
    res.json({ data });
  });
  api.post("/appointments", guard("PATIENT"), async (req, res) => {
    const { doctorId, slotId, reason } = z
      .strictObject({ doctorId: id, slotId: id, reason: required })
      .parse(req.body);
    const data = await db.$transaction(async (tx) => {
      const slot = await reserve(tx, doctorId, slotId);
      return tx.appointment.create({
        data: {
          doctorId,
          slotId,
          reason,
          patientId: req.user.patient.id,
          startsAt: slot.startsAt,
        },
      });
    });
    res.status(201).json({ data });
  });
  api.patch(
    "/appointments/:id",
    guard("PATIENT", "DOCTOR"),
    async (req, res) => {
      const { status, slotId, note } = z
        .strictObject({
          status: z.enum([
            "ACCEPTED",
            "CANCELLED",
            "REJECTED",
            "RESCHEDULED",
            "COMPLETED",
          ]),
          slotId: id.optional(),
          note: short.optional(),
        })
        .parse(req.body);
      const patient = req.user.patient;
      if (!!patient !== (status === "CANCELLED"))
        fail(403, "Action unavailable for your account.");
      if ((status === "RESCHEDULED") !== !!slotId)
        fail(400, "Select a new time only when rescheduling.");
      const data = await db.$transaction(async (tx) => {
        const item = await tx.appointment.findUnique({
          where: { id: id.parse(req.params.id) },
        });
        if (!item) fail(404, "Appointment not found.");
        if (
          patient
            ? item.patientId !== patient.id
            : item.doctorId !== req.user.doctor.id
        )
          fail(403, "Access denied.");
        const allowed = {
          PENDING: ["ACCEPTED", "REJECTED", "CANCELLED", "RESCHEDULED"],
          ACCEPTED: ["RESCHEDULED", "CANCELLED", "COMPLETED"],
          RESCHEDULED: ["ACCEPTED", "REJECTED", "CANCELLED", "RESCHEDULED"],
        };
        if (!allowed[item.status]?.includes(status))
          fail(409, "This appointment has already changed.");
        const slot = slotId ? await reserve(tx, item.doctorId, slotId) : null;
        const release = !!slot || ["CANCELLED", "REJECTED"].includes(status);
        const changed = await tx.appointment.updateMany({
          where: { id: item.id, status: item.status, slotId: item.slotId },
          data: {
            status,
            note: patient ? undefined : note,
            slotId: release ? (slot?.id ?? null) : undefined,
            startsAt: slot?.startsAt,
          },
        });
        if (!changed.count) fail(409, "This appointment has already changed.");
        if (release)
          await tx.doctorSlot.update({
            where: { id: item.slotId },
            data: { booked: false },
          });
        return tx.appointment.findUnique({ where: { id: item.id } });
      });
      res.json({ data });
    },
  );
}
