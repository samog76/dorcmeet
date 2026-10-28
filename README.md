# dorcmeet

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

## Develop
```bash
npm install
npm run dev
```
`.env` holds the public Supabase URL and anon key (protected by Row Level Security).
Optional for calls behind strict NATs: `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL`.

## Auth email setup
In Supabase → Authentication → Emails, make the **Magic Link** and **Confirm signup** templates include `{{ .Token }}` so students receive a code. Configure custom SMTP so codes reach non-team addresses.

## Database
Schema, RLS policies, RPCs, realtime channel policies and the storage bucket live in `supabase/migrations/`.

_dorcmeet is an independent student project and is not affiliated with Babcock University._
