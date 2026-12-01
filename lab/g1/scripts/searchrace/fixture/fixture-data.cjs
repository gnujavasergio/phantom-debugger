'use strict';
// SearchRace fixture data (Design 4.3).
//
// CONTROLLED FIXTURE DATA. It is labeled as such in every response body
// ("fixture": true). It is never presented as experimental evidence of anything
// but the behavior of this fixture. The two result sets have disjoint item ids,
// so the DOM shows unambiguously which response rendered.

const crypto = require('node:crypto');
const { deepFreeze } = require('../config/profiles.cjs');
const { datasetId } = require('../config/experiment.cjs');

const SETS = deepFreeze({
  kiro: {
    term: 'kiro',
    items: [
      { id: 'kiro-ide', title: 'Kiro IDE' },
      { id: 'kiro-cli', title: 'Kiro CLI' },
      { id: 'kiro-docs', title: 'Kiro documentation' },
    ],
  },
  kiroween: {
    term: 'kiroween',
    items: [
      { id: 'kiroween-2026', title: 'Kiroween 2026' },
      { id: 'kiroween-rules', title: 'Kiroween rules' },
      { id: 'kiroween-gallery', title: 'Kiroween gallery' },
    ],
  },
});

// Deterministic JSON: object keys sorted, no whitespace.
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

// The body sent by the search endpoint, or null when the term is unknown.
function responseBody(term) {
  const set = Object.prototype.hasOwnProperty.call(SETS, term) ? SETS[term] : null;
  if (!set) return null;
  return {
    fixture: true,
    dataset: datasetId,
    term: set.term,
    items: set.items.map((item) => ({ id: item.id, title: item.title })),
  };
}

// SHA-256 of the canonical body of one result set (used later by the fingerprint).
function setSha256(term) {
  const body = responseBody(term);
  if (!body) throw new Error(`unknown fixture term: ${term}`);
  return crypto.createHash('sha256').update(canonicalJson(body), 'utf8').digest('hex');
}

module.exports = { SETS, responseBody, setSha256, canonicalJson };
