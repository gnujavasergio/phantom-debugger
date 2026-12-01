// Interface language (presentation layer only). Two typed catalogs (English, Spanish), one reactive locale, one translate function.
// Canonical data (cases, events, records, hashes, validator diagnostics) is never translated here: only labels, instructions and messages of the UI.
import { ref } from 'vue';
import { common } from './msgs-common';
import { rift } from './msgs-rift';
import { board } from './msgs-board';
import { experimentMsgs } from './msgs-experiment';
import { exportMsgs } from './msgs-export';

export type Locale = 'en' | 'es';
export const LOCALES: readonly Locale[] = ['en', 'es'];
export const DEFAULT_LOCALE: Locale = 'en';
export const STORAGE_KEY = 'pd.locale';
/** `[spanish, english]`: both texts are required by the type, so a key can never exist in only one language. Placeholders look like `{name}`. */
export type Entry = readonly [es: string, en: string];
export const MESSAGES = { ...common, ...rift, ...board, ...experimentMsgs, ...exportMsgs } as const satisfies Record<string, Entry>;
export type MsgKey = keyof typeof MESSAGES;

const isLocale = (v: unknown): v is Locale => v === 'en' || v === 'es';
function stored(): Locale | null { try { const v = globalThis.localStorage?.getItem(STORAGE_KEY); return isLocale(v) ? v : null; } catch { return null; } }
/** A new visitor always starts in English, whatever the browser language is. Only an explicit earlier choice is honoured. */
const locale = ref<Locale>(stored() ?? DEFAULT_LOCALE);
const applyLang = (l: Locale): void => { if (typeof document !== 'undefined') document.documentElement.lang = l; };
applyLang(locale.value);

export const currentLocale = (): Locale => locale.value;
export function setLocale(l: Locale, persist = false): void {
  locale.value = l; applyLang(l);
  if (persist) { try { globalThis.localStorage?.setItem(STORAGE_KEY, l); } catch { /* storage unavailable: the choice still applies to this visit */ } }
}
/** Translates a key. Reading `locale.value` makes every template, computed and watcher that calls it re-evaluate when the language changes. */
export type Params = Record<string, string | number | null | undefined>;
export function t(key: MsgKey, params?: Params): string {
  const e = MESSAGES[key] as Entry; const text = locale.value === 'es' ? e[0] : e[1];
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k] ?? '') : m)) : text;
}
/** Same, for keys built at run time from a closed set (the fallback is the raw code, never a translation key). */
export function tOr(key: string, fallback: string, params?: Params): string { return key in MESSAGES ? t(key as MsgKey, params) : fallback; }

export interface Msg { key: MsgKey; params?: Params }
/** An error shown in the UI: `message` is the text in the language active when it was raised; `msg` (and `inner`) let the view re-translate it when the language changes. */
export interface ErrInfo { message: string; problems: string[]; msg?: Msg; inner?: Msg }
export const msgOf = (key: MsgKey, params?: Params): Msg => (params ? { key, params } : { key });
export function errText(e: ErrInfo): string { if (!e.msg) return e.message; const p: Params = { ...(e.msg.params ?? {}) }; if (e.inner) p['msg'] = t(e.inner.key, e.inner.params); return t(e.msg.key, p); }
