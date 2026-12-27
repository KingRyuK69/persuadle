# Switching on accounts

Players sign in with Google or Microsoft through Supabase Auth. Supabase signs a short-lived JWT, and the
server checks it with the project's public keys. The server needs no Supabase secret.

`PROJECT` below is the first part of your Supabase address, `https://PROJECT.supabase.co`.

## 1. Supabase addresses

Authentication, URL Configuration:

- Site URL: `https://persuadle.vercel.app`
- Redirect URLs: `https://persuadle.vercel.app/**`

## 2. Google

1. In the Google Cloud console open **Google Auth Platform** and create an app for external users.
2. Keep only the `openid`, `email` and `profile` scopes. Others can need a long review.
3. Create a client of type **Web application**.
   - JavaScript origin: `https://persuadle.vercel.app`
   - Redirect URI: `https://PROJECT.supabase.co/auth/v1/callback`
4. Paste the client ID and secret into Supabase, Authentication, Sign In / Providers, **Google**.
5. In Google's **Audience** page, publish the app. While it is in testing, only listed testers can sign in.

## 3. Microsoft

1. At portal.azure.com open **Microsoft Entra ID**, App registrations, New registration.
2. Choose accounts in any organisation **and** personal Microsoft accounts.
3. Add a **Web** redirect URI: `https://PROJECT.supabase.co/auth/v1/callback`
4. Under Certificates & secrets create a client secret. Copy its **Value**, not its ID.
   It expires, and then Microsoft sign-in stops, so put the date in your calendar.
5. In the app's Manifest, add the `xms_edov` and `email` optional claims to `idToken`, and `xms_edov` to
   `accessToken`. They let Supabase tell whether an email address is verified, so nobody can claim an
   address that isn't theirs. The exact text is in
   [Supabase's guide](https://supabase.com/docs/guides/auth/social-login/auth-azure).
6. Paste the application ID and the secret into Supabase, Sign In / Providers, **Azure**. Leave the tenant
   URL empty.

## 4. Email links (later)

Supabase's own sender only writes to members of your Supabase team, two messages an hour. Players need a
mail service such as Resend connected under Authentication, SMTP. Leave email off until then.

## 5. Connect the game

    python3 scripts/go-live.py
    vercel deploy --prod

The script asks for the connection string without showing it, creates the tables, closes them to browsers,
and saves the settings in Vercel.

## Testing without Supabase

`npm run smoke:accounts` in `web` plays the whole flow against a stand-in for Supabase. Point
`PERSUADLE_TEST_DATABASE_URL` at a throwaway database that has had `alembic upgrade head`.
