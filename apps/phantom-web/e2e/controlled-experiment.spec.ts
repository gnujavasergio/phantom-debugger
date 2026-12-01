// G4 E2E (Chromium): the controlled experiment runs for real in the browser; results, comparison, evidence, rejection of bad records, integration.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson } from '../src/lib/canonical';
import { DEFAULT_SCENARIO } from '../src/experiment/contracts';
import { sealRecord } from '../src/experiment/integrity';
import { buildRecord, runArm, runExperiment } from '../src/experiment/runner';
import { validateExperiment } from '../src/experiment/validation';

const SHOTS = process.env['G3_SHOTS_DIR']; const EVID = process.env['G4_EVIDENCE_DIR']; if (SHOTS) mkdirSync(SHOTS, { recursive: true }); if (EVID) mkdirSync(EVID, { recursive: true });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true }); };
const lab = async (page: Page) => { await page.goto('/'); await page.getByTestId('lab-open').click(); await expect(page.getByRole('heading', { name: /Experimento controlado/ })).toBeVisible(); };
const runBoth = async (page: Page) => { await page.getByTestId('run-both').click(); await expect(page.getByTestId('exp-comparison')).toBeVisible(); };
const errors = (page: Page) => { const e: string[] = []; page.on('pageerror', (x) => e.push(String(x))); page.on('console', (m) => { if (m.type() === 'error') e.push(m.text()); }); return e; };
const upload = async (page: Page, body: string) => { await page.getByTestId('import-record').setInputFiles({ name: 'registro.json', mimeType: 'application/json', buffer: Buffer.from(body) }); };

test.describe('G4-AC09 / AC10 the laboratory is part of the existing application', () => {
  test('reachable from the start page without opening a case; the way back works', async ({ page }) => {
    await page.goto('/'); await expect(page.getByTestId('welcome')).toBeVisible(); await page.getByTestId('lab-open').click(); await expect(page.getByRole('heading', { name: /Experimento controlado: Guard OFF \/ ON/ })).toBeVisible(); await expect(page.getByTestId('tab-experiment')).toHaveAttribute('aria-selected', 'true'); await expect(page.getByTestId('tab-rift')).toHaveCount(0);
    await expect(page.getByTestId('exp-banner')).toContainText('simulado en el navegador'); await expect(page.getByTestId('exp-banner')).toContainText('no es tráfico HTTP'); await expect(page.getByTestId('exp-banner')).toContainText('429'); await expect(page.getByTestId('pending-OFF')).toBeVisible();
    await page.getByTestId('back-home').click(); await expect(page.getByTestId('welcome')).toBeVisible();
  });
  test('the existing investigation views and the lab coexist: the experiment tab is part of the case tabs', async ({ page }) => {
    await page.goto('/'); await page.getByTestId('open-B-20261126T021609Z-fd4b15.r1').click(); await expect(page.getByTestId('case-title')).toBeVisible(); await expect(page.getByRole('tab')).toHaveCount(6); // G5: the Case Export tab (P0-J) is the sixth view; was 5 in G4 await page.getByTestId('tab-experiment').click(); await expect(page.getByTestId('exp-banner')).toBeVisible(); await page.getByTestId('tab-rift').click(); await expect(page.locator('g.node').first()).toBeVisible();
  });
});

test.describe('G4-AC01..AC05 the experiment runs: OFF overwrites, ON protects', () => {
  test('Guard OFF → incorrect state; Guard ON → correct state; then comparison', async ({ page }) => {
    const errs = errors(page); await lab(page); await page.getByTestId('guard-OFF').check(); await page.getByTestId('run-arm').click();
    const off = page.getByTestId('arm-OFF'); await expect(off.getByTestId('visible-term')).toHaveText('kiro'); await expect(off.getByTestId('inv1-OFF')).toContainText('INV-1 violado'); await expect(off.getByTestId('inv1-OFF')).toContainText('A (issueSeq 1 < 2)'); await expect(off.getByTestId('decisions-OFF')).toContainText('A «kiro»: aceptada (guard-off)'); await expect(off.getByTestId('decisions-OFF')).toContainText('estado antes «kiroween» v1 → después «kiro» [kiro-ide, kiro-cli, kiro-docs] v2'); await expect(page.getByTestId('pending-ON')).toBeVisible(); await expect(page.getByTestId('exp-incomplete')).toBeVisible(); await expect(page.getByTestId('exp-comparison')).toHaveCount(0); await shot(page, '20-lab-guard-off-only');
    await page.getByTestId('guard-ON').check(); await page.getByTestId('run-arm').click();
    const on = page.getByTestId('arm-ON'); await expect(on.getByTestId('visible-term')).toHaveText('kiroween'); await expect(on.getByTestId('inv1-ON')).toContainText('INV-1 se conserva'); await expect(on.getByTestId('decisions-ON')).toContainText('A «kiro»: rechazada (obsolete)'); await expect(on.getByTestId('decisions-ON')).toContainText('estado antes «kiroween» v1 → después «kiroween» [kiroween-2026, kiroween-rules, kiroween-gallery] v1'); await expect(on.getByTestId('decisions-ON')).toContainText('B «kiroween»: aceptada (current)');
    await expect(page.getByTestId('exp-comparison')).toBeVisible(); await expect(page.getByTestId('first-divergent')).toContainText('solicitud A («kiro»): accepted (guard-off) con OFF frente a rejected (obsolete) con ON'); await expect(page.getByTestId('guard-explains')).toContainText('el guard explica el cambio de resultado'); await expect(page.getByTestId('outcome-row')).toContainText('«kiro»'); await expect(page.getByTestId('outcome-row')).toContainText('«kiroween»');
    const rows = page.getByTestId('stimulus-row'); const n = await rows.count(); expect(n).toBe(6); for (let i = 0; i < n - 1; i++) await expect(rows.nth(i)).toContainText('sí'); await expect(rows.nth(n - 1)).toContainText('no (variable)'); await expect(page.getByTestId('exp-status')).toContainText('Experimento completo'); await shot(page, '21-lab-comparison');
    expect(errs).toEqual([]);
  });
  test('"Ejecutar ambos brazos" gives the same results and Reiniciar clears everything', async ({ page }) => {
    await lab(page); await runBoth(page); await expect(page.getByTestId('arm-OFF').getByTestId('visible-term')).toHaveText('kiro'); await expect(page.getByTestId('arm-ON').getByTestId('visible-term')).toHaveText('kiroween'); await page.getByTestId('reset-lab').click(); await expect(page.getByTestId('pending-OFF')).toBeVisible(); await expect(page.getByTestId('pending-ON')).toBeVisible(); await expect(page.getByTestId('exp-comparison')).toHaveCount(0); await expect(page.getByTestId('exp-events')).toHaveCount(0);
  });
  test('repeating an arm reproduces the same events (types, order, decisions) and a new experiment id', async ({ page }) => {
    await lab(page); await page.getByTestId('guard-OFF').check(); await page.getByTestId('run-arm').click(); await expect(page.getByTestId('exp-events')).toBeVisible(); const read = async () => (await page.getByTestId('exp-events').locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').replace(/estado visible.*$/, ''));
    const first = await read(); const id1 = await page.getByTestId('exp-doc-sha').textContent(); await page.getByTestId('reset-lab').click(); await page.getByTestId('guard-OFF').check(); await page.getByTestId('run-arm').click(); await expect(page.getByTestId('exp-events')).toBeVisible(); expect(await read()).toEqual(first); expect(await page.getByTestId('exp-doc-sha').textContent()).not.toBe(id1);
    expect(first.map((r) => r.split(' ')[3])).toEqual(['arm.started', 'app.ready', 'request.issued', 'request.issued', 'secondary.issued', 'response.released', 'secondary.processed', 'response.released', 'response.processed', 'decision', 'state.commit', 'dom.updated', 'response.released', 'response.processed', 'decision', 'state.commit', 'dom.updated', 'arm.completed']);
  });
});

test.describe('events, Time Rift language and navigation', () => {
  test('the timeline marks the violating commit (⚠) only in the OFF arm and the first divergent decision (◆) in both', async ({ page }) => {
    await lab(page); await runBoth(page); const tl = page.getByTestId('exp-timeline'); await expect(tl.locator('g.node')).toHaveCount(18 + 17); await expect(tl.locator('g.node.mark')).toHaveCount(3); await expect(tl.locator('text.mk-t')).toHaveCount(1); await expect(tl.locator('text.mk-d')).toHaveCount(2);
    await expect(page.getByTestId('xev-OFF-16')).toHaveAttribute('aria-label', /StateCommit/); await expect(page.getByTestId('xev-OFF-16')).toHaveAttribute('aria-label', /primera transición incorrecta/); await expect(page.locator('[aria-label*="primera transición incorrecta"]')).toHaveCount(1); await expect(page.locator('[aria-label*="Guard OFF"][aria-label*="primera transición incorrecta"]')).toHaveCount(1);
    await shot(page, '22-lab-timeline');
  });
  test('selecting from the timeline or the table shows the same event with its recorded data; the keyboard moves along arms', async ({ page }) => {
    await lab(page); await runBoth(page); await page.getByTestId('xev-OFF-16').click(); const d = page.getByTestId('exp-event-detail'); await expect(d).toContainText('Guard OFF'); await expect(d).toContainText('seq 16'); await expect(page.getByTestId('exp-event-json')).toContainText('"mutated": true'); await expect(page.getByTestId('exp-event-json')).toContainText('"issueSeq": 1');
    await page.getByTestId('evrow-ON-16').click(); await expect(d).toContainText('Guard ON'); await expect(page.getByTestId('exp-event-json')).toContainText('"mutated": false'); await expect(page.getByTestId('exp-event-json')).toContainText('"kind": "rejected"');
    await page.getByTestId('xev-OFF-16').focus(); await page.keyboard.press('ArrowLeft'); await expect(page.getByTestId('xev-OFF-15')).toBeFocused(); await page.keyboard.press('ArrowDown'); await expect(page.getByTestId('xev-ON-15')).toBeFocused(); await expect(page.getByTestId('exp-event-detail')).toContainText('Guard ON');
  });
});

test.describe('G4-AC07 evidence: versioned, with checkable integrity; export and re-import', () => {
  test('the exported record validates, matches the hash shown, and is stored as G4 evidence', async ({ page }) => {
    await lab(page); await runBoth(page); await expect(page.getByTestId('exp-validation')).toContainText('correctas'); await expect(page.getByTestId('exp-trust')).toContainText('Evidencia local nueva'); await expect(page.getByTestId('exp-provenance')).toContainText('simulado'); await expect(page.getByTestId('exp-provenance')).toContainText('No procesado por el verificador de G2'); await expect(page.getByTestId('exp-not-signature')).toContainText('no es una firma digital');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-record').click()]); const path = await dl.path(); const text = readFileSync(path!, 'utf8'); const rec = JSON.parse(text);
    expect(rec.schema).toBe('pd.experiment/1'); expect(dl.suggestedFilename()).toBe(`${rec.experimentId}.experiment.json`); expect(rec.integrity.canonicalSha256).toBe((await page.getByTestId('exp-doc-sha').textContent())!.trim()); const v = await validateExperiment(rec); expect(v).toMatchObject({ ok: true, complete: true }); expect(canonicalJson(rec)).toBe(text);
    expect(rec.browser.userAgent).toMatch(/Chrome|Headless/); expect(rec.provenance).toMatchObject({ verifiedByG2: false, signature: 'none', g1PlaywrightCapture: false }); expect(rec.arms.map((a: any) => a.guard)).toEqual(['OFF', 'ON']); expect(rec.comparison.guardExplainsOutcome).toBe(true);
    if (EVID) { writeFileSync(join(EVID, `${rec.experimentId}.experiment.json`), text, { flag: 'wx' }); }
    await expect(page.getByTestId('export-status')).toContainText('no sustituye al Case Export completo (P0-J)');
  });
  test('a record exported earlier can be loaded again and is labelled as imported (external) evidence', async ({ page }) => {
    const rec = await runExperiment(); await lab(page); await upload(page, canonicalJson(rec)); await expect(page.getByTestId('exp-comparison')).toBeVisible(); await expect(page.getByTestId('exp-trust')).toContainText('registro importado (externo)'); await expect(page.getByTestId('exp-status')).toContainText('importado y validado'); await expect(page.getByTestId('arm-OFF').getByTestId('visible-term')).toHaveText('kiro'); await expect(page.getByTestId('arm-ON').getByTestId('visible-term')).toHaveText('kiroween');
  });
});

test.describe('G4-AC08 manipulations and inconsistencies are rejected or identified', () => {
  test('hash mismatch, recalculated hash over inconsistent content, wrong provenance, bad JSON and invalid structures show a real error and no data', async ({ page }) => {
    const base: any = await runExperiment(); await lab(page);
    const edited = structuredClone(base); edited.arms[1].events.find((e: any) => e.type === 'decision' && e.corr.label === 'A').data.decision = 'accepted'; await upload(page, JSON.stringify(edited)); await expect(page.getByTestId('exp-error')).toContainText(/inconsistente|no es compatible/); await expect(page.getByTestId('exp-comparison')).toHaveCount(0); await expect(page.getByTestId('pending-OFF')).toBeVisible();
    const { integrity: _i, ...body } = structuredClone(base); void _i; body.arms[1].events.find((e: any) => e.type === 'decision' && e.corr.label === 'A').data.decision = 'accepted'; body.arms[1].events.find((e: any) => e.type === 'decision' && e.corr.label === 'A').data.reason = 'current'; const resealed = await sealRecord(body); await upload(page, JSON.stringify(resealed)); await expect(page.getByTestId('exp-error')).toContainText('inconsistente'); await expect(page.getByTestId('exp-error')).toContainText('Guard policy'); await expect(page.getByTestId('arm-ON').getByTestId('visible-term')).toHaveCount(0); await shot(page, '23-lab-resealed-inconsistent-rejected');
    const { integrity: _j, ...b2 } = structuredClone(base); void _j; b2.provenance.verifiedByG2 = true; b2.provenance.signature = 'valid'; await upload(page, JSON.stringify(await sealRecord(b2))); await expect(page.getByTestId('exp-error')).toContainText('provenance');
    await upload(page, 'no es json'); await expect(page.getByTestId('exp-error')).toContainText('JSON válido'); await upload(page, JSON.stringify(base).slice(0, 700)); await expect(page.getByTestId('exp-error')).toContainText('JSON válido'); await upload(page, '{"schema":"pd.experiment/1"}'); await expect(page.getByTestId('exp-error')).toContainText('no es compatible'); await upload(page, '[]'); await expect(page.getByTestId('exp-error')).toBeVisible();
  });
  test('an incomplete record is opened but identified: no comparison, no conclusion, no export', async ({ page }) => {
    const OFF = await runArm({ guard: 'OFF', runId: 'EXP-20261127T100000Z-aaaaaaaa-OFF', stopAfterReleases: 2 }); const ON = await runArm({ guard: 'ON', runId: 'EXP-20261127T100000Z-aaaaaaaa-ON' }); const rec = await buildRecord('EXP-20261127T100000Z-aaaaaaaa', { OFF, ON });
    await lab(page); await upload(page, JSON.stringify(rec)); await expect(page.getByTestId('exp-complete')).toContainText('incompleto'); await expect(page.getByTestId('exp-incomplete')).toBeVisible(); await expect(page.getByTestId('exp-comparison')).toHaveCount(0); await expect(page.getByTestId('export-record')).toBeDisabled(); await expect(page.getByTestId('stmt-inference')).toContainText('No hay comparación');
  });
  test('the UI shows what the events say: a consistent record with other response contents shows those contents (nothing is hardcoded)', async ({ page }) => {
    const sc = structuredClone(DEFAULT_SCENARIO); sc.responses['kiro'] = { itemIds: ['otro-1', 'otro-2'] }; const rec = await runExperiment({ scenario: sc }); await lab(page); await upload(page, canonicalJson(rec));
    await expect(page.getByTestId('arm-OFF').getByTestId('visible-OFF')).toContainText('otro-1, otro-2'); await expect(page.getByTestId('arm-ON').getByTestId('visible-ON')).toContainText('kiroween-2026');
    const mutant = await runExperiment({ decideOn: () => ({ decision: 'accepted', reason: 'current' }) }); await upload(page, canonicalJson(mutant)); await expect(page.getByTestId('exp-error')).toBeVisible(); // an application that fails to protect produces a record that does not validate
  });
});

test.describe('G4-AC09 the new evidence appears in the existing views with its own trust label', () => {
  test('Evidence Board and Limits show the session result as local evidence; the pending state before running', async ({ page }) => {
    await page.goto('/'); await page.getByTestId('open-B-20261126T021609Z-fd4b15.r1').click(); await page.getByTestId('tab-board').click(); await expect(page.getByTestId('exp-state-pending')).toContainText('pendiente (G4)'); await page.getByTestId('hyp-H-STALE-A').click(); await expect(page.getByTestId('exp-summary-none')).toBeVisible();
    await page.getByTestId('goto-lab').click(); await runBoth(page); await page.getByTestId('tab-board').click(); await expect(page.getByTestId('exp-state-done')).toContainText('evidencia local nueva'); await page.getByTestId('hyp-H-STALE-A').click(); const sum = page.getByTestId('exp-summary'); await expect(sum).toContainText('Evidencia local de esta sesión'); await expect(sum).toContainText('no tiene el nivel de confianza de los casos preparados'); await expect(sum.getByTestId('exp-summary-result').first()).toContainText('Guard OFF: INV-1 violado'); await expect(sum).toContainText('transporte simulado'.replace('transporte', 'Transporte')); await shot(page, '24-evidence-board-with-experiment');
    await page.getByTestId('hyp-H-HTTP429').click(); await expect(page.getByTestId('h429-g4-note')).toContainText('no repite la comprobación de HTTP 429 de G1'); await expect(page.getByTestId('h429-g4-note')).toContainText('simulada'); await expect(page.getByTestId('hyp-status')).toContainText('No suficiente');
    await page.getByTestId('tab-limits').click(); await expect(page.getByTestId('exp-summary')).toContainText('Guard ON: INV-1 se conserva'); await expect(page.getByTestId('trust-prepared-panel')).toBeVisible(); // the case keeps ITS trust level, the experiment its own
    await page.getByTestId('tab-rift').click(); await page.getByTestId('tab-experiment').click(); await expect(page.getByTestId('arm-OFF').getByTestId('visible-term')).toHaveText('kiro'); // the session survives navigation
  });
  test('an experiment with problems never feeds the Evidence Board conclusion', async ({ page }) => {
    const rec: any = await runExperiment({ decideOn: () => ({ decision: 'accepted', reason: 'current' }) }); await page.goto('/'); await page.getByTestId('open-B-20261126T021609Z-fd4b15.r1').click(); await page.getByTestId('tab-experiment').click(); await upload(page, JSON.stringify(rec)); await expect(page.getByTestId('exp-error')).toBeVisible(); await page.getByTestId('tab-board').click(); await page.getByTestId('hyp-H-STALE-A').click(); await expect(page.getByTestId('exp-summary-none')).toBeVisible(); await expect(page.getByTestId('exp-state-pending')).toBeVisible();
  });
});

test.describe('G4-AC10 accessibility and layout', () => {
  test('radio group, labelled controls, live status, focus visible and keyboard-only operation', async ({ page }) => {
    await lab(page); await expect(page.getByRole('group', { name: 'Guard' })).toBeVisible(); await expect(page.getByRole('radio', { name: /Guard OFF/ })).toBeChecked(); await page.getByRole('radio', { name: /Guard OFF/ }).focus(); await page.keyboard.press('ArrowDown'); await expect(page.getByRole('radio', { name: /Guard ON/ })).toBeChecked();
    await page.keyboard.press('Tab'); await expect(page.getByTestId('run-arm')).toBeFocused(); const o = await page.getByTestId('run-arm').evaluate((e) => { const s = getComputedStyle(e); return `${s.outlineStyle} ${s.outlineWidth}`; }); expect(o).toMatch(/solid 3px/); await page.keyboard.press('Enter'); await expect(page.getByTestId('arm-ON').getByTestId('visible-term')).toHaveText('kiroween'); await expect(page.getByTestId('exp-status')).toHaveAttribute('aria-live', 'polite'); await expect(page.getByTestId('exp-status')).toContainText('Brazo ON ejecutado');
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('main button, main input, main select, main [role=button]')].filter((e) => !(e.getAttribute('aria-label') || (e.textContent ?? '').trim() || (e as HTMLInputElement).labels?.length)).map((e) => e.outerHTML.slice(0, 80))); expect(unnamed).toEqual([]); await expect(page.locator('table caption.sr-only').first()).toBeAttached();
  });
  test('no external requests, no CSP violations, no innerHTML in the DOM output of events (text only)', async ({ page }) => {
    const urls: string[] = []; page.on('request', (r) => urls.push(r.url())); const errs = errors(page); await lab(page); await runBoth(page); expect(urls.filter((u) => !u.startsWith('http://127.0.0.1:4173/') && !u.startsWith('blob:') && !u.startsWith('data:'))).toEqual([]); expect(errs).toEqual([]); await page.getByTestId('xev-ON-15').click(); expect(await page.locator('pre.json').first().innerText()).not.toMatch(/<script/);
  });
  for (const vp of [{ n: 'mobile', w: 390, h: 844 }, { n: 'tablet', w: 820, h: 1100 }, { n: 'wide', w: 1600, h: 1000 }]) test(`responsive ${vp.n} ${vp.w}px: no page overflow with both arms and all panels`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, baseURL: 'http://127.0.0.1:4173' }); const page = await ctx.newPage(); await lab(page); await runBoth(page); await page.getByTestId('xev-OFF-16').scrollIntoViewIfNeeded(); await page.getByTestId('xev-OFF-16').click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1); await expect(page.getByTestId('exp-evidence')).toBeVisible(); await shot(page, `25-lab-${vp.n}`); await ctx.close();
  });
  test('prefers-reduced-motion is honoured in the lab', async ({ browser }) => { const ctx = await browser.newContext({ reducedMotion: 'reduce', baseURL: 'http://127.0.0.1:4173' }); const page = await ctx.newPage(); await lab(page); const d = await page.getByTestId('run-arm').evaluate((e) => getComputedStyle(e).transitionDuration); expect(parseFloat(d)).toBe(0); await ctx.close(); });
});
