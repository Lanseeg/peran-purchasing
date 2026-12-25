import type {TransactionSql} from "postgres";
import {field,identifier,invalid} from "./technical-fields.ts";

export type Decision={
  id:string;supplier:string;document:string;kind:"supplier"|"material"|"process";scope:string;
  revision:number;decision:"pending"|"approved"|"blocked";evidence:string;
  starts:string|null;expires:string|null;notes:string;created:string;
};
export type Vendor={id:string;code:string;name:string;archived:boolean};

function date(value:unknown){
  if(value===""||value===null)return null;
  if(typeof value!=="string"||!/^\d{4}-\d\d-\d\d$/.test(value)||value.startsWith("0000"))invalid();
  const day=new Date(value+"T00:00:00Z");
  if(!Number.isFinite(day.valueOf())||day.toISOString().slice(0,10)!==value)invalid();
  return value;
}

export function evidenceFields(c:Record<string,unknown>){
  const starts=date(c.starts),expires=date(c.expires);
  const decision=field(c.decision,12),evidence=field(c.evidence,500,true);
  if(!["pending","approved","blocked"].includes(decision)||
    (decision==="approved"&&(!starts||!evidence))||(expires&&(!starts||expires<starts)))invalid();
  return {starts,expires,decision,evidence,notes:field(c.notes,1000,true)};
}

export async function qualify(tx:TransactionSql,org:string,c:Record<string,unknown>){
  let supplier,document,scope,kind,revision=1;
  if(c.previous!==undefined){
    const [prev]=await tx<Decision[]>`select supplier_id as supplier,document_id as document,kind,scope,revision
      from peran.technical_qualifications where organization_id=${org} and id=${identifier(c.previous)}`;
    if(!prev)throw Error("TECH_CONFLICT");
    ({supplier,document,scope,kind}=prev);
    revision=prev.revision+1;
  }else{
    supplier=identifier(c.supplier);
    document=identifier(c.document);
    scope=field(c.scope,160);
    kind=field(c.kind,12);
    if(!["supplier","material","process"].includes(kind))invalid();
  }
  const {decision,evidence,starts,expires,notes}=evidenceFields(c);
  const [active]=await tx`select 1 from peran.suppliers s join peran.technical_documents d
    on d.organization_id=s.organization_id where s.organization_id=${org} and s.id=${supplier}
    and d.id=${document} and not s.archived and not d.archived`;
  if(!active)throw Error("TECH_CONFLICT");
  await tx`insert into peran.technical_qualifications
    (organization_id,supplier_id,document_id,kind,scope,revision,decision,evidence,starts,expires,notes)
    values (${org},${supplier},${document},${kind},${scope},${revision},${decision},${evidence},${starts},${expires},${notes})`;
}

export async function qualifications(tx:TransactionSql,org:string){
  const [{today}]=await tx<{today:string}[]>`select current_date::text as today`;
  const suppliers=await tx<Vendor[]>`select id,code,name,archived from peran.suppliers
    where organization_id=${org} order by lower(name),code`;
  const records=await tx<Decision[]>`select id,supplier_id as supplier,document_id as document,
    kind,scope,revision,decision,evidence,starts::text,expires::text,notes,created_at::date::text as created
    from peran.technical_qualifications where organization_id=${org} order by revision desc,created_at desc,id`;
  return {records,suppliers,today};
}
