# Quokka Days

A web app that helps Working Holiday Makers in Australia track the **88 days of specified work** needed for a second-year visa (subclass 417/462). You log each shift, the app works out paid hours after unpaid breaks, and a smiling quokka keeps you motivated along the way.

The interface is in Spanish for the Latin American backpacker community. The code, database and documentation are in English.

## Features

- **Day-by-day logging.** Open any week, tap a day and enter your start time, finish time and whether you took the 30-minute unpaid break. Shifts that run past midnight are supported.
- **Paid hours, like your payslip.** Unpaid breaks are subtracted automatically. The break is pre-ticked for shifts of 5 hours or more and can be changed.
- **Week-based counting rule.** A week with 35+ paid hours counts as 7 days (weekends included). A shorter week counts only the days worked.
- **Clear progress.** Days done, days left (as full weeks plus extra days), total paid hours and a progress bar.
- **Private accounts.** Passwordless sign-in with an email link (Supabase Auth). Row Level Security ensures each person can only read and change their own shifts.
- **Quokka coach.** 30 rotating motivational messages for migrants, plus a progress note that changes as you go.
- **Demo mode.** Try it without an account. Data stays in the browser.
- **Responsive, light and dark mode, reduced-motion friendly.**

## Tech stack

| Layer | Choice |
|---|---|
| Front end | Plain HTML, CSS and JavaScript, no build step |
| Back end | [Supabase](https://supabase.com): PostgreSQL + Auth |
| Security | Row Level Security policies (`supabase/schema.sql`) |
| Tests | Node's built-in test runner (`node:test`), no dependencies |
| Hosting | GitHub Pages |

## Data model

```
shifts
├── id                    uuid  PK
├── user_id               uuid  → auth.users (defaults to auth.uid())
├── work_date             date  unique per user
├── start_time            time
├── end_time              time  (≤ start_time means it ends the next day)
├── unpaid_break_minutes  smallint 0–120
├── paid_minutes          integer GENERATED (shift length − break)
└── created_at / updated_at
```

Two views sit on top of the table, both with `security_invoker = true` so they follow the same RLS rules:

- `weekly_progress`: paid hours, days worked and credited days per Monday-to-Sunday week.
- `user_progress`: total credited days, days left and paid hours per person.

The same counting logic lives in `js/core.js` as pure functions, covered by unit tests.

## Project structure

```
index.html              App shell (Spanish UI text)
css/styles.css          Styles and design tokens (light and dark)
js/core.js              Pure counting logic (browser + Node)
js/app.js               UI, auth and data access
js/strings.es.js        User-facing text, Spanish
js/messages.es.js       Quokka's motivational messages, Spanish
js/config.js            Supabase URL + anon key (empty = demo mode)
assets/quokka.jpg       Quokka photo (coach avatar)
assets/quokka.svg       Quokka illustration (favicon)
supabase/schema.sql     Table, constraints, RLS policies and views
tests/core.test.js      Unit tests for the counting logic
```

## Run it locally

```bash
npm test     # run the unit tests (Node 18+)
npm start    # serve at http://localhost:8000
```

Without Supabase settings the app opens in demo mode.

## Connect Supabase

1. Create a free project at supabase.com.
2. Open **SQL Editor → New query**, paste `supabase/schema.sql` and click **Run**.
3. In **Authentication → URL Configuration**, set **Site URL** to where the app will live (for example `https://<your-user>.github.io/quokka-days/`) and add `http://localhost:8000` to **Redirect URLs**.
4. Copy **Project URL** and the **anon public** key from **Project Settings → API** into `js/config.js`. The anon key is meant to be public; RLS is what protects the data.
5. Deploy with GitHub Pages: **Settings → Pages → Deploy from branch → main / root**.

> Supabase's built-in email service is rate-limited and meant for testing. For real users, add an SMTP provider (for example Resend or Brevo) in **Authentication → Emails → SMTP Settings**.

## Disclaimer

This is a personal planning tool, not immigration advice. Check the official requirements at [immi.homeaffairs.gov.au](https://immi.homeaffairs.gov.au) and keep your payslips for every week you claim.

## License

MIT
