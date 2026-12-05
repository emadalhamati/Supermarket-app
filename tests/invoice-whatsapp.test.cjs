const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/src/main/assets/core.js');

const customers = [
  {id: 10, name: 'سارة', phone: '777000111'},
  {id: 11, name: 'خالد', phone: ''},
  {id: 12, name: 'سارة', phone: '777000999'}
];

test('uses the current customer number when the saved invoice snapshot is empty', () => {
  const invoice = {no: 'INV-1001', cust: 'سارة', customerId: 10, phone: '', total: 25, type: 'credit', items: []};
  const recipient = Core.invoiceRecipient(invoice, customers);
  assert.equal(recipient.ok, true);
  assert.equal(recipient.phone, '967777000111');
  assert.equal(recipient.customer.id, 10);
});

test('resolves the customer by id before name when both are present', () => {
  const invoice = {no: 'INV-1002', cust: 'سارة', customerId: 12, phone: '', total: 25, type: 'credit', items: []};
  assert.equal(Core.invoiceRecipient(invoice, customers).phone, '967777000999');
});

test('falls back to a name match for old invoices without a customerId', () => {
  const invoice = {no: 'INV-1003', cust: 'سارة', customerId: null, phone: '', total: 25, type: 'credit', items: []};
  const recipient = Core.invoiceRecipient(invoice, customers);
  assert.equal(recipient.ok, true);
  assert.equal(recipient.phone, '967777000111');
});

test('falls back to the invoice phone snapshot when the customer has no valid number', () => {
  const invoice = {no: 'INV-1004', cust: 'خالد', customerId: 11, phone: '777000222', total: 10, type: 'cash', items: []};
  const recipient = Core.invoiceRecipient(invoice, customers);
  assert.equal(recipient.ok, true);
  assert.equal(recipient.phone, '967777000222');
});

test('ignores an invalid customer number when the invoice snapshot is valid', () => {
  const invoice = {no: 'INV-1005', cust: 'خالد', customerId: 11, phone: '+967 777 000 444', total: 10, type: 'cash', items: []};
  assert.equal(Core.invoiceRecipient(invoice, customers).phone, '967777000444');
});

test('reports a missing number instead of claiming the customer is unknown', () => {
  const invoice = {no: 'INV-1006', cust: 'زبون نقدي', customerId: null, phone: '', total: 10, type: 'cash', items: []};
  const recipient = Core.invoiceRecipient(invoice, customers);
  assert.equal(recipient.ok, false);
  assert.equal(recipient.phone, null);
  assert.match(recipient.error, /لا يوجد رقم واتساب مسجل/);
});

test('reports an invalid number with a correction hint', () => {
  const invoice = {no: 'INV-1007', cust: 'زبون نقدي', customerId: null, phone: '12345', total: 10, type: 'cash', items: []};
  const recipient = Core.invoiceRecipient(invoice, customers);
  assert.equal(recipient.ok, false);
  assert.match(recipient.error, /غير صالح/);
  assert.match(recipient.error, /9677/);
});

test('builds a complete RTL invoice text from the stored invoice', () => {
  const invoice = {no: 'INV-1008', date: '2026-01-01', cust: 'سارة', customerId: 10, phone: '', total: 25, type: 'credit', items: [{name: 'رز', qty: 2, price: 12.5, total: 25}]};
  const text = Core.buildInvoiceText(invoice, {name: 'متجر النور'}, amount => amount + ' ر.ي');
  assert.equal(text, [
    'فاتورة INV-1008 من متجر النور',
    'الزبون: سارة',
    'التاريخ: 2026-01-01',
    'رز × 2 = 25 ر.ي',
    'الإجمالي: 25 ر.ي',
    'النوع: آجل'
  ].join('\n'));
});
