import { z } from "zod";
import { randomInt } from "node:crypto";

export function patientCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const group = () =>
    Array.from({ length: 4 }, () => chars[randomInt(chars.length)]).join("");
  return "MID-" + group() + "-" + group();
}
export const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^MID-[A-Z0-9]{4}-[A-Z0-9]{4}$/, "Enter an ID like MID-7K3F-92QX");
export const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
export const required = z
  .string()
  .trim()
  .min(1, "This field is required")
  .max(1000);
export const short = z.string().trim().max(120);
const phone = z
  .string()
  .trim()
  .regex(/^(?:\+?[\d ()-]{7,20})?$/, "Enter a valid phone number");
const dob = z.iso
  .date()
  .refine(
    (v) =>
      v >= "1900-01-01" &&
      v <= new Date(Date.now() + 19800000).toISOString().slice(0, 10),
    "Check the date of birth",
  )
  .transform((v) => new Date(v));
export const login = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(1).max(128),
});
export const register = login.extend({
  name: short.min(2),
  phone: phone.optional(),
  dob,
  consent: z.literal(true),
  password: z
    .string()
    .min(8)
    .refine((v) => Buffer.byteLength(v) <= 72, "Use a shorter password"),
});
const tags = z.array(short.min(1)).max(30);
export const profile = z
  .strictObject({
    name: short.min(2),
    phone,
    dob,
    gender: short,
    bloodGroup: z.enum(["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
    allergies: tags,
    conditions: tags,
    bpSystolic: z.int().positive().max(400).nullable(),
    bpDiastolic: z.int().positive().max(300).nullable(),
    sugarLevel: z.number().positive().max(3000).nullable(),
    history: z.string().trim().max(3000),
    govIdType: short,
    insuranceProvider: short,
    insurancePolicyNo: short,
    emergencyName: short,
    emergencyPhone: phone,
  })
  .partial();
export const ambulance = z
  .strictObject({
    symptoms: required,
    address: z.string().trim().max(500).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine(
    (v) =>
      (v.lat != null && v.lng != null) ||
      (v.lat == null && v.lng == null && !!v.address),
    "Enter an address or share your location",
  );
export const chat = z.strictObject({
  message: required,
  history: z
    .array(
      z.strictObject({
        role: z.enum(["user", "assistant"]),
        text: z.string().max(2000),
      }),
    )
    .max(10)
    .default([]),
});
