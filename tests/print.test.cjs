const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../app/src/main/assets/core.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'app/src/main/assets/index.html'), 'utf8');
const activity = fs.readFileSync(path.join(root, 'app/src/main/java/com/example/supermarket/MainActivity.java'), 'utf8');

test('builds a standalone RTL print document with margins and hidden controls', () => {
  const doc = Core.buildPrintDocument({title: 'فاتورة INV-1001', bodyHtml: '<h2 class="docTitle">فاتورة</h2><div class="actions noPrint">أزرار</div>'});
  assert.match(doc, /^<!doctype html><html lang="ar" dir="rtl">/);
  assert.match(doc, /<title>فاتورة INV-1001<\/title>/);
  assert.match(doc, /@page\{size:A4;margin:12mm\}/);
  assert.match(doc, /\.noPrint\{display:none!important\}/);
  assert.match(doc, /<main class="printable"><h2 class="docTitle">فاتورة<\/h2><div class="actions noPrint">أزرار<\/div><\/main>/);
});

test('escapes the print document title and honours a custom page margin', () => {
  const doc = Core.buildPrintDocument({title: '<script>x</script>', bodyHtml: 'نص', pageMargin: '8mm'});
  assert.match(doc, /<title>&lt;script&gt;x&lt;\/script&gt;<\/title>/);
  assert.match(doc, /@page\{size:A4;margin:8mm\}/);
  assert.doesNotMatch(doc, /<script>x<\/script>/);
});

test('printDoc prefers the native bridge and passes a cleaned printable copy', () => {
  assert.match(html, /if\(window\.AndroidBridge&&typeof AndroidBridge\.printHtml==='function'\)/);
  assert.match(html, /AndroidBridge\.printHtml\(MarketCore\.buildPrintDocument\(\{title,bodyHtml:printableHtmlFrom\(el\)\}\)\)/);
  assert.match(html, /function printableHtmlFrom\(el\)\{const clone=el\.cloneNode\(true\);clone\.querySelectorAll\('\.noPrint'\)\.forEach\(n=>n\.remove\(\)\)/);
});

test('clears print-mode on navigation, afterprint, focus, visibility, and a safety timeout', () => {
  assert.match(html, /function show\(id\)\{clearPrintMode\(\);/);
  assert.match(html, /function clearPrintMode\(\)\{/);
  assert.match(html, /window\.addEventListener\('afterprint',finish\)/);
  assert.match(html, /window\.addEventListener\('focus',finish\)/);
  assert.match(html, /document\.addEventListener\('visibilitychange',onVisibility\)/);
  assert.match(html, /timer=setTimeout\(finish,60000\)/);
  assert.match(html, /document\.body\.classList\.remove\('print-mode'\)/);
});

test('MainActivity exposes a PrintManager bridge for the printable HTML', () => {
  assert.match(activity, /@JavascriptInterface public void printHtml\(String html\)/);
  assert.match(activity, /import android\.print\.PrintManager;/);
  assert.match(activity, /PrintManager printManager = \(PrintManager\) getSystemService\(Context\.PRINT_SERVICE\)/);
  assert.match(activity, /createPrintDocumentAdapter\(jobName\)/);
  assert.match(activity, /PrintAttributes\.MediaSize\.ISO_A4/);
  assert.match(activity, /setMinMargins\(PrintAttributes\.Margins\.NO_MARGINS\)/);
  assert.match(activity, /loadDataWithBaseURL\(null, html, "text\/html", "UTF-8", null\)/);
  assert.match(activity, /printSettings\.setJavaScriptEnabled\(false\)/);
});
