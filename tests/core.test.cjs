const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/src/main/assets/core.js');
const fixture = () => ({schemaVersion:1,products:[{id:1,name:'رز',price:12.5,stock:4}],customers:[{id:2,name:'عميل',phone:'',balance:-5,ops:[{date:'2026-01-01',desc:'فاتورة آجل',amount:-5}]}],invoices:[{id:1,no:'INV-1001',date:'2026-01-01',cust:'عميل',total:25,type:'credit',items:[{name:'رز',qty:2,price:12.5,total:25}]}],cart:[],settings:{name:'محل',phone:'',addr:'عدن',logo:''}});
test('exports a complete versioned JSON backup and restores the same records',()=>{const d=fixture();const b=Core.createBackup(d,'2026-01-02T00:00:00.000Z');assert.equal(b.formatVersion,1);assert.deepEqual(Core.parseBackup(JSON.stringify(b)).data,d)});
test('rejects unsupported version and malformed JSON without returning data',()=>{const b=Core.createBackup(fixture());assert.equal(Core.parseBackup(JSON.stringify({...b,formatVersion:99})).ok,false);assert.equal(Core.parseBackup('{').ok,false)});
test('rejects negative stock and invalid customer operation amounts',()=>{const d=fixture();d.products[0].stock=-1;assert.equal(Core.validateDatabase(d).ok,false);const e=fixture();e.customers[0].ops[0].amount=NaN;assert.equal(Core.validateDatabase(e).ok,false)});
test('calculates invoice totals and rejects zero or invalid quantities',()=>{assert.equal(Core.cartTotal([{qty:2,price:12.5},{qty:1,price:3}]),28);assert.throws(()=>Core.cartTotal([{qty:0,price:4}]))});
test('separates debts and positive customer credit',()=>{const t=Core.totals(fixture());assert.equal(t.debt,5);assert.equal(t.credit,0);assert.equal(t.sales,25)});
