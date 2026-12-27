/* Kannada typed in an old font. Nudi, Baraha, Akruti and others draw Kannada shapes at the codes of Latin letters, so ಕರ್ನಾಟಕ is stored as PÀ£ÁðlPÀ.
   A Word file or pasted text then holds only those codes, and no AI can read them. This turns them into normal Kannada on this device.
   The steps follow the Kannada Legacy Encodings specification, section 5: https://github.com/openkannada/legacy-encodings */
const KNHI = '€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ', KNASP = { ಪ: 'ಫ', ಬ: 'ಭ', ಡ: 'ಢ', ದ: 'ಧ' }, KNV = '\u0CCD';
const knCode = c => { const o = c.codePointAt(0); if (o < 256) return o; if (o >= 0xF000 && o <= 0xF0FF) return o & 255; const i = KNHI.indexOf(c); return i < 0 ? -1 : 128 + i; }, knChar = n => n >= 128 && n < 160 ? KNHI[n - 128] : String.fromCharCode(n);
const isVow = c => /[\u0C85-\u0C94\u0CE0\u0CE1]/.test(c), isCon = c => /[\u0C95-\u0CB9\u0CDE]/.test(c), isSign = c => /[\u0CBE-\u0CCC\u0CD5\u0CD6\u0CE2\u0CE3]/.test(c), knPass = c => /[\s!-/:-@[-`{-~\u2010-\u2027\u0C80-\u0CFF\u0964\u0965\u200C\u200D]/.test(c);
const knTables = {};
function knTable(id) {
  if (knTables[id]) return knTables[id]; const map = new Map(); let long = 1;
  OLDKN[id].forEach(([codes, k, v]) => { const key = codes.match(/../g).map(x => String.fromCharCode(parseInt(x, 16))).join(''); map.set(key, { k: k.toLowerCase(), v, pref: k !== k.toLowerCase(), n: key.length }); long = Math.max(long, key.length); });
  const joins = []; map.forEach((e, key) => { if (e.k !== 's' || key.length < 2 || !isSign(e.v[0] || ' ')) return; const p = [...key].map(c => map.get(c)); if (!p.every(x => x && x.k === 's' && x.v && x.v !== KNV)) return; const j = p.map(x => x.v).join(''); if (j.normalize('NFC') !== e.v) joins.push([j, e.v]); });
  return knTables[id] = { map, long, joins, subs: new Set([...map.values()].filter(e => e.k === 'o' && e.v.length === 1 && !e.pref).map(e => e.v)) };
}
/* one syllable, put together from its shapes in the order Unicode wants. Returns the text and whether it is well formed. */
function knSyl(s, joins) {
  const L = s.letter; let end = L ? 1 : 0; while (end + 1 < L.length && L[end] === KNV && isCon(L[end + 1])) end += 2; if (end >= 3 && L[end - 2] === KNV && L[end - 1] === 'ರ') end -= 2;
  const fullRa = L.slice(0, end) === 'ರ' && s.ottu.length && !s.arka; let g = s.signs; joins.forEach(([a, b]) => { g = g.split(a).join(b); });
  const t = ((s.arka ? 'ರ' + KNV : '') + L.slice(0, 1) + (s.nukta ? '\u0CBC' : '') + L.slice(1, end) + (fullRa ? '\u200D' : '') + s.ottu.map(o => KNV + o).join('') + L.slice(end) + g + (s.vir ? KNV : '') + s.mods).normalize('NFC');
  const signs = [...t].filter(isSign).length, onV = L && isVow(L[0]), aaya = L === 'ಆ' && s.ottu.join('') === 'ಯ';
  return [t, !((s.base && !s.signed) || signs > 1 || (s.vir && signs) || (onV && (s.arka || s.signed || (s.ottu.length && !aaya))) || (s.nukta && (fullRa || !isCon(L[0] || ' '))) || /([\u0C81-\u0C83\u0CF1-\u0CF3])\1/.test(s.mods))];
}
/* reads text typed in one old font. bad counts the codes and syllables that make no sense in it. */
function knRead(text, id) {
  const T0 = knTable(id), src = [...text], C = src.map(knCode), S = C.map(c => c < 0 ? '\uFFFF' : String.fromCharCode(c)).join(''); let out = '', bad = 0, y = null, afterV = false;
  const find = i => { for (let n = Math.min(T0.long, S.length - i); n > 0; n--) { const e = T0.map.get(S.slice(i, i + n)); if (e) return e; } return null; };
  const close = () => { const fv = afterV; afterV = false; if (!y) return; if (fv && isCon(y.letter[0] || ' ')) { const lone = out.endsWith('ರ' + KNV) && !/[\u0CCD\u200D]$/.test(out.slice(0, -2)); if (lone || T0.subs.has(y.arka ? 'ರ' : y.letter[0])) out += '\u200C'; } const [t, ok] = knSyl(y, T0.joins); out += t + y.rej; if (!ok) bad++; y = null; };
  for (let i = 0; i < S.length;) {
    let e = find(i); if (e && !y && /\s/.test(C[i] < 0 ? src[i] : knChar(C[i]))) e = null;
    if (!e) { const c = C[i] < 0 ? src[i] : knChar(C[i]), nx = i + 1 < S.length && find(i + 1); close(); if (c === '0' && nx && /[lb]/.test(nx.k) && /[\u0C85-\u0CB9\u0CBE-\u0CCC\u0CD5\u0CD6\u0CDE-\u0CE3]$/.test(out)) out += '\u0C82'; else { if (!/\d/.test(c) && !knPass(c)) bad++; out += c; } i++; continue; }
    const raw = src.slice(i, i + e.n).join('');
    if (e.k === 'l' || e.k === 'b') { const was = !!y; close(); afterV = was && out.endsWith(KNV); y = { letter: e.v, base: e.k === 'b', signed: false, signs: '', vir: false, ottu: [], arka: false, nukta: false, mods: '', rej: '' }; }
    else if (e.k === 'i') { /* a mark that draws nothing */ } else if (e.k === 't') { close(); out += e.v; }
    else if (e.k === 'h') { if (y && KNASP[y.letter[0]]) y.letter = KNASP[y.letter[0]] + y.letter.slice(1); else bad += e.n; }
    else if (y) {
      let no = false;
      if (e.k === 's') { y.signed = true; if (e.v !== KNV) y.signs += e.v; else if (y.vir) no = true; else y.vir = true; }
      else if (e.k === 'o') { const c = [...e.v].filter(isCon); y.ottu.push(...c); if (e.v.length > c.length) { y.signed = true; y.signs += e.v.slice(c.length); } }
      else if (e.k === 'r') { if (y.arka) no = true; y.arka = true; } else if (e.k === 'm') y.mods += e.v; else if (e.k === 'n') { if (y.nukta) no = true; y.nukta = true; }
      if (no) { y.rej += raw; bad += e.n; }
    } else { bad++; const c = [...e.v].filter(isCon); out += (e.k === 's' || e.k === 'm') && e.v ? e.v : e.k === 'n' ? '\u0CBC' : e.k === 'o' ? c.map(x => KNV + x).join('') + e.v.slice(c.length) : raw; }
    i += e.n;
  }
  close(); return { text: out, bad };
}
/* An English word inside old-font text, such as "PWD" or "Tribunal", is left as it is. English words rarely make sense as Kannada shapes; the few that do are told by how they are written. */
const KNEN = /(?<![^\s\d.,:;()\/&-])[A-Za-z]{2,}(?![^\s\d.,:;()\/&-])/g, enShape = w => w !== 'CAQ' && /^([A-Z]?[a-z]{2,}|[A-Z]{3,}|CC|an|of|or|is|to|in|on|by|no|No|vs|Vs)$/.test(w), isEnWord = (w, id) => enShape(w) || (w !== 'CAQ' && knRead(w, id).bad > 0), noEn = t => t.replace(KNEN, w => enShape(w) ? '' : w);
const knHigh = t => (t.match(/[\u00a1-\u00ff\u0152-\u0192\u02c6\u2020\u2021\u2030\u20ac\u2122\uf080-\uf0ff]/g) || []).length;
/* Finds the lines typed in an old font and changes them. how: 'done', 'stuck' (an old font we have no table for), or '' when there are none.
   In 4,046 lines from Karnataka government papers, about half or more of the characters are such codes. English, or any European language, has far fewer. */
function fixOld(t) {
  const lines = t.split('\n'), old = lines.map(l => { const n = noEn(l).replace(/[\s\d.,:()_\/-]/g, '').length, h = knHigh(l); return h > 1 && h > n * .37; }), all = noEn(lines.filter((l, i) => old[i]).join('\n')); if (knHigh(all) < 4) return { text: t, how: '' };
  let best = null; for (const id of Object.keys(OLDKN)) { const r = knRead(all.slice(0, 4000), id), s = [r.bad, (r.text.match(/[A-Za-z]/g) || []).length, r.text.split(KNV).length]; if (!best || (s[0] - best.s[0] || s[1] - best.s[1] || s[2] - best.s[2]) < 0) best = { id, s }; }
  const id = best.id; if (best.s[0] > Math.min(all.length, 4000) * .04) return { text: t, how: 'stuck' };
  return { how: 'done', text: lines.map((l, i) => { if (!old[i]) return l; let o = '', at = 0; for (const m of l.matchAll(KNEN)) if (isEnWord(m[0], id)) { o += knRead(l.slice(at, m.index), id).text + m[0]; at = m.index + m[0].length; } return o + knRead(l.slice(at), id).text; }).join('\n') };
}
const OLDSAY = { done: 'This was typed in an old Kannada font, so it was changed to normal Kannada. Check the words below.', paste: 'The words you pasted were in an old Kannada font, so they were changed to normal Kannada. Check them.', stuck: 'This looks typed in an old font that VakilIQ cannot read. Save the file as a PDF and upload that, or upload a clear photo.' };
/* the same for words pasted into any box */
document.addEventListener('paste', e => {
  const b = e.target; if (!b || !(b.tagName === 'TEXTAREA' || (b.tagName === 'INPUT' && /^(text|search)$/.test(b.type))) || b.readOnly || b.disabled) return;
  const r = fixOld((e.clipboardData && e.clipboardData.getData('text/plain') || '').replace(/\r/g, '')), old = b.nextElementSibling && b.nextElementSibling.matches('.oldkn') ? b.nextElementSibling : null; if (old) old.remove(); if (!r.how) return;
  if (r.how === 'done') { e.preventDefault(); if (!document.execCommand('insertText', false, r.text)) { b.setRangeText(r.text, b.selectionStart, b.selectionEnd, 'end'); b.dispatchEvent(new Event('input', { bubbles: true })); } }
  const p = document.createElement('p'); p.className = 'oldkn note' + (r.how === 'stuck' ? ' warn' : ''); p.setAttribute('role', 'status'); p.textContent = r.how === 'stuck' ? OLDSAY.stuck : OLDSAY.paste; b.after(p);
});
