import express from "express";
import helmet from "helmet";
import { ZodError } from "zod";
import { MulterError } from "multer";
import { auth } from "./auth.js";
import { patients } from "./patients.js";
import { appointments } from "./appointments.js";
import { emergencies } from "./emergency.js";

export function createApp(db, uploads = process.env.UPLOAD_DIR || "./uploads") {
  const app = express();
  if (process.env.RENDER === "true") app.set("trust proxy", 1);
  app.get("/healthz", async (_req, res) => {
    res.set("Cache-Control", "no-store");
    try {
      await db.user.findFirst({ select: { id: true, supabaseId: true } });
      res.json({ status: "ok" });
    } catch {
      res.status(503).json({ status: "unavailable" });
    }
  });
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          "upgrade-insecure-requests": null,
          "script-src": ["'self'", "'wasm-unsafe-eval'"],
          "worker-src": ["'self'", "blob:"],
        },
      },
      referrerPolicy: { policy: "no-referrer" },
    }),
  );
  const api = express.Router();
  app.use("/api", api);
  api.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (
      req.method !== "GET" &&
      (req.headers["sec-fetch-site"] === "cross-site" ||
        (req.headers.origin &&
          req.headers.origin !== req.protocol + "://" + req.headers.host))
    )
      return res
        .status(403)
        .json({ error: "Cross-site requests are blocked." });
    next();
  });
  api.use(express.json({ limit: "64kb" }));
  auth(api, db);
  patients(api, db, uploads);
  appointments(api, db);
  emergencies(api, db);
  api.use((_req, res) =>
    res.status(404).json({ error: "API route not found." }),
  );
  api.use((e, _req, res, _next) => {
    if (e instanceof ZodError)
      return res
        .status(400)
        .json({ error: e.issues[0].message, details: e.flatten().fieldErrors });
    if (e instanceof MulterError)
      return res
        .status(400)
        .json({ error: "Upload one JPG, PNG or PDF up to 2 MB." });
    if (e.code === "P2002")
      return res.status(409).json({
        error:
          "This record already exists. Check the email, admission or selected slot.",
      });
    if (e.code === "P2025" || e.code === "ENOENT")
      return res.status(404).json({ error: "Record not found." });
    if (e.type === "entity.parse.failed" || e.type === "entity.too.large")
      return res.status(400).json({ error: "Invalid request body." });
    if (e.status >= 400 && e.status < 600 && !e.type)
      return res.status(e.status).json({ error: e.message });
    console.error("Request failed", e.name, e.code || "");
    res.status(500).json({ error: "Could not complete the request." });
  });
  return app;
}
