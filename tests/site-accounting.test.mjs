import test from 'node:test';
import assert from 'node:assert/strict';
import {accounting} from '../src/db/partners.ts';

test('site identifiers preserve zeros and must match',()=>{
  assert.deepEqual(accounting({siret:'012 345 678 00012'}),{
    siren:'012345678',siret:'01234567800012',vat:null,account:null,terms:null
  });
  assert.throws(()=>accounting({siren:'123456789',siret:'01234567800012'}),/INVALID_ENTRY/);
  assert.throws(()=>accounting({siret:'012345678'}),/INVALID_ENTRY/);
  assert.equal(accounting({}).siren,null);
});
