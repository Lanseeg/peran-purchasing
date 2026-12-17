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
  const client = postgres(uri, {
    ssl: local ? false : { rejectUnauthorized: true },
    prepare: false,
    max: 1,
    connect_timeout: 8,
    idle_timeout: 10,
  });
  return { db: drizzle(client), close: () => client.end({ timeout: 2 }) };
}
