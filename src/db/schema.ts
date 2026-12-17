import { boolean, index, pgSchema, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

// Supabase migrations own the DDL, checks and policies. Never migrate auth.users.
const peran = pgSchema("peran");
export const organizations = peran.table("organizations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

const organizationId = () => uuid("organization_id").notNull()
  .references(() => organizations.id, { onDelete: "restrict" });

export const sites = peran.table("sites", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  code: text("code").notNull(),
  name: text("name").notNull(),
}, site => [
  unique().on(site.organizationId, site.code),
  unique().on(site.organizationId, site.id),
]).enableRLS();

export const memberships = peran.table("memberships", {
  organizationId: organizationId(),
  userId: uuid("user_id").notNull(), // FK to auth.users(id) in the SQL migration
  role: text("role", { enum: ["admin", "buyer", "viewer"] }).notNull(),
  active: boolean("active").notNull().default(true),
}, member => [
  primaryKey({ columns: [member.organizationId, member.userId] }),
  index("memberships_by_user").on(member.userId, member.organizationId),
]).enableRLS();
