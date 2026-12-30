// Prints the reason and basis text of every code and register given on stdin, per language.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const {basisText, reasonText} = await import(pathToFileURL(process.argv[2]).href);
const {reasons, registers} = JSON.parse(readFileSync(0, 'utf8'));
// The language override equals the language, so a missing German text shows as the English one.
const texts = language => ({
  reasons: reasons.map(reason_code => reasonText({language}, {attributes: {reason_code}}) ?? null),
  basis: registers.map(([register, origin]) => basisText({language}, {attributes: {register, origin}}) ?? null),
});
console.log(JSON.stringify({en: texts('en'), de: texts('de')}));
console.log('HARNESS-COMPLETE');
