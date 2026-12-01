'use strict';
// SearchRace fixture server (CMP-02, Design 5.3). One instance per run, no module-level state.
//
// It serves the page, holds each search response at a release gate until the
// in-process control API releases it, and answers the secondary request at
// once. Only the harness can open a gate: the control API is not an HTTP
// endpoint, so the page can never release a response and no control traffic
// appears in the trace. It binds 127.0.0.1 only and makes no outbound connection.

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { PROFILES } = require('../config/profiles.cjs');
const EXP = require('../config/experiment.cjs');
const { responseBody } = require('./fixture-data.cjs');

const PUBLIC_DIR = path.join(__dirname, 'public');
const HOST = '127.0.0.1';

// JSON that is safe inside a <script> element.
function scriptSafeJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}

// options: { profile, runId, fault?, onEvent? }. `fault` is a page-side hook name
// from the enum of experiment.cjs. The server injects it only when it is given
// here, that is, only when the harness asks for it.
function createFixtureServer(options) {
  const profile = Object.prototype.hasOwnProperty.call(PROFILES, options.profile) ? PROFILES[options.profile] : null;
  if (!profile) throw new Error(`unknown profile: ${options.profile}`);
  if (typeof options.runId !== 'string' || options.runId === '') throw new Error('runId is required');
  if (options.fault !== undefined && options.fault !== null && !Object.prototype.hasOwnProperty.call(EXP.faults, options.fault)) {
    throw new Error(`unknown fault: ${options.fault}`);
  }

  const events = [];
  const records = new Map();   // requestId -> { state: 'held' | 'released' | 'aborted' | 'closed', req, res, body }
  const waiters = new Map();   // requestId -> [resolve]
  let sseq = 0;

  function log(type, stage, corr, data) {
    const ev = { schemaVersion: EXP.schemaVersions.event, source: 'server', runId: options.runId, sseq: ++sseq, type, stage,
      ts: { wallIso: new Date().toISOString(), monoNs: process.hrtime.bigint().toString() }, corr, data };
    events.push(ev);
    if (typeof options.onEvent === 'function') options.onEvent(ev);
    return ev;
  }

  function pageConfig() {
    const cfg = { runId: options.runId, profile: options.profile, guard: profile.guard, schemaVersions: EXP.schemaVersions,
      labels: EXP.labels, searchPath: EXP.searchPath, secondary: { afterIssueSeq: EXP.secondary.afterIssueSeq,
        requestId: EXP.secondary.requestId, path: EXP.secondary.path } };
    if (options.fault) cfg.fault = options.fault;
    return cfg;
  }

  function sendStatic(res, file, type, injectConfig) {
    let text = fs.readFileSync(path.join(PUBLIC_DIR, file), 'utf8');
    if (injectConfig) text = text.replace('__SR_CONFIG__', () => scriptSafeJson(pageConfig()));
    const buf = Buffer.from(text, 'utf8');
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
    res.end(buf);
  }

  // Logs `response.sent` and writes the JSON reply.
  function reply(res, status, bodyObject, requestId, releaseId) {
    const text = JSON.stringify(bodyObject);
    log('response.sent', 2, { requestId, releaseId }, { requestId, releaseId, status, bodySha256: crypto.createHash('sha256').update(text).digest('hex') });
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(text), 'Cache-Control': 'no-store' };
    if (releaseId) headers['X-SR-Release-Id'] = releaseId;
    res.writeHead(status, headers);
    res.end(text);
  }

  function handleSearch(req, res, query) {
    const requestId = req.headers['x-sr-request-id'] || null;
    const term = new URLSearchParams(query).get('q');
    log('request.arrived', 2, { requestId }, { requestId, path: EXP.searchPath, query });
    if (!requestId) return reply(res, 400, { error: 'missing-request-id' }, null, null);
    if (records.has(requestId)) return reply(res, 409, { error: 'duplicate-request-id' }, requestId, null);
    const body = term === null ? null : responseBody(term);
    if (!body) return reply(res, 404, { error: 'unknown-term' }, requestId, null);
    const rec = { state: 'held', req, res, body };
    records.set(requestId, rec);
    res.on('close', () => { if (rec.state === 'held') rec.state = 'closed'; });
    log('request.held', 2, { requestId }, { requestId, path: EXP.searchPath, query });
    for (const resolve of waiters.get(requestId) || []) resolve();
    waiters.delete(requestId);
    return undefined;
  }

  // The secondary request is never held. Its status comes from the profile registry.
  function handleSecondary(req, res, query) {
    const requestId = req.headers['x-sr-request-id'] || null;
    log('request.arrived', 2, { requestId }, { requestId, path: EXP.secondary.path, query });
    reply(res, profile.secondaryStatus, { fixture: true, dataset: EXP.datasetId, secondary: true, status: profile.secondaryStatus }, requestId, null);
  }

  const server = http.createServer((req, res) => {
    const raw = req.url || '/';
    const cut = raw.indexOf('?');
    const pathname = cut < 0 ? raw : raw.slice(0, cut);          // exact comparison, no normalization
    const query = cut < 0 ? '' : raw.slice(cut + 1);
    if (req.method !== 'GET') return reply(res, 405, { error: 'method-not-allowed' }, null, null);
    if (pathname === '/') return sendStatic(res, 'index.html', 'text/html; charset=utf-8', true);
    if (pathname === '/app.js') return sendStatic(res, 'app.js', 'text/javascript; charset=utf-8', false);
    if (pathname === EXP.searchPath) return handleSearch(req, res, query);
    if (pathname === EXP.secondary.path) return handleSecondary(req, res, query);
    return reply(res, 404, { error: 'not-found' }, null, null);
  });

  // ---- in-process control API ----
  function listen() {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, HOST, () => {
        server.removeListener('error', reject);
        const { port } = server.address();
        resolve({ host: HOST, port, url: `http://${HOST}:${port}` });
      });
    });
  }
  // Resolves from the server's own record of the held request.
  function onHeld(requestId) {
    if (records.has(requestId)) return Promise.resolve();
    return new Promise((resolve) => {
      if (!waiters.has(requestId)) waiters.set(requestId, []);
      waiters.get(requestId).push(resolve);
    });
  }
  function release(requestId, releaseId) {
    const rec = records.get(requestId);
    if (!rec || rec.state !== 'held') throw new Error(`request ${requestId} is not held`);
    rec.state = 'released';
    reply(rec.res, 200, rec.body, requestId, releaseId);
  }
  function abortHeld(reason) {
    for (const [requestId, rec] of records) {
      if (rec.state !== 'held') continue;
      rec.state = 'aborted';
      log('gate.aborted', null, { requestId }, { requestId, reason });
      rec.req.socket.destroy();
    }
  }
  function close() {
    abortHeld('server-closing');
    return new Promise((resolve) => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }

  return { listen, onHeld, release, abortHeld, close, events, pageConfig, address: () => server.address() };
}

module.exports = { createFixtureServer, scriptSafeJson, HOST };
