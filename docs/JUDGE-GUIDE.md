# Judge guide (about 5 minutes)

No account, install or payment is needed to try the hosted demo. The interface opens in **English**; the **EN / ES** switch in the header changes the language at any time without losing your place. To run locally instead, see the README quick start.

## 1. Open a prepared case (1 min)

1. Open the app. The welcome page lists three prepared cases (real runs of the same search: FAIL, PASS, CONTROL). Click **Open case** on any one.
2. **Time Rift** opens. Each row is a run; ⚠ marks the first incorrect transition (the older response A, "kiro", overwrote the newer state) and ◆ the first divergent decision (accepted in FAIL, rejected as obsolete in PASS/CONTROL). Click the ⚠ node to see its event data.
3. The header badges show the case is a **prepared case**: its hash matched the distributed index and its integrity was recomputed in your browser.

## 2. Ghost DOM and Evidence Board (1.5 min)

1. Tab **Ghost DOM**: state before and after each commit. FAIL ends with the "kiro" results although "kiroween" was the latest query.
2. Tab **Evidence Board**: click "Stale response A" (H-STALE-A, supported) then "HTTP 429 as a suspect" (H-HTTP429, not sufficient). Evidence items list events and the original file, line and hash. CONTROL had the same HTTP 429 and no violation, which is why 429 alone is not a sufficient cause.
3. Tab **Limits & Integrity** states what the data do not show.

## 3. Run the controlled experiment (1 min)

1. Tab **Controlled Experiment**, press **Run both arms**.
2. Guard OFF: INV-1 violated and the page ends with "kiro". Guard ON: INV-1 holds and the page ends with "kiroween". The table shows the stimulus is identical in both arms; only the Guard differs. The first divergent decision is request A: accepted (guard-off) vs rejected (obsolete).
3. The experiment is labelled local evidence with a simulated transport.

## 4. Export the investigation (1.5 min)

1. Tab **Case Export**. Tick the annex checkbox to attach the experiment you just ran (it is kept as a separate-provenance annex), then **Generate case file**.
2. Download the JSON, the HTML and the SHA-256 manifest. Open the HTML locally: it has no scripts and works offline. Run `sha256sum -c <id>.sha256` next to the files to check the manifest.
3. In the same tab, **Verify an exported case file** accepts the JSON and re-checks it. Edit any value in the file and verify again: it is rejected. Editing and recomputing the hash is also rejected when the content no longer matches what the embedded case implies.

## 5. Try the other language (30 s)

Press **ES** in the header: every label, message and explanation switches to Spanish while the open case, the selected event, the tab and the experiment stay as they are. The exports and the evidence do not change with the language (the exported HTML is always English).

## What to keep in mind

- SHA-256 here is integrity only, not a signature.
- The experiment transport is simulated; the three prepared cases are the real Playwright captures.
- Scope is one scenario (SearchRace) and one invariant (INV-1).
- Recorded evidence keeps its original wording (for example the Spanish statements stored inside an experiment record are shown translated, but the record itself is untouched).
- Tests: see [TESTING.md](TESTING.md).
