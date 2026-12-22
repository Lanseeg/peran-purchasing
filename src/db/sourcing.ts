import type { TransactionSql } from "postgres";

type Choice = {code:string;name:string};
type Link = Choice & {site:string;siteName:string;reference:string|null;archived:boolean};
type Terms = {version:number;price:string;currency:string;unit:string;moq:string|null;
  multiple:string|null;days:number|null;incoterm:string|null;preferred:boolean;
  qualification:string;until:string|null;recorded:string;expired:boolean};
export type Sources = {sites:Choice[];choices:Choice[];links:(Link & {history:Terms[]})[];admin:boolean};
type Input = {side:"item"|"supplier";code:string;query?:string;change?:Record<string,unknown>};

function field(raw:unknown,max:number,optional=false) {
  if (optional && (raw==null || raw==="")) return "";
  if (typeof raw!=="string" || !raw.trim() || raw.length>max || /\p{Cc}/u.test(raw))
    throw Error("INVALID_SOURCE");
  return raw.trim();
}
function decimal(raw:unknown) {
  if (raw==="" || raw==null) return null;
  const value = field(raw,19).replace(",",".");
  if (!/^\d{1,12}(\.\d{1,6})?$/.test(value) || !/[1-9]/.test(value)) throw Error("INVALID_SOURCE");
  return value;
}

async function write(tx:TransactionSql,org:string,item:string,c:Record<string,unknown>,admin:boolean) {
  if (c.action==="site") {
    if (!admin) throw Error("DENIED");
    const [created] = await tx`insert into peran.sites(organization_id,code,name)
      values(${org},upper(${field(c.site,40)}),${field(c.name,160)})
      on conflict (organization_id,code) do nothing returning id`;
    if (!created) throw Error("SITE_EXISTS");
    return;
  }
  const price = decimal(c.price);
  const currency = field(c.currency,3);
  const unit = field(c.unit,16).toUpperCase();
  const qualification = field(c.qualification,10);
  const preferred = c.preferred===true;
  const until = field(c.until,10,true) || null;
  const days = field(c.days,5,true) || null;
  const incoterm = field(c.incoterm,3,true) || null;
  if (c.action!=="terms" || !Number.isSafeInteger(c.version) || !price ||
    !["EUR","USD","GBP"].includes(currency) ||
    !["pending","blocked","approved"].includes(qualification) || (preferred && qualification!=="approved") ||
    (days && (!/^\d+$/.test(days) || Number(days)>36500)) ||
    (incoterm && !"EXW FCA CPT CIP DAP DPU DDP FAS FOB CFR CIF".split(" ").includes(incoterm)) ||
    (until && (!/^\d{4}-\d\d-\d\d$/.test(until) || !Number.isFinite(Date.parse(until)) ||
      new Date(until).toISOString().slice(0,10)!==until || until<new Date().toISOString().slice(0,10))))
    throw Error("INVALID_SOURCE");
  // Serialize changes with supplier archiving and competing first versions.
  const [supplier] = await tx`select id from peran.suppliers where organization_id=${org}
    and code=${field(c.supplier,80)} and not archived for update`;
  const [site] = await tx`select id from peran.sites where organization_id=${org} and code=${field(c.site,40)}`;
  if (!supplier || !site) throw Error("INVALID_SOURCE");
  const key = tx`organization_id=${org} and site_id=${site.id} and supplier_id=${supplier.id} and item_id=${item}`;
  const [link] = await tx`select supplier_reference from peran.supplier_items where ${key}`;
  const [{version}] = await tx`select coalesce(max(version),0) version from peran.sourcing_terms where ${key}`;
  if (c.version!==version || Boolean(link)!==(c.existing===true)) throw Error("STALE_SOURCE");
  if (!link) {
    await tx`insert into peran.supplier_sites(organization_id,supplier_id,site_id)
      values(${org},${supplier.id},${site.id}) on conflict do nothing`;
    await tx`insert into peran.supplier_items(organization_id,supplier_id,site_id,item_id,supplier_reference)
      values(${org},${supplier.id},${site.id},${item},${field(c.reference,100,true)||null})`;
  }
  await tx`insert into peran.sourcing_terms(organization_id,supplier_id,site_id,item_id,version,
    price,currency,unit,moq,multiple,days,incoterm,qualification,preferred,valid_until)
    values(${org},${supplier.id},${site.id},${item},${version+1},${price},${currency},${unit},
      ${decimal(c.moq)},${decimal(c.multiple)},${days},${incoterm},${qualification},${preferred},${until})`;
}

// Caller sets the authenticated role and checks the account and active organization.
export async function sourcing(tx:TransactionSql,org:string,role:string,input:Input):Promise<Sources> {
  const {side,change} = input;
  const code = field(input.code,80);
  const admin = role==="admin";
  if (side!=="item" && side!=="supplier") throw Error("INVALID_SOURCE");
  if (change) {
    if (side!=="item" || (!admin && role!=="buyer") || org==="dd08d32b-78fb-4666-a68d-5b63a633c701")
      throw Error("DENIED");
    const [row] = await tx`select id from peran.items where organization_id=${org} and code=${code}`;
    if (!row) throw Error("INVALID_SOURCE");
    await write(tx,org,row.id,change,admin);
  }
  const q = field(input.query,200,true);
  const sites = await tx<Choice[]>`select code,name from peran.sites where organization_id=${org} order by code`;
  const choices = side==="item" && (admin || role==="buyer") ? await tx<Choice[]>`
    select code,name from peran.suppliers where organization_id=${org} and not archived
    and (strpos(lower(code),lower(${q}))>0 or strpos(lower(name),lower(${q}))>0)
    order by (code=${q}) desc,code limit 25` : [];
  const other = side==="item" ? tx`s.code,s.name` : tx`i.code,i.name`;
  const filter = side==="item" ? tx`i.code=${code}` : tx`s.code=${code}`;
  const links = await tx<Sources["links"]>`
    select ${other},p.code as site,p.name as "siteName",s.archived,l.supplier_reference as reference,
      coalesce((select json_agg(json_build_object(
        'version',h.version,'price',h.price::text,'currency',h.currency,'unit',h.unit,
        'moq',h.moq::text,'multiple',h.multiple::text,'days',h.days,'incoterm',h.incoterm,
        'qualification',h.qualification,'preferred',h.preferred,'until',h.valid_until,
        'recorded',h.recorded_at,'expired',coalesce(h.valid_until<(now() at time zone 'UTC')::date,false)
      ) order by h.version desc) from peran.sourcing_terms h
      where (h.organization_id,h.supplier_id,h.site_id,h.item_id)=
        (l.organization_id,l.supplier_id,l.site_id,l.item_id)), '[]'::json) as history
    from peran.supplier_items l
    join peran.suppliers s on s.organization_id=l.organization_id and s.id=l.supplier_id
    join peran.items i on i.organization_id=l.organization_id and i.id=l.item_id
    join peran.sites p on p.organization_id=l.organization_id and p.id=l.site_id
    where l.organization_id=${org} and ${filter} order by p.code,s.code,i.code`;
  return {sites,choices,links,admin};
}
