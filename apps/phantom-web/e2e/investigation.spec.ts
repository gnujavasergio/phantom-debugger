import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'); const CASES = join(ROOT, 'public/cases-r1'); const LEGACY = join(ROOT, 'public/cases'); const CASE_ID = 'B-20261126T021609Z-fd4b15.r1';
const caseText = (id = CASE_ID): string => readFileSync(join(CASES, `${id}.case.json`), 'utf8'); const caseJson = (id = CASE_ID) => JSON.parse(caseText(id));
const SHOTS = process.env['G3_SHOTS_DIR']; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true }); };
const failRun = () => caseJson().runs.find((r: { role: string }) => r.role === 'FAIL');
const node = (page: Page, role: string, order: number) => page.locator(`[data-testid="ev-${caseJson().runs.find((r: { role: string }) => r.role === role).runId}-${order}"]`);
async function openCase(page: Page, id = CASE_ID) { await page.goto('/'); await page.getByTestId(`open-${id}`).click(); await expect(page.getByTestId('case-title')).toBeVisible(); }
const errors = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => e.push(String(x))); page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); }); return e; };

test.describe('mandatory flow', () => {
  test('open → select case → see runs → first divergence → state changes → evidence and limits', async ({ page }) => {
    const errs = errors(page); await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Phantom Debugger' })).toBeVisible(); await expect(page.getByTestId('welcome')).toBeVisible(); await shot(page, '01-welcome');
    await expect(page.locator('[data-testid^="open-"]')).toHaveCount(3);
    await page.getByTestId(`open-${CASE_ID}`).click(); await expect(page.getByTestId('case-title')).toContainText('B-20261126T021609Z-fd4b15');
    for (const r of ['FAIL', 'PASS', 'CONTROL']) await expect(page.getByRole('group', { name: `Ejecución ${r}` })).toBeVisible();
    await expect(page.locator('g.node')).toHaveCount(13 + 12 + 12);
    const t = caseJson().analysis.firstIncorrectTransitions[failRun().runId];
    const marked = page.locator('g.node.mark'); await expect(marked.filter({ has: page.locator('text.mk-t') })).toHaveCount(1);
    await expect(node(page, 'FAIL', t.seq)).toHaveAttribute('aria-label', /primera transición incorrecta/); await expect(node(page, 'FAIL', t.seq)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('complementary', { name: 'Evento seleccionado' })).toContainText('StateCommit'); await shot(page, '02-time-rift-first-transition');
    for (const r of ['FAIL', 'PASS', 'CONTROL']) await expect(page.locator(`[aria-label*="${r}, evento 11"]`)).toHaveAttribute('aria-label', /primera decisión divergente/);
    await page.getByRole('button', { name: 'Ver estado en Ghost DOM' }).click();
    await expect(page.getByTestId('step-FAIL-1:kiro')).toContainText('Sobrescritura incorrecta'); await expect(page.getByTestId('step-FAIL-1:kiro')).toHaveClass(/bad/); await expect(page.getByTestId('step-PASS-1:kiro')).toContainText('Respuesta descartada'); await shot(page, '03-ghost-dom-fail-vs-pass');
    await page.getByTestId('tab-board').click(); await expect(page.getByTestId('finding-transition')).toBeVisible(); await expect(page.getByTestId('finding-divergence').first()).toContainText('accepted frente a rejected'); await shot(page, '04-evidence-board');
    await page.getByTestId('tab-limits').click(); await expect(page.getByTestId('limits')).toContainText('universal root cause'); await expect(page.getByTestId('integrity')).toContainText('Comprobado ahora en este navegador'); await shot(page, '05-limits-integrity');
    expect(errs).toEqual([]);
  });
  test('the three prepared cases open and show their own data', async ({ page }) => {
    for (const id of ['B-20261126T021609Z-fd4b15.r1', 'B-20261126T021859Z-cc8dfd.r1', 'B-20261126T022006Z-5fbf17.r1']) { await openCase(page, id); await expect(page.getByTestId('case-title')).toContainText(id.split('.')[0]!); await expect(page.locator('g.node')).toHaveCount(37); }
  });
  test('switching case from the header changes the data', async ({ page }) => {
    await openCase(page); await page.locator('#case-select').selectOption('B-20261126T022006Z-5fbf17.r1'); await expect(page.getByTestId('case-title')).toContainText('B-20261126T022006Z-5fbf17');
  });
});

test.describe('Time Rift interaction', () => {
  test('keyboard: Tab reaches the timeline, arrows move along and between runs, Home/End, selection updates the panel', async ({ page }) => {
    await openCase(page); await node(page, 'FAIL', 12).focus(); await expect(node(page, 'FAIL', 12)).toBeFocused();
    await page.keyboard.press('ArrowLeft'); await expect(node(page, 'FAIL', 11)).toBeFocused(); await expect(node(page, 'FAIL', 11)).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByRole('complementary', { name: 'Evento seleccionado' })).toContainText('decisión');
    await page.keyboard.press('ArrowDown'); await expect(node(page, 'PASS', 11)).toBeFocused(); await page.keyboard.press('ArrowDown'); await expect(node(page, 'CONTROL', 11)).toBeFocused(); await page.keyboard.press('ArrowDown'); await expect(node(page, 'CONTROL', 11)).toBeFocused();
    await page.keyboard.press('Home'); await expect(node(page, 'CONTROL', 1)).toBeFocused(); await page.keyboard.press('End'); await expect(node(page, 'CONTROL', 12)).toBeFocused(); await page.keyboard.press('ArrowUp'); await expect(node(page, 'PASS', 12)).toBeFocused();
    await expect(page.locator('g.node[aria-pressed="true"]')).toHaveCount(1);
  });
  test('only one node is in the tab order (roving tabindex) and Tab leaves the timeline', async ({ page }) => {
    await openCase(page); await expect(page.locator('g.node[tabindex="0"]')).toHaveCount(1); await expect(page.locator('g.node[tabindex="-1"]')).toHaveCount(36);
    await node(page, 'FAIL', 12).focus(); await page.keyboard.press('Tab'); const inside = await page.evaluate(() => !!document.activeElement?.closest('svg.rift')); expect(inside).toBe(false);
  });
  test('selecting an event shows its fields, aligned counterpart with differences, references, and the unpaired list', async ({ page }) => {
    await openCase(page); await node(page, 'FAIL', 11).click(); const d = page.getByRole('complementary', { name: 'Evento seleccionado' });
    await expect(d).toContainText('1:kiro'); await expect(d).toContainText('decision: "accepted" → "rejected"'); await expect(d).toContainText('app-events.jsonl:11'); await expect(d).toContainText('primera decisión divergente');
    await node(page, 'FAIL', 13).click(); await expect(d).toContainText('Sin contraparte alineada'); await expect(page.getByRole('heading', { name: 'Eventos sin contraparte o ambiguos' })).toBeVisible(); await expect(page.locator('.unpaired-list li').first()).toContainText('FAIL');
    await page.locator('.unpaired-list button').first().click(); await expect(page.locator('g.node[aria-pressed="true"]')).toHaveCount(1);
  });
  test('aligned counterpart link navigates to the other run', async ({ page }) => {
    await openCase(page); await node(page, 'FAIL', 7).click(); await page.getByRole('complementary', { name: 'Evento seleccionado' }).getByRole('button', { name: 'PASS' }).first().click(); await expect(node(page, 'PASS', 7)).toHaveAttribute('aria-pressed', 'true');
  });
  test('layout uses processing order: x positions do not follow timestamps', async ({ page }) => {
    await openCase(page); const xs = await page.locator(`[data-testid^="ev-${failRun().runId}-"] rect`).evaluateAll((els) => els.map((e) => Number(e.getAttribute('x')))); expect(xs).toHaveLength(13); const steps = new Set(xs.slice(1).map((x, i) => x - xs[i]!)); expect([...steps]).toEqual([60]);
  });
});

test.describe('views stay connected and keep context', () => {
  test('selection survives Time Rift → Ghost DOM → Evidence Board → Time Rift', async ({ page }) => {
    await openCase(page); await node(page, 'FAIL', 12).click(); await page.getByTestId('tab-ghost').click(); await expect(page.locator('.card.focused')).toContainText('FAIL');
    await page.getByTestId('tab-board').click(); await page.getByTestId('hyp-H-STALE-A').click(); await page.getByTestId('tab-rift').click(); await expect(node(page, 'FAIL', 12)).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('tab-board').click(); await expect(page.getByTestId('hyp-panel-H-STALE-A')).toBeVisible();
  });
  test('Ghost DOM compared-run selection persists across views', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-ghost').click(); await page.locator('#cmp').selectOption({ label: 'CONTROL' }); await expect(page.getByTestId('step-CONTROL-1:kiro')).toBeVisible(); await page.getByTestId('tab-board').click(); await page.getByTestId('tab-ghost').click(); await expect(page.locator('#cmp')).toHaveValue(/SR-CONTROL/);
  });
  test('evidence board events open Time Rift on that event', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-board').click(); await page.getByTestId('finding-transition').getByRole('button', { name: 'Ver en Time Rift' }).click(); await expect(page.getByTestId('tab-rift')).toHaveAttribute('aria-selected', 'true'); await expect(node(page, 'FAIL', 12)).toHaveAttribute('aria-pressed', 'true');
    await page.getByTestId('tab-board').click(); await page.getByTestId('hyp-H-STALE-A').click(); await page.getByTestId('hyp-panel-H-STALE-A').getByRole('button', { name: 'ver evento' }).first().click(); await expect(page.getByTestId('tab-rift')).toHaveAttribute('aria-selected', 'true');
  });
  test('view tabs are keyboard operable with arrow keys', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-rift').focus(); await page.keyboard.press('ArrowRight'); await expect(page.getByTestId('tab-ghost')).toBeFocused(); await expect(page.getByTestId('tab-ghost')).toHaveAttribute('aria-selected', 'true'); await page.keyboard.press('ArrowLeft'); await expect(page.getByTestId('tab-rift')).toHaveAttribute('aria-selected', 'true');
  });
});

test.describe('Ghost DOM is exact against the case data', () => {
  test('every step card matches the data of the case file; final states match', async ({ page }) => {
    const c = caseJson(); await openCase(page); await page.getByTestId('tab-ghost').click();
    for (const role of ['FAIL', 'PASS']) { const g = c.ghost.runs.find((r: { role: string }) => r.role === role); for (const s of g.steps) { const card = page.getByTestId(`step-${role}-${s.logicalRequest}`); await expect(card).toContainText(`«${s.after.term}»`); await expect(card).toContainText(s.applied ? 'Respuesta aplicada' : 'Respuesta descartada'); await expect(card).toContainText(`guard ${s.guard}`); for (const id of s.after.itemIds) await expect(card).toContainText(id); if (s.overwrite) await expect(card).toContainText('Sobrescritura incorrecta'); else await expect(card).not.toContainText('Sobrescritura incorrecta'); } }
    await expect(page.getByTestId('expected-query')).toHaveText('«kiroween»'); await expect(page.getByTestId('final-FAIL')).toContainText('No coincide'); await expect(page.getByTestId('final-PASS')).toContainText('Coincide');
    await expect(page.getByTestId('diff-1:kiro')).toContainText('respuesta aplicada frente a descartada'); await expect(page.getByTestId('diff-2:kiroween')).toContainText('guard OFF frente a ON'); await expect(page.getByTestId('diff-2:kiroween')).not.toContainText('resultados');
  });
  test('shows no HTML from snapshots: no results region element and no raw markup text', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-ghost').click(); await expect(page.locator('#results, #results-list, [data-item-id]')).toHaveCount(0); expect(await page.locator('body').innerText()).not.toMatch(/<li |<section|regionHtml/);
  });
});

test.describe('Evidence Board Lite', () => {
  test('hypotheses: 429 not sufficient with CONTROL as contradiction; stale A supported but observational; pending G4', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-board').click();
    await expect(page.getByTestId('hyp-status')).toContainText('No suficiente'); await expect(page.getByTestId('hyp-verdict')).toContainText('does not show that a 429 can never cause errors'); await expect(page.getByTestId('contradictory')).toContainText('CONTROL'); await expect(page.getByTestId('contradictory')).toContainText('429 and INV-1 was NOT violated');
    await page.getByTestId('hyp-H-STALE-A').click(); await expect(page.getByTestId('hyp-status')).toContainText('Respaldada'); await expect(page.getByTestId('hyp-verdict')).toContainText('G4'); await expect(page.getByTestId('hyp-panel-H-STALE-A')).toContainText('Recorded contrast'); await expect(page.getByTestId('hyp-panel-H-STALE-A')).toContainText('not the interactive Guard OFF/ON demonstration of G4');
    await expect(page.getByTestId('investigation-state')).toContainText('pendiente (G4)'); await expect(page.getByTestId('investigation-state')).not.toContainText('causa raíz');
    await expect(page.locator('.finding .ref-detail summary').first()).toContainText('.jsonl:');
  });
  test('limits and integrity: generation-time vs browser-time are distinguished, hashes are not called signatures', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-limits').click();
    await expect(page.getByTestId('integrity')).toContainText('Verificado al generar el caso (registrado por el proyecto)'); await expect(page.getByTestId('integrity')).toContainText('Comprobado ahora en este navegador'); await expect(page.getByTestId('browser-check')).toContainText('coinciden'); await expect(page.getByTestId('not-signature')).toContainText('no es una firma digital');
    await expect(page.getByTestId('limits')).toContainText('universal root cause'); await expect(page.getByTestId('limits')).toContainText('Guard OFF/ON'); await expect(page.getByTestId('uncertainties')).toBeVisible();
  });
  test('limits are reachable from the board and every view keeps the footer disclaimer', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-board').click(); await page.getByRole('button', { name: /Ver límites/ }).click(); await expect(page.getByTestId('limits')).toBeVisible(); await expect(page.getByRole('contentinfo')).toContainText('no son firmas digitales');
  });
});

test.describe('invalid and manipulated input shows a real error (no fallback data)', () => {
  const upload = async (page: Page, body: string | Buffer, name = 'x.json') => { await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) }); };
  const expectError = async (page: Page, re: RegExp) => { await expect(page.getByTestId('error')).toBeVisible(); await expect(page.getByTestId('error')).toContainText(re); await expect(page.locator('g.node')).toHaveCount(0); await expect(page.getByTestId('case-title')).toHaveCount(0); await expect(page.getByRole('tablist', { name: 'Vistas' })).toHaveCount(0); };
  test('not JSON, empty, truncated, wrong schema', async ({ page }) => {
    await upload(page, 'esto no es json'); await expectError(page, /JSON válido/); await upload(page, ''); await expectError(page, /JSON válido/); await upload(page, caseText().slice(0, 4000)); await expectError(page, /JSON válido/);
    const c = caseJson(); c.schema = 'pd.case/9'; await upload(page, JSON.stringify(c)); await expectError(page, /no es compatible/); await upload(page, '{"a":1}'); await expectError(page, /no es compatible/);
  });
  test('manipulated content without re-sealing is rejected naming the section', async ({ page }) => {
    const c = caseJson(); c.hypotheses[0].status = 'supported'; await upload(page, JSON.stringify(c)); await expectError(page, /integridad/); await expect(page.getByTestId('error')).toContainText('hypotheses'); await shot(page, '06-tampered-case-rejected');
    const d = caseJson(); d.ghost.runs[0].final.regionSha256 = 'other-region'; await upload(page, JSON.stringify(d)); await expectError(page, /integridad/); await expect(page.getByTestId('error')).toContainText('ghost');
    const e = caseJson(); e.runs[0].events[3].fields.status = 429; await upload(page, JSON.stringify(e)); await expectError(page, /integridad/);
  });
  test('a manipulated prepared case served by the network is rejected (integrity and index hash)', async ({ page }) => {
    await page.route('**/cases-r1/*.case.json', async (route) => { const c = JSON.parse(await (await route.fetch()).text()); c.limits.notes = [c.limits.notes[0]]; await route.fulfill({ contentType: 'application/json', body: JSON.stringify(c) }); });
    await page.goto('/'); await page.getByTestId(`open-${CASE_ID}`).click(); await expectError(page, /integridad/);
  });
  test('a prepared case that is byte-different but valid JSON of the same document fails the index hash', async ({ page }) => {
    await page.route('**/cases-r1/*.case.json', async (route) => { const t = await (await route.fetch()).text(); await route.fulfill({ contentType: 'application/json', body: JSON.stringify(JSON.parse(t)) }); });
    await page.goto('/'); await page.getByTestId(`open-${CASE_ID}`).click(); await expectError(page, /índice/);
  });
  test('missing case file and broken index are reported', async ({ page }) => {
    await page.route('**/cases-r1/*.case.json', (r) => r.fulfill({ status: 404, body: 'no' })); await page.goto('/'); await page.getByTestId(`open-${CASE_ID}`).click(); await expectError(page, /HTTP 404/);
    const p2 = await page.context().newPage(); await p2.route('**/cases-r1/index.json', (r) => r.fulfill({ contentType: 'application/json', body: '{"schema":"x"}' })); await p2.goto('/'); await expect(p2.getByTestId('error')).toContainText('Índice de casos inválido'); await expect(p2.getByTestId('welcome')).toHaveCount(0);
  });
  test('a valid case imported from disk opens and is labelled as imported; an error clears when a valid case is opened', async ({ page }) => {
    await upload(page, 'basura'); await expect(page.getByTestId('error')).toBeVisible(); await page.getByTestId('file-input').setInputFiles({ name: 'ok.json', mimeType: 'application/json', buffer: Buffer.from(caseText('B-20261126T021859Z-cc8dfd.r1')) });
    await expect(page.getByTestId('case-title')).toContainText('B-20261126T021859Z-cc8dfd'); await expect(page.getByTestId('error')).toHaveCount(0); await page.getByTestId('tab-limits').click(); await expect(page.getByTestId('integrity')).toContainText('Expediente externo importado');
  });
  test('a manipulated import never replaces an already open valid case with default data', async ({ page }) => {
    await openCase(page); const c = caseJson(); c.title = 'otro'; await page.getByTestId('file-input').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(c)) }); await expectError(page, /integridad/);
  });
});

test.describe('security, accessibility and responsive behavior', () => {
  test('no external requests, no CSP violations, no console errors', async ({ page }) => {
    const urls: string[] = []; page.on('request', (r) => urls.push(r.url())); const errs = errors(page); await openCase(page); for (const t of ['ghost', 'board', 'limits', 'rift']) await page.getByTestId(`tab-${t}`).click();
    expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/'))).toEqual([]); expect(errs.filter((e) => /Content Security Policy|CSP/i.test(e))).toEqual([]); expect(errs).toEqual([]);
  });
  test('landmarks, single h1, skip link, labelled controls and accessible names', async ({ page }) => {
    await openCase(page); await expect(page.getByRole('banner')).toBeVisible(); await expect(page.getByRole('main')).toBeVisible(); await expect(page.getByRole('navigation', { name: 'Vistas de la investigación' })).toBeVisible(); await expect(page.getByRole('contentinfo')).toBeVisible(); await expect(page.locator('h1')).toHaveCount(1);
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, [role=button], select, input, [role=tab]')].filter((e) => !(e.getAttribute('aria-label') || (e.textContent ?? '').trim() || (e as HTMLInputElement).labels?.length)).map((e) => e.outerHTML.slice(0, 80))); expect(unnamed).toEqual([]);
    await expect(page.getByRole('main')).toBeFocused(); await expect(page.locator('svg.rift')).toHaveAttribute('aria-label', /Time Rift/); await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    for (const t of ['ghost', 'board', 'limits']) { await page.getByTestId(`tab-${t}`).click(); const empty = await page.evaluate(() => [...document.querySelectorAll('section[aria-labelledby]')].filter((s) => !document.getElementById(s.getAttribute('aria-labelledby')!)).length); expect(empty).toBe(0); }
    await page.goto('/'); await page.keyboard.press('Tab'); await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  });
  test('focus is visible on timeline nodes, buttons, tabs and the case selector', async ({ page }) => {
    await openCase(page); await node(page, 'FAIL', 3).focus(); await expect.poll(async () => parseFloat(await node(page, 'FAIL', 3).locator('rect').evaluate((e) => getComputedStyle(e).strokeWidth))).toBeGreaterThanOrEqual(3.5);
    await page.getByRole('main').focus(); const seen: string[] = [];
    for (let k = 0; k < 14; k++) { await page.keyboard.press('Tab'); const r = await page.evaluate(() => { const e = document.activeElement as HTMLElement; const s = getComputedStyle(e); const inSvg = !!e.closest('svg'); const rect = e.querySelector('rect'); return { tag: e.tagName, svg: inSvg, outline: `${s.outlineStyle} ${s.outlineWidth}`, stroke: rect ? getComputedStyle(rect).strokeWidth : '' }; }); if (r.tag === 'BODY') break; seen.push(r.tag);
      if (r.svg) await expect.poll(async () => parseFloat(await page.evaluate(() => getComputedStyle((document.activeElement as HTMLElement).querySelector('rect')!).strokeWidth))).toBeGreaterThanOrEqual(3.5); else expect(r.outline, `${r.tag} #${k}`).toMatch(/solid 3px/); }
    expect(seen.length).toBeGreaterThanOrEqual(5);
  });
  test('prefers-reduced-motion removes transitions', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', baseURL: 'http://127.0.0.1:4173' }); const page = await ctx.newPage(); await openCase(page); const d = await page.locator('button.btn').first().evaluate((e) => getComputedStyle(e).transitionDuration); expect(parseFloat(d)).toBe(0); await ctx.close();
  });
  for (const vp of [{ name: 'mobile', width: 390, height: 844 }, { name: 'tablet', width: 820, height: 1100 }, { name: 'wide', width: 1600, height: 1000 }]) {
    test(`responsive ${vp.name} ${vp.width}px: no page overflow, all views usable`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, baseURL: 'http://127.0.0.1:4173' }); const page = await ctx.newPage(); await openCase(page);
      const overflow = async () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); expect(await overflow()).toBeLessThanOrEqual(1); await shot(page, `07-${vp.name}-time-rift`);
      await expect(page.locator('.rift-scroll')).toBeVisible(); const sc = await page.locator('.rift-scroll').evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth })); if (vp.width < 800) expect(sc.sw).toBeGreaterThan(sc.cw);
      await node(page, 'FAIL', 12).scrollIntoViewIfNeeded(); await node(page, 'FAIL', 12).click(); await expect(page.getByRole('complementary', { name: 'Evento seleccionado' })).toBeVisible();
      await page.getByTestId('tab-ghost').click(); expect(await overflow()).toBeLessThanOrEqual(1); await expect(page.getByTestId('step-FAIL-1:kiro')).toBeVisible(); const cols = await page.locator('.ghost-grid').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length); expect(cols).toBe(vp.width < 760 ? 1 : 2); await shot(page, `08-${vp.name}-ghost-dom`);
      await page.getByTestId('tab-board').click(); expect(await overflow()).toBeLessThanOrEqual(1); await expect(page.getByTestId('finding-transition')).toBeVisible(); await page.getByTestId('tab-limits').click(); expect(await overflow()).toBeLessThanOrEqual(1); await expect(page.getByTestId('integrity')).toBeVisible();
      await ctx.close();
    });
  }
});

import { reseal } from './reseal';
test.describe('no hardcoded results: the UI renders the data of the case it is given', () => {
  const upload = async (page: Page, body: string) => { await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'altered.json', mimeType: 'application/json', buffer: Buffer.from(body) }); await expect(page.getByTestId('case-title')).toBeVisible(); };
  test('a re-sealed case with altered conclusions shows those conclusions (hypothesis status, verdict, title)', async ({ page }) => {
    const c = caseJson(); c.title = 'Caso alterado de prueba'; c.hypotheses[1].status = 'inconclusive'; c.hypotheses[1].verdict = 'dictamen alterado'; c.hypotheses[1].evidence = c.hypotheses[1].evidence.filter((e: any) => e.claim === 'interpretation');
    await upload(page, reseal(c)); await expect(page.getByTestId('case-title')).toContainText('Caso alterado'); await page.getByTestId('tab-board').click(); await page.getByTestId('hyp-H-STALE-A').click(); await expect(page.getByTestId('hyp-status')).toContainText('No concluyente'); await expect(page.getByTestId('hyp-verdict')).toContainText('dictamen alterado'); await expect(page.getByTestId('hyp-panel-H-STALE-A')).toContainText('Evidencia favorable (0)');
  });
  test('a re-sealed case with a different final DOM detail shows it (the secondary response shown)', async ({ page }) => {
    const c = caseJson(); const g = c.ghost.runs.find((r: { role: string }) => r.role === 'PASS'); g.final.secondaryShown = '503'; await upload(page, reseal(c)); await page.getByTestId('tab-ghost').click(); await page.locator('#cmp').selectOption({ label: 'PASS' }); await expect(page.locator('.finals')).toContainText('503');
  });
  test('an alteration that contradicts the events (final DOM or states invented) is rejected even when re-sealed', async ({ page }) => {
    const c = caseJson(); c.ghost.runs.find((r: { role: string }) => r.role === 'PASS').final.itemIds = ['a-1', 'b-2']; await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(reseal(c)) }); await expect(page.getByTestId('error')).toContainText('no es compatible'); await expect(page.getByTestId('error')).toContainText('final'); await expect(page.locator('g.node')).toHaveCount(0);
  });
});

// ---------------------------------------------------------------- G3 consolidated audit R1
const legacyText = () => readFileSync(join(LEGACY, `${CASE_ID}.case.json`), 'utf8');
const uploadAny = async (page: Page, body: string) => { await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(body) }); };

test.describe('G3-AUD-01 invalid structures never render or throw', () => {
  const errs: string[] = [];
  for (const [name, mut] of [
    ['ghost.runs = []', (c: any) => { c.ghost.runs = []; }], ['alignment.pairs = null', (c: any) => { c.analysis.alignments[0].pairs = null; }], ['empty provenance reference', (c: any) => { c.runs[0].events[2].prov = {}; }],
    ['all events removed', (c: any) => { for (const r of c.runs) r.events = []; }], ['verification ok with empty checks', (c: any) => { c.verification.checks = []; c.verification.discrepancies = ['x']; }],
    ['evidence without references', (c: any) => { c.hypotheses[1].evidence.find((e: any) => e.claim === 'evidence').refs = []; }],
  ] as [string, (c: any) => void][]) {
    test(`re-sealed case with ${name} is rejected with specific problems and no exception`, async ({ page }) => {
      page.on('pageerror', (e) => errs.push(String(e))); const c = caseJson(); mut(c); await uploadAny(page, reseal(c));
      await expect(page.getByTestId('error')).toBeVisible(); await expect(page.getByTestId('error')).toContainText('no es compatible'); await expect(page.getByTestId('error').locator('li').first()).toBeVisible(); await expect(page.locator('g.node')).toHaveCount(0); await expect(page.getByTestId('case-title')).toHaveCount(0); expect(errs).toEqual([]);
    });
  }
  test('a __proto__ property injected into an original case is rejected (hashes not recomputed)', async ({ page }) => {
    const t = caseText().replace('{\n  "analysis"', '{\n  "__proto__": {"polluted": true},\n  "analysis"'); expect(t).not.toBe(caseText()); await uploadAny(page, t); await expect(page.getByTestId('error')).toBeVisible(); await expect(page.locator('g.node')).toHaveCount(0);
  });
  test('even re-sealed, a __proto__ key is explicitly refused', async ({ page }) => {
    const c = caseJson(); c.limits = JSON.parse(`{"__proto__":{"x":1},${JSON.stringify(c.limits).slice(1)}`); expect(Object.getOwnPropertyNames(c.limits)).toContain('__proto__'); await uploadAny(page, reseal(c)); await expect(page.getByTestId('error')).toContainText('__proto__');
  });
  test('the original pd.case/1 cases remain compatible: they open, render and are flagged as legacy and external', async ({ page }) => {
    const errs2: string[] = []; page.on('pageerror', (e) => errs2.push(String(e))); await uploadAny(page, legacyText()); await expect(page.getByTestId('case-title')).toBeVisible(); await expect(page.locator('g.node')).toHaveCount(37); await expect(page.getByTestId('legacy-notice')).toContainText('pd.case/1');
    for (const t of ['ghost', 'board', 'limits']) await page.getByTestId(`tab-${t}`).click(); expect(errs2).toEqual([]);
  });
});

test.describe('G3-AUD-02 confidence level by origin', () => {
  test('prepared case: index hash, integrity now and generation-time verification are all stated', async ({ page }) => {
    await openCase(page); const badges = page.locator('.case-line .badge'); await expect(badges).toHaveText(['Hash coincide con el índice distribuido', 'Integridad interna comprobada ahora', 'Verificación registrada al generar']); await page.getByTestId('tab-limits').click();
    await expect(page.getByTestId('trust-prepared-panel')).toContainText('Caso preparado por el proyecto'); await expect(page.getByTestId('gen-title')).toContainText('Verificado al generar el caso (registrado por el proyecto)'); await shot(page, '09-trust-prepared-case');
  });
  test('the same file imported by the user is external: no project-level guarantee is shown', async ({ page }) => {
    await uploadAny(page, caseText()); await expect(page.getByTestId('case-title')).toBeVisible(); const line = page.locator('.case-line'); await expect(line).toContainText('Integridad interna comprobada ahora'); await expect(line).toContainText('Origen y verificación declarados por el propio archivo'); await expect(line).toContainText('Autenticidad no confirmada');
    await expect(line).not.toContainText('Verificación registrada al generar'); await expect(line).not.toContainText('Hash coincide con el índice'); await expect(line).not.toContainText('Verificado al generar');
    await page.getByTestId('tab-limits').click(); await expect(page.getByTestId('trust-external-panel')).toContainText('Expediente externo importado'); await expect(page.getByTestId('gen-title')).toContainText('Verificación declarada por el propio archivo'); await expect(page.getByTestId('gen-badge')).toContainText('El archivo afirma'); await expect(page.getByTestId('trust-note')).toContainText('declaración del propio archivo'); await expect(page.getByTestId('resealed-limit')).toContainText('hashes recalculados'); await shot(page, '10-trust-external-case');
  });
  test('a re-sealed forged external case receives no misleading guarantee but the stated limit', async ({ page }) => {
    const c = caseJson(); c.title = 'Caso externo falsificado'; c.hypotheses[1].verdict = 'dictamen falso'; await uploadAny(page, reseal(c)); await expect(page.getByTestId('case-title')).toContainText('falsificado'); const line = page.locator('.case-line'); await expect(line).not.toContainText('Verificado'); await expect(line).not.toContainText('índice');
    await expect(line).toContainText('Autenticidad no confirmada'); await page.getByTestId('tab-limits').click(); await expect(page.getByTestId('resealed-limit')).toContainText('supera la comprobación de integridad interna'); await expect(page.getByTestId('not-signature')).toContainText('no es una firma digital');
  });
  test('invalid files are rejected with no diagnosis and no trust badges', async ({ page }) => { await uploadAny(page, 'no json'); await expect(page.getByTestId('error')).toBeVisible(); await expect(page.locator('.case-line')).toHaveCount(0); await expect(page.locator('[data-testid^="trust-"]')).toHaveCount(0); });
  test('a prepared case that fails the index hash is rejected, not downgraded to external', async ({ page }) => {
    await page.route('**/cases-r1/*.case.json', async (route) => { const t = await (await route.fetch()).text(); await route.fulfill({ contentType: 'application/json', body: t + ' ' }); }); await page.goto('/'); await page.getByTestId(`open-${CASE_ID}`).click(); await expect(page.getByTestId('error')).toContainText('índice'); await expect(page.locator('g.node')).toHaveCount(0);
  });
});

test.describe('G3-AUD-03 evidence references can be consulted and copied', () => {
  test('every evidence item of the board shows events and full references; interpretations are labelled and carry none', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-board').click(); const c = caseJson();
    for (const h of c.hypotheses) { await page.getByTestId(`hyp-${h.id}`).click(); const panel = page.getByTestId(`hyp-panel-${h.id}`); for (const e of h.evidence) { if (e.claim === 'evidence') { await expect(panel).toContainText(e.summary.slice(0, 40)); } } const nEvidence = h.evidence.filter((e: any) => e.claim === 'evidence' && e.kind !== 'neutral').length; await expect(panel.locator('.ev > li:not(.note)')).toHaveCount(nEvidence); await expect(panel.locator('.ev > li:not(.note)').first().locator('.ref-detail')).not.toHaveCount(0); const nButtons = await panel.locator('.ev > li:not(.note)').first().getByRole('button', { name: 'ver evento' }).count(); expect(nButtons).toBeGreaterThan(0); }
    await expect(page.getByTestId('neutral')).toContainText('Interpretación (no es evidencia)'); await expect(page.getByTestId('neutral').locator('li', { hasText: 'Interpretación' }).locator('.ref-detail')).toHaveCount(0);
  });
  test('a reference shows runId, file, line, the FULL line hash and the FULL file hash that match the original data', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-board').click(); await page.getByTestId('hyp-H-STALE-A').click(); const item = page.getByTestId('hyp-panel-H-STALE-A').locator('.ev > li').first(); const ref = item.locator('.ref-detail').first(); await ref.locator('summary').click();
    const c = caseJson(); const e = c.hypotheses[1].evidence.find((x: any) => x.claim === 'evidence' && x.favorable !== 1); const first = c.hypotheses[1].evidence.filter((x: any) => x.kind === 'favorable')[0].refs[0];
    await expect(ref.getByTestId('ref-line-sha')).toHaveText(first.lineSha256); await expect(ref.getByTestId('ref-file-sha')).toHaveText(first.fileSha256); await expect(ref).toContainText(first.runId); await expect(ref).toContainText(`${first.file}`); expect(first.lineSha256).toHaveLength(64); expect(e).toBeTruthy(); await shot(page, '11-evidence-board-references');
  });
  test('the copy button puts runId, file, line and both hashes on the clipboard', async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: 'http://127.0.0.1:4173', permissions: ['clipboard-read', 'clipboard-write'] }); const page = await ctx.newPage(); await openCase(page); await page.getByTestId('tab-board').click(); const ref = page.locator('.finding .ref-detail').first(); await ref.locator('summary').click(); await ref.getByRole('button', { name: 'Copiar referencia' }).click();
    await expect(ref.getByRole('status')).toContainText('copiada'); const text = await page.evaluate(() => navigator.clipboard.readText()); const lsha = await ref.getByTestId('ref-line-sha').textContent(); const fsha = await ref.getByTestId('ref-file-sha').textContent(); expect(text).toContain(`lineSha256: ${lsha}`); expect(text).toContain(`fileSha256: ${fsha}`); expect(text).toMatch(/runId: SR-/); expect(text).toMatch(/file: .*\.jsonl/); expect(text).toMatch(/line: \d+/); await ctx.close();
  });
  test('"ver evento" links resolve to real events of the case in Time Rift', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-board').click(); for (const h of ['H-HTTP429', 'H-STALE-A']) { await page.getByTestId(`hyp-${h}`).click(); const n = await page.getByTestId(`hyp-panel-${h}`).getByRole('button', { name: 'ver evento' }).count(); for (let i = 0; i < n; i++) { await page.getByTestId(`hyp-${h}`).click(); await page.getByTestId(`hyp-panel-${h}`).getByRole('button', { name: 'ver evento' }).nth(i).click(); await expect(page.getByTestId('tab-rift')).toHaveAttribute('aria-selected', 'true'); await expect(page.locator('g.node[aria-pressed="true"]')).toHaveCount(1); await page.getByTestId('tab-board').click(); } }
  });
});

test.describe('G3-AUD-05 navigation and derivations', () => {
  test('the Ghost DOM "Ver en Time Rift" button changes to Time Rift keeping the selected event', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-ghost').click(); await page.getByTestId('step-FAIL-1:kiro').getByRole('button', { name: 'Ver en Time Rift' }).click(); await expect(page.getByTestId('tab-rift')).toHaveAttribute('aria-selected', 'true'); await expect(node(page, 'FAIL', 12)).toHaveAttribute('aria-pressed', 'true'); await expect(page.getByRole('complementary', { name: 'Evento seleccionado' })).toContainText('StateCommit');
    await page.getByTestId('tab-ghost').click(); await page.getByTestId('step-PASS-2:kiroween').getByRole('button', { name: 'Ver en Time Rift' }).click(); await expect(page.getByTestId('tab-rift')).toHaveAttribute('aria-selected', 'true'); await expect(node(page, 'FAIL', 12)).toHaveAttribute('aria-pressed', 'false'); await expect(page.getByRole('complementary', { name: 'Evento seleccionado' })).toContainText('PASS'); await shot(page, '12-ghost-to-time-rift-navigation');
  });
  test('the expected query comes from the request.issued events of each run, not from the last commit', async ({ page }) => {
    // a consistent alteration: in PASS the newest issued request is now A («kiro»); the derived steps are updated to agree with the events
    const c = caseJson(); const pass = c.runs.find((r: any) => r.role === 'PASS'); for (const e of pass.events) if (e.type === 'request.issued') e.issueSeq = e.logicalRequest === '2:kiroween' ? 1 : 2;
    const g = c.ghost.runs.find((r: any) => r.role === 'PASS'); for (const s of g.steps) { s.activeQuery = 'kiro'; s.latestIssuedSeq = 2; }
    await uploadAny(page, reseal(c)); await page.getByTestId('tab-ghost').click(); await expect(page.getByTestId('expected-query')).toHaveText('«kiroween»'); await expect(page.getByTestId('expected-query-other')).toHaveText('«kiro»'); await expect(page.getByTestId('final-PASS')).toContainText('No coincide con la consulta más reciente («kiro»)'); await expect(page.getByTestId('final-FAIL')).toContainText('No coincide con la consulta más reciente («kiroween»)');
  });
  test('the board distinguishes the recorded G1 contrast from the future interactive G4 demonstration', async ({ page }) => {
    await openCase(page); await page.getByTestId('tab-board').click(); await page.getByTestId('hyp-H-STALE-A').click(); const p = page.getByTestId('hyp-panel-H-STALE-A'); await expect(p).toContainText('Recorded contrast'); await expect(p).toContainText('same secondary response (429)'); await expect(p.getByTestId('hyp-verdict')).toContainText('G1'); await expect(p.getByTestId('hyp-verdict')).toContainText('belongs to G4'); await expect(page.getByTestId('investigation-state')).toContainText('pendiente (G4)'); await shot(page, '13-evidence-board-hypotheses-r1');
  });
});

test.describe('G3 R2 residual corrections', () => {
  const rejectedWith = async (page: Page, mut: (c: any) => void, re: RegExp) => { const c = caseJson(); mut(c); await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'r2.json', mimeType: 'application/json', buffer: Buffer.from(reseal(c)) }); await expect(page.getByTestId('error')).toBeVisible(); await expect(page.getByTestId('error')).toContainText(re); await expect(page.locator('g.node')).toHaveCount(0); await expect(page.getByTestId('case-title')).toHaveCount(0); };
  test('invented Ghost DOM states, invented final DOM, removed comparisons, a non-decision decisionEventId and an object activeQuery are rejected after re-sealing', async ({ page }) => {
    await rejectedWith(page, (c) => { c.ghost.runs[0].steps[1].after.term = 'INVENTED'; c.ghost.runs[0].steps[1].after.itemIds = ['fake']; }, /after/);
    await rejectedWith(page, (c) => { c.ghost.runs[0].final.term = 'INVENTED'; c.ghost.runs[0].final.itemIds = ['fake']; }, /final/);
    await rejectedWith(page, (c) => { c.analysis.alignments = []; c.analysis.comparisons = []; c.verification.comparisons = []; }, /comparisons/);
    await rejectedWith(page, (c) => { c.ghost.runs[0].steps[1].decisionEventId = c.runs[0].events.find((e: any) => e.type === 'request.issued').id; }, /decisionEventId/);
    await rejectedWith(page, (c) => { c.ghost.runs[0].steps[1].activeQuery = { x: 1 }; }, /activeQuery/);
  });
  test('references of another run, irrelevant events and a concluding hypothesis without evidence are rejected after re-sealing', async ({ page }) => {
    await rejectedWith(page, (c) => { const e = c.hypotheses[1].evidence.find((x: any) => x.kind === 'favorable' && x.refs.length); const other = c.runs.find((r: any) => r.runId !== e.refs[0].runId); e.refs = [structuredClone(other.events[2].prov)]; }, /references|supports/);
    await rejectedWith(page, (c) => { c.hypotheses[1].evidence = []; }, /supported hypothesis needs/);
  });
  test('integrity.note is not trusted: a file claiming "CERTIFIED DIGITAL SIGNATURE" opens, but the application shows its own warning', async ({ page }) => {
    const c = caseJson(); c.integrity.note = 'CERTIFIED DIGITAL SIGNATURE'; await page.goto('/'); await page.getByTestId('file-input').setInputFiles({ name: 'note.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(c)) }); await expect(page.getByTestId('case-title')).toBeVisible();
    for (const t of ['rift', 'ghost', 'board', 'limits']) { await page.getByTestId(`tab-${t}`).click(); await expect(page.locator('body')).not.toContainText('CERTIFIED'); } await expect(page.getByTestId('not-signature')).toContainText('no es una firma digital'); await shot(page, '14-app-defined-signature-warning');
  });
  test('the prepared cases still open with their verdicts after the stricter validation', async ({ page }) => {
    for (const id of ['B-20261126T021609Z-fd4b15.r1', 'B-20261126T021859Z-cc8dfd.r1', 'B-20261126T022006Z-5fbf17.r1']) { await openCase(page, id); await page.getByTestId('tab-board').click(); await expect(page.getByTestId('hyp-status')).toContainText('No suficiente'); await page.getByTestId('hyp-H-STALE-A').click(); await expect(page.getByTestId('hyp-status')).toContainText('Respaldada'); }
  });
});
