// G5 internationalization E2E (Chromium, production build): English by default, EN/ES selector, persistence, state kept across switches, equivalence, export independence, keyboard, responsive.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { MESSAGES } from '../src/i18n';
import { canonicalJson } from '../src/lib/canonical';
import { runExperiment } from '../src/experiment/runner';
import { verifyCaseExportText } from '../src/export/verify';

// no stored preference: a brand-new visitor (the other specs run with the stored preference 'es')
test.use({ storageState: { cookies: [], origins: [] }, locale: 'es-ES' });
const CASE = 'B-20261126T021609Z-fd4b15.r1'; const KEYS = Object.keys(MESSAGES);
const open = async (page: Page) => { await page.goto('/'); await page.getByTestId(`open-${CASE}`).click(); await expect(page.getByTestId('case-title')).toBeVisible(); };
const body = async (page: Page) => (await page.locator('body').innerText());
const lang = (page: Page) => page.evaluate(() => document.documentElement.lang);
const noKeys = async (page: Page, where: string) => { const t = await body(page); const leaked = KEYS.filter((k) => t.includes(k)); expect(leaked, `translation keys visible in ${where}`).toEqual([]); };
const errors = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => e.push(String(x))); page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); }); return e; };
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

test.describe('G5-I18N default language and selector', () => {
  test('a new visitor sees English even with a Spanish browser; html lang is en; nothing is stored yet', async ({ page }) => {
    const errs = errors(page); await page.goto('/'); await expect(page.getByTestId('welcome')).toBeVisible(); expect(await lang(page)).toBe('en'); expect(await page.evaluate(() => navigator.language)).toBe('es-ES');
    await expect(page.getByRole('heading', { name: 'Find the first divergence and prove it' })).toBeVisible(); await expect(page.getByTestId('lab-open')).toContainText('Open the controlled verification lab'); await expect(page.getByTestId('lang-en')).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByTestId('lang-es')).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => localStorage.getItem('pd.locale'))).toBeNull(); await noKeys(page, 'welcome'); expect(errs).toEqual([]);
  });
  test('switching to Spanish and back is immediate (no reload), updates lang, and stores only the preference', async ({ page }) => {
    await page.goto('/'); await page.evaluate(() => { (window as any).__marker = 'same-document'; });
    await page.getByTestId('lang-es').click(); await expect(page.getByRole('heading', { name: 'Encuentre la primera divergencia y compruébela' })).toBeVisible(); expect(await lang(page)).toBe('es'); expect(await page.evaluate(() => (window as any).__marker)).toBe('same-document'); await expect(page.getByTestId('lang-es')).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByTestId('lang-status')).toContainText('Idioma cambiado a español');
    expect(await page.evaluate(() => Object.keys(localStorage))).toEqual(['pd.locale']); expect(await page.evaluate(() => localStorage.getItem('pd.locale'))).toBe('es');
    await page.getByTestId('lang-en').click(); await expect(page.getByRole('heading', { name: 'Find the first divergence and prove it' })).toBeVisible(); expect(await lang(page)).toBe('en'); expect(await page.evaluate(() => localStorage.getItem('pd.locale'))).toBe('en'); await expect(page.getByTestId('lang-status')).toContainText('Language changed to English');
  });
  test('the preference survives a reload (Spanish and English)', async ({ page }) => {
    await page.goto('/'); await page.getByTestId('lang-es').click(); await page.reload(); await expect(page.getByTestId('welcome')).toContainText('Encuentre la primera divergencia'); expect(await lang(page)).toBe('es');
    await page.getByTestId('lang-en').click(); await page.reload(); await expect(page.getByTestId('welcome')).toContainText('Find the first divergence'); expect(await lang(page)).toBe('en');
  });
  test('keyboard: both buttons are reachable with Tab and operable with Enter and Space; focus stays on the control', async ({ page }) => {
    await page.goto('/'); await page.getByTestId('lang-en').focus(); await page.keyboard.press('Tab'); await expect(page.getByTestId('lang-es')).toBeFocused(); await page.keyboard.press('Enter'); await expect(page.getByTestId('lang-es')).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByTestId('lang-es')).toBeFocused();
    await page.keyboard.press('Shift+Tab'); await expect(page.getByTestId('lang-en')).toBeFocused(); await page.keyboard.press('Space'); await expect(page.getByTestId('lang-en')).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByTestId('welcome')).toContainText('Find the first divergence');
    await expect(page.getByTestId('lang-es')).toHaveAttribute('aria-label', /Spanish/); await expect(page.getByTestId('lang-switch')).toHaveAttribute('aria-label', 'Language');
  });
});

test.describe('G5-I18N the English interface is complete and the investigation state survives a switch', () => {
  test('every view is in English: no Spanish interface text, no translation keys, no console errors', async ({ page }) => {
    const errs = errors(page); await open(page); await expect(page.getByTestId('case-title')).toContainText('Case prepared'.slice(0, 0) + 'SearchRace'); await expect(page.getByTestId('case-title')).toContainText('repetition 1');
    const spanish = /[áéíóúñ¿¡]/; const check = async (name: string) => { const t = await body(page); await noKeys(page, name); const hits = t.split('\n').filter((l) => spanish.test(l)); expect(hits, `Spanish text in the English ${name} view`).toEqual([]); };
    await check('Time Rift'); await page.getByTestId('tab-ghost').click(); await check('Ghost DOM'); await page.getByTestId('tab-board').click(); await check('Evidence Board'); await page.getByTestId('hyp-H-STALE-A').click(); await check('Evidence Board H-STALE-A'); await page.getByTestId('hyp-H-HTTP429').click(); await check('Evidence Board H-HTTP429');
    await page.getByTestId('tab-limits').click(); await check('Limits & Integrity'); await page.getByTestId('tab-experiment').click(); await check('Controlled Experiment (empty)'); await page.getByTestId('run-both').click(); await expect(page.getByTestId('exp-comparison')).toBeVisible(); await check('Controlled Experiment (both arms)');
    await page.getByTestId('tab-export').click(); await check('Case Export'); await page.getByTestId('ce-annex').check(); await page.getByTestId('ce-generate').click(); await expect(page.getByTestId('ce-result')).toBeVisible(); await check('Case Export (generated)');
    await expect(page.getByTestId('tab-limits')).toHaveText(/Limits & Integrity/); await expect(page.getByTestId('tab-experiment')).toHaveText(/Controlled Experiment/); expect(errs).toEqual([]);
  });
  test('switching language keeps the case, the selected event, the tab, the selected hypothesis and the experiment', async ({ page }) => {
    await open(page); const node = page.locator('g.node.mark').first(); await node.click(); const selected = await page.locator('aside.detail dl.kv dd').first().innerText(); expect(selected).toMatch(/#app#/);
    await page.getByTestId('tab-board').click(); await page.getByTestId('hyp-H-HTTP429').click(); await expect(page.getByTestId('hyp-status')).toContainText('Not sufficient');
    await page.getByTestId('tab-experiment').click(); await page.getByTestId('run-both').click(); await expect(page.getByTestId('exp-comparison')).toBeVisible(); const sha1 = await page.getByTestId('exp-doc-sha').innerText(); const events1 = await page.getByTestId('exp-events').locator('tbody tr').count(); await expect(page.getByTestId('exp-status')).toContainText('Experiment complete');
    await page.getByTestId('lang-es').click(); await expect(page.getByTestId('tab-experiment')).toHaveAttribute('aria-selected', 'true'); await expect(page.getByTestId('exp-status')).toContainText('Experimento completo'); expect(await page.getByTestId('exp-doc-sha').innerText()).toBe(sha1); expect(await page.getByTestId('exp-events').locator('tbody tr').count()).toBe(events1); await expect(page.getByTestId('arm-OFF').getByTestId('visible-term')).toHaveText('kiro'); await expect(page.getByTestId('inv1-OFF')).toContainText('INV-1 violado'); await expect(page.getByTestId('guard-explains')).toContainText('el guard explica');
    await page.getByTestId('tab-board').click(); await expect(page.getByTestId('hyp-status')).toContainText('No suficiente'); await expect(page.getByTestId('hyp-H-HTTP429')).toHaveClass(/active/); await expect(page.getByTestId('exp-state-done')).toContainText('completada en esta sesión');
    await page.getByTestId('tab-rift').click(); expect(await page.locator('aside.detail dl.kv dd').first().innerText()).toBe(selected); await expect(page.getByTestId('case-title')).toContainText('repetición 1');
    await page.getByTestId('lang-en').click(); await page.getByTestId('tab-experiment').click(); expect(await page.getByTestId('exp-doc-sha').innerText()).toBe(sha1); await expect(page.getByTestId('inv1-OFF')).toContainText('INV-1 violated'); await expect(page.getByTestId('guard-explains')).toContainText('the guard explains');
  });
  test('an error on screen is re-translated when the language changes; an imported experiment stays external in both languages', async ({ page }) => {
    await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{nope') }); await expect(page.getByTestId('error')).toContainText('The file is not valid JSON'); await page.getByTestId('lang-es').click(); await expect(page.getByTestId('error')).toContainText('El archivo no es JSON válido'); await page.getByTestId('lang-en').click(); await expect(page.getByTestId('error')).toContainText('The file is not valid JSON');
    const rec = await runExperiment({ experimentId: 'EXP-20261201T000000Z-i18n0001' }); await page.getByTestId('lab-open').count(); await open(page); await page.getByTestId('tab-experiment').click(); await page.getByTestId('import-record').setInputFiles({ name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(canonicalJson(rec)) }); await expect(page.getByTestId('exp-origin')).toContainText('imported record (external evidence; not executed in this session)'); await page.getByTestId('lang-es').click(); await expect(page.getByTestId('exp-origin')).toContainText('registro importado (evidencia externa; no se ejecutó en esta sesión)');
    await page.getByTestId('tab-board').click(); await expect(page.getByTestId('exp-state-imported')).toBeVisible(); await expect(page.getByTestId('exp-state-done')).toHaveCount(0);
    await page.getByTestId('tab-experiment').click(); await page.getByTestId('import-record').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"x":1}') }); await expect(page.getByTestId('exp-error')).toContainText('El registro importado no se cargó'); await page.getByTestId('lang-en').click(); await expect(page.getByTestId('exp-error')).toContainText('The imported record was not loaded (the view stays unchanged)');
  });
});

test.describe('G5-I18N the language does not touch evidence or exports', () => {
  test('exports generated in English and in Spanish carry the same content, hashes and English HTML; both verify', async ({ page }) => {
    const gen = async (l: 'en' | 'es') => { await page.goto('/'); await page.evaluate((v) => localStorage.setItem('pd.locale', v), l); await open(page); await page.getByTestId('tab-export').click(); await page.getByTestId('ce-generate').click(); await expect(page.getByTestId('ce-result')).toBeVisible(); const [dj] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ce-dl-json').click()]); const [dh] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ce-dl-html').click()]); return { json: readFileSync((await dj.path())!, 'utf8'), html: readFileSync((await dh.path())!, 'utf8'), trust: await page.getByTestId('ce-trust').innerText() }; };
    const en = await gen('en'); const es = await gen('es'); const a = JSON.parse(en.json); const b = JSON.parse(es.json);
    expect(a.exportId).toBe(b.exportId); expect(canonicalJson(a.case)).toBe(canonicalJson(b.case)); expect(canonicalJson(a.summary)).toBe(canonicalJson(b.summary)); expect(a.limitations).toEqual(b.limitations); expect(a.origin).toEqual(b.origin); expect(sha(canonicalJson(a.case))).toBe(sha(canonicalJson(JSON.parse(readFileSync('public/cases-r1/' + CASE + '.case.json', 'utf8')))));
    for (const x of [en, es]) { expect(await verifyCaseExportText(x.json)).toMatchObject({ ok: true, declaredTrust: 'prepared' }); expect(x.html).toContain('Origin and trust'); expect(x.html).not.toMatch(/Origen y confianza/); expect(x.html).toContain('lang="en"'); }
    expect(en.trust).toBe('Case prepared by the project'); expect(es.trust).toBe('Caso preparado por el proyecto');
    const strip = (j: string) => j.replace(/"exportedAt": "[^"]+"/, '').replace(/"canonicalSha256": "[0-9a-f]{64}"\n\s*\}\n\}\n$/, ''); expect(strip(en.json).length).toBe(strip(es.json).length);
  });
  test('the verify control reports in the interface language but with the same verdict', async ({ page }) => {
    await open(page); await page.getByTestId('tab-export').click(); await page.getByTestId('ce-generate').click(); const [d] = await Promise.all([page.waitForEvent('download'), page.getByTestId('ce-dl-json').click()]); const text = readFileSync((await d.path())!, 'utf8'); const up = () => page.getByTestId('ce-verify-input').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
    await up(); await expect(page.getByTestId('ce-verify-verdict')).toContainText('Intact and coherent'); await expect(page.getByTestId('ce-verify-result')).toContainText('declared by the file'); await page.getByTestId('lang-es').click(); await up(); await expect(page.getByTestId('ce-verify-verdict')).toContainText('Íntegro y coherente'); await expect(page.getByTestId('ce-verify-result')).toContainText('declarados por el archivo'); await expect(page.getByTestId('ce-verify-trust')).toHaveText('prepared');
  });
});

test.describe('G5-I18N responsive layout of the selector and translated text', () => {
  for (const w of [360, 390, 820, 1600]) for (const l of ['en', 'es'] as const) test(`${w}px in ${l.toUpperCase()}: no page overflow, selector inside the viewport, tabs and views usable`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: 900 }); await page.goto('/'); await page.evaluate((v) => localStorage.setItem('pd.locale', v), l); await open(page);
    for (const v of ['rift', 'ghost', 'board', 'limits', 'experiment', 'export']) { await page.getByTestId(`tab-${v}`).click(); expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${v} overflows at ${w}px`).toBe(true); }
    for (const id of ['lang-en', 'lang-es']) { const bb = (await page.getByTestId(id).boundingBox())!; expect(bb.x, id).toBeGreaterThanOrEqual(0); expect(bb.x + bb.width, id).toBeLessThanOrEqual(w + 1); expect(bb.height, id).toBeGreaterThanOrEqual(20); }
  });
});
