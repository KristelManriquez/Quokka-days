# Mis 88 días

A small web app that helps Working Holiday Makers in Australia track the **88 days of specified work** needed for a second-year visa (subclass 417/462). It is written in Spanish for the Latin American backpacker community, with a smiling quokka that keeps people motivated along the way.

> *Resumen en español:* una app para llevar la cuenta de los 88 días de trabajo específico para la segunda Working Holiday Visa. Cada persona crea su cuenta con su email, registra sus semanas y ve cuánto le falta. Sus datos son privados.

## Features

- **Week-based counting rule.** A week of 35 hours or more counts as 7 days (weekends included). A shorter week counts only the days actually worked.
- **Clear progress.** Days done, days left (shown as full weeks plus extra days), total hours, and a progress bar.
- **Private accounts.** Passwordless sign-in with an email link (Supabase Auth). Row Level Security makes sure each person can only read and change their own weeks.
- **Quokka coach.** 30 rotating motivational messages for migrants, plus a progress note that changes as you advance.
- **Demo mode.** Try it without an account. Data stays in the browser.
- **Responsive, light and dark mode, reduced-motion friendly.**

## Tech stack

| Layer | Choice |
|---|---|
| Front end | Plain HTML, CSS and JavaScript (no build step) |
| Back end | [Supabase](https://supabase.com): PostgreSQL + Auth |
| Security | Row Level Security policies in `supabase/schema.sql` |
| Hosting | GitHub Pages |

### Data model

`public.weeks` holds one row per person per week (`unique (user_id, week_start)`). `credited_days` is a **generated column**, so the counting rule lives in the database as well as in the UI. A check constraint makes `week_start` always a Monday. The `my_progress` view (`security_invoker`) returns each person's totals under the same RLS rules.

```
weeks
├── id             uuid  PK
├── user_id        uuid  → auth.users (defaults to auth.uid())
├── week_start     date  (Monday)
├── hours          numeric(5,2)  0–100
├── days_worked    smallint      0–7
├── note           text  ≤ 80 chars
├── credited_days  smallint  GENERATED (hours ≥ 35 → 7, else days_worked)
├── created_at / updated_at
```

## Project structure

```
index.html            App shell
css/styles.css        Styles (design tokens, light/dark)
js/config.js          Supabase URL + anon key (empty = demo mode)
js/phrases.js         Quokka's motivational messages
js/app.js             Auth, data access, counting logic, UI
assets/quokka.svg     Quokka illustration
supabase/schema.sql   Tables, constraints, RLS policies, view
```

## Run it yourself

1. **Create a Supabase project** (free tier) at supabase.com.
2. **Create the database.** Open *SQL Editor → New query*, paste `supabase/schema.sql` and click *Run*.
3. **Configure email sign-in.** In *Authentication → URL Configuration*, set *Site URL* to where the app will live (for example `https://<your-user>.github.io/mis-88-dias/`). Add `http://localhost:8000` to *Redirect URLs* for local testing.
4. **Connect the front end.** Copy *Project URL* and the *anon public* key from *Project Settings → API* into `js/config.js`. The anon key is meant to be public. RLS is what protects the data.
5. **Run locally:** `python3 -m http.server 8000` and open http://localhost:8000.
6. **Deploy:** push to GitHub, then *Settings → Pages → Deploy from branch → main / root*.

> Supabase's built-in email service is rate-limited and meant for testing. For real users, add an SMTP provider (for example Resend or Brevo) in *Authentication → Emails → SMTP Settings*.

## Disclaimer

This is a personal planning tool, not immigration advice. Always check the official requirements at [immi.homeaffairs.gov.au](https://immi.homeaffairs.gov.au) and keep your payslips for every week you claim.

## License

MIT
