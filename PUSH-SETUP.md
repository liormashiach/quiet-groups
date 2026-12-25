# Setup: user IDs and push notifications

## 1. Update the database

`20261224160000_user_ids_and_push.sql`: done on the live project on 2026-12-24.

`20261224170000_security_fixes.sql`: run it after reviewing it (Supabase
dashboard > SQL Editor). If anything fails, nothing is changed.

Deploy the new app soon after: votes made in the old app are no longer counted.

## 2. Create the push keys (once)

    npx web-push generate-vapid-keys

Keep the private key secret: never put it in the code, in git, or in a variable
that starts with `VITE_`.

## 3. Deploy the push function

    npx supabase login
    npx supabase link --project-ref YOUR_PROJECT_REF
    npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:you@example.com
    npx supabase functions deploy send-push

`YOUR_PROJECT_REF` is the first part of your Supabase URL.

## 4. Give the app the public key, then deploy it

Add this to `.env.local`, and to the environment variables of your hosting:

    VITE_VAPID_PUBLIC_KEY=the public key from step 2

Until this is set, the phone-notifications control stays hidden and the rest of
the app works as usual.

## 5. Try it

1. With two accounts in the same group, open the bell on one and turn on
   phone notifications.
2. From the other account, assign the first one a task.

On iPhone (iOS 16.4 or later) the app must first be added to the Home Screen
and opened from there. Push needs HTTPS, or `localhost` while developing.

## What gets pushed

Pushed: new tasks, task reminders, event reminders, payment reminders.
Automatic reminders are also pushed: at 18:00 the evening before an event, a
payment date or a task's due date, and on Friday at 12:00 for Saturday and
Sunday. `20261225140000_reminders_schedule.sql` turns them on. To turn them off,
run `select cron.unschedule('qg-reminders');` in the SQL Editor.

Only under the bell: "marked as paid", "volunteered to bring", "got the task".
