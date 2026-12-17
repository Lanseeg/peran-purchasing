import { sql } from "drizzle-orm";
import { connect } from "../src/db/connection.mts";

try {
  const { db, close } = connect();
  try {
    const [row] = await db.execute(sql`select 1 as ok`);
    if (row?.ok !== 1) throw new Error("CHECK_FAILED");
    console.log("PostgreSQL OK via Drizzle · SELECT 1");
  } finally {
    await close();
  }
} catch (error) {
  // Never log a driver error or the URI, which may contain a password.
  const reason = error instanceof Error ? error.message : "";
  console.error(reason === "MISSING_URI" ? "Ajoute PERAN_DATABASE_URL dans .env.local."
    : reason === "INVALID_URI" || reason === "Invalid URL" ? "URI PostgreSQL invalide. Voir BASE-LOCALE.md."
    : "Connexion impossible. Vérifie le réseau, le certificat, le port et les identifiants.");
  process.exitCode = 1;
}
