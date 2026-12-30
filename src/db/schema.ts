import { sql } from "drizzle-orm";
import { boolean, date, jsonb, integer, numeric, foreignKey, index, pgSchema, primaryKey, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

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
  extraPhones:jsonb("extra_phones").$type<string[]>().default([]).notNull(),
  phone:text("phone"),
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  code: text("code").notNull(),
  name: text("name").notNull(),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.code),
]).enableRLS();

export const supplierLocations = peran.table("supplier_locations", {
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  supplierId: uuid("supplier_id").notNull(),
  code: text("code").notNull(),
  name: text("name").notNull(),
  postcode: text("postcode"),
  siren:text("siren"),
  siret:text("siret"),
  vat:text("vat"),
  accountCode:text("account_code"),
  paymentTerms:text("payment_terms"),
  latitude: numeric("latitude"),
  longitude: numeric("longitude"),
  address: text("address"),
  city: text("city"),
  country: text("country"),
}, t => [
  unique().on(t.organizationId, t.supplierId, t.id),
  unique().on(t.organizationId, t.supplierId, t.code),
  foreignKey({
    columns: [t.organizationId, t.supplierId],
    foreignColumns: [suppliers.organizationId, suppliers.id],
  }),
]).enableRLS();

export const supplierContacts = peran.table("supplier_contacts", {
  extraPhones:jsonb("extra_phones").$type<string[]>().default([]).notNull(),
  teams:text("teams_url"),
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  supplierId: uuid("supplier_id").notNull(),
  name: text("name").notNull(),
  locationId: uuid("location_id"),
  postcode: text("postcode"),
  functionIcon: text("function_icon"),
  jobTitle: text("job_title"),
  email: text("email"),
  phone: text("phone"),
}, t => [
  unique().on(t.organizationId, t.id),
  foreignKey({
    columns: [t.organizationId, t.supplierId, t.locationId],
    foreignColumns: [supplierLocations.organizationId, supplierLocations.supplierId, supplierLocations.id],
  }),
  foreignKey({
    columns: [t.organizationId, t.supplierId],
    foreignColumns: [suppliers.organizationId, suppliers.id],
  }),
]).enableRLS();

export const families = peran.table("families", {
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  name: text("name").notNull(),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.name),
]).enableRLS();

export const categories = peran.table("categories", {
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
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

export const classificationNodes = peran.table("classification_nodes", {
  id: uuid("id").notNull(),
  organizationId: uuid("organization_id").notNull(),
  parentId: uuid("parent_id"),
  kind: text("kind").notNull(),
},t=>[primaryKey({columns:[t.organizationId,t.id]})]).enableRLS();

export const subcategories = peran.table("subcategories", {
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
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
  archived: boolean("archived").default(false).notNull(),
  revision: integer("revision").default(1).notNull(),
  notes: text("notes"),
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
    foreignColumns: [classificationNodes.organizationId, classificationNodes.id],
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

export const sourcingTerms = peran.table("sourcing_terms", {
  organizationId: uuid("organization_id").notNull(),
  supplierId: uuid("supplier_id").notNull(),
  siteId: uuid("site_id").notNull(),
  itemId: uuid("item_id").notNull(),
  version: integer("version").notNull(),
  price: numeric("price",{precision:18,scale:6}).notNull(),
  currency: text("currency").notNull(),
  unit: text("unit").notNull(),
  moq: numeric("moq",{precision:18,scale:6}),
  multiple: numeric("multiple",{precision:18,scale:6}),
  days: integer("days"),
  incoterm: text("incoterm"),
  preferred: boolean("preferred").notNull().default(false),
  qualification: text("qualification").notNull(),
  validUntil: date("valid_until"),
  recordedAt: timestamp("recorded_at",{withTimezone:true}).notNull().default(sql`clock_timestamp()`),
}, t => [
  primaryKey({columns:[t.organizationId,t.supplierId,t.siteId,t.itemId,t.version]}),
  foreignKey({
    columns:[t.organizationId,t.supplierId,t.siteId,t.itemId],
    foreignColumns:[supplierItems.organizationId,supplierItems.supplierId,supplierItems.siteId,supplierItems.itemId],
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
    foreignColumns: [classificationNodes.organizationId, classificationNodes.id],
  }),
]).enableRLS();

// 07B.3. Keep PostgreSQL decimals as strings to preserve precision.
const sourceKey = () => text("source_key").notNull();
const quantity = () => numeric("quantity", { precision: 24, scale: 6 }).notNull();

export const purchaseOrders = peran.table("purchase_orders", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  sourceKey: sourceKey(),
  orderNumber: text("order_number").notNull(),
  supplierId: uuid("supplier_id").notNull(),
  orderedOn: date("ordered_on").notNull(),
  currency: text("currency").notNull(),
}, t => [
  unique().on(t.organizationId, t.sourceKey, t.orderNumber),
  unique().on(t.organizationId, t.sourceKey, t.id),
  foreignKey({ columns: [t.organizationId, t.supplierId],
    foreignColumns: [suppliers.organizationId, suppliers.id] }),
]).enableRLS();

export const purchaseOrderLines = peran.table("purchase_order_lines", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  sourceKey: sourceKey(),
  orderId: uuid("order_id").notNull(),
  lineNo: integer("line_no").notNull(),
  siteId: uuid("site_id").notNull(),
  sourceItem: text("source_item"),
  departmentCode: text("department_code"),
  description: text("description"),
  itemId: uuid("item_id"),
  quantity: quantity(),
  orderUnit: text("order_unit").notNull(),
  netPrice: numeric("net_price", { precision: 24, scale: 8 }),
  priceUnit: integer("price_unit"),
  priceUom: text("price_uom"),
  netAmount: numeric("net_amount", { precision: 24, scale: 6 }).notNull(),
  erpFields: jsonb("erp_fields").default({}).notNull(),
  isDeleted: boolean("is_deleted").default(false).notNull(),
  sourceAsOf: timestamp("source_as_of", { withTimezone: true, mode: "string" }).notNull(),
}, t => [
  unique().on(t.organizationId, t.orderId, t.lineNo),
  unique().on(t.organizationId, t.sourceKey, t.id),
  foreignKey({ columns: [t.organizationId, t.sourceKey, t.orderId],
    foreignColumns: [purchaseOrders.organizationId, purchaseOrders.sourceKey, purchaseOrders.id] }),
  foreignKey({ columns: [t.organizationId, t.siteId], foreignColumns: [sites.organizationId, sites.id] }),
  foreignKey({ columns: [t.organizationId, t.itemId], foreignColumns: [items.organizationId, items.id] }),
]).enableRLS();

export const goodsReceipts = peran.table("goods_receipts", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: uuid("organization_id").notNull(),
  sourceKey: sourceKey(),
  lineId: uuid("line_id").notNull(),
  documentYear: integer("document_year").notNull(),
  documentNumber: text("document_number").notNull(),
  documentLine: integer("document_line").notNull(),
  postedOn: date("posted_on").notNull(),
  quantity: quantity(),
  unit: text("unit").notNull(),
}, t => [
  unique().on(t.organizationId, t.sourceKey, t.documentYear, t.documentNumber, t.documentLine),
  foreignKey({ columns: [t.organizationId, t.sourceKey, t.lineId],
    foreignColumns: [purchaseOrderLines.organizationId, purchaseOrderLines.sourceKey, purchaseOrderLines.id] }),
]).enableRLS();

// 07B.4. Amounts and rates stay decimal strings until PostgreSQL does the math.
export const fxSettings = peran.table("fx_settings", {
  organizationId: organizationId().primaryKey(),
  baseCurrency: text("base_currency").notNull(),
}).enableRLS();

export const fxDelegations = peran.table("fx_delegations", {
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  grantedBy: uuid("granted_by").notNull().default(sql`auth.uid()`),
  grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
}, t => [
  primaryKey({ columns: [t.organizationId, t.userId] }),
  foreignKey({ columns: [t.organizationId, t.userId],
    foreignColumns: [memberships.organizationId, memberships.userId] }).onDelete("cascade"),
]).enableRLS();

export const fxRates = peran.table("fx_rates", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  baseCurrency: text("base_currency").notNull(),
  quoteCurrency: text("quote_currency").notNull(),
  kind: text("kind", { enum: ["daily", "monthly", "budget"] }).notNull(),
  periodStart: date("period_start").notNull(),
  unitsPerBase: numeric("units_per_base", { precision: 28, scale: 12 }).notNull(),
  recordedBy: uuid("recorded_by").notNull().default(sql`auth.uid()`),
  recordedAt: timestamp("recorded_at", { withTimezone: true, mode: "string" })
    .notNull().default(sql`clock_timestamp()`),
}, t => [
  unique().on(t.organizationId, t.id),
  unique().on(t.organizationId, t.baseCurrency, t.quoteCurrency, t.kind, t.periodStart, t.recordedAt),
]).enableRLS();

// 07B.5. Import metadata; SQL migrations enforce the tenant and source keys.
const importId = () => uuid("id").defaultRandom().primaryKey();
const eventTime = () => timestamp("created_at", { withTimezone: true, mode: "string" })
  .notNull().default(sql`clock_timestamp()`);
export const importProfiles = peran.table("import_profiles", {
  id: importId(), organizationId: organizationId(), sourceKey: sourceKey(),
  report: text("report").notNull(), variant: text("variant").notNull(),
  revision: integer("revision").notNull(), locale: text("locale").notNull(),
  headerRow: integer("header_row").notNull(),
  columnMap: jsonb("column_map").$type<Record<string, string>>().notNull(),
  createdBy: uuid("created_by").notNull(), createdAt: eventTime(),
}, t => [
  unique().on(t.organizationId, t.sourceKey, t.report, t.variant, t.locale, t.revision),
  unique().on(t.organizationId, t.sourceKey, t.id),
]).enableRLS();

export const importRuns = peran.table("import_runs", {
  id: importId(), organizationId: uuid("organization_id").notNull(), sourceKey: sourceKey(),
  profileId: uuid("profile_id").notNull(), fileSha256: text("file_sha256").notNull(),
  sourceAsOf: timestamp("source_as_of", { withTimezone: true, mode: "string" }).notNull(),
  createdBy: uuid("created_by").notNull(), createdAt: eventTime(),
  status: text("status", {enum:["preview","rejected","cancelled","applied","failed"]}).default("preview").notNull(),
  appliedAt: timestamp("applied_at", { withTimezone: true, mode: "string" }),
  appliedBy: uuid("applied_by"), rowCount: integer("row_count").notNull(),
}, t => [
  unique().on(t.organizationId, t.id), unique().on(t.organizationId, t.sourceKey, t.id),
  foreignKey({columns:[t.organizationId,t.sourceKey,t.profileId],
    foreignColumns:[importProfiles.organizationId,importProfiles.sourceKey,importProfiles.id]}),
]).enableRLS();

export const importIssues = peran.table("import_issues", {
  id: importId(), organizationId: uuid("organization_id").notNull(),
  runId: uuid("run_id").notNull(), sheetRow: integer("sheet_row"), field: text("field"),
  severity: text("severity",{enum:["warning","error"]}).notNull(), code: text("code").notNull(),
}, t => [
  foreignKey({columns:[t.organizationId,t.runId], foreignColumns:[importRuns.organizationId,importRuns.id]}),
]).enableRLS();

export const importChanges = peran.table("import_changes", {
  organizationId: uuid("organization_id").notNull(), sourceKey: sourceKey(),
  runId: uuid("run_id").notNull(), lineId: uuid("line_id").notNull(),
  sheetRow: integer("sheet_row").notNull(),
  beforeState: jsonb("before_state"), afterState: jsonb("after_state").notNull(),
}, t => [
  primaryKey({columns:[t.organizationId,t.runId,t.lineId]}),
  foreignKey({columns:[t.organizationId,t.sourceKey,t.runId],
    foreignColumns:[importRuns.organizationId,importRuns.sourceKey,importRuns.id]}),
  foreignKey({columns:[t.organizationId,t.sourceKey,t.lineId],
    foreignColumns:[purchaseOrderLines.organizationId,purchaseOrderLines.sourceKey,purchaseOrderLines.id]}),
]).enableRLS();

// 07B.6 • Personal settings are scoped to one active membership.
type WindowLayout = Record<string, {
  left: number;
  top: number;
  width: number;
  height: number;
  state: "open" | "minimized" | "closed";
}>;

export const userPreferences = peran.table("user_preferences", {
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  theme: text("theme", { enum: ["light", "dark"] }).default("dark").notNull(),
  language: text("language", { enum: ["fr", "en"] }).default("fr").notNull(),
  displayCurrency: text("display_currency"),
  animations: boolean("animations").default(true).notNull(),
  chartMode: text("chart_mode", { enum: ["percent", "amount"] }).default("percent").notNull(),
  layoutVersion: integer("layout_version").default(1).notNull(),
  layout: jsonb("layout").$type<WindowLayout>().default({}).notNull(),
}, t => [
  primaryKey({ columns: [t.organizationId, t.userId] }),
  foreignKey({
    columns: [t.organizationId, t.userId],
    foreignColumns: [memberships.organizationId, memberships.userId],
  }).onDelete("cascade"),
]).enableRLS();

export const favoriteSuppliers = peran.table("favorite_suppliers", {
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  supplierId: uuid("supplier_id").notNull(),
}, t => [
  primaryKey({ columns: [t.organizationId, t.userId, t.supplierId] }),
  index("favorite_suppliers_by_target").on(t.organizationId, t.supplierId),
  foreignKey({
    columns: [t.organizationId, t.userId],
    foreignColumns: [memberships.organizationId, memberships.userId],
  }).onDelete("cascade"),
  foreignKey({
    columns: [t.organizationId, t.supplierId],
    foreignColumns: [suppliers.organizationId, suppliers.id],
  }).onDelete("cascade"),
]).enableRLS();

export const favoriteItems = peran.table("favorite_items", {
  organizationId: uuid("organization_id").notNull(),
  userId: uuid("user_id").notNull(),
  itemId: uuid("item_id").notNull(),
}, t => [
  primaryKey({ columns: [t.organizationId, t.userId, t.itemId] }),
  index("favorite_items_by_target").on(t.organizationId, t.itemId),
  foreignKey({
    columns: [t.organizationId, t.userId],
    foreignColumns: [memberships.organizationId, memberships.userId],
  }).onDelete("cascade"),
  foreignKey({
    columns: [t.organizationId, t.itemId],
    foreignColumns: [items.organizationId, items.id],
  }).onDelete("cascade"),
]).enableRLS();

export const itemMatches = peran.table("item_matches", {
  organizationId: uuid("organization_id").notNull(),
  sourceKey: sourceKey(),
  lineId: uuid("line_id").notNull(),
  supplierId: uuid("supplier_id").notNull(),
  siteId: uuid("site_id").notNull(),
  label: text("label").notNull(),
  itemId: uuid("item_id").notNull(),
  remembered: boolean("remembered").notNull(),
  decidedBy: uuid("decided_by").notNull(),
  decidedAt: timestamp("decided_at", {withTimezone:true}).defaultNow().notNull(),
}, t => [
  primaryKey({columns:[t.organizationId,t.lineId]}),
  foreignKey({columns:[t.organizationId,t.sourceKey,t.lineId],
    foreignColumns:[purchaseOrderLines.organizationId,purchaseOrderLines.sourceKey,purchaseOrderLines.id]}),
  foreignKey({columns:[t.organizationId,t.itemId],foreignColumns:[items.organizationId,items.id]}),
  foreignKey({columns:[t.organizationId,t.supplierId],foreignColumns:[suppliers.organizationId,suppliers.id]}),
  foreignKey({columns:[t.organizationId,t.siteId],foreignColumns:[sites.organizationId,sites.id]}),
]).enableRLS();

export const technicalDocuments = peran.table("technical_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  kind: text("kind").notNull(),
  issuer: text("issuer").notNull(),
  code: text("code").notNull(),
  edition: text("edition").notNull(),
  title: text("title").notNull(),
  scope: text("scope").notNull(),
  link: text("link").notNull(),
  archived: boolean("archived").default(false).notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).defaultNow().notNull(),
  createdBy: uuid("created_by").default(sql`auth.uid()`).notNull(),
},t=>[unique().on(t.organizationId,t.id)]).enableRLS();

export const technicalQualifications = peran.table("technical_qualifications", {
  id: uuid("id").defaultRandom().primaryKey(),
  organizationId: organizationId(),
  supplierId: uuid("supplier_id").notNull(),
  documentId: uuid("document_id").notNull(),
  kind: text("kind").notNull(),
  scope: text("scope").notNull(),
  revision: integer("revision").notNull(),
  decision: text("decision").notNull(),
  evidence: text("evidence").notNull(),
  starts: date("starts"),
  expires: date("expires"),
  notes: text("notes").notNull(),
  createdAt: timestamp("created_at",{withTimezone:true}).defaultNow().notNull(),
  createdBy: uuid("created_by").default(sql`auth.uid()`).notNull(),
},t=>[
  foreignKey({columns:[t.organizationId,t.supplierId],foreignColumns:[suppliers.organizationId,suppliers.id]}),
  foreignKey({columns:[t.organizationId,t.documentId],foreignColumns:[technicalDocuments.organizationId,technicalDocuments.id]}),
]).enableRLS();

export const itemDocuments=peran.table("item_documents",{
  organizationId:uuid("organization_id").notNull(),
  itemId:uuid("item_id").notNull(),
  documentId:uuid("document_id").notNull(),
},t=>[
  primaryKey({columns:[t.organizationId,t.itemId,t.documentId]}),
  foreignKey({columns:[t.organizationId,t.itemId],foreignColumns:[items.organizationId,items.id]}),
  foreignKey({columns:[t.organizationId,t.documentId],foreignColumns:[technicalDocuments.organizationId,technicalDocuments.id]}),
]).enableRLS();
