# VakilIQ

A law library and desk for advocates in India. Live at https://vakiliq.vrisama.in

Visitors see a short landing page. Everything else needs a signed-in account.

## What is in here

| Path | What it is |
|---|---|
| `index.html`, `app.js`, `style.css`, `supabase.js`, `data/*.bin`, `proof/`, `shots/`, `video/` | The built website. Do not edit by hand |
| `src/` | The page, styles, text and code. `land.html` is the landing page |
| `settings.json` | Supabase address and public key, the site address, and `lockLibrary` |
| `supabase/migrations/` | Database tables and access rules |
| `tools/build.py` | Builds the website, or one offline file with `--offline` |
| `tools/unpack.py` | Unlocks `data/*.bin` so the site can be rebuilt |
| `tools/build_data.py` | Packs the Open Laws India dataset |
| `android/` | The Android app. It opens this website full screen (a Trusted Web Activity). `.github/workflows/android.yml` builds it and opens it on a test phone |
| `.well-known/assetlinks.json` | Tells Android that the app and this website belong together. It must hold the fingerprint of every key that signs the app |
| `offline.html`, `sw.js`, `manifest.webmanifest`, `icons/`, `delete-account.html` | The no-internet page, the app icons, and the public page Google Play links to for deleting an account |
| `tools/official/` | The scripts that read the Gazette PDFs and section tables. Kept as a record of how it was done |

## Build it again

You need Python 3 with the `cryptography` package.

1. In Supabase, open the table `private.library_key` and copy the key into a file named `.library-key` here. Git ignores that file. Never commit it.
2. Run:

```
python3 tools/unpack.py            # only if data/*.b64 is missing
python3 tools/build.py             # the website
python3 tools/build.py --offline   # one file that works without internet or accounts
```

## How the lock works

The law files in `data/` are encrypted. After someone signs in, the database gives their browser the key through `library_key()`. Visitors and suspended accounts are refused.

Limits: this repository is public, so its older commits hold unlocked copies, and the page images, judgment summaries and code can be read here. Moving to a private repository closes that.

## Accounts and admins

Accounts use Supabase. Use only the publishable key in `settings.json`, never the secret key. Admins are listed in the table `private.admins`, and an admin can add or remove others on the site's Admin page. The database checks admin rights on every call.

## Where the law comes from

- Central Acts: India Code text from [Open Laws India](https://github.com/kanoonhq/open-laws) v0.9.0, commit `64244b2670b5dd860bfb3b05779e3c355f918fe8`.
- BNS, BNSS and BSA: compared word by word with reference copies. Nine BNSS sections were corrected from the Gazette (CG-DL-E-25122023-250884).
- Old to new sections: the section tables in those reference copies, which are marked "For Reference only".
- Arrest, bail and court, and the court forms: the First and Second Schedules of the BNSS in the Gazette. The certificate is from the Schedule of the BSA.

Permissions and legal checks are still open before a public launch. The Privacy and Terms pages are drafts.
