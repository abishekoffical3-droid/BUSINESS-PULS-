# Business Plus

Multi-company SaaS workspace with WhatsApp Business Platform Embedded Signup.

## Stack
- React + TypeScript + Vite
- Supabase Auth, Postgres, RLS and Edge Functions
- WhatsApp Cloud API / Embedded Signup
- Capacitor Android wrapper

## Local development
1. Copy `.env.example` to `.env.local` and fill the public Supabase values.
2. Install dependencies: `npm install`
3. Run: `npm run dev`

## Web build
`npm run typecheck && npm run build`

## Android APK
The GitHub Actions workflow builds an installable debug APK and uploads it as `business-plus-android-debug-apk`. This debug-signed APK is for testing. A Play Store / production release requires a persistent release keystore and signing credentials stored in GitHub Actions secrets. Never commit a keystore or signing passwords.

## Supabase
The production Supabase project is `idkshrqyrxgtyysivnxl`. Apply the migrations in `supabase/migrations/`, then deploy the functions in `supabase/functions/`. Configure Edge Function secrets from the setup guide; never commit real credentials.

## Meta / WhatsApp
Configure the Meta App ID, App Secret, Embedded Signup Configuration ID, webhook verify token and encryption key as described in `WHATSAPP_SETUP.md`. Real Meta credentials and account approvals must come from the authorized Meta Business account.
