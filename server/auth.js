import bcrypt from "bcryptjs";
import { randomBytes, createHash } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import { login, register, patientCode } from "./schemas.js";
import { googleEnabled, googleRoutes } from "./google.js";
const hosted = process.env.HOSTED === "true" || process.env.RENDER === "true";

export function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}
export function requireRole(user, ...roles) {
  if (!user) fail(401, "Please sign in again.");
  if (roles.length && !roles.includes(user.role)) fail(403, "Access denied.");
}
export const guard =
  (...roles) =>
  (req, res, next) => {
    requireRole(req.user, ...roles);
    next();
  };
export const limit = () =>
  rateLimit({
    limit: 10,
    windowMs: 60000,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many attempts. Try again in one minute." },
  });
const digest = (value) => createHash("sha256").update(value).digest("hex");
const select = {
  id: true,
  name: true,
  email: true,
  role: true,
  hospital: true,
  doctor: { select: { id: true, hospitalId: true, specialization: true } },
  patient: { select: { id: true, patientCode: true } },
};
const options = {
  httpOnly: true,
  secure: hosted || process.env.SECURE_COOKIE === "true",
  sameSite: "lax",
  path: "/",
};

export function auth(api, db) {
  async function signIn(res, user, redirect = false) {
    const token = randomBytes(32).toString("hex");
    const maxAge = (hosted ? 1 : 8) * 3600000;
    await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await db.session.create({
      data: {
        digest: digest(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + maxAge),
      },
    });
    res.cookie("mediid", token, { ...options, maxAge });
    if (!redirect) res.json({ data: user });
  }
  api.get("/auth/options", async (_req, res) =>
    res.json({
      data: {
        demo: !hosted && !process.env.DATABASE_URL,
        google: await googleEnabled(),
      },
    }),
  );
  googleRoutes(api, db, limit, signIn, select);
  api.post("/auth/register", limit(), async (req, res) => {
    const { name, email, password, phone, dob } = register.parse(req.body);
    if (email.endsWith("@mediid.test"))
      fail(400, "Use a non-reserved email address.");
    if (hosted && password.length < 12)
      fail(400, "Use at least 12 characters.");
    const user = await db.user.create({
      data: {
        name,
        email,
        phone,
        password: await bcrypt.hash(password, 12),
        role: "PATIENT",
        consentAt: new Date(),
        patient: {
          create: {
            dob,
            patientCode: patientCode(),
            allergies: [],
            conditions: [],
          },
        },
      },
      select,
    });
    await signIn(res.status(201), user);
  });
  api.post("/auth/login", limit(), async (req, res) => {
    const credentials = login.parse(req.body);
    if (
      (hosted || process.env.DATABASE_URL) &&
      credentials.email.endsWith("@mediid.test") &&
      credentials.password === "Demo@1234"
    )
      fail(401, "Local demo accounts are disabled.");
    const account = await db.user.findUnique({
      where: { email: credentials.email },
      select: { ...select, password: true },
    });
    if (
      !account?.password ||
      !(await bcrypt.compare(credentials.password, account.password))
    )
      fail(401, "Incorrect email or password.");
    const { password: _, ...user } = account;
    await signIn(res, user);
  });
  api.use(async (req, res, next) => {
    const token = req.headers.cookie?.match(
      /(?:^|;\s*)mediid=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    const session =
      token &&
      (await db.session.findUnique({
        where: { digest: digest(token) },
        include: { user: { select } },
      }));
    if (session && session.expiresAt > new Date()) {
      req.user = session.user;
      req.digest = session.digest;
    }
    next();
  });
  api.get("/auth/session", (req, res) => res.json({ data: req.user || null }));
  api.use(guard());
  api.post("/auth/logout", async (req, res) => {
    await db.session.deleteMany({ where: { digest: req.digest } });
    res.clearCookie("mediid", options).json({ data: true });
  });
}
