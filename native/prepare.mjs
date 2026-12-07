// Gather the built game into native/www for the iPhone shell.
// The game page is the one GitHub Pages serves (../index.html). Inside the app nothing may depend on the network,
// so the three typefaces (all under the SIL Open Font License) are fetched here, at build time, and packed in.
import { readFile, writeFile, mkdir, copyFile, rm } from 'node:fs/promises';

const WWW = new URL('./www/', import.meta.url);
import { pathToFileURL } from 'node:url';
// the built game: the folder above this one in the app repository, or GAME_DIR when run from the source repository
const SRC = process.env.GAME_DIR ? pathToFileURL(process.env.GAME_DIR.replace(/\/?$/, '/')) : new URL('../', import.meta.url);
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

// the stylesheet Google serves, with every font file address swapped for a local one
export function localise(css) {
  const files = []; let n = 0;
  const out = css.replace(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g, (_, u) => { const ext = (u.match(/\.(woff2|woff|ttf)(?:$|\?)/) || [, 'woff2'])[1]; const name = `f${n++}.${ext}`; files.push([u, name]); return `url(${name})`; });
  return { css: out, files };
}
// the page with the Google stylesheet replaced by the local one
export function repoint(html) {
  const link = /<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/[^"]+)">/;
  const m = html.match(link); if (!m) return { html, href: null };
  return { href: m[1].replace(/&amp;/g, '&'), html: html.replace(link, '<link rel="stylesheet" href="fonts/fonts.css">').replace(/<link rel="preconnect" href="https:\/\/fonts\.[^"]+"[^>]*>\s*/g, '') };
}

async function main() {
  await rm(WWW, { recursive: true, force: true }); await mkdir(new URL('fonts/', WWW), { recursive: true });
  let html = await readFile(new URL('index.html', SRC), 'utf8');
  for (const f of ['icon-192.png', 'apple-touch-icon.png']) await copyFile(new URL(f, SRC), new URL(f, WWW));
  // the offline worker and the web manifest belong to the web version only
  html = html.replace(/<link rel="manifest"[^>]*>\s*/, '');
  const { html: pointed, href } = repoint(html);
  // since version 115 the typefaces are inside the page itself, so there is normally nothing to fetch
  if (!href) console.log('fonts: already inside the page');
  else {
    try {
      const res = await fetch(href, { headers: { 'User-Agent': UA } }); if (!res.ok) throw new Error('stylesheet ' + res.status);
      const { css, files } = localise(await res.text()); if (!files.length) throw new Error('no font files in the stylesheet');
      for (const [u, name] of files) { const r = await fetch(u); if (!r.ok) throw new Error(name + ' ' + r.status); await writeFile(new URL('fonts/' + name, WWW), Buffer.from(await r.arrayBuffer())); }
      await writeFile(new URL('fonts/fonts.css', WWW), css); html = pointed; console.log(`fonts: ${files.length} files packed in`);
    } catch (e) { console.log(`::warning::fonts could not be packed in (${e.message}); the app will fetch them when online`); }
  }
  // the app must ask nothing of the network: refuse a page that still points at an outside address
  // (one address is allowed as a link the player may tap, which the phone's own browser opens: the privacy policy, Version 140)
  const out = (html.match(/(?:src|href)="https?:\/\/[^"]+"/g) || []);
  if (out.length) { console.log(`::error::the page still points outside the app: ${out.slice(0, 3).join(' ')}`); process.exit(1); }
  // TOUR=1 (the workflow's "tour" box): add the screen tour, a test aid for the simulator. upload.sh refuses such a page.
  if (process.env.TOUR === '1' || process.env.TOUR === 'short') { const tour = await readFile(new URL('tour.js', import.meta.url), 'utf8'); if (/<\/script/i.test(tour)) { console.log('::error::tour.js may not hold a closing script tag'); process.exit(1); } html += '\n<script>\n' + (process.env.TOUR === 'short' ? 'window.TOUR_SHORT = 1;\n' : '') + tour + '\n</script>\n'; console.log('SCREEN TOUR added: this build is for the simulator only'); }
  await writeFile(new URL('index.html', WWW), html);
  console.log(`www ready: index.html ${(html.length / 1024).toFixed(0)} KB`);
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) await main();
