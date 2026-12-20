// One footer for the whole site. scripts/footer.html is the source. The static-page builders (build-legal.py,
// build-research.py, build-learn.cjs) read it directly; this script copies it into the two places they don't write:
//   public/index.html   the app, where links to app pages become #/… so they don't reload the site
//   backend Seo.java    the server-built stock and private-company pages
// Run after editing footer.html:  node scripts/sync-footer.mjs && python3 scripts/build-legal.py && python3 scripts/build-research.py && node scripts/build-learn.cjs
// tests/unit.mjs fails if any page's footer has drifted, or if a footer link leads nowhere.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const at = p => fileURLToPath(new URL(p, import.meta.url));
export const FOOTER = readFileSync(at('./footer.html'), 'utf8').trim();
const APP = { '/about': '#/about', '/about#founders': '#/about/founders', '/about#contact': '#/about/contact', '/research': '#/research', '/': '#/' };
export const appFooter = FOOTER.replace('<footer ', '<footer id="sf" ').replace(/href="([^"]+)"/g, (m, h) => `href="${APP[h] || h.replace(/^\/#\//, '#/')}"`);
export const javaFooter = '    private static final String FOOTER = ' + JSON.stringify(FOOTER) + ';';
export const FILES = { index: at('../public/index.html'), java: at('../../backend/src/main/java/com/quantera/Seo.java') };
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const put = (f, re, v) => { const s = readFileSync(f, 'utf8'); if (!re.test(s)) throw new Error('footer not found in ' + f); writeFileSync(f, s.replace(re, () => v)); };
  put(FILES.index, /<footer id="sf"[\s\S]*?<\/footer>/, appFooter);
  put(FILES.java, / {4}private static final String FOOTER = .*;/, javaFooter);
  console.log('footer copied to index.html and Seo.java');
}
