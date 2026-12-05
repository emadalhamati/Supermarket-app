const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../app/src/main/assets/core.js');
const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'app/src/main/assets/index.html'), 'utf8');
const activity = fs.readFileSync(path.join(root, 'app/src/main/java/com/example/supermarket/MainActivity.java'), 'utf8');

test('normalizes Yemen mobile numbers in local, international, and Arabic-digit forms', () => {
  assert.equal(Core.normalizeYemenPhone('776540292'), '967776540292');
  assert.equal(Core.normalizeYemenPhone('967776540292'), '967776540292');
  assert.equal(Core.normalizeYemenPhone('+967 776 540 292'), '967776540292');
  assert.equal(Core.normalizeYemenPhone('٧٧٦٥٤٠٢٩٢'), '967776540292');
  assert.equal(Core.normalizeYemenPhone('0776540292'), '967776540292');
});

test('rejects absent, malformed, and wrong-length phone numbers', () => {
  assert.equal(Core.normalizeYemenPhone(''), null);
  assert.equal(Core.normalizeYemenPhone(null), null);
  assert.equal(Core.normalizeYemenPhone('123456789'), null);
  assert.equal(Core.normalizeYemenPhone('96777654029'), null);
  assert.equal(Core.normalizeYemenPhone('abc 776540292'), null);
});

test('formats the complete RTL statement with shop, customer, balance, and each operation', () => {
  const text = Core.buildStatementText({
    name: 'سارة',
    balance: -1200,
    ops: [
      {date: '١٢/٠٥/٢٠٢٦', desc: 'فاتورة آجل INV-1001', amount: -1500},
      {date: '١٣/٠٥/٢٠٢٦', desc: 'إيداع نقدي', amount: 300}
    ]
  }, {name: 'متجر النور'}, amount => amount + ' ر.ي');
  assert.equal(text, [
    'كشف حساب: متجر النور',
    'الزبون: سارة',
    'الرصيد الحالي: -1200 ر.ي',
    'تفاصيل العمليات:',
    '١٢/٠٥/٢٠٢٦ - فاتورة آجل INV-1001 - -1500 ر.ي',
    '١٣/٠٥/٢٠٢٦ - إيداع نقدي - 300 ر.ي'
  ].join('\n'));
});

test('shows a clear statement preview before explicit WhatsApp or SMS action and excludes page controls from print', () => {
  assert.match(html, /<div class="actions noPrint"><button class="btn blue" id="shareStatement">/);
  assert.match(html, /body\.print-mode \.noPrint\{display:none!important\}/);
  assert.match(activity, /document\.addEventListener\('click'/);
  assert.match(activity, /#shareStatement/);
  assert.match(activity, /showStatementShareDialog/);
  assert.match(activity, /setPositiveButton\("WhatsApp"/);
  assert.match(activity, /setNeutralButton\("SMS"/);
  assert.match(activity, /Intent\.ACTION_SENDTO/);
  assert.match(activity, /appendQueryParameter\("text"/);
  assert.doesNotMatch(activity, /SmsManager|SEND_SMS/);
});
