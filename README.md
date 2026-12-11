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
2. **Email sign-ups.** Go to Authentication › Sign In / Providers › Email. Either keep "Confirm email" on, which means new people click a link in an email once, or turn it off for the fastest sign-up. Under Authentication › URL Configuration, set Site URL to your Vercel address once you have it.
3. **Keys.** Go to Project Settings › API. Copy the Project URL and the anon public key into `config.js`.
4. **Deploy.** In Vercel, choose Add New › Project, then import this GitHub repo. There is no framework and no build command, so click Deploy. Each push to `main` redeploys.
5. **Your crew.** Open the site, create an account, then go to Me › Create group. Tap Invite and send the link to the group chat. Anyone who opens it and signs up joins automatically.

## Install on a phone

- **iPhone:** open the link in Safari, tap Share, then tap Add to Home Screen.
- **Android:** open the link in Chrome, open the ⋮ menu, then tap Install app (or Add to Home screen).

## Who can do what

- **Leaders** can post, edit and schedule workouts, manage locations, invite people, promote others to leader, and remove members. Whoever creates a group is its first leader.
- **Members** can see the group's workouts and lifts, and edit their own profile.
- **Profiles** are visible to people who share a group with you.
