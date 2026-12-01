// Issue model. Codes are stable identifiers (FD-REQ: Inputs, outputs, limits and errors).
export const ISSUE_CODES = [
  'unsupported-schema-version', 'unknown-envelope-field', 'invalid-type', 'invalid-enum', 'missing-field', 'invalid-value',
  'sequence-duplicate', 'sequence-gap', 'sequence-start', 'state-continuity', 'commit-semantics', 'request-chain', 'latest-issued-disagrees',
  'hash-mismatch', 'receipt-invalid', 'manifest-invalid', 'unsealed', 'relation-mismatch', 'unverifiable-relation',
  'delivery-reordered', 'unknown-data-field', 'file-unreadable', 'json-parse', 'unknown-event-type', 'run-mismatch', 'ambiguous-key', 'unmatched-event',
  'insufficient-evidence', 'unsafe-path', 'invalid-spec', 'limit-exceeded',
] as const;
export type IssueCode = (typeof ISSUE_CODES)[number];
export type Severity = 'error' | 'warning' | 'info';

export interface Issue {
  code: IssueCode;
  severity: Severity;
  message: string;
  runId?: string;
  file?: string;
  line?: number;
  seq?: number;
  field?: string;
}

export const hasErrors = (issues: readonly Issue[]): boolean => issues.some((i) => i.severity === 'error');
export const issue = (code: IssueCode, severity: Severity, message: string, where: Partial<Omit<Issue, 'code' | 'severity' | 'message'>> = {}): Issue => ({ code, severity, message, ...where });
