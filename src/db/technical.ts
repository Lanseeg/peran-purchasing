import {qualifications,qualify} from "./qualifications.ts";
import {invalid,field,identifier,documentLink} from "./technical-fields.ts";
import type {TransactionSql} from "postgres";

export type TechnicalDoc={
  id:string;kind:"customer"|"standard";issuer:string;code:string;edition:string;title:string;
  scope:string;link:string;archived:boolean;created:string;
};

export async function publish(tx:TransactionSql,org:string,c:Record<string,unknown>){
  let issuer,code,kind;
  if(c.operation==="create"){
    issuer=field(c.issuer,120);
    code=field(c.code,80);
    kind=field(c.kind,12);
    if(kind!=="customer"&&kind!=="standard")invalid();
  }else if(c.operation==="replace"||c.operation==="archive"){
    const [old]=await tx`update peran.technical_documents set archived=true
      where organization_id=${org} and id=${identifier(c.id)} and not archived returning issuer,code,kind`;
    if(!old)throw Error("TECH_CONFLICT");
    if(c.operation==="archive")return;
    ({issuer,code,kind}=old);
  }else invalid();
  await tx`insert into peran.technical_documents(organization_id,kind,issuer,code,edition,title,scope,link)
    values (${org},${kind},${issuer},${code},${field(c.edition,40)},${field(c.title,200)},
      ${field(c.scope,1500,true)},${documentLink(c.link)})`;
}

export async function technical(tx:TransactionSql,org:string,change?:Record<string,unknown>){
  if(change!==undefined){
    if(!change||typeof change!=="object")invalid();
    if(change.operation==="qualify")await qualify(tx,org,change);
    else await publish(tx,org,change);
  }
  const documents=await tx<TechnicalDoc[]>`select id,kind,issuer,code,edition,title,scope,link,archived,
    created_at::date::text as created from peran.technical_documents where organization_id=${org}
    order by archived,lower(issuer),lower(code),created_at desc`;
  return {documents,...await qualifications(tx,org)};
}
