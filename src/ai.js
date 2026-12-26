/* Case study and AI usage. Website version only.
   The AI sees only the sections this page sends it. Every point it returns is checked here against those sections before it is shown. */
const AIURL = SITE.supabaseUrl + '/functions/v1/ai-help', CUT = '2024-07-01';
const AIWHY = {
  signin: 'Your sign-in has ended. Sign in again.', nobody: 'Confirm your email first, then try again.', short: 'Write a little more. Two or three facts are enough to start.', long: 'That is too long. Keep the facts under 8,000 characters.',
  person_limit: 'You have used all your AI drafts for today. More open at midnight.', everyone_limit: 'Today’s limit for the whole site has been reached. More open at midnight.', off: 'AI is switched off at the moment.',
  credit: 'The AI account has run out of credit.', key: 'The AI account refused the request.', nokey: 'AI is not connected yet.', busy: 'The AI service is busy. Try again in a minute.', slow: 'The AI took too long. Try again.', unread: 'The AI’s answer came back incomplete. Try again.', expired: 'This took too long and has expired. Start again.'
};
async function aiCall(body) {
  const { data } = await SB.auth.getSession(); if (!data.session) throw { say: AIWHY.signin };
  let r; try { r = await fetch(AIURL, { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token, apikey: SITE.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch (e) { throw { say: 'We could not reach the AI service. Check your connection and try again.' }; }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw { say: AIWHY[j.error] || AIWHY.busy, code: j.error }; return j;
}
/* ---------- the facts ---------- */
/* Kannada and Hindi papers: their digits are written as 0 to 9 before anything is checked, hidden or sent */
const INDIC = /[\u0900-\u097F\u0C80-\u0CFF]/, indDig = t => t.replace(/[\u0966-\u096F\u0CE6-\u0CEF]/g, c => c.charCodeAt(0) % 16 - 6), indLetters = t => (t.match(/[\u0904-\u0939\u0C85-\u0CB9]/g) || []).length;
const aiMask = t => indDig(t).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email removed]').replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, '[PAN removed]').replace(/\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g, '[ID number removed]').replace(/(^|[^\d,.])(\+?91[ -]?)?[6-9]\d{4}[ -]?\d{5}\b/g, '$1[phone removed]');
const aiFacts = t => aiMask(t).split(/\n+/).map(x => x.replace(/^\s*(?:[-•*]|\d{1,2}[.)])\s+/, '').trim()).filter(Boolean).flatMap(x => x.length > 420 ? x.split(/(?<=[.!?।])\s+(?=[^\s])/) : [x]).slice(0, 80);
/* ---------- finding the sections in this library ---------- */
function aiAct(name) {
  const s = ' ' + name.toLowerCase().replace(/[’`]/g, "'") + ' '; for (const [a, re] of ALIAS) if (re.test(s) && ACT[a]) return a;
  const y = (s.match(/\b(1[89]|20)\d{2}\b/) || [])[0], w = s.replace(/\b\d{4}\b/g, ' ').replace(/[^a-z ]/g, ' ').split(/\s+/).filter(x => x && !/^(the|act|of|and|in|for)$/.test(x)); if (!w.length) return null;
  const l = Object.values(ACT).filter(a => { const t = a.title.toLowerCase(); return w.every(x => t.includes(x)) && (!y || a.year == y || a.title.includes(y)) && !/amendment|repeal/.test(t); }).sort((a, b) => (a.w - b.w) || (a.title.length - b.title.length)); return l.length ? l[0].id : null;
}
const aiSec = (id, n) => { const x = String(n).replace(/^(section|article|sec|art|s)\.?\s*/i, '').replace(/\(.*$/, '').trim().toLowerCase(); return x && ACT[id].list.find(e => (e.n || '').toLowerCase().replace('-', '') === x.replace('-', '') || e.slug === x); };
const aiClean = t => t.replace(/\d{1,3}\s?\[/g, '').replace(/[\[\]]/g, '').replace(/\*{3,}/g, ' ').replace(/[ \t]+/g, ' ').trim();
/* first: rules of the CPC (such as 7-1) and sections (such as A1963-47:38) that this kind of draft always needs */
async function aiSources(found, date, first = []) {
  const refs = [], add = r => { if (r && !refs.includes(r)) refs.push(r); }, crim = new Set(OLDS.concat(NEWS)); let old = 0;
  const pick = r => { const [id] = R(r); if (!crim.has(id)) return add(r); const m = mapFor(r); if (OLDS.includes(id)) { old = 1; if (!date || date < CUT) add(r); m.forEach(x => add(x.nr)); if (date >= CUT && !m.some(x => x.nr)) add(r); } else { add(r); if (date && date < CUT) m.forEach(x => add(x.or)); } };
  first = first.slice(); first.filter(r => r.includes(':')).forEach(add);
  /* an article of the Limitation Act's Schedule is not a section of that Act */
  const art = s => { const m = /limitation/i.test(s.act) && /(art|sch)[^\d]*(\d{1,3})/i.exec(s.section); return m && limr('L' + +m[2]) ? 'L' + +m[2] : ''; };
  found.sections.forEach(s => { const lk = art(s); if (lk) { if (!first.includes(lk)) first.push(lk); return; } const id = aiAct(s.act), e = id && aiSec(id, s.section); if (e) pick(id + ':' + e.slug); });
  const cr = refs.some(r => crim.has(R(r)[0])); if (cr && (!date || date < CUT)) ['A2023-45:358', 'A2023-46:531'].forEach(add);
  const acts = new Set(refs.map(r => R(r)[0])), top = refs.length;
  found.words.forEach(w => { let n = 0; for (const e of search(w, 12).secs) { if (n >= 2 || refs.length >= top + 8) break; if (e.w || ACT[e.id].rep || !(acts.has(e.id) || (acts.size < 3 && KEY_ACTS.includes(e.id)))) continue; const r = e.id + ':' + e.slug; if (!refs.includes(r)) { refs.push(r); n++; } } });
  const out = []; let size = 0; first.filter(r => !r.includes(':')).forEach(k => { const r = cpcr(k); size += r.t.length; out.push({ id: 'S' + (out.length + 1), r: k, name: r.name, words: r.h + '\n' + r.t }); });
  for (const r of refs.slice(0, 34)) { const s = await getSec(r); if (!s || !s.text.trim()) continue; const words = (s.auto ? '' : s.h + '\n') + aiClean(s.text).slice(0, 7000); if (size + words.length > 62000) continue; size += words.length; out.push({ id: 'S' + (out.length + 1), ref: r, name: (SHORT[s.id] || s.act.title) + ', ' + unit(s.id).toLowerCase() + ' ' + s.n, words }); }
  const used = new Set(out.map(x => x.ref)); JUDGMENTS.filter(j => j.points.length > 1 && j.laws.some(l => used.has(l))).slice(0, 2).forEach(j => out.push({ id: 'S' + (out.length + 1), j: j.id, name: 'VakilIQ’s note on ' + j.name + ', ' + j.court + ', ' + j.cite, words: j.points.map(p => p[0]).join('\n') }));
  return out;
}
/* ---------- the checks ---------- */
const aiNorm = t => ' ' + indDig(t.normalize('NFC')).toLowerCase().replace(/[’‘'`\u200c\u200d]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim() + ' ';
const NUMW = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, eighteen: 18, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, twice: 2, first: 1, second: 2, third: 3 };
const TENS = /\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](one|two|three|four|five|six|seven|eight|nine)\b/gi;
/* number words and months in Kannada and Hindi, so that a fact given in them supports the same number or month in English */
const INNUM = {}, INMON = {};
Object.entries({ 1: 'ಒಂದು एक', 2: 'ಎರಡು ಇಬ್ಬರು दो', 3: 'ಮೂರು ಮೂವರು तीन', 4: 'ನಾಲ್ಕು ನಾಲ್ವರು चार', 5: 'ಐದು पांच पाँच', 6: 'ಆರು छह छः छ', 7: 'ಏಳು सात', 8: 'ಎಂಟು आठ', 9: 'ಒಂಬತ್ತು नौ', 10: 'ಹತ್ತು दस', 11: 'ಹನ್ನೊಂದು ग्यारह', 12: 'ಹನ್ನೆರಡು बारह', 13: 'ಹದಿಮೂರು तेरह', 14: 'ಹದಿನಾಲ್ಕು चौदह', 15: 'ಹದಿನೈದು पंद्रह पन्द्रह', 16: 'ಹದಿನಾರು सोलह', 18: 'ಹದಿನೆಂಟು अठारह', 20: 'ಇಪ್ಪತ್ತು बीस', 21: 'ಇಪ್ಪತ್ತೊಂದು इक्कीस', 24: 'ಇಪ್ಪತ್ತನಾಲ್ಕು चौबीस', 25: 'ಇಪ್ಪತ್ತೈದು पच्चीस', 30: 'ಮೂವತ್ತು तीस', 40: 'ನಲವತ್ತು चालीस', 45: 'ನಲವತ್ತೈದು पैंतालीस', 50: 'ಐವತ್ತು पचास', 60: 'ಅರವತ್ತು साठ', 70: 'ಎಪ್ಪತ್ತು सत्तर', 80: 'ಎಂಬತ್ತು अस्सी', 90: 'ತೊಂಬತ್ತು नब्बे', 100: 'ನೂರು सौ', 1000: 'ಸಾವಿರ हजार हज़ार' }).forEach(([n, w]) => w.split(' ').forEach(x => { x = x.normalize('NFC'); INNUM[x] = +n; if (/ು$/.test(x)) INNUM[x.slice(0, -1) + 'ನೇ'] = +n; }));
Object.entries({ january: 'ಜನವರಿ जनवरी', february: 'ಫೆಬ್ರವರಿ ಫೆಬ್ರುವರಿ फरवरी फ़रवरी', march: 'ಮಾರ್ಚ್ ಮಾರ್ಚಿ मार्च', april: 'ಏಪ್ರಿಲ್ ಎಪ್ರಿಲ್ अप्रैल', may: 'ಮೇ मई', june: 'ಜೂನ್ जून', july: 'ಜುಲೈ जुलाई', august: 'ಆಗಸ್ಟ್ ಆಗಷ್ಟ್ अगस्त', september: 'ಸೆಪ್ಟೆಂಬರ್ ಸೆಪ್ಟಂಬರ್ सितंबर सितम्बर', october: 'ಅಕ್ಟೋಬರ್ ಅಕ್ಟೋಬರ अक्टूबर अक्तूबर', november: 'ನವೆಂಬರ್ ನವಂಬರ್ नवंबर नवम्बर', december: 'ಡಿಸೆಂಬರ್ ಡಿಸಂಬರ್ दिसंबर दिसम्बर' }).forEach(([m, w]) => w.split(' ').forEach(x => { INMON[x.normalize('NFC')] = m; }));
const inWords = t => INDIC.test(t) ? t.normalize('NFC').replace(/[\u200c\u200d]/g, '').match(/[\u0900-\u0963\u0C80-\u0CE5]+/g) || [] : [];
const EMON = 'january february march april may june july august september october november december'.split(' ');
/* the months a text gives: by name, in short, in Kannada or Hindi, or in a date such as 10.12.2026 */
const aiMonths = t => { const o = new Set(), low = indDig(t).toLowerCase(); EMON.forEach(m => { if (low.includes(m)) o.add(m); }); inWords(t).forEach(w => { const k = Object.keys(INMON).find(x => w.startsWith(x)); if (k) o.add(INMON[k]); }); for (const m of low.matchAll(/(?<![\d.\/-])\d{1,2}([.\/-])(\d{1,2})\1(?:\d{4}|\d{2})(?!\d)/g)) if (EMON[m[2] - 1]) o.add(EMON[m[2] - 1]); for (const m of low.matchAll(/\d(?:st|nd|rd|th)?[\s,.-]*(jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)(?:t)?\b/g)) o.add(EMON.find(x => x.startsWith(m[1]))); return o; };
const engDate = t => { const W = inWords(t); return indDig(W.reduce((s, w) => { const m = INMON[w]; return m ? s.normalize('NFC').replace(new RegExp(w.split('').join('[\u200c\u200d]*') + '[\u200c\u200d]*'), m[0].toUpperCase() + m.slice(1)) : s; }, t)); };
const aiNums = t => { const o = new Set(), s = indDig(t).toLowerCase().replace(/(\d),(?=\d)/g, '$1'); (s.match(/\d+/g) || []).forEach(n => o.add(+n)); s.replace(TENS, (m, a, b) => { o.add(NUMW[a] + NUMW[b]); return ' '; }).split(/[^a-z]+/).forEach(w => { if (NUMW[w]) o.add(NUMW[w]); }); inWords(t).forEach(w => { if (INNUM[w]) o.add(INNUM[w]); }); return o; };
const MONTHS = /\b(january|february|march|april|june|july|august|september|october|november|december)\b/g;
const CASEY = /\b(?:v\.|vs\.?|versus)\s+[A-Z]|\b(?:AIR|SCC|SCR|INSC|SCALE|CrLJ)\b/;
/* true when a sentence holds nothing (number, month, case or section) that the facts and the given sources do not */
let AINAMES = '';
function aiPlain(t, facts, src) {
  if (!t) return true; const known = facts.join(' ') + ' ' + AINAMES + ' ' + (src ? src.name + ' ' + src.words : ''), k = aiNums(known), mons = aiMonths(known);
  if (CASEY.test(t) && !(src && src.j)) return false;
  for (const m of t.toLowerCase().match(MONTHS) || []) if (!mons.has(m)) return false;
  const s = t.replace(/\b[FS]\d+\b/g, ' ').replace(TENS, (m, a, b) => ' ' + (NUMW[a.toLowerCase()] + NUMW[b.toLowerCase()]) + ' '); for (const n of indDig(s).replace(/(\d),(?=\d)/g, '$1').match(/\d+/g) || []) if (!k.has(+n)) return false;
  return true;
}
function aiCheck(o, src, facts) {
  AINAMES = src.map(s => s.name).join(' '); let asked = 0, cut = 0; const by = Object.fromEntries(src.map(s => [s.id, s])), F0 = l => [...new Set((l || []).map(Number))].filter(n => n >= 1 && n <= facts.length);
  const quoted = (id, q) => { const s = by[id], n = aiNorm(q || ''); return s && n.trim().split(' ').length >= 4 && aiNorm(s.words).includes(n) ? s : null; };
  const law = (l, more) => (l || []).filter(x => { asked++; const s = quoted(x.source, x.quote), f = F0(x.facts), ok = s && aiPlain(x.point + ' ' + (x.why || ''), facts, s) && x.point && x.why; if (!ok) { cut++; return false; } x.facts = f; return more ? more(x) : true; });
  if (o.summary) asked++; const out = { summary: aiPlain(o.summary, facts) ? o.summary : (cut++, ''), dates: (o.dates || []).filter(d => { asked++; const ok = facts[d.fact - 1] && aiPlain(d.when + ' ' + d.event, facts); if (!ok) cut++; return ok; }) };
  out.issues = law(o.issues); out.prove = law(o.prove, x => { if (x.state === 'shown' && !x.facts.length) x.state = 'missing'; return true; }); out.helps = law(o.helps); out.check = law(o.check);
  out.against = law(o.against, x => { const s = quoted(x.answer_source, x.answer_quote), f = F0(x.answer_facts); if (!x.answer || !(s || f.length) || !aiPlain(x.answer, facts, s)) { if (x.answer) { asked++; cut++; } x.answer = ''; x.answer_facts = []; x.answer_source = x.answer_quote = ''; } else { x.answer_facts = f; if (!s) x.answer_source = x.answer_quote = ''; } return true; });
  out.papers = (o.papers || []).filter(x => { asked++; x.facts = F0(x.facts); const ok = x.facts.length && x.point && aiPlain(x.point + ' ' + x.why, facts); if (!ok) cut++; return ok; });
  out.ask = (o.ask || []).filter(x => { asked++; x.facts = F0(x.facts); const s = quoted(x.source, x.quote); if (!s) x.source = x.quote = ''; const ok = x.point && (s || x.facts.length) && aiPlain(x.point + ' ' + (x.why || ''), facts, s); if (!ok) cut++; return ok; });
  out.search = (o.search || []).filter(x => typeof x === 'string' && !CASEY.test(x)).slice(0, 4); return { out, asked, cut };
}
/* everything that states or rests on law goes to the second checker */
function aiItems(o) {
  const l = o.summary ? [{ id: 'summary', claim: o.summary, why: 'A summary of the facts only', facts: 'all', source: '', quote: '' }] : [], put = (k, i, x, a) => l.push({ id: k + i + (a ? 'a' : ''), claim: a ? x.answer : x.point + (x.state ? ' (marked ' + x.state + ')' : ''), why: a ? 'Answer to: ' + x.point : x.why, facts: (a ? x.answer_facts : x.facts).map(n => 'F' + n).join(', '), source: a ? x.answer_source : x.source, quote: a ? x.answer_quote : x.quote });
  ['issues', 'prove', 'helps', 'against', 'check', 'ask', 'papers'].forEach(k => o[k].forEach((x, i) => { put(k, i, x); if (x.answer) put(k, i, x, 1); })); return l;
}
function aiVerdicts(o, v) {
  const ok = new Set(v.filter(x => x.ok === true).map(x => String(x.item).replace(/^item\s*/i, '').trim())); let cut = 0; if (o.summary && !ok.has('summary')) { o.summary = ''; cut++; }
  ['issues', 'prove', 'helps', 'against', 'check', 'ask', 'papers'].forEach(k => { o[k] = o[k].filter((x, i) => { if (!ok.has(k + i)) { cut++; return false; } if (x.answer && !ok.has(k + i + 'a')) { cut++; x.answer = ''; x.answer_facts = []; x.answer_source = x.answer_quote = ''; } return true; }); }); return cut;
}
/* ---------- showing it ---------- */
const aiHost = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } };
/* where the words can be read outside VakilIQ */
function aiSite(s) {
  if (s.r) { const r = cpcr(s.r); return ext(cpcPage(r), (r.lim ? 'Limitation Act on the High Court of Tripura’s site, page ' : 'Government of Maharashtra reprint of the Code, page ') + r.p); }
  if (s.j) { const j = JUDGMENTS.find(x => x.id === s.j); return ext(j.url, 'Official judgment, ' + aiHost(j.url)); }
  const [id] = R(s.ref), a = ACT[id], P = SEC_PROOF[s.ref]; if (GAZETTE[id]) return ext(GAZETTE[id] + (P ? '#page=' + proofParts(P[0])[1] : ''), 'Gazette of India, egazette.gov.in' + (P ? ', page ' + proofParts(P[0])[1] : ''));
  if (a.w) return ext(a.pdf || a.url, 'Source PDF, ' + aiHost(a.pdf || a.url)); return (INDIACODE[id] ? ext(INDIACODE[id], 'India Code, ' + aiHost(INDIACODE[id])) + ' ' : '') + '<a class="lnk" href="#/record/' + s.ref.replace(/\//g, '~') + '">VakilIQ library record ' + recNo(s.ref) + '</a>, ' + (recStatus(s.ref).ok ? 'compared with an official print' : 'not yet compared with an official print');
}
const aiRef = s => '<a class="lnk" href="' + (s.j ? '#/judgment/' + s.j : s.r ? (s.r[0] === 'L' ? '#/limitation/' + s.r.slice(1) : '#/cpc-rules/' + s.r) : href(s.ref)) + '">' + esc(s.name) + '</a>';
const aiNote = 'This is a study aid, not legal advice.';
let CASE = null, AIBUSY = false;
const SAMPLE = typeof AISAMPLE === 'object' ? AISAMPLE : null;
function aiBrief(c) {
  const by = Object.fromEntries(c.src.map(s => [s.id, s])), o = c.out, used = new Set();
  const say = s => esc(s).replace(/\bF(\d{1,2})\b/g, (m, n) => c.facts[n - 1] ? '<a class="fl" href="#" data-fact="' + n + '">fact ' + n + '</a>' : m).replace(/\bS(\d{1,2})\b/g, (m, n) => by['S' + n] ? esc(by['S' + n].name) : m);
  const proof = (id, q, f) => { const s = by[id]; if (s) used.add(id); return '<dl class="pf">' + (s ? '<dt>' + (s.j ? 'The note says' : 'The law says') + '</dt><dd><q>' + esc(q) + '</q></dd><dt>Source</dt><dd>' + aiRef(s) + '<br>' + aiSite(s) + '</dd>' : '') + (f && f.length ? '<dt>Your facts</dt><dd>' + f.map(n => '<a class="fl" href="#" data-fact="' + n + '" title="' + esc(c.facts[n - 1]) + '">Fact ' + n + '</a>').join(', ') + '</dd>' : '') + '</dl>'; };
  const item = (x, tag) => '<li class="it"><p class="pt">' + say(x.point) + (tag || '') + '</p>' + (x.why ? '<p class="wy"><b>Why:</b> ' + say(x.why) + '</p>' : '') + proof(x.source, x.quote, x.facts) + '</li>';
  const ST = { shown: ['ok', 'Your facts support this'], disputed: ['', 'Likely to be disputed'], missing: ['warn', 'Not shown yet'] }; let n = 0;
  const sec = (h, p, body) => body ? '<section class="bs"><h2><span>' + (++n) + '</span> ' + h + '</h2>' + (p ? '<p class="muted">' + p + '</p>' : '') + body + '</section>' : '', list = (l, f) => l.length ? '<ol class="its">' + l.map(f || (x => item(x))).join('') + '</ol>' : '';
  const parts = [
    sec('The case', 'From your facts only.', '<p class="sum">' + say(o.summary || c.facts[0]) + '</p>' + (o.dates.length ? '<table class="dts"><tbody>' + o.dates.map(d => '<tr><th scope="row">' + esc(d.when) + '</th><td>' + esc(d.event) + ' <a class="lnk" href="#" data-fact="' + d.fact + '">Fact ' + d.fact + '</a></td></tr>').join('') + '</tbody></table>' : '')),
    sec('What the court will have to decide', '', list(o.issues)),
    sec('What has to be proved', '', list(o.prove, x => item(x, ' <span class="tag ' + ST[x.state][0] + '">' + ST[x.state][1] + '</span>'))),
    sec('What helps you', '', list(o.helps)),
    sec('What the other side will say', '', list(o.against, x => item(x).replace('</li>', '<div class="ans"><b>Your answer:</b> ' + (x.answer ? say(x.answer) + proof(x.answer_source, x.answer_quote, x.answer_facts) : 'Nothing in your facts or these sections answers this yet.') + '</div></li>'))),
    sec('What to do in time', 'Time limits, notices, courts and procedure.', list(o.check)),
    sec('Papers and witnesses to collect', 'Named or pointed to in your facts.', list(o.papers)),
    sec('What to ask your client', '', list(o.ask))];
  const off = [...used].map(i => by[i]).filter(s => s.ref && R(s.ref)[0] === 'A2023-45').flatMap(s => offFor(s.ref)).filter(r => r[4]).slice(0, 8), js = [...new Set(c.src.filter(s => s.j).map(s => s.j))].map(i => JUDGMENTS.find(j => j.id === i));
  parts.push(sec('Arrest, bail and court', 'Printed straight from the First Schedule of the BNSS. The AI did not write this.', off.map(r => offRow(r)).join('')));
  parts.push(sec('Judgments', 'The AI has not searched case law and is not allowed to name cases. <a class="lnk" href="#/judgment/pooja">Why this matters</a>', caseBox + (js.length ? '<h3>With page images, on the same sections</h3>' + js.map(jItem).join('') : '') + (o.search.length ? '<h3>Words to search with</h3><p class="sw">' + o.search.map(x => '<span>' + esc(x) + '</span>').join('') + '</p><p>' + ext('https://judgments.ecourts.gov.in/', 'Search judgments on eCourts') + '</p>' : '')));
  const gone = c.asked - c.kept;
  return '<div class="ck"><h2>How this was checked</h2><ul><li>The AI was given ' + c.src.length + ' sources from this library, listed at the end. It cannot search the internet from here.</li><li>The words under “The law says” were matched against the section, word for word.</li><li>Points with a number, month or case name found in neither your facts nor the section were removed.</li><li>' + (c.second ? 'A second AI check read each point against its section and removed those the words did not support.' : '<strong>The second AI check did not finish.</strong> Read each point against its section with extra care.') + '</li></ul><p><b>' + c.kept + ' of ' + c.asked + ' points passed.</b> ' + (gone ? gone + (gone === 1 ? ' was' : ' were') + ' removed.' : 'None had to be removed.') + '</p></div>' +
    '<section class="bs"><h2>Your facts</h2><ol class="fx">' + c.facts.map((f, i) => '<li id="fact' + (i + 1) + '">' + esc(f) + '</li>').join('') + '</ol></section>' + parts.join('') +
    '<section class="bs"><h2>Every source the AI was given</h2><ul class="sl">' + c.src.map(s => '<li>' + aiRef(s) + (used.has(s.id) ? ' <span class="tag ok">Used</span>' : '') + '<small>' + aiSite(s) + '</small></li>').join('') + '</ul></section><p class="muted">Written by AI (' + esc(c.model) + ', through AI Credits) on ' + esc(c.on) + '. It can still miss things or read a section wrongly. ' + aiNote + ' Read each section, and check the official copy, before you use any of this.</p>';
}
function aiText(c) {
  const by = Object.fromEntries(c.src.map(s => [s.id, s])), o = c.out, L = []; const url = s => (aiSite(s).match(/href="([^"]+)"/) || ['', ''])[1].replace(/&amp;/g, '&').replace(/^#/, location.origin + location.pathname + '#'), plain = s => s.replace(/\bF(\d{1,2})\b/g, 'fact $1').replace(/\bS(\d{1,2})\b/g, (m, n) => by['S' + n] ? by['S' + n].name : m);
  const it = (x, i, t) => { L.push((i + 1) + '. ' + (t ? '[' + t + '] ' : '') + plain(x.point)); if (x.why) L.push('   Why: ' + plain(x.why)); if (x.facts && x.facts.length) L.push('   Facts relied on: ' + x.facts.join(', ')); const s = by[x.source]; if (s) L.push('   The law says: “' + x.quote + '”', '   Source: ' + s.name + '. ' + url(s)); if ('answer' in x) { L.push('   Answer: ' + (plain(x.answer) || 'Nothing in the facts or these sections answers this yet.')); const a = by[x.answer_source]; if (a) L.push('   Answer rests on: “' + x.answer_quote + '” ' + a.name + '. ' + url(a)); } };
  const sec = (h, l, f) => { if (!l.length) return; L.push('', h.toUpperCase()); l.forEach(f || ((x, i) => it(x, i))); };
  L.push('CASE STUDY', 'Prepared with VakilIQ on ' + c.on + '. ' + aiNote, '', 'FACTS GIVEN'); c.facts.forEach((f, i) => L.push((i + 1) + '. ' + f)); if (o.summary) L.push('', 'THE CASE', plain(o.summary));
  sec('Dates', o.dates, d => L.push(d.when + ': ' + d.event + ' (fact ' + d.fact + ')')); sec('What the court will have to decide', o.issues); sec('What has to be proved', o.prove, (x, i) => it(x, i, { shown: 'facts support this', disputed: 'likely disputed', missing: 'not shown yet' }[x.state])); sec('What helps', o.helps); sec('What the other side will say', o.against); sec('What to do in time', o.check); sec('Papers and witnesses to collect', o.papers); sec('What to ask the client', o.ask); sec('Words to search judgments with', o.search, x => L.push('- ' + x));
  L.push('', 'Written by AI (' + c.model + '). ' + c.kept + ' of ' + c.asked + ' points passed the source checks' + (c.second ? '' : ', and the second AI check did not finish') + '. The AI has not searched case law. Read each section and check the official copy before use.'); return L.join('\n');
}
const AISIDES = ['Complainant or victim', 'Accused', 'Plaintiff or petitioner', 'Defendant or respondent', 'Not decided yet'], AILANG = [['en-IN', 'English'], ['hi-IN', 'Hindi'], ['kn-IN', 'Kannada'], ['ta-IN', 'Tamil'], ['te-IN', 'Telugu'], ['mr-IN', 'Marathi'], ['ml-IN', 'Malayalam'], ['bn-IN', 'Bengali']];
const AIDEMO = ['Our client runs a small furniture workshop in Bengaluru. On 12 August 2024 a man who said he was the purchase manager of a hotel ordered furniture worth Rs 8,40,000.', 'He sent a purchase order by email from an address that looked like the hotel’s and paid Rs 50,000 as advance by UPI.', 'He promised the balance within 7 days of delivery and gave a cheque for Rs 7,90,000 dated 5 September 2024.', 'The goods were delivered on 28 August 2024 to a godown, not to the hotel, on his instructions sent by WhatsApp.', 'The cheque was returned unpaid on 9 September 2024 with the remark funds insufficient.', 'The hotel says it never employed him and never placed the order.', 'Our client complained at the police station on 20 September 2024 but no FIR has been registered. The police said it is a civil dispute.', 'Our client has the emails, the WhatsApp messages, the delivery challan signed by a driver, and the cheque with the return memo. No legal notice has been sent.'];
const MODELN = { 'anthropic/claude-opus-5.5': 'Claude Opus 5.5', 'anthropic/claude-opus-5.6': 'Claude Opus 5.6', 'anthropic/claude-sonnet-5.6': 'Claude Sonnet 5.6', 'anthropic/claude-haiku-5.5': 'Claude Haiku 5.5' };
async function aiRun(f, tell) {
  const date = f.date || '', facts = aiFacts(f.text), side = f.side; if (facts.join(' ').length < 40) throw { say: AIWHY.short }; if (facts.join(' ').length > 8000) throw { say: AIWHY.long };
  const base = { side, date, facts }; tell(1, 'Finding the sections that apply'); await loadLib(); const found = await aiCall({ step: 'find', ...base, state: f.state });
  tell(2, 'Reading those sections in the library'); const src = await aiSources(found, date); if (!src.length) throw { say: 'No section in this library matched these facts, so nothing was written. Add more detail and try again.' };
  tell(3, 'Preparing the brief from ' + src.length + ' sources. This is the longest step'); const send = s => ({ id: s.id, name: s.name, words: s.words }), w = await aiCall({ step: 'write', run: found.run, ...base, sources: src.map(send) });
  const { out, asked, cut } = aiCheck(w.notes, src, facts); let gone = cut, second = false; const items = aiItems(out);
  if (items.length) { tell(4, 'Checking every point against its section'); const need = new Set(items.map(x => x.source).filter(Boolean)); try { const v = await aiCall({ step: 'check', run: found.run, ...base, sources: src.filter(s => need.has(s.id)).map(send), items }); gone += aiVerdicts(out, v.verdicts); second = true; } catch (e) { console.error(e); } }
  return { facts, side, date, src, out, asked, kept: asked - gone, second, model: MODELN[w.model] || w.model, on: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) };
}
let AIFORM = { side: AISIDES[0], date: '', text: '' };
AV['case-study'] = async show => {
  await loadLib(); if (show === 'example' && SAMPLE) CASE = Object.assign({ sample: 1 }, SAMPLE);
  const talk = window.SpeechRecognition || window.webkitSpeechRecognition;
  page('Case study', '<div class="wrap body csw">' + aiTabs('case-study') + '<h1 tabindex="-1">Case study</h1><p class="lead">Write down what happened. You get a working brief: what the court must decide, what has to be proved, what helps, what the other side will say and what to do in time. Every suggestion shows your fact, the words of the law and where to read them.</p>' +
    '<form id="cs" class="csf"><div class="two"><label>You act for<select name="side">' + AISIDES.map(s => '<option' + (s === AIFORM.side ? ' selected' : '') + '>' + s + '</option>').join('') + '</select></label><label>When did it happen?<input type="date" name="date" value="' + esc(AIFORM.date) + '"><small>Decides between the old and new criminal laws. Leave empty if you are not sure.</small></label>' + stateField(AIFORM) + '</div>' +
    '<label for="cst">What happened</label><textarea id="cst" name="text" rows="11" maxlength="8000" required aria-describedby="csh">' + esc(AIFORM.text) + '</textarea><small id="csh">Put each fact on its own line. Give dates, amounts, who said what, and which papers exist.</small>' +
    '<div class="actions">' + (talk ? '<button type="button" class="btn small outline" id="csm" aria-pressed="false">Speak</button><label class="vh" for="csl">Language you will speak</label><select id="csl">' + AILANG.map(([a, b]) => '<option value="' + a + '">' + b + '</option>').join('') + '</select>' : '') + '<button type="button" class="lnk" id="csd">Fill in a made-up case</button>' + (SAMPLE ? '<a class="lnk" href="#/case-study/example">See a finished example</a>' : '') + '</div>' +
    '<div class="note warn"><strong>Leave out names and anything that identifies your client.</strong> Your text goes to AI Credits and Anthropic, who process it outside India. VakilIQ does not keep it. Phone numbers, emails, PAN and Aadhaar numbers are removed before it is sent, but names are not. <a href="#/privacy">Privacy</a></div>' +
    '<label class="tick"><input type="checkbox" name="ok" required> <span>I have left out names and confidential details.</span></label><button class="btn">Prepare the brief</button><p class="muted" id="csu"></p><div class="fmsg" role="status" aria-live="polite"></div></form><div id="cso"></div></div>');
  const f = $('#cs'), o = $('#cso'), msg = $('.fmsg', f), keepf = () => { AIFORM = { side: f.side.value, date: f.date.value, text: f.text.value, state: f.state.value }; };
  const draw = () => { if (!CASE) { o.innerHTML = ''; return; } o.innerHTML = '<div class="bar"><div class="actions"><button class="btn small" id="cc">Copy</button><button class="btn small outline" id="cs2">Save to my desk</button><button class="btn small outline" id="cp">Print</button></div></div>' + (CASE.sample ? '<div class="note"><strong>A finished example.</strong> The facts are made up. The AI wrote this from them on ' + esc(CASE.on) + ', and it went through the same checks.</div>' : '') + '<article class="brief" id="brief">' + aiBrief(CASE) + '</article>';
    caseBoxOn(CASE.src.map(s => s.ref).filter(Boolean).slice(0, 14), CASE.facts.join(' ')); $('#cc').onclick = e => copy(aiText(CASE), e.target); $('#cs2').onclick = e => Promise.resolve(own.add('files', { name: 'Case study, ' + CASE.on + ': ' + CASE.facts[0].slice(0, 60), text: aiText(CASE) })).then(() => { panel(pn, 1); said(e.target, 'Saved to Documents'); }, () => said(e.target, 'Not saved. Try again'));
    $('#cp').onclick = () => { document.body.classList.add('printcase'); window.print(); document.body.classList.remove('printcase'); }; };
  o.onclick = e => { const a = e.target.closest('[data-fact]'); if (!a) return; e.preventDefault(); e.stopPropagation(); const t = $('#fact' + a.dataset.fact); t.scrollIntoView({ block: 'center' }); t.classList.add('hit'); setTimeout(() => t.classList.remove('hit'), 1800); };
  f.oninput = keepf; f.onchange = keepf; $('#csd').onclick = () => { f.text.value = AIDEMO.join('\n'); f.side.value = AISIDES[0]; f.date.value = '2024-08-12'; keepf(); f.text.focus(); };
  if (talk) { let r = null; const b = $('#csm'); const stop = () => { if (r) { const x = r; r = null; x.stop(); } b.textContent = 'Speak'; b.setAttribute('aria-pressed', false); }; b.onclick = () => { if (r) return stop(); r = new talk(); r.lang = $('#csl').value; r.continuous = true; r.interimResults = false; r.onresult = e => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) f.text.value = (f.text.value + '\n' + e.results[i][0].transcript.trim()).trim(); keepf(); }; r.onerror = e => { msg.className = 'fmsg note warn'; msg.textContent = e.error === 'not-allowed' ? 'Allow the microphone in your browser to speak your facts.' : 'The microphone stopped. Press Speak to go on.'; stop(); }; r.onend = () => { if (r) try { r.start(); } catch (x) { stop(); } }; r.start(); b.textContent = 'Stop'; b.setAttribute('aria-pressed', true); msg.className = 'fmsg'; msg.textContent = 'Listening. Your browser turns speech into text, and may send the sound to its maker to do so.'; }; addEventListener('hashchange', stop, { once: true }); }
  const left = async () => { const r = await SB.rpc('ai_mine'); if (r.error || !$('#csu')) return; const d = r.data; $('#csu').innerHTML = !d.on ? AIWHY.off : d.today + ' of ' + d.limit + ' used today. <a class="lnk" href="#/ai-usage">AI usage</a>'; };
  f.onsubmit = async e => {
    e.preventDefault(); if (AIBUSY) return; keepf(); AIBUSY = true; const b = $('button.btn:not(.small)', f), t0 = Date.now(); b.disabled = true; o.innerHTML = ''; CASE = null; let st = [0, ''], names = ['Find', 'Read', 'Write', 'Check'];
    const show2 = () => { msg.className = 'fmsg prog'; msg.innerHTML = '<ol>' + names.map((n, i) => '<li class="' + (i + 1 < st[0] ? 'ok' : i + 1 === st[0] ? 'now' : '') + '">' + n + '</li>').join('') + '</ol><p>' + st[1] + '…</p>'; }, clock = setInterval(() => { const x = $('#cst2'); if (x) x.textContent = Math.round((Date.now() - t0) / 1000) + ' seconds'; }, 1000);
    try { CASE = await aiRun(AIFORM, (n, t) => { st = [n, t]; show2(); msg.insertAdjacentHTML('beforeend', '<small id="cst2"></small>'); }); f.ok.checked = false; if ($('#cs') === f) { msg.className = 'fmsg'; msg.textContent = ''; draw(); $('.bar', o).scrollIntoView(); $('#live').textContent = 'The brief is ready.'; } else if (location.hash.startsWith('#/case-study')) route(); }
    catch (x) { console.error(x); msg.className = 'fmsg note warn'; msg.textContent = x.say || AIWHY.busy; } clearInterval(clock); AIBUSY = false; b.disabled = false; left().catch(() => { });
  };
  if (AIBUSY) { msg.className = 'fmsg note'; msg.textContent = 'Your brief is still being prepared. It will open here when it is ready.'; } draw(); left().catch(() => { });
};
const AIST = { finding: 'Stopped while finding sections', found: 'Stopped before writing', writing: 'Stopped while writing', done: 'Written, second check not finished', checking: 'Written, second check not finished', checked: 'Finished', failed: 'Did not work, not counted' }, rs = n => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
AV['ai-usage'] = async () => {
  page('AI usage', '<div class="wrap body adminw">' + aiTabs('ai-usage') + '<h1 tabindex="-1">AI usage</h1><p>How many case studies and replies have been made. What anyone typed is not kept, so it is not shown here.</p><div id="us"><p>Loading…</p></div></div>');
  const box = $('#us'), stat = l => '<div class="stats four">' + l.map(([a, b]) => '<div><small>' + a + '</small><b>' + b + '</b></div>').join('') + '</div>';
  const load = async () => {
    const m = ok(await SB.rpc('ai_mine')); let h = '<h2>Your use</h2>' + stat([['Today', m.today + ' of ' + m.limit], ['Last 30 days', num(m.month)], ['Altogether', num(m.all)]]).replace('stats four', 'stats') + (m.recent.length ? m.recent.map(x => '<div class="entry"><span>' + (({ reply: 'Reply to a notice', written: 'Written statement', plaint: 'Plaint', application: 'Application to court', cross: 'Cross-examination and argument', opinion: 'Legal opinion' })[x.kind] || 'Case study') + '. ' + (((x.kind === 'reply' || x.kind === 'written') && x.status === 'found' ? 'Notice read, no draft yet' : AIST[x.status]) || '') + '</span><span>' + when(x.at) + '</span></div>').join('') : '<p class="muted">You have not used the AI yet.</p>');
    if (ADMIN) { const [r, live] = await Promise.all([SB.rpc('ai_everyone'), fetch(AIURL, { headers: { apikey: SITE.supabaseKey } }).then(x => x.json()).catch(() => ({ why: 'busy' }))]), d = ok(r);
      h = '<h2>Everyone</h2>' + stat([['Today', num(d.today) + ' of ' + num(d.everyone_day)], ['Cost today', rs(d.today_rs)], ['Last 30 days', num(d.month)], ['Cost, 30 days', rs(d.month_rs)]]) + '<p>' + (live.ready ? '<span class="tag ok">Connected to AI Credits</span>' : '<span class="tag warn">Not working</span> ' + (AIWHY[live.why] || '')) + ' The cost is worked out from AI Credits’ listed prices. ' + ext('https://aicredits.in/dashboard', 'Your AI Credits dashboard') + ' has the exact amount.</p>' +
        (d.people.length ? '<div class="tablew"><table><thead><tr><th>Person</th><th>Drafts</th><th>Words in and out (tokens)</th><th>Cost</th><th>Last used</th></tr></thead><tbody>' + d.people.map(p => '<tr><th scope="row">' + esc(p.name || 'No name') + '<br><small>' + esc(p.email) + '</small></th><td>' + num(p.cases) + (p.failed ? '<br><small>' + num(p.failed) + ' did not work</small>' : '') + '</td><td>' + num(p.tokens_in) + ' and ' + num(p.tokens_out) + '</td><td>' + rs(p.rupees) + '</td><td>' + when(p.last) + '</td></tr>').join('') + '</tbody></table></div>' : '<p class="muted">No one has used it in the last 30 days.</p>') +
        '<h2>Limits</h2><form id="ul" class="aform"><label class="tick"><input type="checkbox" name="on"' + (d.on ? ' checked' : '') + '> <span>AI is on for everyone</span></label>' + fld('Drafts a day, each person', 'a', 'number', '', ' min="0" max="500" required value="' + d.person_day + '"') + fld('Drafts a day, everyone together', 'b', 'number', '', ' min="0" max="10000" required value="' + d.everyone_day + '"') + '<button class="btn small">Save limits</button>' + MSG + '</form>' + h; }
    if (!document.contains(box)) return; box.innerHTML = h; wire('ul', async f => { ok(await SB.rpc('ai_set', { turn_on: f.get('on') === 'on', per_person: +f.get('a'), for_everyone: +f.get('b') })); return 'Saved.'; });
  };
  try { await load(); } catch (e) { console.error(e); box.innerHTML = '<div class="note warn">' + why(e) + '</div>'; }
};
