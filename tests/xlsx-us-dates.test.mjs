import test from "node:test";
import assert from "node:assert/strict";
import {zipSync,strToU8} from "fflate";
import {readReport} from "../src/imports/xlsx.ts";
import {scan,interpretation} from "../src/imports/formats.ts";
import {extract,prepare} from "../src/imports/batch.ts";

function workbook(){
  const ns="http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const sheet=`<worksheet xmlns="${ns}"><sheetData>
    <row r="1"><c r="A1" t="inlineStr"><is><t>Artigo</t></is></c><c r="B1" t="inlineStr"><is><t>DataDoc</t></is></c></row>
    <row r="2"><c r="A2" t="inlineStr"></c><c r="B2" t="inlineStr"><is><t>04/05/2026</t></is></c></row>
    <row r="3"><c r="A3" t="inlineStr"/><c r="B3" t="inlineStr"><is><t>12/31/2026</t></is></c></row>
  </sheetData></worksheet>`;
  return new File([zipSync({
    "xl/workbook.xml":strToU8(`<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="Compras" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels":strToU8(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml":strToU8(sheet)
  })],"test.xlsx");
}

test("Excel blank inline strings preserve alignment and US dates use evidence from later rows",async()=>{
  const {rows}=await readReport(workbook(),1);
  assert.deepEqual(rows.slice(1),[[null,"04/05/2026"],[null,"12/31/2026"]]);
  const {dates}=scan(rows,1,["item","date"]);
  assert.equal(interpretation(dates),"second");
  assert.equal(dates.sample.second,"2026-04-05");
});

test("Ambiguous US dates require a choice and mixed or impossible dates are rejected",()=>{
  const headers=["Order","Line","Date","Due","Vendor","Qty","Unit","Amount","Currency"];
  const map=["order","line","date","due","vendor","qty","unit","amount","currency"];
  const rows=[headers,["A",1,"04/05/2026","06/07/2026","V",1,"EA",10,"EUR"]];
  assert.equal(interpretation(scan(rows,1,map).dates),"choose");
  const read=calendar=>{
    const p={kind:"orders",headers,map,site:"TEST",header:1,formats:{calendar,decimal:""}};
    return prepare(extract(rows,p),p);
  };
  assert.ok(read("").issues.some(i=>i.field==="date"));
  assert.equal(read("mdy").entries[0].v.date,"2026-04-05");
  assert.equal(read("mdy").entries[0].v.due,"2026-06-07");
  assert.equal(read("dmy").entries[0].v.date,"2026-05-04");
  rows[1][2]="12/31/2026";
  rows[1][3]="31/12/2026";
  assert.equal(interpretation(scan(rows,1,map).dates),"conflict");
  rows[1][3]="02/29/2026";
  assert.ok(read("mdy").issues.some(i=>i.field==="due"));
});
