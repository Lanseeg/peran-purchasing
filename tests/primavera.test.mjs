import test from "node:test";
import assert from "node:assert/strict";
import {identify,suggestMapping} from "../src/imports/models.ts";
import {prepare,extract} from "../src/imports/batch.ts";
import {statusChoices} from "../src/imports/status-rules.ts";

test("Primavera ECF keeps series distinct on a single site and excludes cancellations",()=>{
  const headers="TipoDoc;Serie;NumDoc;DataDoc;Fornecedor;Nome;NumLinha;Artigo;Descricao;Familia;Unidade;Quantidade;PrecUnit;Desconto1;TotalLiquido;TaxaIva;Moeda;CondPag;DataEntrega;QuantSatisfeita;Estado".split(";");
  const row=(year,state)=>["ECF",year,"001",year+"-03-03","F1","Fornecedor","1","A","Item","Grupo","UN","2","10,50","0","21","23","EUR","30 dias",year+"-03-18","0",state];
  const p={kind:identify(headers),map:suggestMapping(headers,[]),header:1,headers,site:"PT-01",
    formats:{decimal:"comma",calendar:"dmy",statuses:statusChoices(["Pendente","Anulado"])}};
  assert.equal(p.kind,"orders");
  assert.ok(!p.map.includes("site")&&!p.map.includes(""));
  const result=prepare(extract([headers,row("2025","Pendente"),row("2026","Anulado")],p),p);
  assert.deepEqual(result.issues,[]);
  assert.deepEqual(result.entries.map(e=>e.v.order),["ECF/2025/001","ECF/2026/001"]);
  assert.equal(result.entries[1].v.deleted,"X");
  assert.equal(result.entries[0].v.deleted,undefined);
  assert.equal(result.entries[0].v.materialGroup,"Grupo");
  assert.ok(prepare(extract([headers,row("","Pendente")],p),p).issues.some(i=>i.field==="order"));
});

import {normalizeSite} from "../src/imports/site.ts";
test("Site import validates paired coordinates and excludes admin fields",()=>{
  const site={name:" Porto ",city:"Porto",postcode:"",country:"PT",address:"Rua",latitude:41,longitude:-8,account:"ignored"};
  const result=normalizeSite(site,"PT-01");
  assert.equal(result.name,"Porto");
  assert.equal(result.details.account,undefined);
  assert.throws(()=>normalizeSite({...site,longitude:null},"PT-01"));
  assert.throws(()=>normalizeSite({...site,latitude:120},"PT-01"));
});
