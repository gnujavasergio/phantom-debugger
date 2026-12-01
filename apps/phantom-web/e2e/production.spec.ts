// G5-W07 / W08 production checks against the built application (vite preview): static resources, index, refresh, console and network, secure context, CSP.
import { expect, test } from '@playwright/test';

test.describe('production build', () => {
  test('loads without console errors, failed requests or off-origin requests; Web Crypto is available in the secure context', async ({ page }) => {
    const errs: string[] = []; const bad: string[] = []; const reqs: string[] = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text()); }); page.on('requestfailed', (r) => bad.push(r.url())); page.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); }); page.on('request', (r) => reqs.push(r.url()));
    await page.goto('/'); await expect(page.getByTestId('welcome')).toBeVisible(); await expect(page.getByTestId('open-B-20261126T021609Z-fd4b15.r1')).toBeVisible();
    expect(await page.evaluate(() => window.isSecureContext && !!globalThis.crypto?.subtle)).toBe(true); expect(errs).toEqual([]); expect(bad).toEqual([]); expect(reqs.every((u) => u.startsWith('http://127.0.0.1:4173/'))).toBe(true);
  });
  test('the prepared case index and files are served with their recorded hashes; the three roles are present', async ({ page, request }) => {
    const idx = await (await request.get('/cases-r1/index.json')).json(); expect(idx.schema).toBe('pd.case-index/1'); expect(idx.cases).toHaveLength(3);
    for (const c of idx.cases) { const r = await request.get(`/cases-r1/${c.file}`); expect(r.status(), c.file).toBe(200); const { createHash } = await import('node:crypto'); expect(createHash('sha256').update(await r.body()).digest('hex'), c.file).toBe(c.sha256); }
    await page.goto('/'); await expect(page.locator('.case-list li')).toHaveCount(3);
  });
  test('built assets are relative (the site works under a sub-path) and no source maps are published', async ({ request }) => {
    const html = await (await request.get('/')).text(); expect(html).not.toMatch(/(src|href)="\//); expect(html).toMatch(/src="\.\/assets\//); const js = /src="\.\/(assets\/[^"]+\.js)"/.exec(html)![1]!; const body = await (await request.get(`/${js}`)).text(); expect(body).not.toContain('sourceMappingURL'); expect(await (await request.get(`/${js}.map`)).text()).not.toContain('"mappings"'); // the preview server falls back to index.html for unknown paths, so the content is checked, not the status
  });
  test('reloading restarts cleanly at the welcome page (no stale case, no error)', async ({ page }) => {
    await page.goto('/'); await page.getByTestId('open-B-20261126T021609Z-fd4b15.r1').click(); await expect(page.getByTestId('case-title')).toBeVisible(); await page.reload(); await expect(page.getByTestId('welcome')).toBeVisible(); await expect(page.getByTestId('error')).toHaveCount(0);
  });
  test('the page CSP blocks inline script and remote loading', async ({ page }) => {
    await page.goto('/'); const violations: string[] = []; await page.exposeFunction('__report', (m: string) => violations.push(m)); await page.evaluate(() => { document.addEventListener('securitypolicyviolation', (e) => (window as any).__report(e.violatedDirective)); const s = document.createElement('script'); s.textContent = 'window.__x=1'; document.body.appendChild(s); const i = document.createElement('img'); i.src = 'https://example.invalid/x.png'; document.body.appendChild(i); });
    await page.waitForTimeout(300); expect(await page.evaluate(() => (window as any).__x)).toBeUndefined(); expect(violations.some((v) => v.startsWith('script-src'))).toBe(true); expect(violations.some((v) => v.startsWith('img-src'))).toBe(true);
  });
});
