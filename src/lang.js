/* Language packs. The site is written in English. When the reader picks Kannada or Hindi, the pack for it (lang/kn.json or lang/hi.json) is opened and the site's own words are swapped on the page.
   Only words that are in the pack are swapped. The words of the law, judgments, proofs, notices, drafts and anything a person typed are not in it, so they stay as they are.
   In the pack "#" stands for a number, "{}" for words filled in while the site runs, and <1>…</1> for the first link or bold part of a sentence. */
const LNAMES = { en: 'English', kn: 'ಕನ್ನಡ', hi: 'हिन्दी' };
const TR = { lang: 'en', pack: null, pats: [], cache: new Map(), node: new WeakMap(), attr: new WeakMap(), unit: new WeakMap(), miss: null, packs: {} };
const NOTR = '.law,.paper,.letter,.notebox,.snip,.ocr,.onote,.res b,.res .rh,nav#rl,.off .offh,.off dd,.rule,.its,.cat b,#kc,.lim td,.points,.proofline,pre,textarea,script,style,svg,.trnotes,[translate=no]', JOIN = { A: 1, B: 1, STRONG: 1, EM: 1, I: 1, CODE: 1 }, TRA = ['placeholder', 'aria-label', 'title', 'alt'];
const hasEn = t => /[A-Za-z]{2}/.test(t), joiner = e => JOIN[e.tagName] || (e.tagName === 'BUTTON' && e.classList.contains('lnk'));
/* number out, number in */
const lgKey = t => { const n = []; return [t.replace(/\s+/g, ' ').trim().replace(/\d+(?:,\d+)*(?:\.\d+)*/g, m => { n.push(m); return '#'; }), n]; };
const lgFill = (s, n, w) => { let i = 0; s = s.replace(/#(\d{1,2})?/g, (m, d) => (d ? n[d - 1] : n[i++]) ?? m); return w ? s.replace(/\{(\d)?\}/g, (m, d) => w[d ? d - 1 : w.i++] ?? '') : s; };
let lgFind = function (t) {
  if (TR.cache.has(t)) return TR.cache.get(t); const [k, n] = lgKey(t); let r = TR.pack[k]; if (r != null) r = lgFill(r, n);
  if (r == null) { const plain = t.replace(/\s+/g, ' ').trim(); if (plain.length < 600) for (const [re, out, kind] of TR.pats) { const m = plain.match(re); if (m) { const g = m.slice(1), w = g.filter((x, i) => kind[i] !== '#').map(x => lgDate(lgFindIn(x))), n2 = g.filter((x, i) => kind[i] === '#'); w.i = 0; r = lgFill(out, n2, w); break; } } }
  if (r == null && TR.miss && hasEn(k)) TR.miss.set(k, TR.at); if (TR.cache.size > 5000) TR.cache.clear(); TR.cache.set(t, r ?? null); return r ?? null;
};
const lgFindIn = t => hasEn(t) ? lgFind(t) ?? t : t;
/* a date that stands alone. A date inside an English sentence is left as it is. */
const lgDate = t => t.replace(/^(\s*\d{1,2} )(January|February|March|April|May|June|July|August|September|October|November|December)( \d{4}\s*)$/, (m, a, b, c) => TR.pack['month ' + b] ? a + TR.pack['month ' + b] + c : m);
const T = t => (TR.pack && t ? lgFind(String(t)) : null) ?? t;
const keepEdge = (o, s) => o.match(/^\s*/)[0] + s + o.match(/\s*$/)[0];
/* one piece of text */
function lgText(n) {
  const had = TR.node.get(n); if (had && had.out === n.data) return; if (!TR.pack || !hasEn(n.data) || /^\s*$/.test(n.data)) return;
  let out = lgFind(n.data); if (out == null) { const d = lgDate(n.data); if (d === n.data) return; out = d.trim(); }
  const p = n.parentNode; if (p && p.tagName === 'OPTION' && !p.hasAttribute('value')) { p.setAttribute('value', p.value); }
  const src = n.data; out = keepEdge(src, out); TR.node.set(n, { src, out }); n.data = out;
}
/* a sentence with links or bold words in it: translated whole, because the order of words changes */
function lgUnit(e) {
  const kids = [...e.childNodes], el = kids.filter(x => x.nodeType === 1 && x.tagName !== 'BR'); if (!el.length || !el.every(joiner) || !kids.some(x => x.nodeType === 3 && hasEn(x.data)) || !el.some(x => hasEn(x.textContent)) || el.some(x => [...x.children].some(y => y.tagName !== 'SVG' && y.tagName !== 'svg' && !JOIN[y.tagName]))) return false;
  const had = TR.unit.get(e); if (had && had.out === e.innerHTML) return true; if (kids.some(x => x.nodeType === 1 && x.tagName === 'BR')) return false;
  const key = kids.map(x => { if (x.nodeType === 3) return x.data; if (x.nodeType !== 1) return ''; const i = el.indexOf(x) + 1; return '<' + i + '>' + x.textContent + '</' + i + '>'; }).join('').replace(/<(\d)>/g, '\u0001$1\u0002').replace(/<\/(\d)>/g, '\u0003$1\u0002'), tag = s => s.replace(/\u0001(\d)\u0002/g, (m, d) => '<' + 'abcdefghi'[d - 1] + '>').replace(/\u0003(\d)\u0002/g, (m, d) => '</' + 'abcdefghi'[d - 1] + '>'), out = lgFind(tag(key)); if (out == null) return true; /* a sentence that is not in the pack stays whole, never half swapped */
  const src = e.innerHTML, parts = out.split(/(<([a-i])>.*?<\/\2>)/), nodes = []; for (let i = 0; i < parts.length; i += 3) { if (parts[i]) nodes.push(document.createTextNode(parts[i])); if (parts[i + 1]) { const x = el['abcdefghi'.indexOf(parts[i + 2])]; if (!x) return false; nodes.push([x, parts[i + 1].slice(3, -4)]); } }
  if (nodes.filter(Array.isArray).length !== el.length) { console.warn('language pack: a link is missing in', out); return false; }
  const lead = kids[0].nodeType === 3 ? kids[0].data.match(/^\s*/)[0] : '', last = kids[kids.length - 1], end = last.nodeType === 3 ? last.data.match(/\s*$/)[0] : '';
  const was = el.map(x => x.innerHTML); e.replaceChildren(...(lead ? [lead] : []), ...nodes.map(x => { if (!Array.isArray(x)) return x; x[0].textContent = x[1]; return x[0]; }), ...(end ? [end] : [])); TR.unit.set(e, { src: kids, was, el, html: src, out: e.innerHTML }); return true;
}
function lgAttrs(e) { for (const a of TRA) { const v = e.getAttribute(a); if (!v || !hasEn(v)) continue; const m = TR.attr.get(e) || {}; if (m[a] && m[a].out === v) continue; const out = TR.pack && lgFind(v); if (out != null) { m[a] = { src: v, out }; TR.attr.set(e, m); e.setAttribute(a, out); } } }
function lgWalk(root) {
  if (!TR.pack) return; if (root.nodeType === 3) { const p = root.parentElement; if (p && !p.closest(NOTR) && !lgUnit(p) && !(p.parentElement && joiner(p) && lgUnit(p.parentElement))) lgText(root); return; }
  if (root.nodeType !== 1 || root.closest(NOTR)) return; const go = e => { TR.at = e; if (e.matches(NOTR)) { if (e.tagName === 'TEXTAREA') lgAttrs(e); return; } lgAttrs(e); if (lgUnit(e)) { for (const c of e.children) lgAttrs(c); return; } for (const c of [...e.childNodes]) if (c.nodeType === 3) { TR.at = e; lgText(c); } else if (c.nodeType === 1) go(c); }; go(root);
}
/* back to English, in place, so nothing typed or drafted on the page is lost */
function lgUndo(root) {
  const back = TR.pack ? Object.fromEntries(Object.entries(TR.pack).filter(([k, v]) => !/[#{<]/.test(k)).map(([k, v]) => [v, k])) : {}, all = [root, ...root.querySelectorAll('*')];
  all.forEach(e => { const u = TR.unit.get(e); if (u && u.out === e.innerHTML) { u.el.forEach((x, i) => { x.innerHTML = u.was[i]; }); e.replaceChildren(...u.src); TR.unit.delete(e); } const m = TR.attr.get(e); if (m) { for (const a in m) if (e.getAttribute(a) === m[a].out) e.setAttribute(a, m[a].src); TR.attr.delete(e); } });
  const w = document.createTreeWalker(root, 4); while (w.nextNode()) { const n = w.currentNode, h = TR.node.get(n); if (h && h.out === n.data) n.data = h.src; else if (!n.parentElement.closest(NOTR) && back[n.data.trim()]) n.data = keepEdge(n.data, back[n.data.trim()]); TR.node.delete(n); }
}
const lgWatch = new MutationObserver(L => { if (!TR.pack) return; const seen = new Set(); L.forEach(m => { if (m.type === 'childList') m.addedNodes.forEach(n => seen.add(n)); else if (m.type === 'characterData') seen.add(m.target); else if (!m.target.closest(NOTR + ':not(textarea)')) lgAttrs(m.target); }); seen.forEach(n => { if (n.isConnected) lgWalk(n); }); lgWatch.takeRecords(); });
async function setLang(l, quiet) {
  if (!LNAMES[l]) l = 'en'; if (l !== 'en' && !TR.packs[l]) { try { const r = await fetch('lang/' + l + '.json?v=' + SITE.lv); if (!r.ok) throw new Error(r.status); TR.packs[l] = await r.json(); } catch (e) { console.error(e); l = TR.lang; $$('.langsel').forEach(s => { s.value = l; }); if (!quiet) { $('#live').textContent = 'The language could not be opened. Check the internet connection and try again.'; } return; } }
  lgWatch.disconnect(); if (TR.pack) { lgUndo(document.body); const h = TR.title; if (h && document.title === h.out) document.title = h.src; }
  TR.lang = l; TR.pack = TR.packs[l] || null; TR.cache.clear(); TR.pats = TR.pack ? Object.entries(TR.pack).filter(([k]) => k.includes('{}')).sort((a, b) => b[0].length - a[0].length).map(([k, v]) => { const p = k.split(/(\{\}|#)/); return [new RegExp('^' + p.map((x, i) => i % 2 ? (x === '#' ? '(\\d+(?:,\\d+)*(?:\\.\\d+)*)' : '(.+?)') : x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('') + '$'), v, p.filter((x, i) => i % 2)]; }) : [];
  document.documentElement.lang = l; document.documentElement.classList.toggle('ind', l !== 'en'); $$('.langsel').forEach(s => { s.value = l; }); try { localStorage.setItem('vakiliq-lang', l); } catch (e) { }
  if (TR.pack) { lgWalk(document.body); setTitle(document.title); lgWatch.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: TRA }); }
}
const setTitle = t => { const p = t.split(' | '), out = TR.pack ? p.map(x => T(x)).join(' | ') : t; TR.title = { src: t, out }; document.title = out; };
const langFirst = () => { const q = new URLSearchParams(location.search).get('lang'); let s = ''; try { s = localStorage.getItem('vakiliq-lang') || ''; } catch (e) { } return LNAMES[q] ? q : LNAMES[s] ? s : 'en'; };
const langBoot = () => { $$('.langsel').forEach(s => { s.onchange = () => setLang(s.value); }); const l = langFirst(); return l === 'en' ? Promise.resolve() : setLang(l, 1); };
