// G4 R1 E2E (Chromium): provenance of imported evidence (G4-AUD-02) and scenario-derived secondary status (G4-AUD-03).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson } from '../src/lib/canonical';
import { DEFAULT_SCENARIO } from '../src/experiment/contracts';
import { runExperiment } from '../src/experiment/runner';

const SHOTS = process.env['G3_SHOTS_DIR']; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const shot = async (page: Page, name: string) => { if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true }); };
const lab = async (page: Page) => { await page.goto('/'); await page.getByTestId('lab-open').click(); await expect(page.getByRole('heading', { name: /Experimento controlado/ })).toBeVisible(); };
const upload = async (page: Page, body: string) => { await page.getByTestId('import-record').setInputFiles({ name: 'registro.json', mimeType: 'application/json', buffer: Buffer.from(body) }); };
const idOf = async (page: Page) => (await page.getByTestId('exp-doc-sha').textContent())!.trim();

test.describe('G4-AUD-02 provenance: an import is never a session confirmation', () => {
  test('import → single-arm run starts a NEW local experiment → both arms; board, summary and limits tell external from local', async ({ page }) => {
    const ext: any = await runExperiment({ experimentId: 'EXP-20261127T000000Z-ext00001' }); await lab(page);
    await upload(page, canonicalJson(ext)); await expect(page.getByTestId('exp-comparison')).toBeVisible();
    await expect(page.getByTestId('exp-origin')).toContainText('registro importado'); await expect(page.getByTestId('exp-origin')).toContainText('no se ejecutó en esta sesión'); await expect(page.getByTestId('exp-trust')).toContainText('registro importado (externo)');
    const importedSha = await idOf(page); expect(importedSha).toBe(ext.integrity.canonicalSha256); await shot(page, '30-r1-imported-origin');
    // Board and Limits: external, never "done in this session" (the store survives in-app navigation)
    await page.getByTestId('back-home').click(); await page.getByTestId('open-B-20261126T021609Z-fd4b15.r1').click();
    await page.getByTestId('tab-board').click(); await expect(page.getByTestId('exp-state-imported')).toContainText('registro importado (evidencia externa)'); await expect(page.getByTestId('exp-state-done')).toHaveCount(0); await expect(page.getByTestId('exp-state-pending')).toHaveCount(0);
    await page.getByTestId('hyp-H-STALE-A').click(); await expect(page.getByTestId('exp-summary-origin')).toContainText('Registro importado'); await expect(page.getByTestId('exp-summary-origin')).toContainText('no se ejecutó en esta sesión'); await expect(page.getByTestId('exp-summary-imported-result').first()).toBeVisible(); await expect(page.getByTestId('exp-summary-result')).toHaveCount(0); await shot(page, '31-r1-board-imported');
    await page.getByTestId('tab-limits').click(); await expect(page.getByTestId('exp-summary-origin')).toContainText('Registro importado'); await expect(page.getByTestId('exp-summary-result')).toHaveCount(0);
    // run Guard OFF only: a new local experiment, nothing reused from the import
    await page.getByTestId('tab-experiment').click(); await page.getByTestId('guard-OFF').check(); await page.getByTestId('run-arm').click();
    await expect(page.getByTestId('exp-origin')).toContainText('ejecutado en esta sesión'); await expect(page.getByTestId('pending-ON')).toBeVisible(); await expect(page.getByTestId('exp-comparison')).toHaveCount(0); await expect(page.getByTestId('exp-incomplete')).toBeVisible();
    await expect(page.getByTestId('exp-doc-sha')).not.toHaveText(importedSha); await expect(page.locator('body')).not.toContainText('EXP-20261127T000000Z-ext00001');
    await expect(page.getByTestId('export-record')).toBeDisabled();
    await page.getByTestId('tab-board').click(); await expect(page.getByTestId('exp-state-pending')).toBeVisible(); await expect(page.getByTestId('exp-state-done')).toHaveCount(0); await expect(page.getByTestId('exp-state-imported')).toHaveCount(0);
    // both arms: complete session result, now "done in this session"
    await page.getByTestId('tab-experiment').click(); await page.getByTestId('guard-ON').check(); await page.getByTestId('run-arm').click(); await expect(page.getByTestId('exp-comparison')).toBeVisible();
    await expect(page.getByTestId('exp-origin')).toContainText('ejecutado en esta sesión'); await expect(page.getByTestId('exp-trust')).not.toContainText('registro importado'); await expect(page.getByTestId('export-record')).toBeEnabled();
    const localSha = await idOf(page); expect(localSha).not.toBe(importedSha);
    await page.getByTestId('tab-board').click(); await expect(page.getByTestId('exp-state-done')).toContainText('evidencia local nueva'); await expect(page.getByTestId('exp-state-imported')).toHaveCount(0);
    await page.getByTestId('hyp-H-STALE-A').click(); await expect(page.getByTestId('exp-summary-result').first()).toContainText('Guard OFF: INV-1 violado'); await expect(page.getByTestId('exp-summary-imported-result')).toHaveCount(0); await shot(page, '32-r1-board-session');
  });

  test('a failed import keeps the loaded session results and says so; it never shows the failed file as results', async ({ page }) => {
    await lab(page); await page.getByTestId('run-both').click(); await expect(page.getByTestId('exp-comparison')).toBeVisible(); const sha = await idOf(page);
    const bad: any = await runExperiment({ experimentId: 'EXP-20261127T000000Z-bad00001' }); bad.arms[1].events.find((e: any) => e.type === 'decision' && e.corr.label === 'A').data.decision = 'accepted';
    await upload(page, JSON.stringify(bad));
    await expect(page.getByTestId('exp-error')).toContainText('El registro importado no se cargó (la vista queda sin cambios)');
    await expect(page.getByTestId('exp-origin')).toContainText('ejecutado en esta sesión'); await expect(await idOf(page)).toBe(sha); await expect(page.locator('body')).not.toContainText('EXP-20261127T000000Z-bad00001'); await shot(page, '33-r1-failed-import-keeps-view');
  });
});

test.describe('G4-AUD-03 the secondary status follows the scenario', () => {
  test('default scenario: 429 in banner, statements and limitations; the G1 conclusion is not restated', async ({ page }) => {
    await lab(page); await expect(page.getByTestId('exp-banner')).toContainText('(429)'); await page.getByTestId('run-both').click(); await expect(page.getByTestId('exp-comparison')).toBeVisible();
    await expect(page.getByTestId('stmt-limitation')).toContainText('429'); await expect(page.getByTestId('stmt-limitation')).not.toContainText('(200)');
  });
  test('an imported coherent scenario with secondary 200 shows 200 and never 429', async ({ page }) => {
    const sc = structuredClone(DEFAULT_SCENARIO); sc.secondary = { ...sc.secondary, status: 200 };
    const rec: any = await runExperiment({ experimentId: 'EXP-20261127T000000Z-s200', scenario: sc }); await lab(page); await upload(page, canonicalJson(rec)); await expect(page.getByTestId('exp-comparison')).toBeVisible();
    await expect(page.getByTestId('exp-banner')).toContainText('(200)'); await expect(page.getByTestId('exp-banner')).not.toContainText('429');
    const lim = page.getByTestId('stmt-limitation'); await expect(lim).toContainText('The secondary response (200) is simulated'); await expect(lim).toContainText('HTTP 200 is harmless'); await expect(lim).not.toContainText('secondary response (429)'); await expect(lim).not.toContainText('HTTP 429 is harmless'); await expect(lim).toContainText('G1 observation about HTTP 429 is unchanged'); await expect(page.getByTestId('stmt-result')).not.toContainText('429'); await shot(page, '34-r1-secondary-200');
  });
});
