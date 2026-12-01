// The original unit tests assert the Spanish interface wording (the language the UI had before the EN/ES selector). English is the default for visitors,
// so the existing suites run in Spanish through this setup file; the new i18n tests switch the language explicitly.
import { setLocale } from '../src/i18n';
setLocale('es');
