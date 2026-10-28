# dorcmeet

Live at **https://dorcmeet.com**.

Quietly meet people on campus — friends, study buddies, fellowship, and maybe something more. Built for Babcock University students.

**Stack:** React 18 + TypeScript, Vite, Tailwind CSS, Framer Motion, Supabase (Postgres, Auth, Realtime, Storage), Leaflet/OpenStreetMap. Hosted on Vercel.

## Features
- **Discover** – swipe cards with photo carousels, intent filters (Friends, Study, Fellowship, Quietly curious), shared-interest ranking.
- **Secret crush** – swipe up; up to 3 at a time, revealed only when mutual.
- **Chat** – realtime messages, typing indicator, read receipts, icebreakers, meetup plans at safe campus spots.
- **Voice & video calls** – peer-to-peer WebRTC, signalled over private Supabase Realtime channels.
- **Precision Find** – live, consent-based location sharing with radar, compass arrow, distance, haptics and a "flash their screen" signal. Never stored.
- **Hangouts** – public group meetups (study jams, food runs, fellowship).
- **Discretion** – Quick Hide (double-tap logo / Esc) swaps to a fake study planner; Discreet mode disguises the tab and hides previews; photo blur until connected; aliases.
- **Sabbath mode** – Discover rests from Friday to Saturday sunset by default.
- **Babcock-only sign-in** with a 6-digit email code (no passwords). Non-`babcock.edu.ng` addresses are rejected in the UI and by a database trigger. Block & report everywhere.

## Install as an app
dorcmeet is a Progressive Web App: Android/Chrome gets a one-tap **Install** prompt, iPhone users get Share → Add to Home Screen steps (Me → Settings, plus a dismissible banner). Students can pick the real icon or a disguised **Planner** icon that launches straight into the decoy study planner. A service worker (`public/sw.js`) caches the app shell for instant repeat loads and an offline screen; Supabase traffic is never cached.

## dorcmeet Plus
Weekly (₦500) or monthly (₦1,500) one-off payments through Paystack — no auto-renew; time stacks. Plans live in the `plans` table, so prices can change without a deploy.

Plus unlocks: see who wants to connect, 10 secret crushes (free: 3) with crush hints, unlimited Discover (free: 30 a day, Lagos time), undo “Not now”, Discover filters, and stealth mode. Safety features, chat, calls and Precision Find stay free.

Payments: the `billing` edge function creates a pending payment and a Paystack checkout; on return it verifies with Paystack and calls `grant_plus`. The `paystack-webhook` function does the same from Paystack’s signed `charge.success` event, so Plus is granted even if the browser closes. `grant_plus` is idempotent and only callable by the service role; users can’t write `plus_until`.

Setup: add `PAYSTACK_SECRET_KEY` (Edge Functions → Secrets) and set the Paystack webhook URL to `https://gyokexidsrjekzpicrnq.supabase.co/functions/v1/paystack-webhook`.

## Admin dashboard
`/admin` (also linked from **Me → Settings** for admins). Overview stats and 14-day trends, a reports queue (dismiss / resolve / suspend), user search with suspend & restore, hangout takedowns, and an append-only audit log. Admin rights live in the `admins` table and every admin function re-checks them in the database, so the UI guard is not the security boundary. Suspension hides the user, blocks messaging/hosting, and bans sign-in at the auth layer. Admins never see message contents. Add admins from **Users → Add admin**.

## Develop
```bash
npm install
npm run dev
```
`.env` holds the public Supabase URL and anon key (protected by Row Level Security).
Optional for calls behind strict NATs: `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`.

## Sign-in codes
Students sign in with their Babcock email and a 6-digit code that **we** generate and email, via the `email-code` edge function (`supabase/functions/email-code`). Supabase's own auth emails, templates and redirect URLs are not involved: after the code checks out, the function mints a one-time token with `auth.admin.generateLink` (which sends nothing) and the app exchanges it for a session.

Codes are stored hashed, expire after 10 minutes, allow 5 attempts, and each address can request 5 codes per hour.

Mail is sent through whichever free providers have secrets set (Supabase → Edge Functions → Secrets), in this order, falling back to the next if one fails:
- **Resend** – `RESEND_API_KEY`. Sends from `codes@dorcmeet.com` (override with `MAIL_FROM`). Needs dorcmeet.com verified in Resend. 3,000 emails a month.
- **Gmail** – `GMAIL_USER` (your Gmail address) and `GMAIL_APP_PASSWORD` (a Google App Password). About 500 emails a day. Codes are sent as `noreply@dorcmeet.com` once that address is a verified Gmail “Send mail as” alias (Cloudflare Email Routing forwards it to the Gmail only long enough to verify, then the rule is set to **Drop** so the address never accepts replies); until then Gmail shows the Gmail address. Override with `GMAIL_FROM`.
- **Brevo** – `BREVO_API_KEY` and `MAIL_FROM` (a sender address verified in Brevo). 300 emails a day.

Until one is set, the app falls back to Supabase's built-in OTP email.

## Database
Schema, RLS policies, RPCs, realtime channel policies and the storage bucket live in `supabase/migrations/`.

_dorcmeet is an independent student project and is not affiliated with Babcock University._
