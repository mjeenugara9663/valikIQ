# VakilIQ

A digital law office for advocates in India, at https://vakiliq.vrisama.in. This is a preview: live AI, payments and court connections are not built yet.

## What is in the site

- 861 central Acts (36,895 sections) and 1,204 other central laws, including the Constitution
- 114 matches between the IPC, CrPC and Evidence Act and the BNS, BNSS and BSA
- Eight Supreme Court and Delhi High Court decisions, with images of the official pages
- Titles and links for about 63,000 State Acts, rules, notifications and regulator notices
- A desk for matters, dates, clients, fees and notes

The **Sources and limits** page on the site lists every source, what was checked and what is missing. It is a research aid, not legal advice.

## Files

| Path | What it is |
|---|---|
| `index.html`, `app.js`, `style.css`, `supabase.js`, `data/` | The built website. GitHub Pages serves these. Edit `src/` instead |
| `src/` | Page layout, styles, code, and the text on judgments and topics |
| `proof/` | Page images from official court and Gazette PDFs, with the text read from them |
| `settings.json` | Supabase address and public key, and the site address |
| `supabase/migrations/` | Database table and access rules for accounts |
| `functions/` | Not active on GitHub Pages. For a later move to Cloudflare Pages, to keep the law files behind the sign-in |
| `tools/` | Build scripts |

## Build it again

You need Python 3 with `pandas` and `pyarrow`.

```
git clone https://github.com/kanoonhq/open-laws ../open-laws
git -C ../open-laws checkout 64244b2670b5dd860bfb3b05779e3c355f918fe8
python3 tools/build_data.py ../open-laws/data/
python3 tools/build.py             # the website
python3 tools/build.py --offline   # one file that works without internet
```

## Accounts

Accounts use Supabase. Until `supabaseUrl` and `supabaseKey` are set in `settings.json`, the sign-in button is hidden and desk entries stay in the visitor's browser. Use only the publishable key here, never the secret key.

Admins are listed in the database table `private.admins`, not in the code. An admin can add or remove others on the site's Admin page. The database checks admin rights on every call.

On GitHub Pages every file is public, so accounts protect people's desk entries, not the law library.

## Before launch

- The law text comes from India Code through the [Open Laws India](https://github.com/kanoonhq/open-laws) dataset. India Code's own terms restrict copying and commercial use, so get legal clearance first.
- The privacy and terms pages are drafts and need a lawyer's review.
