import {test} from 'node:test'
import assert from 'node:assert/strict'
import {demo,parseRows,group,total} from './src/app/spend.ts'
const columns=['Fournisseur','Article','Famille','Année','Montant']
const row=['A','01','Test','2026','1 200,50']
test('Exact cents and immutable rows',()=>{
 const rows=parseRows([columns,row,row])
 assert.equal(total(rows),240100)
 assert.deepEqual(group(rows,'year'),[['2026',240100]])
 assert.throws(()=>rows[0].cents=0)
})
test('Reject partial, negative or ambiguous amounts',()=>{
 for (const value of ['','-1','1,023','NaN'])assert.throws(()=>parseRows([columns,[...row.slice(0,4),value]]))
 assert.throws(()=>parseRows([columns.concat('amount'),row]))
})
test('English headers and reordered fields',()=>{
 assert.equal(total(parseRows([['Amount','Supplier','Category','Year','Item'],[0.29,'B','Cat',2024,'001']])),29)
})

test("Public portfolio covers 36 months with complete supplier and product records",async()=>{
  const {vendors,products}=await import("./src/app/demo-catalog.ts")
  assert.equal(new Set(demo.map(r=>r.year+"-"+r.month)).size,36)
  assert.deepEqual(group(demo,"year").map(([year])=>year),["2025","2026","2027"])
  assert.equal(demo.length,756)
  assert.equal(group(demo,"supplier").length,vendors.length)
  assert.equal(group(demo,"item").length,products.length)
  for(const row of demo){
    const supplier=vendors.find(v=>v.name===row.supplier)
    const product=products.find(p=>p.name===row.item)
    assert.ok(supplier?.address && supplier.certificate && supplier.contact && supplier.email.endsWith(".example"))
    assert.ok(product?.spec && product.customer && product.qualified)
    assert.equal(product.category,row.category)
    assert.equal(supplier.category,row.category)
    assert.ok(Number.isSafeInteger(row.cents) && row.cents>0)
  }
})
