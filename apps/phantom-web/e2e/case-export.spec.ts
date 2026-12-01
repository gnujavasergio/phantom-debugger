// G5 E2E (Chromium, production build): the full investigation flow ends in a real Case Export; files are downloaded, read from disk, verified and opened locally.
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { canonicalJson } from '../src/lib/canonical';
import { runExperiment } from '../src/experiment/runner';
import { sealBody } from '../src/export/build';
import { verifyCaseExportText } from '../src/export/verify';

const SHOTS = process.env['G3_SHOTS_DIR']; const OUT = process.env['G5_EXPORT_DIR']; if (SHOTS) mkdirSync(SHOTS, { recursive: true }); if (OUT) mkdirSync(OUT, { recursive: true });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true }); };
const CASE = 'B-20261126T021609Z-fd4b15.r1';
const open = async (page: Page) => { await page.goto('/'); await page.getByTestId(`open-${CASE}`).click(); await expect(page.getByTestId('case-title')).toBeVisible(); };
const errors = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => e.push(String(x))); page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); }); return e; };
/** Playwright stores downloads under a GUID without extension; Chromium would not render it as HTML, so the bytes are written to a real .html file first. */
const asHtmlFile = (name: string, text: string): string => { const p = join(mkdtempSync(join(tmpdir(), 'pd-export-')), name); writeFileSync(p, text, { flag: 'wx' }); return p; };
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
async function download(page: Page, testid: string): Promise<{ name: string; text: string; path: string }> { const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId(testid).click()]); const p = (await dl.path())!; return { name: dl.suggestedFilename(), text: readFileSync(p, 'utf8'), path: p }; }

test.describe('G5-W08 flow: prepared case → Time Rift → Ghost DOM → Evidence Board → Guard OFF/ON → Case Export', () => {
  test('complete flow with annex; JSON, HTML and manifest are downloaded, verifiable and opened locally', async ({ page, browser }) => {
    const errs = errors(page); await open(page);
    await expect(page.locator('g.node').first()).toBeVisible(); await page.getByTestId('tab-ghost').click(); await expect(page.getByRole('tabpanel').or(page.locator('#main'))).toBeVisible(); await page.getByTestId('tab-board').click(); await expect(page.getByTestId('exp-state-pending')).toBeVisible();
    await page.getByTestId('tab-experiment').click(); await page.getByTestId('run-both').click(); await expect(page.getByTestId('exp-comparison')).toBeVisible();
    await page.getByTestId('tab-export').click(); await expect(page.getByTestId('case-export')).toBeVisible(); await expect(page.getByTestId('ce-trust')).toContainText('Caso preparado'); await expect(page.getByTestId('ce-annex')).toBeEnabled(); await expect(page.getByTestId('ce-annex-origin')).toContainText('ejecutado en esta sesión');
    await page.getByTestId('ce-annex').check(); await page.getByTestId('ce-generate').click(); await expect(page.getByTestId('ce-result')).toBeVisible(); await expect(page.getByTestId('ce-annex-state')).toContainText('incluido (ejecutado en esta sesión)'); await shot(page, '40-case-export-generated');
    const j = await download(page, 'ce-dl-json'); const h = await download(page, 'ce-dl-html'); const m = await download(page, 'ce-dl-manifest');
    const exp = JSON.parse(j.text); expect(j.name).toBe(`${exp.exportId}.case-export.json`); expect(h.name).toBe(`${exp.exportId}.case-export.html`); expect(m.name).toBe(`${exp.exportId}.sha256`);
    expect(await page.getByTestId('ce-json-sha').textContent()).toBe(sha(j.text)); expect(await page.getByTestId('ce-html-sha').textContent()).toBe(sha(h.text)); expect(m.text).toBe(`${sha(j.text)}  ${j.name}\n${sha(h.text)}  ${h.name}\n`);
    expect(await page.getByTestId('ce-canonical').textContent()).toBe(exp.integrity.canonicalSha256); expect(h.text).toContain(exp.integrity.canonicalSha256);
    expect(j.text).toBe(canonicalJson(exp)); expect(await verifyCaseExportText(j.text)).toMatchObject({ ok: true, declaredTrust: 'prepared', annex: 'local-session' });
    expect(exp.origin).toMatchObject({ trust: 'prepared', caseId: CASE }); expect(exp.experimentAnnex.provenance).toMatchObject({ verifiedByG2: false, g1PlaywrightCapture: false, signature: 'none' }); expect(exp.summary.rolesPresent.sort()).toEqual(['CONTROL', 'FAIL', 'PASS']);
    await expect(page.getByTestId('ce-done')).toContainText(`Descargado ${j.name}`);
    if (OUT) { for (const f of [j, h, m]) writeFileSync(join(OUT, f.name), f.text, { flag: 'wx' }); }
    // the downloaded HTML is opened locally (file://) in a fresh context: no script runs, nothing remote is requested, anchors navigate
    const ctx = await browser.newContext(); const hp = await ctx.newPage(); const hErr = errors(hp); const reqs: string[] = []; hp.on('request', (r) => reqs.push(r.url())); let dialogs = 0; hp.on('dialog', async (d) => { dialogs++; await d.dismiss(); });
    await hp.goto(`file://${asHtmlFile(h.name, h.text)}`); await expect(hp.locator('h1')).toContainText('SearchRace · B-20261126T021609Z-fd4b15'); await expect(hp.locator('h2')).toHaveCount(9); expect(await hp.locator('script').count()).toBe(0); expect(await hp.evaluate(() => (window as any).__pwn)).toBeUndefined();
    await hp.locator('nav a[href="#hyp"]').click(); await expect(hp).toHaveURL(/#hyp$/); await expect(hp.locator('#hyp-H-STALE-A')).toBeAttached(); await expect(hp.locator('#hyp > h2')).toBeInViewport(); await expect(hp.locator('#annex')).toContainText('Separate provenance'); await expect(hp.locator('#annex')).toContainText('Not processed by the G2 verifier'); await expect(hp.locator('#origin')).toContainText('prepared');
    expect(reqs.filter((u) => !u.startsWith('file://') && !u.startsWith('data:'))).toEqual([]); expect(dialogs).toBe(0); expect(hErr).toEqual([]); await hp.screenshot({ path: SHOTS ? join(SHOTS, '41-case-export-html-local.png') : undefined, fullPage: true }); await ctx.close();
    expect(errs).toEqual([]);
  });

  test('without an experiment the export has no annex and says so; the tab does not exist before a case is open', async ({ page }) => {
    await page.goto('/'); await expect(page.getByTestId('tab-export')).toHaveCount(0); await open(page); await page.getByTestId('tab-export').click(); await expect(page.getByTestId('ce-annex')).toBeDisabled(); await expect(page.getByTestId('ce-annex-none')).toContainText('sin anexo');
    await page.getByTestId('ce-generate').click(); await expect(page.getByTestId('ce-annex-state')).toContainText('no incluido'); const j = await download(page, 'ce-dl-json'); expect(JSON.parse(j.text).experimentAnnex).toBeNull(); const h = await download(page, 'ce-dl-html'); expect(h.text).toContain('No experiment annex is included');
  });

  test('an imported case is exported as external; an imported experiment is attached as external-imported and does not raise the case trust', async ({ page }) => {
    const base = JSON.parse(readFileSync(resolve('public/cases-r1', `${CASE}.case.json`), 'utf8')); await page.goto('/');
    await page.getByTestId('file-input').setInputFiles({ name: 'externo.case.json', mimeType: 'application/json', buffer: Buffer.from(canonicalJson(base)) }); await expect(page.getByTestId('case-title')).toBeVisible();
    const rec = await runExperiment({ experimentId: 'EXP-20261201T000000Z-ext0001' }); await page.getByTestId('tab-experiment').click(); await page.getByTestId('import-record').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(canonicalJson(rec)) }); await expect(page.getByTestId('exp-comparison')).toBeVisible();
    await page.getByTestId('tab-export').click(); await expect(page.getByTestId('ce-trust')).toContainText('externo'); await expect(page.getByTestId('ce-annex-origin')).toContainText('registro importado'); await page.getByTestId('ce-annex').check(); await page.getByTestId('ce-generate').click(); await expect(page.getByTestId('ce-annex-state')).toContainText('registro importado externo');
    const j = await download(page, 'ce-dl-json'); expect(await verifyCaseExportText(j.text)).toMatchObject({ ok: true, declaredTrust: 'external', annex: 'external-imported' }); expect(JSON.parse(j.text).origin.openedAs).toBe('import');
    await shot(page, '42-case-export-external');
  });

  test('hostile text inside an imported case stays inert in the exported HTML (no dialogs, no injected elements)', async ({ page, browser }) => {
    const base = JSON.parse(readFileSync(resolve('public/cases-r1', `${CASE}.case.json`), 'utf8')); const PAY = '<img src=x onerror="window.__pwn=1;alert(1)"><script>window.__pwn=2</script>';
    // re-seal through the same helper the unit tests use, via a throwaway page-side import path: build the sealed bytes in Node
    const { reseal } = await import('../tests/helpers'); base.title = PAY; base.hypotheses[1].verdict = PAY; const text = await reseal(base);
    await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'hostil.case.json', mimeType: 'application/json', buffer: Buffer.from(text) }); await expect(page.getByTestId('case-title')).toBeVisible();
    await page.getByTestId('tab-export').click(); await page.getByTestId('ce-generate').click(); const h = await download(page, 'ce-dl-html'); const j = await download(page, 'ce-dl-json'); expect((await verifyCaseExportText(j.text)).ok).toBe(true);
    const ctx = await browser.newContext(); const hp = await ctx.newPage(); let dialogs = 0; hp.on('dialog', async (d) => { dialogs++; await d.dismiss(); }); await hp.goto(`file://${asHtmlFile(h.name, h.text)}`); await expect(hp.locator('h1')).toContainText('<img src=x onerror='); expect(await hp.locator('img').count()).toBe(0); expect(await hp.locator('script').count()).toBe(0); expect(await hp.evaluate(() => (window as any).__pwn)).toBeUndefined(); expect(dialogs).toBe(0); await ctx.close();
  });
});

test.describe('G5-W05 the verify control: positive and negative', () => {
  test('accepts an export it generated, shows the trust as declared by the file; rejects altered and re-sealed forged files with specific problems', async ({ page }) => {
    await open(page); await page.getByTestId('tab-export').click(); await page.getByTestId('ce-generate').click(); const j = await download(page, 'ce-dl-json'); const up = (name: string, body: string) => page.getByTestId('ce-verify-input').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) });
    await up('ok.json', j.text); await expect(page.getByTestId('ce-verify-verdict')).toContainText('Íntegro y coherente'); await expect(page.getByTestId('ce-verify-trust')).toHaveText('prepared'); await expect(page.getByTestId('ce-verify-result')).toContainText('declarados por el archivo'); await expect(page.getByTestId('ce-verify-result')).toContainText('no es una firma digital'); // Spanish UI wording since the i18n change (the verifier result sentence is localized)
    const altered = JSON.parse(j.text); altered.summary.inv1.forEach((i: any) => { i.violations = 0; i.commitEventIds = []; }); await up('altered.json', JSON.stringify(altered)); await expect(page.getByTestId('ce-verify-verdict')).toContainText('No se confirma'); await expect(page.getByTestId('ce-verify-problems')).toContainText('integrity.canonicalSha256');
    const { integrity, ...body } = altered; altered.integrity = { ...integrity, canonicalSha256: await sealBody(body) }; await up('resealed.json', canonicalJson(altered)); await expect(page.getByTestId('ce-verify-verdict')).toContainText('No se confirma'); await expect(page.getByTestId('ce-verify-problems')).toContainText('summary does not match the one derived from the embedded case'); await shot(page, '43-case-export-verify-rejects');
    await up('bad.json', '{nope'); await expect(page.getByTestId('ce-verify-problems')).toContainText('not valid JSON'); await up('proto.json', '{"__proto__":{"a":1}}'); await expect(page.getByTestId('ce-verify-problems')).toContainText('__proto__');
  });
  test('a case that cannot be exported never produces a file: the export view is not reachable without a valid case', async ({ page }) => {
    await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'mal.json', mimeType: 'application/json', buffer: Buffer.from('{"schema":"pd.case/2"}') }); await expect(page.getByTestId('error')).toBeVisible(); await expect(page.getByTestId('tab-export')).toHaveCount(0);
  });
  test('responsive layout of the export view without page overflow, keyboard reachable controls', async ({ browser }) => {
    for (const w of [390, 820, 1600]) { const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, baseURL: 'http://127.0.0.1:4173' }); const page = await ctx.newPage(); await open(page); await page.getByTestId('tab-export').click(); await page.getByTestId('ce-generate').click(); await expect(page.getByTestId('ce-result')).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true); await ctx.close(); }
  });
  test('keyboard: the export controls are reachable and operable without a mouse', async ({ page }) => {
    await open(page); await page.getByTestId('tab-export').focus(); await page.keyboard.press('Enter'); await expect(page.getByTestId('case-export')).toBeVisible(); await page.getByTestId('ce-generate').focus(); await page.keyboard.press('Enter'); await expect(page.getByTestId('ce-result')).toBeVisible(); await page.getByTestId('ce-dl-json').focus(); await expect(page.getByTestId('ce-dl-json')).toBeFocused();
  });
});
