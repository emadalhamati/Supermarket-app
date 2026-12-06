(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.MarketCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const obj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const num = (x, min = -Infinity) => typeof x === 'number' && Number.isFinite(x) && x >= min;
  const text = x => typeof x === 'string';
  const escapeHtml = s => String(s == null ? '' : s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const toNumber = (x, allowString = true) => {
    if (typeof x === 'number') return x;
    if (!allowString || !text(x) || !x.trim()) return NaN;
    return Number(x);
  };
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
    if (/^07\d{8}$/.test(digits)) return '967' + digits.slice(1);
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
  function validateProductInput(input) {
    if (!obj(input)) return { ok: false, error: 'بيانات الصنف غير صالحة' };
    const name = text(input.name) ? input.name.trim() : '';
    const price = toNumber(input.price);
    const stock = toNumber(input.stock);
    if (!name) return { ok: false, error: 'اكتب اسم الصنف' };
    if (!num(price, 0) || price <= 0) return { ok: false, error: 'أدخل سعراً رقمياً أكبر من صفر' };
    if (!Number.isInteger(stock) || stock < 0) return { ok: false, error: 'أدخل كمية مخزون صحيحة غير سالبة' };
    return { ok: true, value: { name, price: Math.round(price * 100) / 100, stock } };
  }
  function validateCustomerInput(input) {
    if (!obj(input)) return { ok: false, error: 'بيانات الزبون غير صالحة' };
    const name = text(input.name) ? input.name.trim() : '';
    const phone = text(input.phone) ? input.phone.trim() : '';
    const note = text(input.note) ? input.note.trim() : '';
    if (!name) return { ok: false, error: 'اكتب اسم الزبون' };
    if (phone && !normalizeYemenPhone(phone)) return { ok: false, error: 'رقم الهاتف غير صالح. استخدم 7XXXXXXXX أو 9677XXXXXXXX أو +9677XXXXXXXX.' };
    return { ok: true, value: { name, phone, note } };
  }
  function applyProductEdit(data, id, input) {
    if (!obj(data) || !Array.isArray(data.products)) return { ok: false, error: 'بيانات التطبيق غير صالحة' };
    const product = data.products.find(p => obj(p) && String(p.id) === String(id));
    if (!product) return { ok: false, error: 'الصنف غير موجود' };
    const check = validateProductInput(input);
    if (!check.ok) return check;
    product.name = check.value.name;
    product.price = check.value.price;
    product.stock = check.value.stock;
    return { ok: true, value: product };
  }
  function applyCustomerEdit(data, id, input) {
    if (!obj(data) || !Array.isArray(data.customers)) return { ok: false, error: 'بيانات التطبيق غير صالحة' };
    const customer = data.customers.find(c => obj(c) && String(c.id) === String(id));
    if (!customer) return { ok: false, error: 'الزبون غير موجود' };
    const check = validateCustomerInput(input);
    if (!check.ok) return check;
    customer.name = check.value.name;
    customer.phone = check.value.phone;
    customer.note = check.value.note;
    let linkedInvoices = 0;
    if (Array.isArray(data.invoices)) {
      for (const invoice of data.invoices) {
        if (!obj(invoice) || invoice.customerId === null || invoice.customerId === undefined) continue;
        if (String(invoice.customerId) !== String(id)) continue;
        invoice.phone = customer.phone;
        invoice.cust = customer.name;
        linkedInvoices += 1;
      }
    }
    return { ok: true, value: customer, linkedInvoices };
  }
  function resolveInvoiceCustomer(invoice, customers) {
    if (!obj(invoice)) return null;
    const list = Array.isArray(customers) ? customers : [];
    if (invoice.customerId !== null && invoice.customerId !== undefined && invoice.customerId !== '') {
      const byId = list.find(c => obj(c) && String(c.id) === String(invoice.customerId));
      if (byId) return byId;
    }
    const name = text(invoice.cust) ? invoice.cust.trim() : '';
    if (!name) return null;
    return list.find(c => obj(c) && String(c.name || '').trim() === name) || null;
  }
  function invoiceRecipient(invoice, customers) {
    if (!obj(invoice)) return { ok: false, phone: null, rawPhone: '', customer: null, error: 'بيانات الفاتورة غير صالحة' };
    const customer = resolveInvoiceCustomer(invoice, customers);
    const candidates = [];
    if (customer) candidates.push(customer.phone);
    candidates.push(invoice.phone);
    for (const candidate of candidates) {
      const normalized = normalizeYemenPhone(candidate);
      if (normalized) return { ok: true, phone: normalized, rawPhone: String(candidate == null ? '' : candidate).trim(), customer };
    }
    const raw = customer && String(customer.phone || '').trim() ? String(customer.phone).trim() : String(invoice.phone == null ? '' : invoice.phone).trim();
    return {
      ok: false,
      phone: null,
      rawPhone: raw,
      customer,
      error: raw
        ? 'رقم واتساب غير صالح. صحح رقم الزبون ليصبح 7XXXXXXXX أو 9677XXXXXXXX ثم أعد المحاولة.'
        : 'لا يوجد رقم واتساب مسجل لهذا الزبون. أضف الرقم في بيانات الزبون ثم أعد المحاولة.'
    };
  }
  function buildInvoiceText(invoice, settings, formatAmount) {
    if (!obj(invoice) || !obj(settings)) throw new Error('بيانات الفاتورة غير صالحة');
    const amount = typeof formatAmount === 'function' ? formatAmount : value => String(value == null ? 0 : value);
    const items = Array.isArray(invoice.items) ? invoice.items : [];
    return [
      'فاتورة ' + String(invoice.no || '') + ' من ' + String(settings.name || 'المحل'),
      'الزبون: ' + String(invoice.cust || ''),
      'التاريخ: ' + String(invoice.date || ''),
      ...items.map(it => String(it.name || '') + ' × ' + String(it.qty == null ? '' : it.qty) + ' = ' + amount(it.total)),
      'الإجمالي: ' + amount(invoice.total),
      'النوع: ' + (invoice.type === 'cash' ? 'نقدي' : 'آجل')
    ].join('\n');
  }
  function buildPrintDocument(options) {
    if (!obj(options)) throw new Error('خيارات الطباعة غير صالحة');
    const title = text(options.title) && options.title.trim() ? options.title.trim() : 'طباعة';
    const body = text(options.bodyHtml) ? options.bodyHtml : '';
    const margin = text(options.pageMargin) && options.pageMargin.trim() ? options.pageMargin.trim() : '12mm';
    const css = [
      '@page{size:A4;margin:' + margin + '}',
      'html,body{margin:0;padding:0;background:#fff;color:#111}',
      'body{font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;direction:rtl}',
      'main.printable{display:block;padding:0;border:0;box-shadow:none;border-radius:0}',
      '.noPrint{display:none!important}',
      '.invHead{display:flex;justify-content:space-between;align-items:center;gap:14px;border-bottom:2px solid #0f766e;padding-bottom:13px;margin-bottom:14px}',
      '.shopMeta{font-size:11px;color:#475569;line-height:1.8}.shopMeta b{font-size:16px;color:#0f172a}',
      '.invLogo{width:54px;height:54px;border-radius:15px;object-fit:cover;background:#e6fffb;padding:5px}',
      '.docTitle{font-size:19px;font-weight:900;margin:0 0 12px}',
      '.metaGrid{display:grid;grid-template-columns:1fr 1fr;gap:8px;background:#f8fafc;border-radius:12px;padding:11px;margin:10px 0 14px;font-size:12px}',
      '.tableWrap{overflow:visible}',
      'table{width:100%;border-collapse:collapse;font-size:10pt}',
      'th,td{text-align:right;padding:6px;border-bottom:1px solid #edf1f5;vertical-align:top}',
      'th{background:#f8fafc;color:#475569;font-weight:800}',
      '.totalBox{display:flex;align-items:center;justify-content:space-between;background:#ecfdf5;color:#065f46;padding:13px;border-radius:12px;margin-top:12px;font-size:14px;font-weight:900}',
      '.pos{color:#15803d}.neg{color:#b91c1c}.muted{color:#64748b}.hint{font-size:12px;color:#64748b;line-height:1.7;margin:10px 0 0}',
      '*{-webkit-print-color-adjust:exact;print-color-adjust:exact}'
    ].join('');
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + escapeHtml(title) + '</title><style>' + css + '</style></head><body><main class="printable">' + body + '</main></body></html>';
  }
  function setActivePage(pages, activeId) {
    if (!Array.isArray(pages) || !text(activeId)) return { ok: false, error: 'قائمة الصفحات غير صالحة' };
    const list = pages.filter(page => page && text(page.id));
    if (!list.some(page => page.id === activeId)) return { ok: false, error: 'الصفحة المطلوبة غير موجودة' };
    for (const page of list) {
      const active = page.id === activeId;
      if (page.classList && typeof page.classList.toggle === 'function') page.classList.toggle('hidden', !active);
      if (page.style && typeof page.style === 'object') page.style.display = active ? 'block' : 'none';
      if (typeof page.setAttribute === 'function') page.setAttribute('aria-hidden', active ? 'false' : 'true');
    }
    return { ok: true, activeId };
  }
  function installPageRenderingRecovery(host) {
    const doc = host && host.document;
    if (!doc || typeof doc.querySelector !== 'function' || typeof doc.querySelectorAll !== 'function') return false;
    const nav = doc.querySelector('.tabs');
    if (!nav || typeof nav.addEventListener !== 'function') return false;
    if (nav.dataset && nav.dataset.settingsPageRecovery === 'installed') return false;
    if (nav.dataset) nav.dataset.settingsPageRecovery = 'installed';
    nav.addEventListener('click', event => {
      const target = event && event.target;
      const button = target && typeof target.closest === 'function' ? target.closest('button[data-page]') : null;
      if (!button || !button.dataset) return;
      const id = button.dataset.page;
      const state = setActivePage(Array.from(doc.querySelectorAll('.page') || []), id);
      if (!state.ok) return;
      const active = typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
      if (active && active.style) {
        active.style.width = '100%';
        active.style.minWidth = '0';
        active.style.visibility = 'visible';
        active.style.transform = 'none';
        if (id === 'settings') {
          active.style.display = 'block';
          void active.offsetHeight;
        }
      }
      if (typeof host.scrollTo === 'function') {
        try { host.scrollTo(0, 0); } catch (error) { /* WebView may not expose scrollTo consistently. */ }
      }
      if (typeof host.requestAnimationFrame === 'function') host.requestAnimationFrame(() => { if (active) void active.offsetHeight; });
    }, false);
    return true;
  }
  const browserHost = typeof globalThis !== 'undefined' ? globalThis : null;
  if (browserHost && browserHost.document) {
    const install = () => installPageRenderingRecovery(browserHost);
    if (browserHost.document.readyState === 'loading' && typeof browserHost.document.addEventListener === 'function') browserHost.document.addEventListener('DOMContentLoaded', install, { once: true });
    else install();
  }
  return { validateDatabase, createBackup, parseBackup, cartTotal, totals, normalizeYemenPhone, buildStatementText, nextInvoiceNumber, validateProductInput, validateCustomerInput, applyProductEdit, applyCustomerEdit, resolveInvoiceCustomer, invoiceRecipient, buildInvoiceText, buildPrintDocument, setActivePage, installPageRenderingRecovery };
});
