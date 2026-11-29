# LiftCrew

Moving companies book movers for busy days. Movers list their availability, get booked, and see their record.
Companies leave reviews that only other verified companies (and the reviewed mover) can see.

- **Company web app**: `apps/web` (Next.js)
- **Mover mobile app**: `apps/mobile` (Expo, iPhone and Android)
- **Backend**: Supabase (Postgres database, logins, privacy rules) in `supabase/`
- **Shared code**: `packages/shared`
- How it all fits together: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). The approved clickable prototype: `docs/prototype.html`.

> **Status:** the company site and the mover app install, typecheck, and build. Database privacy and booking
> rules are tested (114 checks). The live site is [liftcrew-pied.vercel.app](https://liftcrew-pied.vercel.app).
> Sign-in there fails until the Supabase project is restored. See **Restore the live site** below.

## Run it on your Mac (about 30 minutes the first time)

### 1. Install the tools
- **Node.js 22 LTS** from [nodejs.org](https://nodejs.org) (the macOS installer).
- **Expo Go** on your phone, from the App Store or Google Play, to try the mover app.

### 2. Create the database (free)
1. Sign up at [supabase.com](https://supabase.com) and create a new project. Pick a region near California and save the database password somewhere safe.
2. In the project, open **SQL Editor → New query**. Paste and run these files **in order**. Each should say "Success".
   1. `supabase/migrations/20261011000000_core.sql`
   2. `supabase/migrations/20261129000000_documents.sql`
3. Open **Authentication → URL Configuration**:
   - **Site URL:** `http://localhost:3000` while you are testing on your computer. For the live site use `https://liftcrew-pied.vercel.app`.
   - **Redirect URLs:** add all of these:
     - `http://localhost:3000/auth/callback`
     - `https://liftcrew-pied.vercel.app/auth/callback`
     - `liftcrew://auth-callback`
     - `exp://**`
4. Open **Project Settings → API** (or **API Keys**) and copy the **Project URL** and the **anon / publishable** key.
   Never put the `service_role` / secret key in either app.

### 3. Add your keys
Copy each example file and paste in the two values from step 2.4:

```bash
cd ~/Documents/LiftCrew
cp apps/web/.env.example apps/web/.env.local
cp apps/mobile/.env.example apps/mobile/.env
open -e apps/web/.env.local apps/mobile/.env
```

### 4. Install and start
```bash
cd ~/Documents/LiftCrew
npm install
(cd apps/mobile && npx expo install --fix)
npm run web        # company app at http://localhost:3000
```
In a second Terminal window:
```bash
cd ~/Documents/LiftCrew
npm run mobile     # scan the QR code with your phone's camera (Expo Go)
```

### 5. Try it end to end
1. **Company:** sign up at http://localhost:3000, confirm your email, and fill in onboarding.
   You'll land on "We're verifying your company".
2. **Verify it (you are LiftCrew staff):** in Supabase, open **Table Editor → companies**, set `verified` to `true`
   for that row, then refresh the web app.
3. **Mover:** in Expo Go, sign up with a different email and complete your profile.
4. **Verify the mover:** in **Table Editor → movers**, set `id_verified` to `true` and `background` to `clear`.
5. Post a job as the company, request or invite, accept on the phone, and so on.

Supabase's built-in email sender only allows a few emails per hour, which is enough for testing.
Set up your own email sender (Authentication → SMTP) before real users arrive.

## Tests
```bash
npm test                 # shared code: exports, dates, phone check, sensitive-number check
npm run test:db          # database privacy and booking rules (needs Postgres: brew install postgresql@16)
npm run build -w @liftcrew/web
npm run typecheck -w @liftcrew/mobile
```

## Restore the live site

The company app is already deployed at [https://liftcrew-pied.vercel.app](https://liftcrew-pied.vercel.app) (Vercel project `liftcrew`, root directory `apps/web`). The page loads. Sign-in and data fail because the Supabase project it was built with does not answer. On 29 Nov 2026 the hostname `gtzkmjsuertnejamfshb.supabase.co` did not resolve in public DNS. A paused project usually still resolves and returns an error. A missing hostname usually means the project was removed after sitting paused.

Do these steps in order. Use only the project URL and the **anon / publishable** key. Never put the `service_role` or secret key in Vercel or in either app.

1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and find the project named **LiftCrew**.
2. If it is listed as **paused**, click **Restore**. Wait until it is healthy. The existing deployment already points at project ref `gtzkmjsuertnejamfshb`, so you do not need new Vercel variables if that is the same project and the anon key did not change.
3. If LiftCrew is **not in the list**, it was deleted. Create a new project (region near California). In **SQL Editor**, run both migration files in the order under **Create the database** above. Then continue at step 5 with that new project's URL and anon key.
4. On a **restored** project, open **SQL Editor** and run `supabase/migrations/20261129000000_documents.sql` once. That adds document requests. Do not run `core.sql` again. On a **new** project you already ran both files in step 3, so skip this.
5. Open **Authentication → URL Configuration**:
   - **Site URL:** `https://liftcrew-pied.vercel.app`
   - **Redirect URLs:** `https://liftcrew-pied.vercel.app/auth/callback`, `http://localhost:3000/auth/callback`, `liftcrew://auth-callback`, and `exp://**`
6. Open **Project Settings → API Keys**. Copy the **Project URL** and the **anon** key (newer projects call this the **publishable** key). It starts with `eyJ` or `sb_publishable_`.
7. Open the Vercel project **liftcrew** → **Settings → Environment Variables**. Set, for Production:
   - `NEXT_PUBLIC_SUPABASE_URL` = the Project URL (`https://<ref>.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = the anon or publishable key
   Do not add any other Supabase key.
8. **Redeploy** Production if you changed either variable. Next.js bakes `NEXT_PUBLIC_` values in at build time. Restoring the same project with the same key does not need a redeploy.
9. Confirm a test company and a test mover (you are LiftCrew staff):
   - Sign up at https://liftcrew-pied.vercel.app/signup, confirm the email, and submit company details. You will see "We're verifying your company".
   - In **Table Editor → companies**, set `verified` to `true` for that row. Refresh the site. You should land on Jobs.
   - For the mover app, copy the same two values into `apps/mobile/.env` and follow **Install and start** above. Sign up in Expo Go with a **different** email and finish the profile.
   - In **Table Editor → movers**, set `id_verified` to `true` and `background` to `clear`.
   - Post a job on the website, request or invite that mover, and accept on the phone.
10. Supabase's built-in email sender only allows a few messages per hour. Set **Authentication → SMTP** before real users arrive.

## Put the company app online
The live project is already imported. For a new Vercel project:

1. At [vercel.com](https://vercel.com), sign in with GitHub and import `J3MSolutions/liftcrew`.
2. Set **Root Directory** to `apps/web` and add only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. Deploy. Then add `https://<your-site>/auth/callback` to Supabase's Redirect URLs and set it as the Site URL.

The mover app is published to the App Store and Google Play with Expo's EAS Build (`npx eas build`),
which needs an Apple Developer account ($99/year) and a Google Play account ($25 one time).

## Before real customers
- **Lawyer review** (California employment): the employer-of-record model, standby pay, and especially the
  shared company reviews, which may count as consumer reports under the federal FCRA and California ICRAA.
- **ID verification and background checks** through licensed vendors (for example Persona or Stripe Identity,
  and Checkr). Right now LiftCrew staff set `id_verified` and `background` by hand.
- **Privacy policy and terms of service**, including how movers see, respond to and dispute their record.
- **Supabase paid plan** for daily backups, and your own email sender.
- **The GitHub repository is public**, so anyone can read this code. It contains no passwords or keys; keep it that way.
- Pay-record **exports** (CSV, payroll hours, QuickBooks Online, QuickBooks Desktop IIF, Xero) are in the web app.
  There is no live connection that signs in to accounting software. Import the export yourself.
- **Document requests** store only a pointer: which document, which year, and whether it is in the payroll portal,
  email, or mail. LiftCrew never accepts the file.

## How data is protected
All rules live in the database, so they hold even if someone calls the API directly:
- Reviews: only verified companies and the reviewed mover can read them. Other movers never can.
- A mover's phone is visible only to companies that have a confirmed booking with them.
- Every change goes through a database function that checks who's asking.
- Document requests are visible only to that company and that mover.
- LiftCrew never stores Social Security, bank or card numbers, tax forms, ID photos or background reports.
  Text fields refuse anything shaped like those numbers.
