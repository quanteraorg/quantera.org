// Colour guard (Dec 2026 redesign). Every colour should come from the tokens in public/index.html (#qtokens) and
// public/seo.css: --up/--dn for gains and losses, --sap (research, links), --ame (quant, Pro), --amb (learning),
// --ac (Quantera Gold), --focus. Older code still has hard-coded hex colours; this check stops the number growing
// while they are moved onto tokens route by route. When you remove some, lower the limits below to the new counts.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const count = f => (readFileSync(f, 'utf8').match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])/g) || []).length;
const LIMITS = { 'public/app.js': 343, 'src/*.ts': 75 };
const app = count(join(here, '../public/app.js'));
const srcDir = join(here, '../src');
const src = readdirSync(srcDir).filter(f => f.endsWith('.ts')).reduce((n, f) => n + count(join(srcDir, f)), 0);
const bad = [];
if (app > LIMITS['public/app.js']) bad.push(`public/app.js has ${app} hard-coded hex colours (limit ${LIMITS['public/app.js']}). Use a colour token instead.`);
if (src > LIMITS['src/*.ts']) bad.push(`src/*.ts has ${src} hard-coded hex colours (limit ${LIMITS['src/*.ts']}). Use a colour token instead.`);
console.log(`hex colours: app.js ${app}/${LIMITS['public/app.js']}, src ${src}/${LIMITS['src/*.ts']}`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
