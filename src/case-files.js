/* Case files: each case (a "matter" on the desk) has its own page with its papers and notes. Website version only.
   The database decides who may open or add a file (supabase/migrations/..._vakiliq_case_files.sql). This page only asks. */
const CFMAX = 25 * 1048576, CFTYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', txt: 'text/plain', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const CFSHOW = new Set(['pdf', 'jpg', 'jpeg', 'png', 'webp', 'txt']), cfExt = n => (String(n).match(/\.([a-z0-9]+)$/i) || ['', ''])[1].toLowerCase();
const cfKB = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : trMB(n);
const CFS = {
  list: [], ok: false, busy: 0,
  /* ok stays false when the database has no case files yet, or cannot be reached: then the pages show notes only */
  async load() { this.list = []; this.ok = false; if (!USER) return; const r = await SB.from('case_files').select('id,matter,name,path,bytes,made').order('made').limit(5000); if (r.error) return console.error(r.error); this.list = r.data; this.ok = true; },
  of(id) { return this.list.filter(f => f.matter === id); },
  put: (path, blob, type, on) => new Promise(async (yes, no) => {
    const { data } = await SB.auth.getSession(); if (!data.session) return no(new Error('signin')); const x = new XMLHttpRequest(); x.open('POST', SITE.supabaseUrl + '/storage/v1/object/casefiles/' + path);
    x.setRequestHeader('Authorization', 'Bearer ' + data.session.access_token); x.setRequestHeader('apikey', SITE.supabaseKey); x.setRequestHeader('Content-Type', type); x.setRequestHeader('Cache-Control', 'no-store');
    x.upload.onprogress = e => e.lengthComputable && on(e.loaded / e.total); x.onerror = () => no({ say: 'The upload stopped. Check your connection and try again.' });
    x.onload = () => x.status < 300 ? yes() : no({ say: x.status === 413 || /exceeded|too large/i.test(x.responseText) ? 'The file is larger than 25 MB.' : /row-level|unauthorized|403/i.test(x.responseText) ? 'There is no room for this file. Delete files you no longer need.' : 'The upload did not work. Try again.' }); x.send(blob);
  }),
  async add(matter, file, on) {
    const ext = cfExt(file.name); if (!CFTYPES[ext]) throw { say: 'This type of file cannot be added. Use PDF, Word, Excel, text or a photo.' }; if (file.size > CFMAX) throw { say: 'The file is larger than 25 MB.' }; if (!file.size) throw { say: 'The file is empty.' };
    const path = USER.id + '/' + matter + '/' + crypto.randomUUID() + '.' + ext; await this.put(path, file, CFTYPES[ext], on);
    try { this.list.push(await trRpc('case_file_save', { the_matter: matter, the_path: path, the_name: file.name })); } catch (e) { SB.storage.from('casefiles').remove([path]).catch(() => { }); throw e; }
  },
  /* the file first, then its line in the list: if the first step fails, the lawyer still sees the file */
  async del(files) {
    for (let i = 0; i < files.length; i += 100) { const g = files.slice(i, i + 100), r = await SB.storage.from('casefiles').remove(g.map(f => f.path)); if (r.error) throw r.error; await trRpc('case_file_forget', { the_ids: g.map(f => f.id) }); this.list = this.list.filter(f => !g.includes(f)); }
  },
  /* files that were sent but never reached a list, because the page was closed half way */
  async room() { const r = await trRpc('case_room'); if (r.lost.length) SB.storage.from('casefiles').remove(r.lost).catch(() => { }); return r; },
  /* everything of this person, before the desk or the account is deleted */
  async wipe() { await this.load(); if (!this.ok) throw { say: 'Your case files could not be deleted. Try again.' }; await this.del(this.list.slice()); },
  async url(f, down) { const r = await SB.storage.from('casefiles').createSignedUrl(f.path, 300, down ? { download: f.name } : undefined); if (r.error) throw r.error; return r.data.signedUrl; }
};
window.addEventListener('beforeunload', e => { if (CFS.busy) { e.preventDefault(); e.returnValue = ''; } });
const caseOf = id => id ? own.list('matters').find(m => m._id === id) : null, notesOf = id => own.list('files').filter(o => o.case === id);
const cfCount = id => { const f = CFS.of(id).length, n = notesOf(id).length; return [f ? many(f, 'file') : '', n ? many(n, 'note') : ''].filter(Boolean).join(', ') || 'No files yet'; };
const caseLine = m => '<a class="entry" href="#/my-case/' + m._id + '"><span><strong translate="no">' + esc(m.name) + '</strong></span><span>' + cfCount(m._id) + '</span></a>';
const caseOpts = now => '<option value="">Not in a case</option>' + own.list('matters').map(m => '<option value="' + m._id + '"' + (m._id === now ? ' selected' : '') + '>' + esc(m.name) + '</option>').join('');
/* asked when a draft, section or judgment is saved to the desk. Closing the box saves it without a case */
const pickCase = () => new Promise(yes => {
  const l = own.list('matters'); if (!l.length) return yes('');
  modal('<h2 tabindex="-1">Which case is this for?</h2><div class="picks">' + l.map(m => '<button class="entry" data-pick="' + m._id + '"><strong translate="no">' + esc(m.name) + '</strong></button>').join('') + '</div><div class="actions"><button class="btn outline" data-pick="">Not in a case</button></div>');
  const m = $('#modal'); let v = ''; $$('[data-pick]', m).forEach(b => b.onclick = () => { v = b.dataset.pick; m.close(); }); m.addEventListener('close', () => yes(v), { once: true });
});
const noteRow = o => '<div class="entry"><span><strong translate="no">' + esc(o.name) + '</strong><small>' + (o.ref ? '<a class="lnk" href="' + esc(o.ref) + '">Open in the library</a>' : '<button class="lnk" data-read="' + own.list('files').indexOf(o) + '">Read</button>') + '</small></span><span class="rowb">' + (own.list('matters').length && !planOver() ? '<button class="lnk" data-move="' + o._id + '">Move</button>' : '') + '<button class="lnk" data-delnote="' + o._id + '">Delete</button></span></div>';
/* a plain ZIP, without squeezing: papers are mostly PDFs and photos, which do not get smaller. files: [{ name, data: Uint8Array, at: Date }] */
const CRCT = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = u => { let c = -1; for (let i = 0; i < u.length; i++) c = CRCT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function zipOf(files) {
  const out = [], dir = []; let at = 0;
  const rec = (sig, l) => { const b = new DataView(new ArrayBuffer(l.reduce((n, x) => n + x[0], 4))); b.setUint32(0, sig, true); let p = 4; l.forEach(([n, v]) => { n === 2 ? b.setUint16(p, v, true) : b.setUint32(p, v, true); p += n; }); return new Uint8Array(b.buffer); };
  files.forEach(f => {
    const nm = new TextEncoder().encode(f.name), t = f.at, n = f.data.length, mid = [[2, 0x800], [2, 0], [2, t.getHours() << 11 | t.getMinutes() << 5 | t.getSeconds() >> 1], [2, t.getFullYear() - 1980 << 9 | t.getMonth() + 1 << 5 | t.getDate()], [4, crc32(f.data)], [4, n], [4, n], [2, nm.length], [2, 0]];
    dir.push(rec(0x02014b50, [[2, 20], [2, 20], ...mid, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]]), nm); const h = rec(0x04034b50, [[2, 20], ...mid]); out.push(h, nm, f.data); at += h.length + nm.length + n;
  });
  const dn = dir.reduce((n, x) => n + x.length, 0); return new Blob([...out, ...dir, rec(0x06054b50, [[2, 0], [2, 0], [2, files.length], [2, files.length], [4, dn], [4, at], [2, 0]])], { type: 'application/zip' });
}
/* everything in one case: its details, papers and notes. Stops if any file does not arrive, so a lawyer never takes a part for the whole */
async function caseZip(m, on) {
  const safe = t => String(t).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/^[. ]+|[. ]+$/g, '').slice(0, 120) || 'File', root = safe(m.name), seen = new Set(), l = [], txt = t => new TextEncoder().encode('\ufeff' + t.replace(/\r?\n/g, '\r\n'));
  const put = (dir, name, data, at) => { const e = cfExt(name), base = safe(e ? name.slice(0, -e.length - 1) : name), x = e ? '.' + e : ''; let k = dir + base + x, i = 2; while (seen.has(k.toLowerCase())) k = dir + base + ' (' + i++ + ')' + x; seen.add(k.toLowerCase()); l.push({ name: root + '/' + k, data, at }); };
  put('', 'Case details.txt', txt([['Case', m.name], ['Court', m.court], ['Case or CNR number', m.no], ['Stage', m.stage], ['Next date', m.next && dt(m.next)]].filter(x => x[1]).map(x => x.join(': ')).join('\n')), new Date());
  const fs = CFS.of(m._id); for (let i = 0; i < fs.length; i++) { on(i, fs.length); const r = await SB.storage.from('casefiles').download(fs[i].path); if (r.error) throw r.error; put('Files/', fs[i].name, new Uint8Array(await r.data.arrayBuffer()), new Date(fs[i].made)); }
  notesOf(m._id).forEach(o => put('Notes/', safe(o.name) + '.txt', txt(o.name + '\n\n' + (o.text || '') + (o.ref ? HOMEURL() + o.ref : '')), new Date()));
  return [root + '.zip', zipOf(l)];
}
AV['my-case'] = async id => {
  const m = caseOf(id); if (!m) return page('Case', '<div class="wrap body"><h1 tabindex="-1">This case is not on your desk</h1><p><a class="lnk" href="#demo" data-panel="1">Open my cases</a></p></div>');
  const over = planOver(), here = location.hash, info = [['Court', m.court], ['Case or CNR number', m.no], ['Stage', m.stage], ['Next date', m.next && dt(m.next)]].filter(x => x[1]);
  page('Case', '<div class="wrap body trw"><p class="crumb">' + (over ? '<a href="#/my-cases">My cases</a>' : '<a href="#demo" data-panel="1">My cases</a>') + '</p><h1 tabindex="-1" translate="no">' + esc(m.name) + '</h1>' + (info.length ? '<dl class="facts">' + info.map(([a, b]) => '<dt>' + a + '</dt><dd translate="no">' + esc(b) + '</dd>').join('') + '</dl>' : '') + (gcal(m) ? '<p>' + gcal(m) + '</p>' + gcalNote : '') +
    (over ? '' : '<details class="add" id="ced"><summary>Edit case details</summary><form id="cef" class="aform">' + F.matters[1].map(([n, l, t, q]) => '<label>' + l + '<input name="' + n + '" type="' + t + '" value="' + esc(m[n] || '') + '"' + (q ? ' required' : '') + '></label>').join('') + '<button class="btn small">Save</button></form></details>') +
    '<h2>Files</h2><div id="cfl"></div>' + (!CFS.ok ? '<div class="note warn">Files could not be opened. Reload the page.</div>' : over ? '' : '<div id="cfa"><label class="btn cfb">Add files<input id="cfi" class="vh" type="file" multiple accept="' + Object.keys(CFTYPES).map(x => '.' + x).join(',') + '"></label><p class="muted">PDF, Word, Excel, text or photos. Up to 25 MB each.</p></div><div id="cfm" role="status" aria-live="polite"></div><p class="muted" id="cfr"></p><p class="muted">Keep your own copy of every file. Files here are not backed up.</p><p class="muted">What you add is saved to your account, and only you can see it here. This is a preview, so do not enter confidential client details yet.</p>') +
    '<h2>Notes and drafts</h2><div id="cnl"></div>' + (over ? '' : '<details class="add"><summary>Add a note</summary><form id="cnf" class="aform"><label>Title<input name="name" required maxlength="200"></label><label>Note<textarea name="text" rows="5"></textarea></label><button class="btn small">Save</button></form></details>') +
    '<div class="actions cfd"><button class="btn small outline" id="czip">Download the whole case</button><button class="btn small outline" id="cdel">Delete this case</button></div><p class="muted" id="czm" role="status"></p></div>');
  const live = () => location.hash === here && !!$('#cfl'), msg = (t, bad) => { if (live() && $('#cfm')) $('#cfm').innerHTML = t ? '<div class="note' + (bad ? ' warn' : '') + '">' + t + '</div>' : ''; };
  const draw = () => {
    if (!live()) return; const l = CFS.of(id), n = notesOf(id);
    $('#cfl').innerHTML = l.map(f => '<div class="entry"><span><strong translate="no">' + esc(f.name) + '</strong><small><span>' + cfKB(f.bytes) + '</span> <span>' + dt(f.made.slice(0, 10)) + '</span></small></span><span class="rowb">' + (CFSHOW.has(cfExt(f.path)) ? '<button class="lnk" data-cf="open:' + f.id + '">Open</button>' : '') + '<button class="lnk" data-cf="down:' + f.id + '">Download</button><button class="lnk" data-cf="del:' + f.id + '">Delete</button></span></div>').join('') || (CFS.ok ? '<p class="muted">No files in this case yet.</p>' : '');
    $('#cnl').innerHTML = n.map(noteRow).join('') || '<p class="muted">No notes in this case yet.</p>';
  };
  const room = async () => { if (over || !CFS.ok) return; try { const r = await CFS.room(); if (!live()) return; $('#cfr').textContent = 'Used ' + cfKB(r.used) + ' of ' + trMB(r.room) + '.'; if (!r.on || r.full || r.used >= r.room) { $('#cfi').disabled = true; $('.cfb').classList.add('off'); msg(!r.on ? 'Adding files is switched off for now.' : r.used >= r.room ? 'Your space is full. Delete files you no longer need.' : 'VakilIQ has no room for more files right now. Write to support@vakiliq.com.', 1); } } catch (e) { console.error(e); } };
  draw(); room(); CFDRAW = draw;
  if ($('#cfi')) $('#cfi').onchange = async e => {
    const inp = e.target, fs = [...inp.files], bad = []; if (!fs.length) return; inp.disabled = true; CFS.busy = 1; let done = 0;
    for (const f of fs) { msg('<span translate="no">' + esc(f.name) + '</span> <progress max="1" value="0"></progress>'); try { await CFS.add(id, f, x => { const p = live() && $('#cfm progress'); if (p) p.value = x; }); done++; draw(); } catch (x) { console.error(x); bad.push([f.name, trSay(x)]); } }
    CFS.busy = 0; if (!live()) return; inp.disabled = false; inp.value = ''; msg((done ? '<p>' + (done === 1 ? '1 file added.' : done + ' files added.') + '</p>' : '') + bad.map(([n, t]) => '<p><strong translate="no">' + esc(n) + '</strong> <span>' + esc(t) + '</span></p>').join(''), bad.length); room();
  };
  if ($('#cnf')) $('#cnf').onsubmit = async e => { e.preventDefault(); const f = e.target, b = $('button', f), d = new FormData(f); b.disabled = true; try { await own.add('files', { name: d.get('name'), text: d.get('text'), case: id }); f.reset(); f.parentNode.open = false; draw(); panel(pn, 1); } catch (x) { console.error(x); said(b, 'Not saved. Try again'); } b.disabled = false; };
  $('#cfl').onclick = async e => {
    const b = e.target.closest('[data-cf]'); if (!b) return; const [act, fid] = b.dataset.cf.split(':'), f = CFS.list.find(x => x.id === fid); if (!f) return;
    if (act === 'del') return cfAsk('Delete “' + esc(f.name) + '”?', 'The file cannot be brought back.', async () => { await CFS.del([f]); draw(); room(); });
    /* the new tab has to open at the press itself, or the browser blocks it */
    const w = act === 'open' && !INAPP ? window.open('', '_blank') : null; if (w) w.opener = null;
    try { const u = await CFS.url(f, act === 'down'); if (w) w.location.replace(u); else location.href = u; } catch (x) { console.error(x); if (w) w.close(); said(b, 'Did not open. Try again'); }
  };
  if ($('#cef')) $('#cef').onsubmit = async e => { e.preventDefault(); const b = $('button', e.target), d = Object.fromEntries(new FormData(e.target)); b.disabled = true; try { await cloud.set(m, d); panel(pn, 1); if (location.hash === here) await AV['my-case'](id); $('#live').textContent = 'Saved'; } catch (x) { console.error(x); b.disabled = false; said(b, 'Not saved. Try again'); } };
  $('#czip').onclick = async e => {
    const b = e.target, say = t => { if (live() && $('#czm')) $('#czm').textContent = t; }; b.disabled = true;
    try { if (!CFS.ok) await CFS.load(); if (!CFS.ok) throw new Error('no list'); const [n, z] = await caseZip(m, (i, all) => say('Getting file ' + (i + 1) + ' of ' + all + '.')), a = document.createElement('a'); a.href = URL.createObjectURL(z); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); say(''); }
    catch (x) { console.error(x); say('The case could not be downloaded. Check your connection and try again.'); } b.disabled = false;
  };
  $('#cdel').onclick = () => { const n = CFS.of(id).length; cfAsk('Delete “' + esc(m.name) + '”?', n ? 'This also deletes the files in this case. They cannot be brought back. Notes stay in Documents.' : 'Notes stay in Documents.', async () => { await own.del('matters', own.list('matters').indexOf(m)); panel(pn, 1); location.hash = over ? '#/my-cases' : '#demo'; }); };
};
let CFDRAW = null;
/* every case with its files in one place. After the trial the desk is closed, so this page is how a lawyer reaches the papers to download them */
AV['my-cases'] = async () => { const l = own.list('matters'), r = own.list('files').filter(o => !caseOf(o.case)); page('My cases', '<div class="wrap body trw"><h1 tabindex="-1">My cases</h1>' + (planOver() ? '<p>You can still open, download and delete your files.</p>' : '') + (l.map(caseLine).join('') || '<p class="muted">You have not added a matter.</p>') + '<div id="crest">' + (r.length ? '<h2>Not in a case</h2>' + r.map(noteRow).join('') : '') + '</div></div>'); CFDRAW = () => route(); };
function cfAsk(h, p, job) {
  modal('<h2 tabindex="-1">' + h + '</h2><p>' + p + '</p><div class="actions"><button class="btn" id="yes">Delete</button><button class="btn outline" data-close>Cancel</button></div><p id="cfe" role="alert"></p>');
  $('#yes').onclick = async e => { e.target.disabled = true; try { await job(); $('#modal').close(); } catch (x) { console.error(x); e.target.disabled = false; $('#cfe').textContent = trSay(x); } };
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-move],[data-delnote]'); if (!t) return; const k = t.dataset.move || t.dataset.delnote, o = own.list('files').find(x => x._id === k); if (!o) return;
  const again = () => { panel(pn, 1); if (location.hash.startsWith('#/my-case') && CFDRAW) CFDRAW(); };
  if (t.dataset.delnote) return cfAsk('Delete “' + esc(o.name) + '”?', 'The note cannot be brought back.', async () => { await own.del('files', own.list('files').indexOf(o)); again(); });
  modal('<h2 tabindex="-1">Move to a case</h2><form id="mvf"><label>Case<select name="case">' + caseOpts(o.case) + '</select></label><button class="btn">Move</button></form><p id="cfe" role="alert"></p>');
  $('#mvf').onsubmit = async x => { x.preventDefault(); const b = $('.btn', x.target); b.disabled = true; try { await cloud.set(o, { case: x.target.elements.case.value }); $('#modal').close(); again(); } catch (y) { console.error(y); b.disabled = false; $('#cfe').textContent = trSay(y); } };
});
/* the Documents part of the desk: one group for each case, then what is in no case */
const docsByCase = () => { const ms = own.list('matters'), rest = own.list('files').filter(o => !caseOf(o.case)); return (ms.length ? '<h4>By case</h4>' + ms.map(caseLine).join('') : '<p class="muted">Add a case under My cases, and keep its files and notes together there.</p>') + (rest.length ? '<h4>Not in a case</h4>' + rest.map(noteRow).join('') : '') + formOf('files'); };
