// Loads the real extension into Chrome, presses its button on each test page and checks the panel.
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const dir = fileURLToPath(new URL('.', import.meta.url)), shots = process.argv.includes('--shots') && fileURLToPath(new URL('../docs/', import.meta.url));
if (shots) mkdirSync(shots, { recursive: true });
const server = createServer((q, a) => { try { a.setHeader('content-type', 'text/html;charset=utf-8'); a.end(readFileSync(dir + 'pages/' + q.url.replace(/[^\w.]/g, ''))); } catch { a.statusCode = 404; a.end(); } }).listen(0, '127.0.0.1');
await new Promise(r => server.once('listening', r));
const at = f => `http://127.0.0.1:${server.address().port}/${f}`;
// Extensions do not run in throwaway (incognito-like) contexts, so use a temporary profile.
const context = await chromium.launchPersistentContext('', { headless: true, locale: process.env.UI_LOCALE || 'en-US', channel: process.env.CHROME ? undefined : 'chrome', executablePath: process.env.CHROME, ignoreDefaultArgs: ['--disable-extensions'], args: ['--enable-unsafe-extension-debugging', '--no-sandbox'] });
try {
  const cdp = await context.browser().newBrowserCDPSession();
  const { id } = await cdp.send('Extensions.loadUnpacked', { path: fileURLToPath(new URL('../extension', import.meta.url)) });
  const open = async (file, scheme = 'light') => {
    const page = await context.newPage(); await page.setViewportSize({ width: 1360, height: 860 }); await page.emulateMedia({ colorScheme: scheme }); await page.goto(at(file));
    page.press_ = async () => { // the button belongs to the tab, not to the page inside it
      await page.bringToFront();
      const { targetInfos } = await cdp.send('Target.getTargets', { filter: [{ type: 'tab' }] });
      await cdp.send('Extensions.triggerAction', { id, targetId: targetInfos.find(t => t.url === page.url()).targetId });
    };
    await page.press_(); await page.waitForSelector('#whyorder-root', { state: 'attached', timeout: 10000 }); await page.waitForTimeout(1500);
    page.read = () => page.evaluate(() => { const s = document.getElementById('whyorder-root').shadowRoot, t = q => s.querySelector(q).textContent; return { rule: t('h1'), sum: t('#sum'), marks: s.querySelectorAll('.mark').length, rows: s.querySelectorAll('li').length }; });
    return page;
  };
  let p = await open('shop.html'), r = await p.read(); console.log('shop ', r);
  assert.match(r.rule, /^Yorum, /); assert.equal(r.marks, 3); assert.equal(r.rows, 28); assert.match(r.sum, /Reklam: Evet|Reklam: Yes/);
  if (shots) await p.screenshot({ path: shots + `shop-${process.env.UI_LOCALE === 'tr-TR' ? 'tr' : 'en'}.png` });
  await p.press_(); await p.waitForSelector('#whyorder-root', { state: 'detached' }); console.log('second press closes the panel');
  p = await open('rows.html', 'dark'); r = await p.read(); console.log('rows ', r); assert.match(r.rule, /^Price, /); assert.equal(r.marks, 0); assert.equal(r.rows, 28);
  if (shots) await p.screenshot({ path: shots + 'dark.png' });
  p = await open('table.html'); r = await p.read(); console.log('table', r); assert.match(r.rule, /^Puan, .*Averaj, /); assert.equal(r.rows, 14);
  p = await open('empty.html'); r = await p.read(); console.log('empty', r); assert.equal(r.rows, 0);
  console.log('ok');
} finally { await context.close(); server.close(); }
