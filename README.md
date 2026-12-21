# Business Plus

Multi-company SaaS foundation with WhatsApp Business Platform Embedded Signup.

## Stack
- React + TypeScript + Vite
- Supabase Auth, Postgres, RLS and Edge Functions
- WhatsApp Cloud API / Embedded Signup v4

## Local development
1. Copy `.env.example` to `.env.local` and fill the Supabase public values.
2. Install dependencies: `npm install`
3. Run: `npm run dev`

## Supabase
Apply `supabase/migrations/202612220001_business_plus_whatsapp.sql`, then deploy the functions in `supabase/functions/`. Configure function secrets from `.env.example` (never commit real values).

## Important
The repository was empty at implementation start, so this commit establishes the initial application foundation. Configure your Supabase project and Meta app before attempting a live WhatsApp connection. See [WHATSAPP_SETUP.md](./WHATSAPP_SETUP.md).
