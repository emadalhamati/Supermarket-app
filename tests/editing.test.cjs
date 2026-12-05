const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/src/main/assets/core.js');

const fixture = () => ({
  schemaVersion: 1,
  products: [
    {id: 1, name: 'رز', price: 12.5, stock: 4},
    {id: 2, name: 'سكر', price: 9, stock: 8}
  ],
  customers: [
    {id: 10, name: 'سارة', phone: '', note: '', balance: -25, ops: [{date: '2026-01-01', desc: 'فاتورة آجل INV-1001', amount: -25}]},
    {id: 11, name: 'خالد', phone: '777000111', note: '', balance: 0, ops: []}
  ],
  invoices: [
    {id: 1, no: 'INV-1001', date: '2026-01-01', cust: 'سارة', customerId: 10, phone: '', total: 25, type: 'credit', items: [{name: 'رز', qty: 2, price: 12.5, total: 25}]},
    {id: 2, no: 'INV-1002', date: '2026-01-02', cust: 'سارة', customerId: null, phone: '', total: 9, type: 'credit', items: [{name: 'سكر', qty: 1, price: 9, total: 9}]},
    {id: 3, no: 'INV-1003', date: '2026-01-03', cust: 'زبون نقدي', customerId: null, phone: '', total: 12.5, type: 'cash', items: [{name: 'رز', qty: 1, price: 12.5, total: 12.5}]}
  ],
  cart: [],
  settings: {name: 'متجر النور', phone: '', addr: 'عدن', logo: ''}
});

test('validates edited product values and rejects empty or invalid ones', () => {
  assert.equal(Core.validateProductInput({name: '  رز بسمتي ', price: '1500', stock: '12'}).ok, true);
  assert.deepEqual(Core.validateProductInput({name: 'رز', price: '12.5', stock: '4'}).value, {name: 'رز', price: 12.5, stock: 4});
  for (const input of [
    {name: '', price: 10, stock: 1},
    {name: 'رز', price: 0, stock: 1},
    {name: 'رز', price: -1, stock: 1},
    {name: 'رز', price: '', stock: 1},
    {name: 'رز', price: 10, stock: -1},
    {name: 'رز', price: 10, stock: 1.5},
    {name: 'رز', price: 10, stock: ''}
  ]) assert.equal(Core.validateProductInput(input).ok, false, JSON.stringify(input));
});

test('edits a product in place, keeps its id, and leaves invoices untouched', () => {
  const db = fixture();
  const beforeInvoices = JSON.stringify(db.invoices);
  const applied = Core.applyProductEdit(db, 1, {name: 'رز فاخر', price: '14.25', stock: '7'});
  assert.equal(applied.ok, true);
  assert.equal(db.products[0].id, 1);
  assert.equal(db.products[0].name, 'رز فاخر');
  assert.equal(db.products[0].price, 14.25);
  assert.equal(db.products[0].stock, 7);
  assert.equal(db.products.length, 2);
  assert.equal(JSON.stringify(db.invoices), beforeInvoices);
  assert.equal(Core.validateDatabase(db).ok, true);
});

test('rejects an invalid product edit without changing stored values', () => {
  const db = fixture();
  const before = JSON.stringify(db.products[0]);
  assert.equal(Core.applyProductEdit(db, 1, {name: 'رز', price: 0, stock: 4}).ok, false);
  assert.equal(JSON.stringify(db.products[0]), before);
  assert.equal(Core.applyProductEdit(db, 999, {name: 'رز', price: 1, stock: 1}).ok, false);
});

test('validates customer edits and allows an empty phone but not an invalid one', () => {
  assert.equal(Core.validateCustomerInput({name: 'سارة', phone: '', note: ''}).ok, true);
  assert.equal(Core.validateCustomerInput({name: 'سارة', phone: '12345', note: ''}).ok, false);
  assert.equal(Core.validateCustomerInput({name: 'سارة', phone: 'abc', note: ''}).ok, false);
  assert.equal(Core.validateCustomerInput({name: '', phone: '', note: ''}).ok, false);
  assert.deepEqual(Core.validateCustomerInput({name: ' سارة ', phone: ' 777000111 ', note: ' ملاحظة '}).value, {name: 'سارة', phone: '777000111', note: 'ملاحظة'});
});

test('edits a customer, keeps balance and operations, and syncs only linked invoices', () => {
  const db = fixture();
  const linkedBefore = JSON.parse(JSON.stringify(db.invoices[0]));
  const applied = Core.applyCustomerEdit(db, 10, {name: 'سارة أحمد', phone: '+967 777 000 222', note: 'تفضل الاتصال مساءً'});
  assert.equal(applied.ok, true);
  assert.equal(applied.linkedInvoices, 1);
  assert.equal(db.customers[0].id, 10);
  assert.equal(db.customers[0].name, 'سارة أحمد');
  assert.equal(db.customers[0].phone, '+967 777 000 222');
  assert.equal(db.customers[0].note, 'تفضل الاتصال مساءً');
  assert.equal(db.customers[0].balance, -25);
  assert.equal(db.customers[0].ops.length, 1);
  assert.equal(db.invoices[0].phone, '+967 777 000 222');
  assert.equal(db.invoices[0].cust, 'سارة أحمد');
  assert.equal(db.invoices[0].date, linkedBefore.date);
  assert.equal(db.invoices[0].total, linkedBefore.total);
  assert.deepEqual(db.invoices[0].items, linkedBefore.items);
  assert.equal(db.invoices[1].cust, 'سارة', 'old invoice without customerId keeps its snapshot');
  assert.equal(db.invoices[2].cust, 'زبون نقدي');
  assert.equal(Core.validateDatabase(db).ok, true);
});

test('does not change anything when a customer edit is invalid or the customer is missing', () => {
  const db = fixture();
  const before = JSON.stringify(db);
  assert.equal(Core.applyCustomerEdit(db, 10, {name: 'سارة', phone: '123', note: ''}).ok, false);
  assert.equal(JSON.stringify(db), before);
  assert.equal(Core.applyCustomerEdit(db, 404, {name: 'سارة', phone: '', note: ''}).ok, false);
  assert.equal(JSON.stringify(db), before);
});

test('resolves the new customer phone for an invoice after the customer is edited', () => {
  const db = fixture();
  const before = Core.invoiceRecipient(db.invoices[0], db.customers);
  assert.equal(before.ok, false);
  Core.applyCustomerEdit(db, 10, {name: 'سارة', phone: '777000333', note: ''});
  const after = Core.invoiceRecipient(db.invoices[0], db.customers);
  assert.equal(after.ok, true);
  assert.equal(after.phone, '967777000333');
  assert.equal(after.customer.id, 10);
});
