import { boolean, foreignKey, index, pgSchema, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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

// 07B.2 • SQL migrations own validation, indexes and access policies.

export const suppliers = peran.table("suppliers", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  code: text("code").notNull(),
  name: text("name").notNull(),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.code),
]).enableRLS();

export const supplierContacts = peran.table("supplier_contacts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  supplierId: uuid("supplier_id").notNull(),
  name: text("name").notNull(),
  email: text("email"),
  phone: text("phone"),
}, t => [
  unique().on(t.organizationId, t.id),
  foreignKey({
    columns: [t.organizationId, t.supplierId],
    foreignColumns: [suppliers.organizationId, suppliers.id],
  }),
]).enableRLS();

export const families = peran.table("families", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  name: text("name").notNull(),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.name),
]).enableRLS();

export const categories = peran.table("categories", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  familyId: uuid("family_id").notNull(),
  name: text("name").notNull(),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.familyId, t.name),
  foreignKey({
    columns: [t.organizationId, t.familyId],
    foreignColumns: [families.organizationId, families.id],
  }),
]).enableRLS();

export const subcategories = peran.table("subcategories", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  categoryId: uuid("category_id").notNull(),
  name: text("name").notNull(),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.categoryId, t.name),
  foreignKey({
    columns: [t.organizationId, t.categoryId],
    foreignColumns: [categories.organizationId, categories.id],
  }),
]).enableRLS();

export const items = peran.table("items", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  subcategoryId: uuid("subcategory_id"),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.code),
  foreignKey({
    columns: [t.organizationId, t.subcategoryId],
    foreignColumns: [subcategories.organizationId, subcategories.id],
  }),
]).enableRLS();

export const supplierSites = peran.table("supplier_sites", {
  organizationId: organizationId(),
  supplierId: uuid("supplier_id").notNull(),
  siteId: uuid("site_id").notNull(),
}, t => [
  primaryKey({ columns: [t.organizationId, t.supplierId, t.siteId] }),
  foreignKey({
    columns: [t.organizationId, t.supplierId],
    foreignColumns: [suppliers.organizationId, suppliers.id],
  }),
  foreignKey({
    columns: [t.organizationId, t.siteId],
    foreignColumns: [sites.organizationId, sites.id],
  }),
]).enableRLS();

export const supplierItems = peran.table("supplier_items", {
  organizationId: organizationId(),
  supplierId: uuid("supplier_id").notNull(),
  siteId: uuid("site_id").notNull(),
  itemId: uuid("item_id").notNull(),
  supplierReference: text("supplier_reference"),
}, t => [
  primaryKey({ columns: [t.organizationId, t.supplierId, t.siteId, t.itemId] }),
  foreignKey({
    columns: [t.organizationId, t.supplierId, t.siteId],
    foreignColumns: [supplierSites.organizationId, supplierSites.supplierId, supplierSites.siteId],
  }),
  foreignKey({
    columns: [t.organizationId, t.itemId],
    foreignColumns: [items.organizationId, items.id],
  }),
]).enableRLS();

export const classificationRules = peran.table("classification_rules", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  sourceProfile: text("source_profile").notNull(),
  sourceLabel: text("source_label").notNull(),
  subcategoryId: uuid("subcategory_id").notNull(),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.sourceProfile, t.sourceLabel),
  foreignKey({
    columns: [t.organizationId, t.subcategoryId],
    foreignColumns: [subcategories.organizationId, subcategories.id],
  }),
]).enableRLS();
