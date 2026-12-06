// Headless Chromium checks. Run: node tests/browser.test.js   (needs puppeteer-core and Chrome; set CHROME_PATH if not /usr/bin/google-chrome)
const http = require('http'), fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer-core');
const root = path.join(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.gz': 'application/gzip' };
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.error('FAIL: ' + m); } else console.log('ok   ' + m); };

function serve() {
  return new Promise(res => {
    const s = http.createServer((q, r) => {
      let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html';
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f)) { r.writeHead(404); return r.end('nf'); }
      r.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
    }).listen(0, () => res(s));
  });
}
async function renderRecipePng(browser, file) {
  const p = await browser.newPage(); await p.setViewport({ width: 900, height: 1000 });
  await p.setContent(`<body style="margin:0;background:#fff"><div style="padding:40px;font:34px/1.5 Arial,sans-serif;color:#111;width:820px">
  <div style="font-size:48px;font-weight:bold">Beef Stew</div><br>
  <b>Ingredients</b><br>2 lb beef chuck roast<br>4 cups beef broth<br>1 tsp garlic powder<br>3 carrots<br>2 potatoes<br><br>
  <b>Directions</b><br>Brown the beef then simmer in the beef broth for two hours.</div></body>`);
  await p.screenshot({ path: file }); await p.close();
}

(async () => {
  const server = await serve(), base = process.env.LIVE_URL || ('http://localhost:' + server.address().port + '/');
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-gpu'] });
  const img = path.join(__dirname, 'ocr-sample.png'); await renderRecipePng(browser, img);
  for (const vp of [{ name: 'phone', width: 390, height: 844, mobile: true }, { name: 'desktop', width: 1280, height: 900 }]) {
    console.log('\n== ' + vp.name);
    const page = await browser.newPage();
    await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: vp.mobile ? 2 : 1, isMobile: !!vp.mobile, hasTouch: !!vp.mobile });
    const errors = [], reqs = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('requestfailed', r => errors.push('reqfail ' + r.url()));
    page.on('request', r => reqs.push({ u: r.url(), m: r.method() }));
    await page.goto(base, { waitUntil: 'networkidle0' });
    const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(noScroll, vp.name + ': no horizontal scroll');
    ok((await page.$$('#samples button')).length >= 6, vp.name + ': sample recipes listed');
    // sample flow
    await page.click('#samples button[data-s="pot-roast"]');
    await page.waitForSelector('.jar-card');
    let top = await page.$eval('.jar-card h3', e => e.textContent);
    ok(/Beef Bouillon/.test(top), vp.name + ': pot roast -> ' + top);
    const html = await page.$eval('#jars', e => e.innerText);
    ok(/2 cups of broth/.test(html) && /2 tsp of mix/.test(html), vp.name + ': personalised broth amount shown');
    ok(/why it fits/i.test(html) && /when to add it/i.test(html), vp.name + ': why/how/when shown');
    // paste flow
    await page.$eval('#recipe', e => e.value = '');
    await page.type('#recipe', 'Sausage Gravy\n\nIngredients\n1 lb breakfast sausage\n1/4 cup flour\n3 cups milk\n1 tsp black pepper\n\nDirections\nBrown the sausage, whisk in flour then milk, simmer until the gravy thickens. Serve over biscuits.');
    await page.click('#go'); await page.waitForSelector('.jar-card');
    top = await page.$eval('.jar-card h3', e => e.textContent);
    ok(/Gravy/.test(top), vp.name + ': pasted sausage gravy -> ' + top);
    // text file upload
    const tf = path.join(__dirname, 'sample.md'); fs.writeFileSync(tf, '# Chicken Noodle Soup\n\n## Ingredients\n- 6 cups chicken broth\n- 2 cups egg noodles\n- 1 tsp poultry seasoning\n\n## Directions\nSimmer the broth with the noodles.');
    const inp = await page.$('#txtFile'); await inp.uploadFile(tf);
    await page.waitForFunction(() => /Chicken-Style Bouillon/.test(document.querySelector('#jars').innerText), { timeout: 8000 });
    ok(true, vp.name + ': .md upload -> Chicken-Style Bouillon');
    fs.unlinkSync(tf);
    // share card exists
    const hasCard = await page.evaluate(() => { const c = document.querySelector('#cardCanvas'); return c.width === 1080 && c.getContext('2d').getImageData(540, 700, 1, 1).data[3] === 255; });
    ok(hasCard, vp.name + ': result card drawn');
    const blobLen = await page.evaluate(async () => { const b = await new Promise(r => document.querySelector('#cardCanvas').toBlob(r)); return b.size; });
    ok(blobLen > 20000, vp.name + ': card PNG has content (' + blobLen + ' bytes)');
    const copied = await page.evaluate(() => window.__cc.resultText());
    ok(/Cosmic Cowboy Recipe Matcher/.test(copied) && /\/100/.test(copied), vp.name + ': share text built');
    // OCR flow
    await page.$eval('#recipe', e => e.value = '');
    const t0 = Date.now(); const fin = await page.$('#imgFile'); await fin.uploadFile(img);
    await page.waitForFunction(() => /beef/i.test(document.querySelector('#recipe').value), { timeout: 120000 });
    const ocrText = await page.$eval('#recipe', e => e.value);
    ok(/beef/i.test(ocrText) && /garlic/i.test(ocrText) && /broth/i.test(ocrText), vp.name + ': OCR read the test image in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
    await page.waitForFunction(() => document.querySelector('.jar-card'));
    top = await page.$eval('.jar-card h3', e => e.textContent);
    ok(/Beef Bouillon/.test(top), vp.name + ': OCR text matched -> ' + top);
    // privacy: only same-origin GET requests, nothing sent out
    const foreign = reqs.filter(r => !r.u.startsWith(base) && !r.u.startsWith('data:') && !r.u.startsWith('blob:'));
    ok(foreign.length === 0, vp.name + ': no requests left this site (' + foreign.length + ')');
    ok(reqs.every(r => r.m === 'GET' || r.u.startsWith('data:') || r.u.startsWith('blob:')), vp.name + ': no POST/PUT requests');
    ok(errors.length === 0, vp.name + ': no console errors ' + JSON.stringify(errors.slice(0, 3)));
    if (process.env.SHOTS) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(root, 'screenshots', vp.name + '-top.png') });
      await page.click('#samples button[data-s="green-bean"]'); await page.waitForSelector('.jar-card');
      await page.evaluate(() => document.querySelector('#results').scrollIntoView());
      await page.screenshot({ path: path.join(root, 'screenshots', vp.name + '-results.png') });
    }
    await page.close();
  }
  fs.unlinkSync(img);
  await browser.close(); server.close();
  console.log(fails ? '\n' + fails + ' FAILED' : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})();
