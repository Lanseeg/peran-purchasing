import { defineConfig } from "drizzle-kit";

// Offline generation only. No database credentials or automatic migration.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  strict: true,
});
