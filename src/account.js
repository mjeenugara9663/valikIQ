/* Accounts for the website version. Not used in the offline file. */
const SB = SITE.supabaseUrl && SITE.supabaseKey ? supabase.createClient(SITE.supabaseUrl, SITE.supabaseKey, { auth: { flowType: 'implicit', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true } }) : null;
let ADMIN = false, USER = null, SESSION = null, RECOVERY = false, LINKERR = '';
const HOMEURL = () => location.origin + location.pathname;
/* SITE.lock: every page except these needs a signed-in account. The law files are encrypted, and the database gives the key only to signed-in accounts that are not suspended. */
const OPEN = new Set(['signin', 'signup', 'forgot', 'password', 'privacy', 'terms', 'join', 'how-to']);
const locked = v => SITE.lock && !USER && !OPEN.has(v);
let LKEY = null;
/* Free trial, then paid periods of 30 days. The database decides (my_access) and refuses the library key, the AI and new desk entries after the trial. These pages only explain it.
   After the trial a person can still sign in, download or delete their desk entries, and delete the account. */
let PLAN = null, CLOCK = 0;
const AFTER = new Set(['plan', 'my-case', 'my-cases', 'account', 'password', 'admin', 'privacy', 'terms', 'signin', 'signup', 'forgot', 'how-to']);
const loadPlan = async () => { PLAN = null; if (!USER) return; const r = await SB.rpc('my_access'); if (!r.error && r.data) { PLAN = r.data; CLOCK = Date.parse(PLAN.now) - Date.now(); } };
const planLeft = () => PLAN && PLAN.until ? Math.ceil((Date.parse(PLAN.until) - Date.now() - CLOCK) / 864e5) : 0;
const noLimit = () => !!PLAN && (PLAN.state === 'admin' || PLAN.no_limit === true); // admins, and people in private.ai_unlimited, have no limit on AI drafts or AI plans
const planOver = () => !!USER && !!PLAN && PLAN.state !== 'admin' && (PLAN.state === 'ended' || Date.parse(PLAN.until) <= Date.now() + CLOCK);
/* Inside the phone apps no price and no link to pay is shown: Google and Apple have their own rules for payments. When unsure, treat it as an app. */
const INAPP = (() => { let a = false; try { a = sessionStorage.getItem('vakiliq-app') === '1'; if (document.referrer.startsWith('android-app://')) { a = true; sessionStorage.setItem('vakiliq-app', '1'); } } catch (e) { } const u = navigator.userAgent; return a || /; wv\)/.test(u) || (/AppleWebKit/.test(u) && !/Safari\/|Chrome/.test(u)) || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; })();
/* Razorpay. The pay function makes the payment page and asks Razorpay itself whether it was paid. Razorpay sends the person back here with its own words in the address, which are only a sign to go and ask. */
const PAYURL = SITE.supabaseUrl + '/functions/v1/pay', TOPURL = SITE.supabaseUrl + '/functions/v1/topup'; // top-ups have their own function and their own list of payments
let PAYSEEN = false, PAIDBACK = SB && /[?&]razorpay_payment_link_id=/.test(location.search); if (PAIDBACK) history.replaceState(null, '', location.pathname + '#/plan');
const PAYWHY = { nokey: 'Payments are not open yet.', signin: 'Your sign-in has ended. Sign in again.', nobody: 'Confirm your email first, then try again.', tries: 'Too many tries today. Try again tomorrow.', planfirst: 'A top-up needs a paid plan. Pay for the plan first.', nolimit: 'This account has no limit, so it does not need a top-up.' };
async function payCall(step, topup) {
  const { data } = await SB.auth.getSession(); if (!data.session) throw { say: PAYWHY.signin };
  let r; try { r = await fetch(topup ? TOPURL : PAYURL, { method: 'POST', headers: { Authorization: 'Bearer ' + data.session.access_token, apikey: SITE.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ step, kind: topup }) }); } catch (e) { throw { say: 'We could not reach the payment service. Check your connection and try again.' }; }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw { say: PAYWHY[j.error] || 'The payment service is busy. Try again in a minute.' }; return j;
}
/* asks about both kinds of payment. top is 'draft' or 'plan' when a top-up was paid just now */
const payAsk = async () => { const [a, b] = await Promise.all([payCall('check').catch(() => ({})), INAPP ? {} : payCall('check', 'any').catch(() => ({}))]); return { paid: a.paid, top: b.paid }; };
/* Top-ups: extra AI drafts and AI case plans. The database gives their size and price (private.ai_terms), and only to a paid account. */
const TOPN = { draft: 'extra AI drafts', plan: 'extra AI case plans' }, rup = p => '₹' + num(p / 100);
const topBox = d => { const left = d && (d.extra || d.plan_extra) ? '<p>' + [[d.extra, 'draft'], [d.plan_extra, 'plan']].filter(x => x[0]).map(([n, k]) => '<span>' + (k === 'draft' ? 'Extra AI drafts left: ' : 'Extra AI case plans left: ') + n + '.</span>').join(' ') + '</p>' : ''; if (!d || !(d.packs || left)) return '';
  return '<h2 id="topups">Top-ups</h2>' + left + (d.packs ? '<p>Buy extra when the AI drafts or case plans in your plan are used up. A top-up does not expire. You can use it whenever your plan is open. It does not add days.</p>' + ['draft', 'plan'].map(k => '<div class="note"><p><strong>' + d.packs[k].qty + ' ' + TOPN[k] + '</strong></p><p>' + (k === 'draft' ? d.used + ' of ' + d.limit + ' AI drafts used in these 30 days.' : d.plans + ' of ' + d.plan_limit + ' AI plans used.') + '</p><p><button class="btn" data-top="' + k + '">Buy for ' + rup(d.packs[k].paise) + '</button></p></div>').join('') : ''); };
/* Promo codes. The database checks the code, and that this account has not used one before. Not shown inside the phone apps. */
const PROMO = '<h2>Promo code</h2><form id="pc" class="aform"><label>Enter your code<input id="pcode" required maxlength="40" autocomplete="off" autocapitalize="characters" spellcheck="false" translate="no"></label><button class="btn small outline">Use this code</button><p id="pcm" role="status"></p></form>';
const PROMOWHY = { wrong: 'That code is not right. Check it and try again.', used: 'That code has already been used.', expired: 'That code has expired.', once: 'This account has already used a promo code.', tries: 'Too many tries today. Try again tomorrow.' };
if (INAPP) document.querySelectorAll('#pricing,.price').forEach(x => x.hidden = true); // the stores have their own payment rules
const promoShow = c => 'VAKIL-' + c.slice(0, 5) + '-' + c.slice(5);
const daysTo = n => n === 1 ? '1 day' : n + ' days';
const planLine = () => !PLAN || PLAN.state === 'admin' ? '' : planOver() ? 'Your free trial or paid days have ended.' : PLAN.state === 'trial' ? 'Your free trial ends in ' + daysTo(planLeft()) + '.' : PLAN.state === 'promo' ? 'Your free days end in ' + daysTo(planLeft()) + '.' : 'Your paid days end in ' + daysTo(planLeft()) + '.';
function showPlan() {
  let b = $('#planbar'); const on = !!USER && !!PLAN && PLAN.state !== 'admin' && !planOver() && planLeft() <= 7;
  if (!b) { b = document.createElement('div'); b.id = 'planbar'; b.className = 'prev'; b.hidden = true; $('.prev').after(b); }
  b.hidden = !on; b.innerHTML = on ? '<div class="wrap"><span>' + planLine() + '</span> <a href="#/plan">Your plan</a></div>' : '';
}
const b64u8 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function libKey() {
  if (!LKEY) LKEY = (async () => { const { data } = await SB.auth.getSession(); if (!data.session) throw new Error('signin'); const r = await SB.rpc('library_key'); if (r.error || !r.data) { if (r.error && r.error.message === 'ended') { await loadPlan(); throw new Error('ended'); } throw new Error(r.error && !/42501|PGRST/.test(r.error.code || '') ? 'network' : 'nokey'); } return crypto.subtle.importKey('raw', b64u8(r.data), 'AES-GCM', false, ['decrypt']); })().catch(e => { LKEY = null; throw e; });
  return LKEY;
}
async function fetchPack(name) {
  const key = SITE.lock ? await libKey() : null, r = await fetch('data/' + name + '.bin?v=' + SITE.v); if (!r.ok) throw new Error('network');
  let b = await r.arrayBuffer(); if (key) b = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12), additionalData: new TextEncoder().encode(name) }, key, b.slice(12));
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).text();
}
const WHY = {
  invalid_credentials: 'That email and password do not match. Check both, or reset your password.',
  email_not_confirmed: 'Confirm your email first. Open the link we sent you, or ask for a new one below.',
  over_email_send_rate_limit: 'Too many emails have been sent. Wait an hour and try again.',
  over_request_rate_limit: 'Too many attempts. Wait a few minutes and try again.',
  email_address_not_authorized: 'This preview cannot send email to that address yet.',
  email_address_invalid: 'That email address is not accepted. Check the spelling.',
  weak_password: 'Choose a stronger password. Use at least 10 characters that are hard to guess.',
  same_password: 'Choose a password you have not used here before.',
  signup_disabled: 'New accounts are closed at the moment.',
  user_banned: 'This account is suspended.',
  otp_expired: 'That link has expired or was already used. Ask for a new one.'
};
const why = e => WHY[e && e.code] || (e && (e.name === 'AuthRetryableFetchError' || /fetch/i.test(e.message || '')) ? 'We could not reach the sign-in service. Check your connection and try again.' : 'That did not work. Try again in a moment.');
const authPage = (title, h, p, body) => page(title, '<div class="wrap body authw"><h1 tabindex="-1">' + h + '</h1>' + (p ? '<p>' + p + '</p>' : '') + (LINKERR ? '<div class="note warn" role="alert">' + LINKERR + '</div>' : '') + (SB ? body : '<div class="note warn"><strong>Accounts are not connected yet.</strong> The site owner still has to add the Supabase project.</div>') + '</div>');
const fld = (l, n, t, a, x) => '<label>' + l + '<input name="' + n + '" type="' + t + '"' + (a ? ' autocomplete="' + a + '"' : '') + (x || '') + '></label>';
const NEXT = () => { try { return sessionStorage.getItem('vakiliq-next') || ''; } catch (e) { return ''; } };
const setNext = v => { try { v ? sessionStorage.setItem('vakiliq-next', v) : sessionStorage.removeItem('vakiliq-next'); } catch (e) { } };
function wire(id, run) {
  const f = $('#' + id); if (!f) return;
  f.onsubmit = async e => { e.preventDefault(); const b = $('button.btn', f), o = $('.fmsg', f); if (b.disabled) return; b.disabled = true; o.className = 'fmsg'; o.textContent = 'Please wait…'; try { const m = await run(new FormData(f), f); o.innerHTML = m || ''; if (m) o.className = 'fmsg note'; } catch (x) { o.className = 'fmsg note warn'; o.textContent = x.say || why(x); const c = x.code === 'email_not_confirmed' && $('#resend'); if (c) c.hidden = false; } b.disabled = false; };
}
const MSG = '<div class="fmsg" role="status" aria-live="polite"></div>';
const ok = r => { if (r.error) throw r.error; return r.data; };
const AV = {
  signin: async () => {
    if (USER) return void (location.hash = '#/account'); const asked = NEXT();
    authPage('Sign in', 'Sign in', SITE.lock ? 'Sign in to open the law library and your desk.' : 'Open your desk on any device.', '<form id="fi" class="aform">' + fld('Email', 'email', 'email', 'username', ' required') + fld('Password', 'password', 'password', 'current-password', ' required') + '<button class="btn">Sign in</button>' + MSG + '<button type="button" class="lnk" id="resend" hidden>Send a new confirmation email</button></form><p><a class="lnk" href="#/forgot">Forgot your password?</a> <a class="lnk" href="#/signup">Create an account</a></p>');
    wire('fi', async f => { ok(await SB.auth.signInWithPassword({ email: f.get('email').trim(), password: f.get('password') })); LINKERR = ''; });
    if ($('#resend')) $('#resend').onclick = async e => { const m = $('#fi [name=email]').value.trim(), r = await SB.auth.resend({ type: 'signup', email: m, options: { emailRedirectTo: HOMEURL() } }); $('#fi .fmsg').textContent = r.error ? why(r.error) : 'If that address has an unconfirmed account, a new email is on its way.'; e.target.hidden = true; };
  },
  signup: async plan => {
    if (USER) return void (location.hash = '#/account');
    authPage('Create an account', 'Create an account', SITE.lock ? 'An account opens the law library and your own desk. It is free for 30 days.' : 'Keep your matters, dates, fees and notes in your own desk, on any device. It is free for 30 days.', '<form id="fu" class="aform">' + fld('Name', 'name', 'text', 'name', ' required maxlength="100"') + fld('Email', 'email', 'email', 'username', ' required') + fld('Password <small>At least 10 characters</small>', 'password', 'password', 'new-password', ' required minlength="10" maxlength="72"') + fld('City and court <small>Optional</small>', 'city', 'text', '', ' maxlength="120"') + '<label class="tick"><input type="checkbox" name="agree" required> <span>I have read the <a class="lnk" href="#/privacy" target="_blank">privacy notice</a> and agree to the <a class="lnk" href="#/terms" target="_blank">terms</a>.</span></label><button class="btn">Create account</button>' + MSG + '</form><p>Already have an account? <a class="lnk" href="#/signin">Sign in</a></p>');
    wire('fu', async (f, el) => {
      const email = f.get('email').trim(), d = ok(await SB.auth.signUp({ email, password: f.get('password'), options: { emailRedirectTo: HOMEURL(), data: { name: f.get('name').trim(), city: f.get('city').trim(), interest: plan || '' } } }));
      if (d.session) return ''; $$('label,button.btn', el).forEach(x => x.hidden = true);
      return '<strong>Check your email.</strong> We sent a link to ' + esc(email) + '. Open it to finish. If you already have an account, sign in instead.';
    });
  },
  plan: async () => {
    if (!USER) { setNext('#/plan'); return void (location.hash = '#/signin'); }
    LINKERR = ''; await loadPlan(); showPlan(); const mine = INAPP || !PLAN || PLAN.state === 'admin' || planOver() ? null : await SB.rpc('ai_mine2').then(r => r.data, () => null); const over = planOver(), adm = !!PLAN && PLAN.state === 'admin';
    const pay = INAPP ? (over ? '<p>This account does not have an active plan.</p>' : '') : '<div class="note"><p><strong>₹499 for 30 days</strong></p><p>Law library, case diary, clients and fees, and AI drafts. It does not renew by itself.</p><p><button class="btn" id="paynow">Pay ₹499</button></p><p>Pay by UPI, card or net banking on Razorpay’s page.</p></div><p>The payment opens this account:</p><p><strong translate="no">' + esc(USER.email) + '</strong></p><p><a class="lnk" href="refunds.html">Refunds</a></p>';
    const back = PAIDBACK, late = '<p>If you have already paid, press Check again. If your account still does not open, write to us.</p><p><button class="btn small outline" id="again">Check again</button></p><h2>Your desk entries are safe</h2><p>You can download them at any time.</p><div class="actions"><button class="btn small outline" data-csv>Download my desk entries</button><a class="btn small outline" href="#/my-cases">Open my case files</a></div>';
    authPage('Your plan', 'Your plan', adm ? 'You are an admin. Your account has no end date.' : planLine() || 'We could not check your plan. Reload the page.', (adm ? '' : '<p id="paymsg" role="status"></p>' + topBox(mine) + (mine && mine.packs ? '<h2>30 more days</h2>' : '') + pay + (INAPP ? '' : PROMO) + (over || back ? late : '')) + '<p><a class="lnk" href="#/account">Go to my account</a></p><p>Questions? Write to us.</p><p><a class="lnk" href="mailto:support@vakiliq.com">support@vakiliq.com</a></p>');
    if ($('#again')) $('#again').onclick = async e => { const t = e.target; t.disabled = true; const r = await payAsk(); await loadPlan(); showPlan(); t.disabled = false; if (r.top) return topped(r.top); if (r.paid) return opened(); if (planOver() || !PLAN || back) said(t, 'Not open yet'); else location.hash = ''; };
    if (adm) return;
    if ($('#pc')) $('#pc').onsubmit = async e => { e.preventDefault(); const b = $('#pc button'), m = $('#pcm'); b.disabled = true; m.textContent = '';
      try { const r = ok(await SB.rpc('promo_use', { the_code: $('#pcode').value })); if (!r.ok) { m.textContent = PROMOWHY[r.why] || PROMOWHY.wrong; b.disabled = false; return; } PAYSEEN = true; await loadPlan(); await V.plan(); $('#paymsg').textContent = 'Code accepted. 30 free days were added to your account.'; }
      catch (er) { m.textContent = why(er); b.disabled = false; } };
    const tell = t => { const m = $('#paymsg'); if (m) m.textContent = t; }, opened = async () => { PAIDBACK = false; PAYSEEN = true; await loadPlan(); await V.plan(); tell('Payment received. Your account is open.'); }, topped = async k => { PAIDBACK = false; PAYSEEN = true; await V.plan(); tell(k === 'plan' ? 'Payment received. Your extra AI case plans are ready.' : 'Payment received. Your extra AI drafts are ready.'); };
    $$('[data-top]').forEach(b => { b.onclick = async () => { b.disabled = true; tell('Opening the payment page.'); try { const r = await payCall('start', b.dataset.top); if (r.paid) return void await topped(r.paid); location.href = r.url; } catch (er) { b.disabled = false; tell(er.say || 'The payment service is busy. Try again in a minute.'); $('#paymsg').scrollIntoView({ block: 'center' }); } }; });
    if ($('#paynow')) $('#paynow').onclick = async e => { const t = e.target; t.disabled = true; tell('Opening the payment page.'); try { const r = await payCall('start'); if (r.paid) return void await opened(); location.href = r.url; } catch (er) { t.disabled = false; tell(er.say || 'The payment service is busy. Try again in a minute.'); } };
    if (back) { PAIDBACK = false; tell('Checking your payment with Razorpay.');
      for (let i = 0; i < 4; i++) { const r = await payAsk(); if (!location.hash.startsWith('#/plan')) { if (r.paid) { await loadPlan(); showPlan(); } return; } if (r.top) return void await topped(r.top); if (r.paid) return void await opened(); await new Promise(z => setTimeout(z, 3000)); }
      tell('Razorpay has not confirmed the payment yet. Wait a few minutes, then press Check again.'); }
    else if (PAYSEEN) PAYSEEN = false;
    else { const r = await payAsk(); if (location.hash.startsWith('#/plan')) { if (r.top) await topped(r.top); else if (r.paid) await opened(); } }
  },
  forgot: async () => {
    authPage('Reset your password', 'Reset your password', 'Enter your email and we will send you a link.', '<form id="fo" class="aform">' + fld('Email', 'email', 'email', 'username', ' required') + '<button class="btn">Send the link</button>' + MSG + '</form><p><a class="lnk" href="#/signin">Back to sign in</a></p>');
    wire('fo', async f => { ok(await SB.auth.resetPasswordForEmail(f.get('email').trim(), { redirectTo: HOMEURL() })); return 'If that address has an account, a link is on its way.'; });
  },
  password: async () => {
    if (!USER) return void (location.hash = '#/forgot');
    authPage('Choose a new password', 'Choose a new password', '', '<form id="fp" class="aform">' + fld('New password <small>At least 10 characters</small>', 'password', 'password', 'new-password', ' required minlength="10" maxlength="72"') + '<button class="btn">Save password</button>' + MSG + '</form>');
    wire('fp', async f => { ok(await SB.auth.updateUser({ password: f.get('password') })); RECOVERY = false; return 'Your password is changed. <a class="lnk" href="#/account">Go to my account</a>'; });
  },
  account: async () => {
    if (!USER) return void (location.hash = '#/signin');
    const m = USER.user_metadata || {}, n = Object.keys(F).reduce((s, k) => s + own.list(k).length, 0);
    authPage('My account', 'My account', '', '<dl class="facts"><dt>Email</dt><dd>' + esc(USER.email) + '</dd>' + (planLine() ? '<dt>Plan</dt><dd><span>' + planLine() + '</span> <a class="lnk" href="#/plan">Your plan</a></dd>' : '') + '<dt>Desk entries</dt><dd>' + n + '</dd></dl><p><a class="btn" href="#demo">Open my desk</a> <a class="btn outline" href="#/library">Open the law library</a> <a class="btn outline" href="#/ai-usage">AI usage</a> <a class="btn outline" href="#/how-to">How to use VakilIQ</a>' + (ADMIN ? ' <a class="btn outline" href="#/admin">Open admin</a>' : '') + '</p><h2>Your details</h2><form id="fa" class="aform">' + fld('Name', 'name', 'text', 'name', ' required maxlength="100" value="' + esc(m.name) + '"') + fld('City and court', 'city', 'text', '', ' maxlength="120" value="' + esc(m.city) + '"') + '<button class="btn small">Save details</button>' + MSG + '</form><h2>Password</h2><p><a class="lnk" href="#/password">Change my password</a></p><h2>Sign out</h2><div class="actions"><button class="btn small outline" data-out="local">Sign out</button><button class="btn small outline" data-out="global">Sign out on every device</button></div><h2>Delete my account</h2><p>This permanently deletes your account and everything in your desk. It cannot be undone.</p><form id="fd" class="aform">' + fld('Type DELETE to confirm', 'sure', 'text', 'off', ' required pattern="DELETE"') + '<button class="btn small outline">Delete my account</button>' + MSG + '</form>');
    wire('fa', async f => { ok(await SB.auth.updateUser({ data: { name: f.get('name').trim(), city: f.get('city').trim() } })); return 'Saved.'; });
    wire('fd', async f => { if (f.get('sure') !== 'DELETE') throw { say: 'Type DELETE in capitals to confirm.' }; await TRSTORE.supabase.del(await trRpc('training_files', { only_unused: false })); await CFS.wipe(); const lost = (await trRpc('case_room', { all_ages: true })).lost; if (lost.length) await SB.storage.from('casefiles').remove(lost); ok(await SB.rpc('delete_my_account')); await SB.auth.signOut({ scope: 'local' }); return ''; });
  }
};
/* admin page. The database checks admin rights on every call; hiding the page is only for tidiness. */
const when = s => { if (!s) return 'Never'; const d = new Date(s); return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); };
const ACTS = { suspend: ['Suspend', 'was suspended', 'They will be signed out and cannot open their desk until you restore them.'], restore: ['Restore', 'was restored', 'They can sign in again.'], make_admin: ['Make admin', 'was made an admin', 'They will see everyone’s name and email, and can suspend accounts and add or remove admins, including you.'], remove_admin: ['Remove admin', 'is no longer an admin', 'They keep their normal account.'], ai_on: ['', 'is on, limits saved'], ai_off: ['', 'was switched off'],
  paid: ['Mark as paid', 'was marked as paid for 30 days', 'Do this only after you see their payment in Razorpay. It gives their account 30 more days.'], top_draft: ['Take back extra drafts', 'lost their last top-up', 'This takes back their last top-up of AI drafts. It works only if none of it was used. Any refund is made in Razorpay, not here.'], top_plan: ['Take back extra case plans', 'lost their last top-up', 'This takes back their last top-up of AI case plans. It works only if none of it was used. Any refund is made in Razorpay, not here.'], unpaid: ['Take back 30 days', 'lost their last 30 days', 'This takes back the last 30 days added to the account. Paid days go first, then free days from a promo code. Any refund is made in Razorpay, not here.'], promo_made: ['', 'made'] };
AV.admin = async () => {
  if (!USER) { setNext('#/admin'); return void (location.hash = '#/signin'); }
  if (!ADMIN) return void authPage('Admins only', 'Admins only', 'Your account does not have admin access.', '<p><a class="lnk" href="#/account">Go to my account</a></p>');
  let q = '', pg = 0;
  page('Admin', '<div class="wrap body adminw"><h1 tabindex="-1">Admin</h1><div class="stats four" id="at"></div><p id="atr" class="muted"></p><h2>People</h2><form class="search" id="as"><label class="vh" for="aq">Search people</label><input id="aq" type="search" placeholder="Name, email or city" autocomplete="off"><button class="btn">Search</button></form><p id="am" class="muted" role="status" aria-live="polite"></p><div id="al2"></div><h2>Promo codes</h2><p>Each code gives 30 free days with 5 AI drafts. A code works once, and an account can use only one.</p><form id="pm" class="aform"><label>How many codes<input id="pmn" type="number" min="1" max="50" value="5" required></label><label>Use within (days)<input id="pmd" type="number" min="1" max="365" value="90" required></label><label>Note <small>Optional. Only admins see it</small><input id="pmt" maxlength="100" autocomplete="off"></label><button class="btn">Make codes</button></form><p id="pmm" role="status"></p><div id="pml"></div><p><a class="lnk" href="#/ai-usage">AI usage and limits</a></p><p class="muted">You can see how many desk entries someone has, but not what is in them.</p><h2>Recent admin changes</h2><div id="ah"></div></div>');
  const fail = e => { $('#am').textContent = (e.code === 'P0001' || e.code === 'P0002') && e.message ? e.message + '.' : e.code === '42501' ? 'Your admin access has been removed.' : why(e); };
  const totals = async () => { const d = ok(await SB.rpc('admin_totals')); if ($('#at')) $('#at').innerHTML = [['People', d.people], ['Joined in 7 days', d.week], ['Signed in, 7 days', d.active], ['Suspended', d.suspended]].map(([a, b]) => '<div><small>' + a + '</small><b>' + num(b) + '</b></div>').join(''); };
  const hist = async () => { const d = ok(await SB.rpc('admin_history')); if ($('#ah')) $('#ah').innerHTML = d.map(x => '<div class="entry"><span>' + esc(x.target_email) + ' ' + esc((ACTS[x.action] || ['', x.action])[1]) + '<small>By ' + esc(x.admin_email) + '</small></span><span>' + when(x.at) + '</span></div>').join('') || '<p class="muted">No changes yet.</p>'; };
  const list = async () => {
    const d = ok(await SB.rpc('admin_people', { search: q, page: pg })), pl = Object.fromEntries(ok(await SB.rpc('admin_access', { people: d.map(x => x.id) })).map(x => [x.id, x])), tp = Object.fromEntries(ok(await SB.rpc('admin_topups', { people: d.map(x => x.id) })).map(x => [x.id, x])); if (!$('#al2')) return; const n = d.length ? Number(d[0].total) : 0;
    $('#al2').innerHTML = d.map(x => { const self = x.id === USER.id, b = a => '<button class="btn small outline" data-act="' + a + '" data-id="' + esc(x.id) + '" data-em="' + esc(x.email) + '">' + ACTS[a][0] + '</button>'; return '<div class="person"><div><strong>' + esc(x.name || 'No name') + '</strong> ' + (x.admin ? '<span class="tag ok">Admin</span> ' : '') + (x.suspended ? '<span class="tag warn">Suspended</span> ' : '') + (x.confirmed ? '' : '<span class="tag">Email not confirmed</span> ') + (self ? '<span class="tag">You</span> ' : '') + (pl[x.id] && !x.admin ? '<span class="tag ' + ({ paid: 'ok', promo: 'ok', ended: 'warn' }[pl[x.id].state] || '') + '">' + ({ paid: 'Paid until ', promo: 'Free until ', trial: 'Free trial until ', ended: 'Ended ' })[pl[x.id].state] + when(pl[x.id].until).split(',')[0] + '</span>' : '') + '<small>' + esc(x.email) + (x.city ? '. ' + esc(x.city) : '') + (x.interest ? '. Interested in ' + esc(x.interest) : '') + '</small><small>Joined ' + when(x.joined) + '. Last sign-in: ' + when(x.last_seen) + '. ' + num(x.entries) + ' desk entr' + (Number(x.entries) === 1 ? 'y' : 'ies') + '</small>' + (tp[x.id] && (tp[x.id].draft_left || tp[x.id].plan_left) ? '<small>Top-ups left: ' + tp[x.id].draft_left + ' AI drafts, ' + tp[x.id].plan_left + ' AI case plans</small>' : '') + '</div><div class="actions">' + (!x.admin && pl[x.id] ? b('paid') + (pl[x.id].state === 'paid' || pl[x.id].state === 'promo' ? b('unpaid') : '') : '') + (tp[x.id] && tp[x.id].draft_left ? b('top_draft') : '') + (tp[x.id] && tp[x.id].plan_left ? b('top_plan') : '') + (self ? '' : x.suspended ? b('restore') : x.admin ? b('remove_admin') : (x.confirmed ? b('make_admin') : '') + b('suspend')) + '</div></div>'; }).join('') + (n > 50 ? '<div class="pn">' + (pg ? '<button class="lnk" data-pg="-1">← Newer</button>' : '<span></span>') + ((pg + 1) * 50 < n ? '<button class="lnk" data-pg="1">Older →</button>' : '') + '</div>' : '') || '<p>No one matches that search.</p>';
    $('#am').textContent = num(n) + (n === 1 ? ' person' : ' people') + (q ? ' found' : '');
  };
  const train = async () => { const d = ok(await SB.rpc('training_totals')); if ($('#atr')) $('#atr').textContent = many(d.trainings, 'training') + ', ' + many(d.students, 'student') + '. Recordings use ' + trMB(d.used) + ' of ' + trMB(d.room) + '. Played this month: ' + trMB(d.played) + ' of ' + trMB(d.month) + '.'; };
  const promos = async () => { const d = ok(await SB.rpc('admin_promos')); if ($('#pml')) $('#pml').innerHTML = d.map(x => '<div class="entry"><span><strong translate="no">' + promoShow(x.code) + '</strong>' + (x.note ? ' ' + esc(x.note) : '') + '<small>' + (x.used_at ? 'Used by ' + esc(x.email || 'a deleted account') + ', ' + when(x.used_at) : x.over ? 'Expired' : 'Not used. Use before ' + when(x.expires).split(',')[0]) + '</small></span>' + (x.used_at || x.over ? '<span></span>' : '<span style="white-space:nowrap"><button class="btn small outline" data-copy1="' + x.code + '">Copy</button> <button class="btn small outline" data-stop="' + x.code + '">Stop</button></span>') + '</div>').join('') || '<p class="muted">No codes yet.</p>'; };
  const pfail = e => { $('#pmm').textContent = e.code === 'P0001' && e.message ? e.message + '.' : e.code === '42501' ? 'Your admin access has been removed.' : why(e); };
  $('#pm').onsubmit = async e => { e.preventDefault(); const b = $('#pm button'); b.disabled = true; try { const r = ok(await SB.rpc('admin_promo_make', { how_many: +$('#pmn').value, valid_days: +$('#pmd').value, the_note: $('#pmt').value })); await promos(); $('#pmm').textContent = many(r.length, 'code') + ' made.'; hist().catch(() => { }); } catch (er) { pfail(er); } b.disabled = false; };
  $('#pml').onclick = async e => { const c = e.target.closest('[data-copy1]'), s = e.target.closest('[data-stop]'); try { if (c) { await navigator.clipboard.writeText(promoShow(c.dataset.copy1)); $('#pmm').textContent = 'Copied ' + promoShow(c.dataset.copy1) + '.'; } if (s) { s.disabled = true; ok(await SB.rpc('admin_promo_stop', { the_code: s.dataset.stop })); await promos(); $('#pmm').textContent = promoShow(s.dataset.stop) + ' was stopped.'; } } catch (er) { pfail(er); } };
  const all = () => Promise.all([totals(), list(), hist(), train(), promos().catch(pfail)]).catch(fail);
  $('#as').onsubmit = e => { e.preventDefault(); q = $('#aq').value.trim(); pg = 0; list().catch(fail); };
  $('#al2').onclick = e => {
    const g = e.target.closest('[data-pg]'); if (g) { pg += +g.dataset.pg; list().catch(fail); return; }
    const b = e.target.closest('[data-act]'); if (!b) return; const { act, id, em } = b.dataset;
    modal('<h2 tabindex="-1">' + ACTS[act][0] + '?</h2><p><strong>' + esc(em) + '</strong></p><p>' + ACTS[act][2] + '</p>' + (act === 'paid' ? '<label>Razorpay payment id <small>Optional. Stops the same payment being used twice</small><input id="pref" maxlength="100" placeholder="pay_…" autocomplete="off"></label>' : '') + '<div class="actions"><button class="btn" id="yes">' + ACTS[act][0] + '</button><button class="btn outline" data-close>Cancel</button></div>');
    $('#yes').onclick = async x => { x.target.disabled = true; try { ok(await (act === 'paid' ? SB.rpc('admin_paid', { target: id, the_ref: $('#pref').value }) : act === 'unpaid' ? SB.rpc('admin_unpaid', { target: id }) : act.startsWith('top_') ? SB.rpc('admin_topup_back', { target: id, what: act.slice(4) }) : SB.rpc('admin_act', { target: id, what: act }))); $('#modal').close(); await all(); $('#am').textContent = em + ' ' + ACTS[act][1] + '.'; } catch (er) { $('#modal').close(); fail(er); } };
  };
  await all();
};
/* the desk, stored in the account. Row-level security limits every row to its owner. */
const keep = (o, id) => Object.defineProperty(o, '_id', { value: id });
const cloud = {
  d: {}, ok: 1, list(k) { return this.d[k] || []; },
  async load() { this.d = {}; if (!USER) return; const r = ok(await SB.from('desk_items').select('id,kind,data').order('created_at').limit(5000)); r.forEach(x => (this.d[x.kind] = this.d[x.kind] || []).push(keep(x.data, x.id))); await CFS.load(); },
  async add(k, o) { if (k === 'files' && !('case' in o)) o.case = await pickCase(); const r = ok(await SB.from('desk_items').insert({ kind: k, data: o }).select('id').single()); (this.d[k] = this.d[k] || []).push(keep(Object.assign({}, o), r.id)); },
  async set(o, change) { const d = Object.assign({}, o, change), r = ok(await SB.from('desk_items').update({ data: d }).eq('id', o._id).select('id')); if (!r.length) throw new Error('not changed'); Object.assign(o, change); },
  async del(k, i) { const o = this.d[k][i]; if (k === 'matters' && CFS.of(o._id).length) await CFS.del(CFS.of(o._id)); ok(await SB.from('desk_items').delete().eq('id', o._id)); this.d[k].splice(this.d[k].indexOf(o), 1); },
  async wipe() { await CFS.wipe(); ok(await SB.from('desk_items').delete().eq('user_id', USER.id)); this.d = {}; }
};
function showAccount() { const a = $('#acct'); if (!a) return; a.textContent = USER ? 'My account' : 'Sign in'; a.href = USER ? '#/account' : '#/signin'; $$('[data-early]').forEach(b => { if (!b.closest('#pricing')) b.hidden = !!USER; }); let n = $('#anav'); if (ADMIN && !n) { n = document.createElement('a'); n.id = 'anav'; n.href = '#/admin'; n.textContent = 'Admin'; $('#links').append(n); } if (n) n.hidden = !ADMIN; }
async function setSession(s) { const id = s && s.user.id, was = USER && USER.id; SESSION = s; USER = s ? s.user : null; if (id === was) return false; ADMIN = false; PLAN = null; if (USER) { await loadPlan().catch(() => { }); try { const r = await SB.rpc('is_admin'); ADMIN = r.data === true; } catch (e) { } } showAccount(); showPlan(); document.body.classList.toggle('out', !!SITE.lock && !USER); if (!USER && SITE.lock) { LKEY = null; DB = null; OFC = null; LIB = null; SE = []; ACT = {}; MAP = null; VOC = null; cache.clear(); for (const k in CD) delete CD[k]; } try { await cloud.load(); } catch (e) { cloud.d = {}; cloud.ok = 0; } panel(pn, 1); return true; }
/* The how-to video, in Kannada and English. It opens by itself once for each account, and stays on the page #/how-to. The account remembers it, so it does not open again on another device. */
const HOWV = 1, HOWL = [['kn', 'ಕನ್ನಡ'], ['en', 'English']];
const howBox = () => '<div class="howto"><div class="seg" role="group" aria-label="Language of the video">' + HOWL.map(([l, n]) => '<button type="button" data-how="' + l + '" lang="' + l + '" translate="no">' + n + '</button>').join('') + '</div><div class="adv"><video class="advert" playsinline preload="none" width="1280" height="720" aria-label="How to use VakilIQ"></video><button type="button" class="playbig" aria-label="Play the video"><svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><path d="M7 4l14 8-14 8z" fill="currentColor"/></svg></button></div></div>';
function howOn(box) {
  const v = $('video', box), b = $('.playbig', box), pick = (l, go) => { $$('[data-how]', box).forEach(x => x.setAttribute('aria-pressed', x.dataset.how === l)); v.poster = 'video/howto-' + l + '.webp?v=' + HOWV; v.src = 'video/howto-' + l + '.mp4?v=' + HOWV; b.hidden = false; if (go) play(); };
  const play = () => { b.hidden = true; v.play().catch(() => { b.hidden = false; }); };
  b.onclick = () => { play(); v.focus({ preventScroll: true }); }; v.onplay = () => { b.hidden = true; v.controls = true; };
  $$('[data-how]', box).forEach(x => x.onclick = () => pick(x.dataset.how, !v.paused)); pick(TR.lang === 'kn' ? 'kn' : 'en');
}
AV['how-to'] = async () => { page('How to use VakilIQ', '<div class="wrap body"><h1 tabindex="-1">How to use VakilIQ</h1><p>This short video shows the main steps, one at a time.</p>' + howBox() + '</div>'); howOn($('.howto', view)); };
document.getElementById('modal').addEventListener('close', () => $$('video', $('#modal')).forEach(v => v.pause()));
const howSeen = { get: () => { try { return localStorage.getItem('vakiliq-howto') === USER.id; } catch (e) { return false; } }, set: () => { try { localStorage.setItem('vakiliq-howto', USER.id); } catch (e) { } } };
async function howFirst() {
  const quiet = () => !USER || RECOVERY || planOver() || /^#\/(join|password|plan|how-to)/.test(location.hash) || !!$('dialog[open]');
  if (quiet() || howSeen.get()) return; const id = USER.id, r = await SB.auth.getUser().catch(() => null); if (!r || r.error || !r.data.user) return;
  if ((r.data.user.user_metadata || {}).howto_seen) { if (USER && USER.id === id) howSeen.set(); return; }
  await new Promise(z => setTimeout(z, 600)); if (quiet() || USER.id !== id) return;
  modal('<h2 tabindex="-1">New to VakilIQ?</h2><p>This short video shows the main steps, one at a time.</p>' + howBox() + '<p class="muted">To watch it again, open “How to use VakilIQ” at the bottom of any page.</p><div class="actions"><button class="btn" data-close>Start using VakilIQ</button></div>'); howOn($('.howto', $('#detail')));
  howSeen.set(); SB.auth.updateUser({ data: { howto_seen: new Date().toISOString().slice(0, 10) } }).catch(() => { });
}
async function initAuth() {
  const h = new URLSearchParams(location.hash.replace(/^#\/?/, '')), err = h.get('error_code') || h.get('error'); RECOVERY = h.get('type') === 'recovery';
  if (err) { LINKERR = WHY[err] || 'That link did not work. Ask for a new one.'; history.replaceState(null, '', '#/signin'); }
  if (!SB) { showAccount(); return; }
  const { data } = await SB.auth.getSession(); await setSession(data.session); showAccount();
  if (h.get('access_token')) history.replaceState(null, '', RECOVERY ? '#/password' : joinNote.get() ? '#/join/' + joinNote.get() : '#/account');
  SB.auth.onAuthStateChange((ev, s) => { setTimeout(async () => {
    if (ev === 'PASSWORD_RECOVERY') { await setSession(s); location.hash = '#/password'; return; }
    const changed = await setSession(s); if (!changed) return;
    if (ev === 'SIGNED_IN') { const n = NEXT() || (joinNote.get() ? '#/join/' + joinNote.get() : ''); setNext(''); if (n) location.hash = n; else { location.hash = ''; route(); } howFirst().catch(() => { }); }
    if (ev === 'SIGNED_OUT') { setNext(''); if (SITE.lock) { location.hash = ''; route(); } else if (location.hash.startsWith('#/')) location.hash = '#/signin'; }
  }, 0); });
}
document.addEventListener('click', async e => { const b = e.target.closest('[data-out]'); if (!b) return; b.disabled = true; const r = await SB.auth.signOut({ scope: b.dataset.out }); if (r.error) { await SB.auth.signOut({ scope: 'local' }); } });
