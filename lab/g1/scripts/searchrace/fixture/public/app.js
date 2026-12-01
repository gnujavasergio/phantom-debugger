/* SearchRace page script (CMP-03, Design 5). Classic script, no modules, no dependencies.
 * Loaded by index.html in the browser, and by the tests under Node (it then
 * exports its functions). The response handler is synchronous on purpose
 * (Design 5.2): no await, no promise callback and no timer between the steps
 * that decide, commit and render. */
(function (root) {
  'use strict';

  var EVENT_SCHEMA = 'sr.event/1';
  var COMMIT_SCHEMA = 'sr.state-commit/1';

  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function initialState() { return { term: null, requestId: null, issueSeq: null, itemIds: [], version: 0 }; }
  function labelFor(labels, issueSeq) { return labels[issueSeq - 1] || ('R' + issueSeq); }
  function itemIdsOf(body) { return body.items.map(function (item) { return item.id; }); }

  // Pure Guard decision. Its only inputs are the Guard setting, the latest
  // issued sequence number and the request: nothing from the secondary request.
  function decide(guard, latestIssuedSeq, request) {
    if (guard === 'OFF') return { decision: 'accepted', reason: 'guard-off' };
    if (guard !== 'ON') throw new Error('invalid guard: ' + guard);
    if (request.issueSeq < latestIssuedSeq) return { decision: 'rejected', reason: 'obsolete' };
    return { decision: 'accepted', reason: 'current' };
  }

  // The DOM side. It receives a document-like object, so the tests can pass a fake one.
  function makeDomView(doc) {
    var results = doc.getElementById('results');
    var list = doc.getElementById('results-list');
    var secondary = doc.getElementById('secondary-status');
    function num(v) { return v === null || v === '' ? null : Number(v); }
    return {
      render: function (state, commitSeq, renderSeq) {
        results.setAttribute('data-term', state.term);
        results.setAttribute('data-request-id', state.requestId);
        results.setAttribute('data-commit-seq', commitSeq === null ? '' : String(commitSeq));
        results.setAttribute('data-render-seq', String(renderSeq));
        while (list.firstChild) list.removeChild(list.firstChild);
        state.itemIds.forEach(function (id) {
          var li = doc.createElement('li');
          li.setAttribute('data-item-id', id);
          li.textContent = id;
          list.appendChild(li);
        });
      },
      readBack: function () {
        var ids = [];
        for (var i = 0; i < list.children.length; i++) ids.push(list.children[i].getAttribute('data-item-id'));
        return {
          term: results.getAttribute('data-term') || null,
          requestId: results.getAttribute('data-request-id') || null,
          commitSeq: num(results.getAttribute('data-commit-seq')),
          renderSeq: num(results.getAttribute('data-render-seq')),
          itemIds: ids,
        };
      },
      setSecondaryStatus: function (status) {
        secondary.setAttribute('data-status', String(status));
        secondary.textContent = 'HTTP ' + status;
      },
    };
  }

  // env: { config, fetch, view, now, perfNow, binding, console }
  function createApp(env) {
    var cfg = env.config;
    var fault = cfg.fault || null;
    var view = env.view;
    var bindingPresent = typeof env.binding === 'function';
    var seqCounter = 0;
    var handlerCounter = 0;
    var hookCalls = 0;
    var diverged = false;
    var SR = {
      events: [], ledger: [], state: initialState(), latestIssuedSeq: 0, commitCounter: 0, lastSeq: 0,
      frozen: false, ackedSet: new Set(), bindingErrors: 0, postFreeze: { count: 0, types: [] },
    };

    function hook() { hookCalls += 1; }
    function corrOf(request) { return { requestId: request.requestId, label: request.label, issueSeq: request.issueSeq }; }

    // ---- emission (Design 5.2.1 and 9.4, page side) ----
    function findOpen(seq) {
      for (var i = 0; i < SR.ledger.length; i++) {
        var e = SR.ledger[i];
        if (e.seq === seq && e.state === 'reserved') return e;
      }
      return null;
    }
    function reserve(role, handlerId) {
      var seq = ++seqCounter;
      SR.ledger.push({ seq: seq, role: role, handlerId: handlerId, state: 'reserved' });
      return seq;
    }
    function voidOpen(handlerId) {
      var out = [];
      SR.ledger.forEach(function (e) {
        if (e.handlerId === handlerId && e.state === 'reserved') { e.state = 'void'; out.push(e.seq); }
      });
      return out;
    }
    function deliver(ev) {
      var stored = ev;
      if (fault === 'diverge-buffer' && ev.type === 'decision' && !diverged) {
        hook(); diverged = true; stored = clone(ev); stored.data.diverged = true;
      }
      SR.events.push(stored);
      SR.lastSeq = ev.seq;
      env.console.debug('SRLOG ' + JSON.stringify(ev));
      if (!bindingPresent) return;
      try {
        var p = env.binding(ev);
        // Diagnostic only: this reaction emits nothing and touches no application state.
        if (p && typeof p.then === 'function') {
          p.then(function (ack) {
            if (ack && ack.persisted === true && typeof ack.seq === 'number') SR.ackedSet.add(ack.seq);
          }, function () { SR.bindingErrors += 1; });
        }
      } catch (e) { SR.bindingErrors += 1; }
    }
    // A fresh number comes from the counter. A reserved number is accepted only
    // if it is an open reservation of the right role and greater than every
    // number emitted so far. Otherwise it is refused and the refusal is recorded.
    function emit(type, stage, corr, data, reservation) {
      if (SR.frozen) { SR.postFreeze.count += 1; SR.postFreeze.types.push(type); return null; }
      var seq;
      if (reservation) {
        var entry = findOpen(reservation.seq);
        var why = null;
        if (!entry) why = 'not an open reservation of role ' + reservation.role;
        else if (entry.role !== reservation.role) why = 'reservation of role ' + entry.role + ' used as role ' + reservation.role;
        else if (reservation.seq <= SR.lastSeq) why = 'not greater than the last emitted number ' + SR.lastSeq;
        if (why) {
          if (entry) entry.state = 'void';
          emit('instrumentation.error', null, {}, { kind: 'emit-refused', reason: why, refusedSeq: reservation.seq, refusedType: type });
          return null;
        }
        entry.state = 'emitted';
        seq = reservation.seq;
      } else {
        seq = ++seqCounter;
      }
      var ev = { schemaVersion: EVENT_SCHEMA, source: 'app', runId: cfg.runId, seq: seq, type: type, stage: stage,
        ts: { tsWallMs: env.now(), tsPerfMs: env.perfNow() }, corr: corr || {}, data: data || {} };
      deliver(ev);
      return ev;
    }
    function failed(requestId, reason, status) {
      emit('request.failed', null, { requestId: requestId }, { requestId: requestId, reason: reason, status: status === undefined ? null : status });
    }

    // ---- the synchronous response handler (Design 5.2, 5.2.1) ----
    function handleSearchResponse(request, status, body, releaseId) {
      var handlerId = 'h' + (++handlerCounter);
      var phase = 'processed';
      var corr = { requestId: request.requestId, label: request.label, issueSeq: request.issueSeq, releaseId: releaseId };
      try {
        emit('response.processed', 4, corr, { releaseId: releaseId, status: status });
        phase = 'decide';
        var d = decide(cfg.guard, SR.latestIssuedSeq, request);
        var latest = SR.latestIssuedSeq;
        emit('decision', 5, corr, { decision: d.decision, reason: d.reason, guard: cfg.guard, latestIssuedSeq: latest });
        phase = 'reserve';
        var accepted = d.decision === 'accepted';
        var skipCommit = fault === 'skip-state-commit' && request.issueSeq === 1;
        var skipRender = accepted && fault === 'skip-render';
        if (skipCommit || skipRender) hook();
        var commitSeq = null; var commitResv = null; var renderResv = null;
        if (!skipCommit) { commitResv = reserve('commit', handlerId); commitSeq = ++SR.commitCounter; }
        if (accepted && !skipRender) renderResv = reserve('render', handlerId);
        phase = 'mutate';
        var before = SR.state; var after = before;
        if (accepted) {
          after = { term: request.term, requestId: request.requestId, issueSeq: request.issueSeq, itemIds: itemIdsOf(body), version: before.version + 1 };
          SR.state = after;
        }
        if (!skipCommit) {
          phase = 'commit';
          emit('state.commit', 6, corr, { schemaVersion: COMMIT_SCHEMA, commitSeq: commitSeq, requestId: request.requestId, label: request.label,
            issueSeq: request.issueSeq, term: request.term, kind: d.decision, mutated: accepted, reason: d.reason, guard: cfg.guard,
            latestIssuedSeq: latest, stateBefore: clone(before), stateAfter: clone(after) }, { seq: commitResv, role: 'commit' });
        }
        if (renderResv !== null) {
          phase = 'render';
          if (fault === 'throw-in-render' && request.issueSeq === 1) { hook(); throw new Error('injected fault: throw-in-render'); }
          view.render(after, commitSeq, renderResv);
          phase = 'readback';
          var rb = view.readBack();
          phase = 'dom.updated';
          emit('dom.updated', 7, corr, { commitSeq: commitSeq, renderSeq: renderResv, term: after.term, itemIds: clone(after.itemIds), readBack: rb },
            { seq: renderResv, role: 'render' });
          if (rb.renderSeq !== renderResv) emit('app.error', null, corr, { kind: 'render-seq-mismatch', renderSeq: renderResv, readBack: rb.renderSeq });
        }
      } catch (e) {
        var voided = voidOpen(handlerId);
        emit('app.error', null, corrOf(request), { kind: 'handler-exception', phase: phase, message: String(e && e.message), handlerId: handlerId, voided: voided });
      }
    }

    // The secondary response never touches the search state, the results or the guard.
    function handleSecondaryResponse(status) {
      var versionBefore = SR.state.version;
      try {
        emit('secondary.processed', 4, { requestId: cfg.secondary.requestId, label: 'S' },
          { status: status, versionBefore: versionBefore, versionAfter: SR.state.version });
        view.setSecondaryStatus(status);
      } catch (e) {
        emit('app.error', null, { requestId: cfg.secondary.requestId }, { kind: 'secondary-exception', message: String(e && e.message) });
      }
    }

    // ---- requests ----
    function send(url, id) {
      return env.fetch(url, { cache: 'no-store', headers: { 'X-SR-Request-Id': id, 'X-SR-Run-Id': cfg.runId } });
    }
    function fetchSearch(request, url) {
      send(url, request.requestId).then(function (res) {
        var releaseId = res.headers.get('X-SR-Release-Id');
        return res.json().then(function (body) { return { status: res.status, releaseId: releaseId, body: body }; });
      }).then(function (r) {
        if (r.status !== 200) failed(request.requestId, 'http-' + r.status, r.status);
        else handleSearchResponse(request, r.status, r.body, r.releaseId);
      }, function (err) { failed(request.requestId, String(err && err.message ? err.message : err)); });
    }
    function fetchSecondary() {
      send(cfg.secondary.path, cfg.secondary.requestId).then(function (res) {
        return res.text().then(function () { return res.status; });
      }).then(handleSecondaryResponse, function (err) {
        failed(cfg.secondary.requestId, String(err && err.message ? err.message : err));
      });
    }
    // One synchronous handler: issue the request and, at the fixed point, the secondary request.
    function submit(term) {
      var issueSeq = ++SR.latestIssuedSeq;
      var request = { requestId: 'rq-' + issueSeq, label: labelFor(cfg.labels, issueSeq), issueSeq: issueSeq, term: term };
      var url = cfg.searchPath + '?q=' + encodeURIComponent(term);
      emit('request.issued', 1, corrOf(request), { term: term, url: url });
      fetchSearch(request, url);
      if (issueSeq === cfg.secondary.afterIssueSeq) {
        if (fault === 'skip-secondary') { hook(); return request; }
        emit('secondary.issued', 1, { requestId: cfg.secondary.requestId, label: 'S' }, { url: cfg.secondary.path, afterIssueSeq: cfg.secondary.afterIssueSeq });
        fetchSecondary();
      }
      return request;
    }

    // ---- freeze and buffer (Design 9.4) ----
    function closeReservations() {
      var open = [];
      SR.ledger.forEach(function (e) { if (e.state === 'reserved') { e.state = 'void'; open.push(e.seq); } });
      if (open.length) emit('app.error', null, {}, { kind: 'unemitted-reservation', voided: open });
      return open;
    }
    function freeze() {
      closeReservations();
      SR.frozen = true;
      var voided = SR.ledger.filter(function (e) { return e.state === 'void'; }).map(function (e) { return e.seq; });
      var pending = SR.events.filter(function (e) { return !SR.ackedSet.has(e.seq); }).length;
      return { lastSeq: SR.lastSeq, pending: pending, voided: voided };
    }
    function ackedAll() {
      return SR.events.every(function (e) { return SR.ackedSet.has(e.seq); });
    }
    function snapshot() {
      return { events: clone(SR.events), ledger: clone(SR.ledger), state: clone(SR.state), finalState: clone(SR.state),
        latestIssuedSeq: SR.latestIssuedSeq, commitCounter: SR.commitCounter, lastSeq: SR.lastSeq, frozen: SR.frozen,
        ackedSeqs: Array.from(SR.ackedSet).sort(function (a, b) { return a - b; }), bindingErrors: SR.bindingErrors,
        postFreeze: clone(SR.postFreeze), fault: fault };
    }
    SR.freeze = freeze; SR.ackedAll = ackedAll; SR.snapshot = snapshot;

    emit('app.ready', null, {}, { bindingPresent: bindingPresent, profile: cfg.profile, guard: cfg.guard, fault: fault,
      labels: cfg.labels, afterIssueSeq: cfg.secondary.afterIssueSeq });
    if (!bindingPresent) emit('instrumentation.error', null, {}, { kind: 'binding-missing', reason: 'the page binding is not a function' });

    return { SR: SR, submit: submit, hookCalls: function () { return hookCalls; },
      internals: { emit: emit, reserve: reserve, voidOpen: voidOpen, closeReservations: closeReservations, handleSearchResponse: handleSearchResponse,
        handleSecondaryResponse: handleSecondaryResponse } };
  }

  function bootstrap(win, doc) {
    var cfg = JSON.parse(doc.getElementById('sr-config').textContent);
    var app = createApp({ config: cfg, fetch: function (u, o) { return win.fetch(u, o); }, view: makeDomView(doc),
      now: function () { return Date.now(); }, perfNow: function () { return win.performance.now(); }, binding: win.__sr_emit, console: win.console });
    win.__SR__ = app.SR;
    doc.getElementById('search-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var term = doc.getElementById('q').value.trim();
      if (term) app.submit(term);
    });
  }

  var api = { createApp: createApp, decide: decide, labelFor: labelFor, makeDomView: makeDomView, initialState: initialState };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined' && document.getElementById && document.getElementById('sr-config')) bootstrap(root, document);
})(typeof window !== 'undefined' ? window : globalThis);
