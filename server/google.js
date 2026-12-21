import { createClient } from "@supabase/supabase-js";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { register, patientCode } from "./schemas.js";

const hash = (token) => createHash("sha256").update(token).digest("hex");
const base = process.env.SUPABASE_URL;
const publicKey = process.env.SUPABASE_PUBLISHABLE_KEY;
const origin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const configured = !!(base && publicKey && origin);
const cookieName = "mediid_google";
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: origin?.startsWith("https://") || process.env.RENDER === "true",
  path: "/api/auth/google",
};
const ttl = 10 * 60 * 1000;
const cookie = (req) =>
  req.headers.cookie
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(cookieName + "="))
    ?.slice(cookieName.length + 1);
const finish = register.pick({
  name: true,
  phone: true,
  dob: true,
  consent: true,
});
let checkedAt = 0,
  enabled = false;

export async function googleEnabled() {
  if (!configured) return false;
  if (Date.now() - checkedAt < 60000) return enabled;
  try {
    const r = await fetch(base + "/auth/v1/settings", {
      headers: { apikey: publicKey },
      signal: AbortSignal.timeout(4500),
    });
    enabled = r.ok && (await r.json()).external?.google === true;
  } catch {
    enabled = false;
  }
  checkedAt = Date.now();
  return enabled;
}

// Each request owns a private storage map. Only the PKCE verifier crosses the redirect.
function client(encoded = "") {
  const map = new Map();
  const key = "mediid-pkce";
  if (encoded)
    map.set(
      key + "-code-verifier",
      Buffer.from(encoded, "base64url").toString(),
    );
  const supabase = createClient(base, publicKey, {
    auth: {
      flowType: "pkce",
      storageKey: key,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: true,
      storage: {
        getItem: (k) => map.get(k) ?? null,
        setItem: (k, v) => {
          map.set(k, v);
        },
        removeItem: (k) => {
          map.delete(k);
        },
      },
    },
  });
  return {
    auth: supabase.auth,
    verifier: () =>
      Buffer.from(map.get(key + "-code-verifier")).toString("base64url"),
  };
}
export function verifiedGoogle(user) {
  if (
    !user?.email_confirmed_at ||
    !user.identities?.some((i) => i.provider === "google") ||
    user.app_metadata?.provider !== "google"
  )
    return null;
  const identity = z
    .object({ id: z.uuid(), email: z.email().max(254).toLowerCase() })
    .safeParse(user);
  if (!identity.success || identity.data.email.endsWith("@mediid.test"))
    return null;
  return { supabaseId: identity.data.id, email: identity.data.email };
}
export function googleRoutes(api, db, limit, signIn, select) {
  api.get("/auth/google", limit(), async (_req, res) => {
    if (!(await googleEnabled())) return res.redirect("/login?issue=provider");
    try {
      const { auth, verifier } = client();
      const { data, error } = await auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: origin + "/api/auth/google/callback",
          skipBrowserRedirect: true,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error || !data.url) throw Error();
      res
        .cookie(cookieName, verifier(), { ...cookieOptions, maxAge: ttl })
        .redirect(data.url);
    } catch {
      res.redirect("/login?issue=provider");
    }
  });
  api.get("/auth/google/callback", limit(), async (req, res) => {
    const verifier = cookie(req);
    res.clearCookie(cookieName, cookieOptions);
    const code = z.string().min(8).max(1024).safeParse(req.query.code);
    if (!configured || !verifier || !code.success)
      return res.redirect("/login?issue=cancelled");
    try {
      const { auth } = client(verifier);
      const { data, error } = await auth.exchangeCodeForSession(code.data);
      if (error || !data.session) return res.redirect("/login?issue=cancelled");
      const result = await auth.getUser(data.session.access_token);
      const identity = verifiedGoogle(result.data.user);
      await auth.signOut({ scope: "local" });
      if (!identity) return res.redirect("/login?issue=provider");
      const known = await db.user.findUnique({
        where: { supabaseId: identity.supabaseId },
        select,
      });
      if (known?.role === "PATIENT" && known.email === identity.email) {
        await signIn(res, known, true);
        return res.redirect("/patient/dashboard");
      }
      if (
        known ||
        (await db.user.findUnique({
          where: { email: identity.email },
          select: { id: true },
        }))
      )
        return res.redirect("/login?issue=exists");
      const token = randomBytes(32).toString("hex");
      await db.enrollment.deleteMany({
        where: { expiresAt: { lte: new Date() } },
      });
      await db.enrollment.create({
        data: {
          ...identity,
          digest: hash(token),
          expiresAt: new Date(Date.now() + ttl),
        },
      });
      res
        .cookie(cookieName, token, { ...cookieOptions, maxAge: ttl })
        .redirect("/google/finish");
    } catch {
      res.redirect("/login?issue=provider");
    }
  });
  api.post("/auth/google/finish", limit(), async (req, res) => {
    const fields = finish.parse(req.body);
    const digest = hash(cookie(req) || "");
    const user = await db.$transaction(async (tx) => {
      const ticket = await tx.enrollment.findUnique({ where: { digest } });
      if (!ticket || ticket.expiresAt <= new Date()) return null;
      await tx.enrollment.delete({ where: { digest } });
      return tx.user.create({
        data: {
          name: fields.name,
          phone: fields.phone,
          email: ticket.email,
          supabaseId: ticket.supabaseId,
          role: "PATIENT",
          consentAt: new Date(),
          patient: {
            create: {
              dob: fields.dob,
              patientCode: patientCode(),
              allergies: [],
              conditions: [],
            },
          },
        },
        select,
      });
    });
    if (!user)
      return res
        .status(401)
        .json({ error: "Sign-in expired. Start again with Google." });
    res.clearCookie(cookieName, cookieOptions);
    await signIn(res.status(201), user);
  });
}
