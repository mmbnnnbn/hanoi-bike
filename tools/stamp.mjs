// Browsers keep files for a while. Without this, a visitor can get old and new files mixed after an update, and the game never starts.
// Puts a version, worked out from the files themselves, behind every address in index.html.   node tools/stamp.mjs   (before every publish)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url), page = new URL('index.html', root);
const scripts = readdirSync(new URL('js/', root)).filter((f) => f.endsWith('.js')).sort();
export function stamped() {
  const sum = createHash('sha1');
  for (const f of scripts) sum.update(f + readFileSync(new URL(`js/${f}`, root), 'utf8').replaceAll('\r', ''));
  for (const f of readdirSync(new URL('assets/', root)).sort()) sum.update(f).update(readFileSync(new URL(`assets/${f}`, root)));
  sum.update(readFileSync(new URL('data/hanoi.json', root), 'utf8').replaceAll('\r', ''));
  const v = sum.digest('hex').slice(0, 8), imports = { three: './vendor/three.module.js', ...Object.fromEntries(scripts.map((f) => [`./js/${f}`, `./js/${f}?v=${v}`])) };
  return readFileSync(page, 'utf8').replaceAll('\r', '').replace(/<html[^>]*>/, (tag) => `${tag.replace(/ data-version="[^"]*"|>$/g, '')} data-version="${v}">`)
    .replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify({ imports })}</script>`).replace(/src="js\/main\.js[^"]*"/, `src="js/main.js?v=${v}"`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(page, stamped());
