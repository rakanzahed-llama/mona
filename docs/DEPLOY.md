# Deploying Mona to Vercel

A step-by-step guide for putting Mona online. It takes about 30 minutes. You do the clicking; nothing here needs the terminal except one optional step.

Vercel’s free **Hobby** plan is for personal, non-commercial projects. Once Mona has real users, or you charge for it, Vercel requires the **Pro** plan (paid, per team member). Check Vercel’s current pricing before launch.

---

## 1. Put the code on GitHub

You already do this with GitHub Desktop: make sure the latest commit is pushed (**Push origin**).

## 2. Create the Vercel project

1. Go to vercel.com and sign in with your GitHub account.
2. **Add New… → Project**, choose the `mona` repository, then **Import**.
3. Vercel detects the build on its own. Leave **Framework Preset**, **Build Command** and **Output Directory** as they are.
4. Don’t deploy yet: open **Environment Variables** first (next step).

## 3. Environment variables

Add each of these in the Vercel project (**Settings → Environment Variables**). Use the values from your `.env.local`, except where it says to make new ones.

| Name | Where it comes from | Secret? |
|---|---|---|
| `VITE_SUPABASE_URL` | `.env.local` | No (safe in the browser) |
| `VITE_SUPABASE_ANON_KEY` | `.env.local` | No (safe in the browser) |
| `SUPABASE_SERVICE_ROLE_KEY` | `.env.local` | **Yes** |
| `ANTHROPIC_API_KEY` | `.env.local` | **Yes** |
| `VITE_VAPID_PUBLIC_KEY` | new set for production (see below) | No |
| `VAPID_PRIVATE_KEY` | new set for production | **Yes** |
| `VAPID_SUBJECT` | your site address, e.g. `https://mona-yourname.vercel.app` | No |
| `CRON_SECRET` | new set for production | **Yes** |
| `MONA_AI_MONTHLY_CAP_USD`, `MONA_PLUS_MONTHLY_CAP_USD` | optional: Ask Mona cost cap per person a month, default `1.5` free and `4` with Plus | No |
| `MONA_AI_PER_MONTH`, `MONA_PLUS_PER_MONTH` | optional: Ask Mona questions a calendar month, default `30` free and `100` with Plus | No |

Do **not** add `SUPABASE_DB_URL` to Vercel. It’s only for applying migrations from your computer.

**Making production push keys** (optional terminal step, recommended): in the Mona folder, run

```bash
node scripts/setup-push.mjs --file .env.production.local --subject https://your-site-address
```

It writes a fresh `VITE_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` and `CRON_SECRET` into `.env.production.local` without printing them. Open that file, copy each value into Vercel, then delete the file. (If you skip this, you can reuse the values from `.env.local`.)

Mark the secret ones as **Sensitive** in Vercel so they can’t be read back later.

## 4. Deploy

Click **Deploy**. When it finishes, Vercel shows your address, like `https://mona-yourname.vercel.app`.

## 5. Tell Supabase about the new address

In Supabase (**Authentication → URL Configuration**):

1. **Site URL**: your Vercel address.
2. **Redirect URLs**: add `https://your-address/auth/callback`. Keep `http://localhost:3000/auth/callback` for local work.

Without this, email confirmation links and Google sign-in would send people back to localhost.

If you use **Google sign-in**: in Google Cloud Console, the OAuth client’s authorised redirect URI stays the Supabase one (`https://<project>.supabase.co/auth/v1/callback`). Nothing changes there.

Also check **Authentication → Multi-Factor**: **TOTP (App Authenticator)** must be enabled for two-step sign-in. It is on by default.

## 6. Check where the server runs

Your Supabase database is in Tokyo (`ap-northeast-1`), and `vite.config.ts` already tells Vercel to run Mona’s server in Tokyo too (`hnd1`), because every page talks to the database. After the first deploy, **Settings → Functions** should show Tokyo. If you ever move the database, change the region in `vite.config.ts` to match.

## 7. Check the daily reminders job

`vite.config.ts` asks Vercel to call `/api/cron/reminders` once a day at 14:00 UTC (6pm in Dubai, 9am in New York). After deploying, **Settings → Cron Jobs** should list it. Vercel sends your `CRON_SECRET` with each run; anyone else gets “Unauthorized”.

The Hobby plan allows one run a day, which is all Mona needs.

## 8. Try it

On your phone:

1. Open your Vercel address in Safari or Chrome. Create an account and go through onboarding.
2. **Add to Home Screen** (iPhone: Share → Add to Home Screen). Open Mona from the new icon.
3. Profile → **Two-step sign-in**: turn it on with an authenticator app. Sign out and back in: it should ask for the code.
4. Profile → **Reminders**: turn them on, then **Send a test**. A notification should arrive with no amounts.
5. Profile → **Discreet mode**: the tab and the app name become “Notes”. (An app already on the home screen keeps its name; remove and re-add it.)
6. Tap **Quick exit**: you should land on a weather search.

## 9. Where to look when something goes wrong

- **Errors**: Supabase → Table Editor → `error_reports`. Amounts, emails and long numbers are removed before saving, and reports are deleted after 90 days.
- **Server logs**: Vercel → your project → **Logs**.
- **Ask Mona spend**: Supabase → `ai_usage` (cost per request).

## Before inviting real users

From `docs/BUILD_PLAN.md`, still to do:

- An independent security review of the Row-Level Security policies and server routes.
- A lawyer reviews and completes the privacy policy (`/privacy`) and terms (`/terms`), and the Learn content. Fill in every `[bracket]`.
- Decide how you’ll help someone who loses the phone with their authenticator app (the code page tells them to contact support from their account email).
- Apply to a bank-data provider early (approval can take weeks).
- Move to Vercel Pro and a paid Supabase plan (daily backups, no pausing) before launch.
