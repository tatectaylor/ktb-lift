# KTB Lift

The crew's lift of the day, as an app on your home screen. Leaders paste the workout exactly as they'd text it, pick a location and time, and everyone in the group sees it on Home. Workouts can be searched and filtered by day, type, muscle group and intensity. Each person has a profile with a photo and their best lifts. Groups have invite links.

It's a plain static web app (no build step) backed by Supabase for logins, the database and live updates.

## Files

- `index.html`, `app.js`: the app
- `config.js`: your Supabase URL and anon key
- `manifest.webmanifest`, `sw.js`, `icons/`: the home-screen install and offline shell
- `supabase/schema.sql`: tables, access rules, and group functions

## One-time setup

1. **Supabase.** Create a project at supabase.com. Open SQL Editor, paste all of `supabase/schema.sql`, and press Run.
2. **No-login access.** Go to Authentication › Sign In / Providers and turn on **Allow anonymous sign-ins**. People just type their name; their phone remembers them.
3. **Keys.** Go to Project Settings › API. Copy the Project URL and the anon public key into `config.js`.
4. **Deploy.** In Vercel, choose Add New › Project, then import this GitHub repo. There is no framework and no build command, so click Deploy. Each push to `main` redeploys.
5. **Your crew.** Open the site, type your name, then go to Me › Create group. Tap Invite and send the link to the group chat. Anyone who opens it and types their name joins automatically. Make at least two leaders, so the group is never stuck if a leader changes phones.

No login means each phone is its own identity. Deleting the app, clearing Safari data or switching phones makes you a new person: rejoin with the invite code, and have a leader re-promote you if needed. On iPhone, Safari and the home-screen app keep separate storage, so joining in both would make two profiles. The app therefore asks iPhone users to add it to the home screen first, and they join from there. The invite code is carried over in the saved link.

## Install on a phone

- **iPhone:** open the link in Safari, tap Share, then tap Add to Home Screen.
- **Android:** open the link in Chrome, open the ⋮ menu, then tap Install app (or Add to Home screen).

## Who can do what

- **Everyone in a group** can add, edit and schedule workouts, add locations, and invite people.
- **Leaders** can also promote others to leader, remove members, and reset the invite code. Whoever creates a group is its first leader.
- **Profiles** are visible to people who share a group with you.
