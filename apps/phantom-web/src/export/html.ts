// Simple, safe HTML rendering of a `pd.case-export/1` object. Pure function of the object. No script, no event handlers, no remote resources, no forms:
// every value is escaped and only in-page anchors are produced, so hostile text in an imported case stays inert text.
import type { CaseExport } from './contracts';

export const esc = (v: unknown): string => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const code = (v: unknown): string => `<code>${esc(v)}</code>`;
const li = (items: readonly unknown[]): string => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`;
const row = (cells: readonly string[], head = false): string => `<tr>${cells.map((c) => (head ? `<th scope="col">${c}</th>` : `<td>${c}</td>`)).join('')}</tr>`;
const table = (head: readonly string[], rows: readonly (readonly string[])[], caption: string): string => `<div class="scroll"><table><caption>${esc(caption)}</caption><thead>${row(head.map(esc), true)}</thead><tbody>${rows.map((r) => row(r)).join('')}</tbody></table></div>`;
const STYLE = 'body{font:16px/1.5 system-ui,sans-serif;margin:0;color:#1b1b1f;background:#fff}main,header,nav,footer{max-width:60rem;margin:0 auto;padding:0.75rem 1rem}h1{margin:0.2rem 0}h2{border-bottom:1px solid #999;padding-top:1rem}code{background:#eee;padding:0 0.25rem;word-break:break-all}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%}th,td{border:1px solid #888;padding:0.25rem 0.5rem;text-align:left;vertical-align:top}caption{text-align:left;font-weight:600}.warn{border-left:4px solid #b35900;padding:0.25rem 0.75rem;background:#fff4e5}nav ul{display:flex;flex-wrap:wrap;gap:0.75rem;list-style:none;padding:0}a{color:#0b3d91}';
const CSP = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
const SECTIONS: [string, string][] = [['origin', 'Origin and trust'], ['runs', 'Runs'], ['first', 'First divergence'], ['inv1', 'INV-1'], ['ghost', 'Ghost DOM'], ['hyp', 'Hypotheses and evidence'], ['limits', 'Limitations and uncertainties'], ['annex', 'G4 experiment annex'], ['integrity', 'Integrity']];

export function renderExportHtml(e: CaseExport): string {
  const s = e.summary; const o = e.origin;
  const refs = (rs: readonly { file: string; line: number; lineSha256: string; runId: string }[]) => (rs.length ? li(rs.map((r) => `${r.runId} · ${r.file}:${r.line} · line sha256 ${r.lineSha256}`)) : '<p>No references.</p>');
  const hyp = s.hypotheses.map((h) => {
    const full = e.case.hypotheses.find((x) => x.id === h.id);
    const group = (title: string, items: typeof h.favorable, kind: string) => `<h4>${esc(title)} (${items.length})</h4>` + (items.length ? `<ul>${items.map((i) => { const ev = full?.evidence.find((x) => x.id === i.id); return `<li><strong>${esc(i.claim === 'interpretation' ? 'Interpretation (no event reference)' : 'Evidence')}</strong>: ${esc(i.summary)}${i.eventIds.length ? `<br>Events: ${i.eventIds.map(code).join(' ')}` : ''}${ev && ev.refs.length ? refs(ev.refs) : ''}</li>`; }).join('')}</ul>` : `<p>None recorded (${esc(kind)}).</p>`);
    return `<section id="hyp-${esc(h.id)}"><h3>${esc(h.id)}: ${esc(h.title)}</h3><p><strong>Status:</strong> ${esc(h.status)}</p><p>${esc(h.verdict)}</p><p><em>Scope:</em> ${esc(h.scope)}</p>${group('In favor', h.favorable, 'favorable')}${group('Against', h.contradictory, 'contradictory')}${group('Nuances', h.neutral, 'neutral')}</section>`;
  }).join('');
  const ghost = e.case.ghost.runs.map((g) => table(['Event', 'Request', 'Decision', 'Reason', 'Before (term v)', 'After (term v)', 'Correct', 'Overwrite'], g.steps.map((st) => [code(st.eventId), esc(`${st.label ?? '-'} ${st.committedQuery ?? ''}`), esc(st.decision ?? '-'), esc(st.reason ?? '-'), esc(`${st.before.term ?? '-'} v${st.before.version}`), esc(`${st.after.term ?? '-'} v${st.after.version}`), esc(st.correct ? 'yes' : 'NO'), esc(st.overwrite ? 'YES' : 'no')]), `${g.role} ${g.runId}: final term "${g.final.term}" [${g.final.itemIds.join(', ')}]`)).join('');
  const a = e.experimentAnnex;
  const annex = a
    ? `<p class="warn"><strong>Separate provenance.</strong> ${esc(a.provenance.statement)}</p><dl><dt>Annex origin</dt><dd>${esc(a.origin === 'local-session' ? 'Executed in this browser session (local evidence)' : 'Imported external record (not executed in this session)')}</dd><dt>Experiment id</dt><dd>${code(a.record.experimentId)}</dd><dt>Record SHA-256</dt><dd>${code(a.recordSha256)}</dd><dt>Status</dt><dd>${esc(a.record.status)}</dd></dl><h3>Experimental result</h3>${li(a.record.statements.experimentalResult)}<h3>Limitations of the experiment</h3>${li(a.record.limitations)}`
    : '<p>No experiment annex is included in this export.</p>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="${CSP}"><meta name="referrer" content="no-referrer"><title>${esc(o.title)} · Case export ${esc(e.exportId)}</title><style>${STYLE}</style></head><body>
<header><h1>${esc(o.title)}</h1><p>Phantom Debugger case export <code>${esc(e.schema)}</code> · export id ${code(e.exportId)}</p><p>Exported at ${esc(e.exportedAt)} (browser clock, unverified)</p><p class="warn">${esc(e.integrity.note)}</p></header>
<nav aria-label="Sections"><ul>${SECTIONS.map(([id, t]) => `<li><a href="#${id}">${esc(t)}</a></li>`).join('')}</ul></nav>
<main>
<section id="origin"><h2>Origin and trust</h2><p><strong>Trust level:</strong> ${esc(o.trust)} (opened as ${esc(o.openedAs)})</p><p>${esc(o.statement)}</p><dl><dt>Case id</dt><dd>${code(o.caseId)}</dd><dt>Case schema</dt><dd>${esc(o.caseSchema)}</dd><dt>Case file SHA-256</dt><dd>${code(o.caseFileSha256)}</dd><dt>Case canonical SHA-256</dt><dd>${code(o.caseCanonicalSha256)}</dd></dl></section>
<section id="runs"><h2>Runs</h2><p>Roles present: ${esc(s.rolesPresent.join(', ') || 'none')}. Roles missing: ${esc(s.rolesMissing.join(', ') || 'none')}.</p>${table(['Role', 'Run id', 'Profile', 'Events'], s.runs.map((r) => [esc(r.role), code(r.runId), esc(r.profile ?? '-'), esc(r.events)]), 'Recorded runs')}</section>
<section id="first"><h2>First divergence</h2>${s.firstDivergence.length ? table(['Base run', 'Other run', 'Request', 'Outcome base / other', 'Reason base / other', 'Base event', 'Other event'], s.firstDivergence.map((d) => [code(d.base), code(d.other), esc(d.logicalRequest), esc(`${d.outcome.base} / ${d.outcome.other}`), esc(`${d.reason.base} / ${d.reason.other}`), code(d.baseEventId), code(d.otherEventId)]), 'First divergent decision per compared pair') : '<p>No divergent decision was found in the compared runs.</p>'}
<h3>First incorrect transitions</h3>${s.firstIncorrectTransitions.length ? s.firstIncorrectTransitions.map((t) => `<p>${esc(t.runId)}: ${esc(t.statement)}<br>Commit ${code(t.commitEventId)} · decision ${code(t.decisionEventId)} · issueSeq ${esc(t.issueSeq)} vs latest ${esc(t.latest)}</p>`).join('') : '<p>None recorded.</p>'}</section>
<section id="inv1"><h2>INV-1 (a response older than the latest issued request must not overwrite the state)</h2>${table(['Run', 'Commits checked', 'Violations', 'Violating commits'], s.inv1.map((i) => [code(i.runId), esc(i.checked), esc(i.violations), i.commitEventIds.map(code).join(' ') || '-']), 'INV-1 evaluation: limited to the commits checked')}</section>
<section id="ghost"><h2>Ghost DOM</h2>${ghost}</section>
<section id="hyp"><h2>Hypotheses and evidence</h2>${hyp}</section>
<section id="limits"><h2>Limitations and uncertainties</h2><h3>Application limitations</h3>${li(e.limitations)}<h3>Case limits</h3><p>${esc(s.caseLimits.statement)}</p><h4>What the evidence does not show</h4>${li(s.caseLimits.doesNotShow)}<h3>Analysis uncertainties</h3>${s.uncertainties.length ? li(s.uncertainties) : '<p>The analysis recorded none.</p>'}</section>
<section id="annex"><h2>G4 experiment annex</h2>${annex}</section>
<section id="integrity"><h2>Integrity</h2><p>Export canonical SHA-256 (JSON without its integrity member): ${code(e.integrity.canonicalSha256)}</p>${li(e.integrity.covers)}<p>${esc(e.integrity.htmlRelation)}</p></section>
</main><footer><p>This page has no scripts and loads no remote resources. All values come from the JSON export and are shown as text.</p></footer></body></html>
`;
}
