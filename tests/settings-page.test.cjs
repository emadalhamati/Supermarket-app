'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Core = require('../app/src/main/assets/core.js');

function makePage(id, hidden = false) {
  const classes = new Set(hidden ? ['hidden'] : []);
  const attributes = {};
  return {
    id,
    classList: {
      toggle(name, force) { if (force) classes.add(name); else classes.delete(name); },
      contains(name) { return classes.has(name); }
    },
    style: {},
    setAttribute(name, value) { attributes[name] = value; },
    getAttribute(name) { return attributes[name]; },
    get offsetHeight() { return 1; }
  };
}

test('page switch explicitly hides inactive pages and displays the selected settings page', () => {
  const home = makePage('home');
  const settings = makePage('settings', true);
  const result = Core.setActivePage([home, settings], 'settings');

  assert.deepEqual(result, { ok: true, activeId: 'settings' });
  assert.equal(home.classList.contains('hidden'), true);
  assert.equal(home.style.display, 'none');
  assert.equal(home.getAttribute('aria-hidden'), 'true');
  assert.equal(settings.classList.contains('hidden'), false);
  assert.equal(settings.style.display, 'block');
  assert.equal(settings.getAttribute('aria-hidden'), 'false');
});

test('settings navigation recovery handles a tap, forces layout and installs only once', () => {
  const home = makePage('home');
  const settings = makePage('settings', true);
  const pages = [home, settings];
  const handlers = [];
  const nav = { dataset: {}, addEventListener(type, handler) { if (type === 'click') handlers.push(handler); } };
  const doc = {
    querySelector(selector) { return selector === '.tabs' ? nav : null; },
    querySelectorAll(selector) { return selector === '.page' ? pages : []; },
    getElementById(id) { return pages.find(item => item.id === id) || null; }
  };
  const scrollCalls = [];
  const host = {
    document: doc,
    scrollTo(...args) { scrollCalls.push(args); },
    requestAnimationFrame(callback) { callback(); }
  };

  assert.equal(Core.installPageRenderingRecovery(host), true);
  assert.equal(Core.installPageRenderingRecovery(host), false);
  assert.equal(handlers.length, 1);

  const button = { dataset: { page: 'settings' } };
  handlers[0]({ target: { closest(selector) { return selector === 'button[data-page]' ? button : null; } } });

  assert.equal(home.style.display, 'none');
  assert.equal(settings.style.display, 'block');
  assert.equal(settings.style.width, '100%');
  assert.equal(settings.style.visibility, 'visible');
  assert.equal(settings.style.transform, 'none');
  assert.deepEqual(scrollCalls, [[0, 0]]);
});

test('HTML settings tab points to a real page using the hidden/display CSS contract', () => {
  const html = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/index.html'), 'utf8');
  assert.match(html, /\.page\.hidden\s*\{\s*display\s*:\s*none\s*\}/);
  assert.match(html, /<button[^>]*data-page="settings"[^>]*>الإعدادات<\/button>/);
  assert.match(html, /<section\s+id="settings"\s+class="page hidden">/);
  assert.match(html, /show\(b\.dataset\.page\)/);
});
