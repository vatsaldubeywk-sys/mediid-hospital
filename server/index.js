import { resolve } from "node:path";
import express from "express";
import { connect } from "./db.js";
import { seed, refreshSchedule } from "../prisma/seed.js";
import { createApp } from "./app.js";

const production = process.argv.includes("--production");
const hosted = process.env.RENDER === "true" || process.env.HOSTED === "true";
if (
  hosted &&
  (!process.env.DATABASE_URL ||
    !process.env.DATABASE_URL.includes("sslmode=verify-full"))
)
  throw new Error("A verified TLS database connection is required.");
if (!production) {
  const { build } = await import("vite");
  await build();
}
const { db, close } = await connect();
if (!process.env.DATABASE_URL) await seed(db);
if (hosted) {
  await refreshSchedule(db);
  setInterval(
    () =>
      refreshSchedule(db).catch(() => console.error("Schedule refresh failed")),
    6 * 3600000,
  ).unref();
}
const app = createApp(db);
app.use(express.static("dist"));
app.get("/{*path}", (_req, res) => res.sendFile(resolve("dist/index.html")));
const port = Number(process.env.PORT || 3000);
const server = app.listen(
  port,
  hosted ? "0.0.0.0" : process.env.HOST || "127.0.0.1",
  () => console.log("MediID listening on port " + port),
);
for (const event of ["SIGINT", "SIGTERM"])
  process.once(event, () =>
    server.close(async () => {
      await close();
      process.exit(0);
    }),
  );
