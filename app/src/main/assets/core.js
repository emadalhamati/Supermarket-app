(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MarketCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const num = (x, min = -Infinity) => typeof x === 'number' && Number.isFinite(x) && x >= min;
  const text = x => typeof x === 'string';
  function validateDatabase(d) {
    if (!obj(d)) return { ok: false, error: 'بيانات التطبيق ليست كائناً صالحاً' };
    for (const k of ['products', 'customers', 'invoices', 'cart']) if (!Array.isArray(d[k])) return { ok: false, error: 'القائمة غير صالحة: ' + k };
    if (!obj(d.settings)) return { ok: false, error: 'إعدادات المحل غير صالحة' };
    if (!text(d.settings.name) || !text(d.settings.phone || '') || !text(d.settings.addr || '') || !text(d.settings.logo || '')) return { ok: false, error: 'بيانات المحل غير صالحة' };
    const ids = new Set();
    for (const p of d.products) {
      if (!obj(p) || !(text(p.id) || num(p.id, 0)) || !text(p.name) || !p.name.trim() || !num(p.price, 0) || !Number.isInteger(p.stock) || p.stock < 0) return { ok: false, error: 'يوجد صنف بسعر أو مخزون غير صالح' };
      const key = String(p.id); if (ids.has('p:' + key)) return { ok: false, error: 'معرّف صنف مكرر' }; ids.add('p:' + key);
    }
    const customerIds = new Set();
    for (const c of d.customers) {
      if (!obj(c) || !(text(c.id) || num(c.id, 0)) || !text(c.name) || !c.name.trim() || !text(c.phone || '') || !num(c.balance) || !Array.isArray(c.ops)) return { ok: false, error: 'يوجد زبون أو رصيد غير صالح' };
      const key = String(c.id); if (customerIds.has(key)) return { ok: false, error: 'معرّف زبون مكرر' }; customerIds.add(key);
      for (const o of c.ops) if (!obj(o) || !text(o.date) || !text(o.desc) || !num(o.amount)) return { ok: false, error: 'عملية في كشف الحساب غير صالحة' };
    }
    for (const i of d.invoices) {
      if (!obj(i) || !(text(i.no) || num(i.id, 0)) || !text(i.date) || !text(i.cust) || !num(i.total, 0) || !['cash', 'credit'].includes(i.type) || !Array.isArray(i.items)) return { ok: false, error: 'فاتورة غير صالحة' };
      for (const it of i.items) if (!obj(it) || !text(it.name) || !num(it.qty, 0.000001) || !num(it.price, 0) || !num(it.total, 0)) return { ok: false, error: 'تفاصيل صنف في فاتورة غير صالحة' };
    }
    for (const it of d.cart) if (!obj(it) || !text(it.name) || !num(it.qty, 0.000001) || !num(it.price, 0) || !num(it.total, 0)) return { ok: false, error: 'عنصر في السلة غير صالح' };
    return { ok: true };
  }
  function createBackup(data, now = new Date().toISOString()) {
    const check = validateDatabase(data); if (!check.ok) throw new Error(check.error);
    return { app: 'supermarket-sales-ar', formatVersion: 1, exportedAt: now, data: JSON.parse(JSON.stringify(data)) };
  }
  function parseBackup(input) {
    try {
      const payload = typeof input === 'string' ? JSON.parse(input) : input;
      if (!obj(payload) || payload.app !== 'supermarket-sales-ar' || payload.formatVersion !== 1 || !obj(payload.data)) return { ok: false, error: 'ملف النسخة غير معروف أو إصداره غير مدعوم' };
      const check = validateDatabase(payload.data); if (!check.ok) return check;
      return { ok: true, data: JSON.parse(JSON.stringify(payload.data)), exportedAt: payload.exportedAt || '' };
    } catch (e) { return { ok: false, error: 'تعذر قراءة JSON: ' + (e && e.message ? e.message : 'صيغة غير صالحة') }; }
  }
  function cartTotal(items) {
    if (!Array.isArray(items)) throw new Error('السلة غير صالحة');
    return Math.round(items.reduce((sum, item) => {
      if (!item || !num(item.qty, 0.000001) || !num(item.price, 0)) throw new Error('كمية أو سعر غير صالح');
      return sum + item.qty * item.price;
    }, 0) * 100) / 100;
  }
  function totals(data) {
    return { sales: data.invoices.reduce((s, i) => s + (Number(i.total) || 0), 0), debt: data.customers.filter(c => c.balance < 0).reduce((s, c) => s + Math.abs(c.balance), 0), credit: data.customers.filter(c => c.balance > 0).reduce((s, c) => s + c.balance, 0) };
  }
  function normalizeYemenPhone(value) {
    const raw = String(value == null ? '' : value).trim();
    const digitsMap = '٠١٢٣٤٥٦٧٨٩';
    const persianMap = '۰۱۲۳۴۵۶۷۸۹';
    const ascii = raw.replace(/[٠-٩۰-۹]/g, ch => {
      const arabic = digitsMap.indexOf(ch);
      return String(arabic >= 0 ? arabic : persianMap.indexOf(ch));
    });
    if (!ascii || !/^\+?[0-9\s().-]+$/.test(ascii)) return null;
    const digits = ascii.replace(/[^0-9]/g, '');
    if (/^9677\d{8}$/.test(digits)) return digits;
    if (/^7\d{8}$/.test(digits)) return '967' + digits;
    return null;
  }
  function nextInvoiceNumber(invoices) {
    const list = Array.isArray(invoices) ? invoices : [];
    const highest = list.reduce((max, invoice) => {
      const match = String(invoice && invoice.no || '').match(/(\d+)\s*$/);
      return match ? Math.max(max, Number(match[1])) : max;
    }, 1000);
    let sequence = highest + 1;
    while (list.some(invoice => String(invoice && invoice.no) === 'INV-' + String(sequence).padStart(4, '0'))) sequence++;
    return 'INV-' + String(sequence).padStart(4, '0');
  }
  function buildStatementText(customer, settings, formatAmount) {
    if (!obj(customer) || !obj(settings)) throw new Error('بيانات كشف الحساب غير صالحة');
    const amount = typeof formatAmount === 'function' ? formatAmount : value => String(value == null ? 0 : value);
    const operations = Array.isArray(customer.ops) ? customer.ops : [];
    const lines = operations.map(op => String(op.date || '') + ' - ' + String(op.desc || '') + ' - ' + amount(op.amount));
    return [
      'كشف حساب: ' + String(settings.name || 'المحل'),
      'الزبون: ' + String(customer.name || ''),
      'الرصيد الحالي: ' + amount(customer.balance),
      'تفاصيل العمليات:',
      ...(lines.length ? lines : ['لا توجد عمليات مسجلة'])
    ].join('\n');
  }
  return { validateDatabase, createBackup, parseBackup, cartTotal, totals, normalizeYemenPhone, buildStatementText, nextInvoiceNumber };
});
