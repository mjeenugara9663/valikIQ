// Writes privacy.html and terms.html from the same text as the Privacy and Terms pages in src/app.js.
// Run after changing either text: node tools/build_policies.js
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8').split('\n');
const line = s => { const l = src.filter(x => x.startsWith(s)); if (l.length !== 1) throw new Error(s + ' was found ' + l.length + ' times'); return l[0]; };
const make = new Function('page', 'V', 'ACC', 'WEB', "const esc = s => String(s).replace(/&/g, '&amp;').replace(/\"/g, '&quot;').replace(/</g, '&lt;');\n" + ['const ext = ', 'const href = ', 'const DRAFT = ', 'const PRIV_WEB = ', 'V.privacy = ', 'V.terms = '].map(line).join('\n'));
const V = {}, out = {}; make((t, h) => { out[t] = h; }, V, true, true);
const about = fs.readFileSync(path.join(root, 'about.html'), 'utf8'), style = about.match(/<style>[\s\S]*?<\/style>/)[0].replace('</style>', '.note{border:1px solid #d9b98a;border-radius:8px;padding:12px 16px}</style>');
(async () => {
  await V.privacy(); await V.terms();
  for (const [t, f] of [['Privacy', 'privacy'], ['Terms', 'terms']]) {
    const body = out[t].replace(/^<div class="wrap body prose">/, '').replace(/<\/div>$/, '').replace(/ tabindex="-1"/g, '').replace(/ class="lnk"/g, '').replace(/href="#\/privacy"/g, 'href="privacy.html"').replace(/href="#\/terms"/g, 'href="terms.html"').replace(/href="#\//g, 'href="./#/').replace(/<\/(p|h1|h2|div)>/g, '</$1>\n');
    fs.writeFileSync(path.join(root, f + '.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'self\'; style-src \'unsafe-inline\'; img-src \'self\'; object-src \'none\'; base-uri \'self\'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + t + ' | VakilIQ</title><link rel="canonical" href="https://vakiliq.com/' + f + '.html">' + style + '</head><body><main>' + body + '<p><a href="./">Home</a>. <a href="about.html">About us</a>. <a href="plans.html">Plan and price</a>. <a href="refunds.html">Refunds and delivery</a>. <a href="privacy.html">Privacy</a>. <a href="terms.html">Terms</a>. <a href="support.html">Contact and support</a>.</p></main></body></html>\n');
  }
})();
