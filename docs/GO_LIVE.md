# Going live on www.lnffl.com

Every step here is done by the commissioner in the LNFFL accounts (never The Legs Open's). Do them in order.

## 1. GitHub (LNFFL account)

1. Create a **private** repository, e.g. `lnffl-site`, with no README.
2. Push this repository to it, `main` as the default branch (the schedule only runs on the default branch).
3. Settings > Actions > General > Workflow permissions: **Read and write** (the update commits the data files).

## 2. Supabase (LNFFL project)

1. Follow `supabase/README.md` (run the migration, run the RLS test, turn on the Before User Created hook, add
   yourself as admin).
2. SQL editor: run `migration/cap.sql` (made by `node tools/migrate_artifact.mjs migration/cap.ndjson
   migration/capmeta.json`). Check: `select count(*) from cap;` gives **254**.
3. **Email sending (required).** Supabase's built-in email only reaches addresses on your Supabase team, so
   league members would never get a sign-in email. Authentication > Emails > SMTP settings: connect a sending
   service (Resend, Brevo, Postmark and others have free tiers). The service will ask for DNS records for a
   sending subdomain such as `send.lnffl.com`; add only those. Don't change the existing MX, autodiscover or
   Microsoft TXT records, or league email stops.
4. Authentication > Emails > Templates > **Magic Link**: subject `Your LNFFL sign-in link`, body:
   ```html
   <p>Sign in to www.lnffl.com:</p>
   <p><a href="{{ .ConfirmationURL }}">Sign in</a></p>
   <p>Or enter this code on the site: <b>{{ .Token }}</b></p>
   ```
   The code is for phones, where the link can open in a different browser from the one that asked for it.
5. Authentication > URL Configuration: Site URL `https://www.lnffl.com`. Redirect URLs: `https://www.lnffl.com/**`
   only. Don't add `*.vercel.app`: anyone can host a page there, and a sign-in link sent to it would hand them
   that member's login. (Signing in therefore only works on www.lnffl.com, not on Vercel preview addresses.)
6. Project Settings > API: copy the **Project URL** and the **anon public** key (never the service_role key).

## 3. Vercel (LNFFL account)

1. In this folder, in PowerShell: `npx vercel@latest login`, then `npx vercel@latest link --cwd public`
   and create a new project called `lnffl` when asked. **Don't connect it to the GitHub repository**: the
   GitHub workflow deploys it, and a Git connection would start a second, pointless build on every data commit.
2. `public\.vercel\project.json` now holds `orgId` and `projectId` (the folder is git-ignored).
3. Account Settings > Tokens: create a token scoped to the LNFFL team, no expiry or a long one.

## 4. GitHub secrets and variables

Repository > Settings > Secrets and variables > Actions:

| Kind | Name | Value |
|---|---|---|
| Secret | `VERCEL_TOKEN` | the token from 3.3 |
| Secret | `VERCEL_ORG_ID` | `orgId` from 3.2 |
| Secret | `VERCEL_PROJECT_ID` | `projectId` from 3.2 |
| Variable | `SUPABASE_URL` | Project URL from 2.6 |
| Variable | `SUPABASE_ANON_KEY` | anon public key from 2.6 (it's public by design; it goes in the page) |

Then Actions > **Update from MFL** > Run workflow. It should end green with a `*.vercel.app` address in the
Deploy step. Open it and check the site.

## 5. Domain

1. Vercel > project `lnffl` > Settings > Domains: add `www.lnffl.com`, then `lnffl.com` set to redirect to
   `www.lnffl.com`.
2. Microsoft 365 admin > Settings > Domains > lnffl.com > DNS records: change **only** the `www` CNAME to the
   value Vercel shows, and the `@` A record to Vercel's IP. Leave MX, TXT, autodiscover and any other records alone.
3. Wait for Vercel to show both domains as valid (minutes to a few hours).

## 6. Check it (Claude can do this in Chrome)

- Home loads; `#cap` shows the ledger; signed out, `#awards` asks you to sign in; Lineup Watch isn't in the menu.
- Sign in with your email (link or code), open `#admin`, add a test member, then remove them.

## 7. Then

- Add the members on `#admin` > Members, and tell the league.
- Daily cap sync: follow `tools/CAP_RUNBOOK.md` (it now uses `#admin`). Lineup pushes: `tools/RUNBOOK.md`.
- Retire the artifact's scheduled update and its cap sync when you're happy; leave the artifact alone until then.
