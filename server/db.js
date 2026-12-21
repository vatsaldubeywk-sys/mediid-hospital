import "dotenv/config";
import { readFile } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { PGlite } from "@electric-sql/pglite";
import { PrismaPGlite } from "pglite-prisma-adapter";

export async function connect(directory = process.env.DATA_DIR || "./data") {
  const url = directory === "memory://" ? null : process.env.DATABASE_URL;
  let embedded, adapter;
  if (url)
    adapter = new PrismaPg({
      connectionString: url,
      max: 4,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
    });
  else {
    embedded = new PGlite(directory);
    const check = await embedded.query(
      "SELECT to_regclass('public.\"User\"') AS users",
    );
    if (!check.rows[0].users) {
      const sql = await readFile(
        new URL("../prisma/migrations/001_init/migration.sql", import.meta.url),
        "utf8",
      );
      await embedded.exec("BEGIN;" + sql + ";COMMIT;");
    }
    const current = await embedded.query(
      "SELECT to_regclass('public.\"Enrollment\"') AS enrollment",
    );
    if (!current.rows[0].enrollment) {
      const sql = await readFile(
        new URL(
          "../prisma/migrations/002_hosted/migration.sql",
          import.meta.url,
        ),
        "utf8",
      );
      await embedded.exec("BEGIN;" + sql + ";COMMIT;");
    }
    adapter = new PrismaPGlite(embedded);
  }
  const db = new PrismaClient({ adapter });
  return {
    db,
    close: async () => {
      await db.$disconnect();
      if (embedded) await embedded.close();
    },
  };
}
