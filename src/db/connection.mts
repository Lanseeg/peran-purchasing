import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";

// Server-side only. Importing the module never opens a connection.
export function connect() {
  const uri = process.env.PERAN_DATABASE_URL;
  if (!uri) throw new Error("MISSING_URI");
  const parsed = new URL(uri);
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
  if (!["postgres:", "postgresql:"].includes(parsed.protocol) ||
      !parsed.username || !parsed.pathname.slice(1) || parsed.search || parsed.hash ||
      (!local && !parsed.password)) throw new Error("INVALID_URI");
  // Scope the optional CA to this connection. The project root is the working directory.
  const path = resolve("certs", "supabase.crt");
  const pem = process.env.PERAN_DB_CA_PEM?.trim().replace(/\\n/g,"\n");
  const ca = pem || (!local && existsSync(path) ? readFileSync(path, "utf8") : undefined);
  const client = postgres(uri, {
    ssl: local ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
    prepare: false,
    max: 1,
    connect_timeout: 8,
    idle_timeout: 10,
  });
  return { db: drizzle(client), close: () => client.end({ timeout: 2 }) };
}
