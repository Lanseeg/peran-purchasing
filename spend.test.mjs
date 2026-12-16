import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseRows,group,total} from './src/app/spend.ts'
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
