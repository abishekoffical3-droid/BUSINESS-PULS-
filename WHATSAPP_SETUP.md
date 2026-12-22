# Business Plus — WhatsApp Embedded Signup v4 Setup

This guide is for the Business Plus collaboration between **AK Developer** and **AB DEV STUDIO**. The product is jointly operated; neither partner should be treated as the sole product owner by default.

## 1. Architecture and fixed URLs

Do not change these deployed URLs:

- Webhook callback: `https://qitebkxdebppvpebkiwj.supabase.co/functions/v1/meta-webhook-receiver?platform=whatsapp`
- OAuth/code callback: `https://qitebkxdebppvpebkiwj.supabase.co/functions/v1/oauth-callback`
- Website: `https://akdev.is-a.dev`
- Privacy policy: `https://akdev.is-a.dev/privacy-policy`
- Terms: `https://akdev.is-a.dev/terms`

Each client connects its own WhatsApp Business Account (WABA). The connection, conversations and messages are scoped to that client's `company_id`.

## 2. Meta Business setup — do this in order

1. AK Developer creates/uses the agreed Meta Business Portfolio and creates the Meta App under that portfolio.
2. Invite the designated AB DEV STUDIO business representatives to the Business Portfolio. Grant full Admin access (not employee-only access). Both companies should verify that each other's administrators can access Business Settings.
3. In Meta for Developers, add the same designated administrators to the Meta App with the App Admin role. Confirm both companies can manage app settings, products, webhooks and app review.
4. Add the WhatsApp product and configure Facebook Login for Business / WhatsApp Embedded Signup v4.
5. Add the website domain `akdev.is-a.dev` to the app's allowed domains / app domains as applicable.
6. Set the app contact email and the policy URLs above. Ensure the privacy policy describes WhatsApp customer data, retention, access, deletion and support contact.
7. Configure the Embedded Signup flow for WhatsApp Business onboarding. Save the Configuration ID; it is not the App ID.
8. Configure the webhook as below and subscribe the WhatsApp Business Account object to the `messages` field. This event stream includes inbound messages and message status updates.
9. Add the required permissions and submit the app for the relevant review/verification process before onboarding real client businesses.
10. Complete end-to-end testing with a Meta test business/phone number before production rollout.

## 3. Exact webhook values

In Meta App Dashboard → WhatsApp → Configuration → Webhooks (labels may vary):

- Callback URL: `https://qitebkxdebppvpebkiwj.supabase.co/functions/v1/meta-webhook-receiver?platform=whatsapp`
- Verify token: use the exact random value stored as Supabase secret `META_WEBHOOK_VERIFY_TOKEN`.
- Webhook object: **WhatsApp Business Account**.
- Subscribe to: **messages** (incoming messages and delivery/read/sent status notifications).

The GET handler validates `hub.verify_token` and returns `hub.challenge`. The POST handler validates `X-Hub-Signature-256` against the raw request body using `META_APP_SECRET`.

## 4. OAuth / Embedded Signup callback

Use this exact callback URL in the relevant Facebook Login for Business / OAuth redirect URI allowlist:

`https://qitebkxdebppvpebkiwj.supabase.co/functions/v1/oauth-callback`

The browser starts signup through the authenticated `whatsapp-oauth-start` function. It receives a short-lived, one-time state tied to the signed-in user and selected company. The Facebook JS SDK returns an authorization code and the v4 `WA_EMBEDDED_SIGNUP` completion event provides the WABA ID and phone number ID; the browser sends these values to the callback Edge Function. The callback exchanges the code server-side, subscribes the WABA to the app, encrypts the token and stores it against the verified company state.

Never place the App Secret, service-role key, encryption key or WhatsApp access token in Vite variables or browser code.

## 5. Permissions

Request:

- `whatsapp_business_management` — discover/manage the onboarded WABA and phone number assets and subscribe the WABA to the app's webhook.
- `whatsapp_business_messaging` — send and receive WhatsApp messages for connected client accounts.

Do **not** request `business_management` automatically for this code path: the app uses the Embedded Signup result and WhatsApp-specific APIs, not broad Business Portfolio enumeration. However, Meta's published Embedded Signup release checklist currently says some Tech Provider release paths require Advanced Access to both `business_management` and `whatsapp_business_management`. Before production review, confirm the requirement shown for this exact app / Tech Provider onboarding path. If Meta requires it, request it only with the exact approved use case and App Review evidence; otherwise leave it out. Do not claim the permission is unnecessary if Meta's current review dashboard marks it mandatory.

## 6. Find the Meta credentials and IDs

- **App ID:** Meta for Developers → select the app → App settings → Basic.
- **App Secret:** same screen → Show App Secret. Store only as Supabase Edge Function secret `META_APP_SECRET`. Do not send it in chat or commit it to Git.
- **Embedded Signup Configuration ID:** WhatsApp → Configuration / Embedded Signup setup. Copy the configuration ID for the intended onboarding flow.
- **Graph API version:** set a currently supported version in `META_GRAPH_API_VERSION` (currently defaulted to `v27.0` in this scaffold; verify the latest supported version before deployment); keep it consistent with the version selected and tested for the app.
- **Business Portfolio ID / WABA ID / Phone Number ID:** Business Settings / WhatsApp Manager and the Embedded Signup completion event. Each customer's WABA and phone number IDs are stored per company connection.

## 7. Generate the webhook Verify Token and encryption key

Generate independent high-entropy secrets locally; do not reuse passwords or tokens. Example commands:

```bash
openssl rand -hex 32
openssl rand -base64 32
```

Use the first output as `META_WEBHOOK_VERIFY_TOKEN` and the second as `TOKEN_ENCRYPTION_KEY`. Store them in Supabase secrets. Never commit the generated values.

## 8. Environment variables

Frontend build environment (public values only):

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_PRODUCT_NAME`
- `VITE_META_APP_ID`
- `VITE_META_EMBEDDED_SIGNUP_CONFIG_ID`

Supabase Edge Function secrets:

- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `META_APP_ID`
- `META_APP_SECRET`
- `META_EMBEDDED_SIGNUP_CONFIG_ID`
- `META_WEBHOOK_VERIFY_TOKEN`
- `META_GRAPH_API_VERSION`
- `TOKEN_ENCRYPTION_KEY`

Set secrets using Supabase Dashboard → Project Settings → Edge Functions → Secrets, or Supabase CLI. Use `.env.example` only as a placeholder reference. Do not add actual credentials to GitHub.

## 9. Deploy and configure Supabase

**Important project URL status:** the currently accessible Supabase project is `idkshrqyrxgtyysivnxl`. Its five Edge Functions are deployed there. The fixed Meta webhook and OAuth URLs in section 1 still point to the older project reference `qitebkxdebppvpebkiwj`. The older project is not visible to the connected Supabase account. Therefore, Meta callbacks will not reach this new project until access to the old project is restored or both Meta callback URLs and the relevant allowlists are deliberately updated to the new project endpoints. Do not assume the old URLs now point to this project.

1. Apply every SQL file in `supabase/migrations/` in filename order. The four migration filenames are aligned with the deployed migration history for Supabase project `idkshrqyrxgtyysivnxl`.
2. Deploy `meta-webhook-receiver`, `oauth-callback`, `whatsapp-oauth-start`, `send-whatsapp-message` and `whatsapp-disconnect`.
3. Preserve the webhook and callback URLs above. The provided `supabase/config.toml` disables JWT verification only for Meta's public webhook and the state-protected OAuth callback. The other functions require a Supabase user JWT.
4. Set all required Edge Function secrets.
5. Set frontend public Vite variables in the web hosting provider and rebuild the frontend.
6. Confirm RLS is enabled. Never grant browser roles access to `token_ciphertext` or `whatsapp_oauth_states`.

## 10. Business verification, Tech Provider and App Review

- [ ] Confirm the correct Meta Business Portfolio is the agreed collaboration portfolio.
- [ ] Complete Business Verification for the business entity Meta requires to own/operate the app and Tech Provider relationship. Record the legal entity and verification status.
- [ ] Complete any Tech Provider onboarding / Solution Partner requirements applicable to this SaaS model and the current Meta program.
- [ ] Complete App Review for `whatsapp_business_management` and `whatsapp_business_messaging`, including screencast, test instructions, privacy policy and data-handling explanation.
- [ ] Obtain Advanced Access for permissions that Meta marks as requiring it.
- [ ] Verify webhook subscriptions, data deletion handling and customer support contact.
- [ ] Test a client business onboarding independently from the partner's own WABA.

Meta requirements and dashboard labels can change. Confirm the current eligibility and review path in Meta's official dashboard before production launch.

## 11. Collaboration ownership checklist — both partners must sign off

| Item | Agreed owner / record |
|---|---|
| App Owner | Joint collaboration decision; record legal owner shown in Meta |
| Business Portfolio Owner | AK Developer portfolio, with AB DEV STUDIO full Admin access, unless both partners formally agree otherwise |
| Admins from both companies | Named full admins for both AK Developer and AB DEV STUDIO on portfolio and app |
| Business Verification company | Record the legal entity submitted to Meta and why it is the appropriate entity |
| Billing owner | Explicitly record the company/payment method responsible for Meta charges |
| Client data owner | Define client company ownership, controller/processor roles, retention, export and deletion obligations in the client agreement |
| Exit plan | Written process for admin continuity, app/portfolio access, client notices, token revocation, data export/deletion, billing settlement and transfer/termination of service |

Do not treat technical access as proof of legal ownership. Both partners should keep copies of the signed agreement and current access records. Business Plus branding is configurable and must not be hardcoded to AK Developer alone.

## 12. Handover checklist — share with both partners

- [ ] Meta App ID and App Dashboard URL (never share App Secret in plain chat).
- [ ] Business Portfolio ID and legal owner record.
- [ ] Embedded Signup Configuration ID.
- [ ] Webhook callback URL and subscribed object/fields screenshot.
- [ ] OAuth callback URL and redirect allowlist screenshot.
- [ ] Permission list and App Review / Advanced Access status.
- [ ] Business Verification and Tech Provider status.
- [ ] Named admin list proving both companies have full Admin access.
- [ ] Billing owner and payment responsibility.
- [ ] Client data ownership / retention / deletion agreement.
- [ ] Signed collaboration exit plan.
- [ ] Supabase project reference and deployment record; share secrets only through an approved password manager / secret manager.

## 13. Testing

### Webhook verification
In Meta Dashboard, enter the exact callback URL and verify token. A successful verification returns the challenge as plain text. A wrong token must return HTTP 403.

### Test number
1. Add a Meta-provided test recipient in the WhatsApp API setup.
2. Complete Embedded Signup against the test business/number.
3. Send a message from the test recipient to the connected test number.
4. Confirm a conversation and inbound message appear only in the selected company workspace.
5. Reply from Business Plus while the 24-hour customer service window is open.
6. Confirm sent/delivered/read status changes are reflected from webhook events.

### Mock incoming message payload
Use this JSON only in a local/mock test harness. A real POST must include a valid HMAC SHA-256 signature; unsigned requests are intentionally rejected.

```json
{
  "object": "whatsapp_business_account",
  "entry": [{
    "id": "TEST_WABA_ID",
    "changes": [{
      "field": "messages",
      "value": {
        "messaging_product": "whatsapp",
        "metadata": {
          "display_phone_number": "+15550001111",
          "phone_number_id": "TEST_PHONE_NUMBER_ID"
        },
        "contacts": [{
          "profile": { "name": "Test Customer" },
          "wa_id": "15551234567"
        }],
        "messages": [{
          "from": "15551234567",
          "id": "wamid.TEST_MESSAGE_ID",
          "timestamp": "1766400000",
          "type": "text",
          "text": { "body": "Hello from the Business Plus webhook test" }
        }]
      }
    }]
  }]
}
```

For an end-to-end webhook test, register a test connection with matching WABA/phone IDs and sign the exact raw JSON body with the Meta App Secret. Do not disable signature verification in production.

## 14. Known launch prerequisites

- A configured Supabase project and applied migration.
- Deployed Edge Functions and Edge Function secrets.
- Frontend environment variables and production rebuild.
- Meta App ID, App Secret, Embedded Signup Configuration ID, Verify Token and supported Graph API version.
- Meta app products, callback allowlist, webhook subscription, Business Verification / Tech Provider status and required App Review approvals.
