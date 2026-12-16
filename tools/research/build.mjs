// Regenerates the static (no-JavaScript and crawler) fallback lists in research/index.html from the registries.
// Usage: node tools/research/build.mjs          (write)
//        node tools/research/build.mjs --check  (exit 1 if index.html is out of date)
import { readFileSync, writeFileSync } from 'node:fs';
import { PROMPTS } from '../../research/js/data/prompts.js';
import { PATHWAYS, KINDS } from '../../research/js/data/pathways.js';

const file = new URL('../../research/index.html', import.meta.url);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const blocks = {
  prompts: `<h3>All prompts</h3><ul>${PROMPTS.map((p) => `<li><b>${p.id}</b> ${esc(p.title)}: ${esc(p.purpose)}</li>`).join('')}</ul>`,
  pathways: `<h3>All pathways</h3><ol>${PATHWAYS.map((p) => `<li><b>${esc(p.name)}</b> (${esc(KINDS[p.kind])}). ${esc(p.def)}</li>`).join('')}</ol>`
};
let html = readFileSync(file, 'utf8');
const before = html;
for (const [k, body] of Object.entries(blocks)) {
  const re = new RegExp(`<!-- build:${k} -->[\\s\\S]*?<!-- /build:${k} -->`);
  if (!re.test(html)) { console.error(`marker build:${k} missing`); process.exit(1); }
  html = html.replace(re, `<!-- build:${k} -->${body}<!-- /build:${k} -->`);
}
if (process.argv.includes('--check')) {
  if (html !== before) { console.error('research/index.html static lists are out of date: run node tools/research/build.mjs'); process.exit(1); }
  console.log('research/index.html static lists are current');
} else { writeFileSync(file, html); console.log(`wrote ${PROMPTS.length} prompts and ${PATHWAYS.length} pathways`); }
