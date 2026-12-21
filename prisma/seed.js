import bcrypt from "bcryptjs";
import { pathToFileURL } from "node:url";
import { connect } from "../server/db.js";

export async function seed(db, staffPasswords = null) {
  if (process.env.DATABASE_URL && !staffPasswords)
    throw Error("Shared demo passwords are disabled for external databases.");
  const password = staffPasswords ? null : await bcrypt.hash("Demo@1234", 10);
  const hospitals = [
    {
      id: "city",
      name: "City General Hospital",
      type: "GOVT",
      city: "Bengaluru",
      address: "12 Lake Road",
    },
    {
      id: "grove",
      name: "Grove Medical Centre",
      type: "PRIVATE",
      city: "Bengaluru",
      address: "81 Park Avenue",
    },
  ];
  for (const h of hospitals)
    await db.hospital.upsert({ where: { id: h.id }, create: h, update: {} });
  async function account(key, name, role, fields) {
    const email = key + "@mediid.test";
    return db.user.upsert({
      where: { email },
      update: {},
      create: {
        name,
        email,
        role,
        password: staffPasswords
          ? await bcrypt.hash(staffPasswords[key], 12)
          : password,
        ...fields,
      },
    });
  }
  await account("reception", "Meera Shah", "RECEPTION", { hospitalId: "city" });
  if (!staffPasswords)
    for (const [i, name] of [
      "Aarav Mehta",
      "Ananya Rao",
      "Kabir Singh",
      "Nisha Das",
      "Rohan Sen",
    ].entries()) {
      await account(i ? "patient" + (i + 1) : "patient", name, "PATIENT", {
        phone: "000000000" + i,
        consentAt: new Date(),
        patient: {
          create: {
            patientCode: [
              "MID-7K3F-92QX",
              "MID-5MDH-B2KB",
              "MID-K98H-25AS",
              "MID-BG26-8KXS",
              "MID-95EG-F2QW",
            ][i],
            dob: new Date(1998 - i * 4 + "-04-18"),
            gender: i % 2 ? "Female" : "Male",
            bloodGroup: ["O+", "A+", "B-", "AB+", "O-"][i],
            allergies: i % 2 ? [] : ["Penicillin"],
            conditions: i % 2 ? ["Hypothyroidism"] : ["Asthma"],
            bpSystolic: 118,
            bpDiastolic: 78,
            sugarLevel: 92,
            emergencyName: "A. Mehta",
            emergencyPhone: "0000000009",
          },
        },
      });
    }
  for (const [i, name] of [
    "Dr. Priya Nair",
    "Dr. Arjun Patel",
    "Dr. Ishaan Roy",
    "Dr. Diya Kapoor",
  ].entries()) {
    const id = "dr" + i;
    await account(i ? "doctor" + (i + 1) : "doctor", name, "DOCTOR", {
      doctor: {
        create: {
          id,
          hospitalId: i < 2 ? "city" : "grove",
          specialization: [
            "General Medicine",
            "Cardiology",
            "General Medicine",
            "Dermatology",
          ][i],
        },
      },
    });
    await schedule(db, id);
  }
}
export async function refreshSchedule(db) {
  for (const doctor of await db.doctor.findMany({ select: { id: true } }))
    await schedule(db, doctor.id);
}
async function schedule(db, id) {
  const day = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  const slots = [];
  for (let d = 0; d < 8; d++)
    for (const hour of [9, 10, 11, 14, 15, 16]) {
      const startsAt = new Date(
        new Date(day + "T00:00:00+05:30").getTime() + (24 * d + hour) * 3600000,
      );
      slots.push({
        doctorId: id,
        startsAt,
        endsAt: new Date(+startsAt + 1800000),
      });
    }
  await db.doctorSlot.createMany({ data: slots, skipDuplicates: true });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { db, close } = await connect();
  try {
    await seed(db);
    console.log("Demo hospitals, accounts and slots ready.");
  } finally {
    await close();
  }
}
