import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { encryptToken } from './_shared/crypto.ts'

const cors = (origin: string | null) => {
  const allowed = new Set(['https://akdev.is-a.dev', 'https://localhost', 'http://localhost', 'capacitor://localhost']);
  return {
    'Access-Control-Allow-Origin': origin && allowed.has(origin) ? origin : 'https://akdev.is-a.dev',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  };
};

Deno.serve(async (req) => {
  const headers = cors(req.headers.get('origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors })

  try {
    const { code, state, waba_id, phone_number_id } = await req.json()
    if (![code, state, waba_id, phone_number_id].every((value) => typeof value === 'string' && value.trim())) {
      return Response.json({ error: 'code, state, waba_id and phone_number_id are required' }, { status: 400, headers: cors })
    }

    const base = Deno.env.get('SUPABASE_URL')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const admin = createClient(base, service)

    // Consume the short-lived state atomically: concurrent/replayed callbacks cannot reuse it.
    const { data: oauth, error: stateError } = await admin
      .from('whatsapp_oauth_states')
      .delete()
      .eq('state', state)
      .gt('expires_at', new Date().toISOString())
      .select('company_id,user_id')
      .maybeSingle()

    if (stateError || !oauth) {
      return Response.json({ error: 'Invalid, expired or already-used signup state' }, { status: 400, headers: cors })
    }

    const appId = Deno.env.get('META_APP_ID')!
    const appSecret = Deno.env.get('META_APP_SECRET')!
    const version = Deno.env.get('META_GRAPH_API_VERSION') || 'v27.0'
    const redirectUri = Deno.env.get('WHATSAPP_OAUTH_CALLBACK_URL') || 'https://qitebkxdebppvpebkiwj.supabase.co/functions/v1/oauth-callback'

    const tokenUrl = new URL('https://graph.facebook.com/' + version + '/oauth/access_token')
    tokenUrl.searchParams.set('client_id', appId)
    tokenUrl.searchParams.set('client_secret', appSecret)
    tokenUrl.searchParams.set('code', code)
    tokenUrl.searchParams.set('redirect_uri', redirectUri)

    const tokenRes = await fetch(tokenUrl)
    const tokenData = await tokenRes.json()
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error?.message || 'Meta token exchange failed')
    }

    // Verify the phone number is actually an asset of the WABA returned by Embedded Signup.
    const phoneListUrl = new URL('https://graph.facebook.com/' + version + '/' + waba_id + '/phone_numbers')
    phoneListUrl.searchParams.set('fields', 'id,display_phone_number,verified_name')
    phoneListUrl.searchParams.set('access_token', tokenData.access_token)
    const phoneListRes = await fetch(phoneListUrl)
    const phoneList = await phoneListRes.json()
    if (!phoneListRes.ok) {
      throw new Error(phoneList.error?.message || 'Could not verify the WhatsApp Business phone number')
    }
    const phone = (phoneList.data || []).find((item: { id?: string }) => String(item.id) === phone_number_id)
    if (!phone) {
      return Response.json({ error: 'The selected phone number does not belong to the returned WhatsApp Business Account' }, { status: 403, headers: cors })
    }

    const subscribe = await fetch('https://graph.facebook.com/' + version + '/' + waba_id + '/subscribed_apps', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + tokenData.access_token },
    })
    const subscribeData = await subscribe.json()
    if (!subscribe.ok) {
      throw new Error(subscribeData.error?.message || 'Could not subscribe WABA to webhooks')
    }

    const ciphertext = await encryptToken(tokenData.access_token)
    const { error: saveError } = await admin.from('whatsapp_connections').upsert({
      company_id: oauth.company_id,
      waba_id,
      phone_number_id,
      display_phone_number: phone.display_phone_number || null,
      verified_name: phone.verified_name || null,
      status: 'connected',
      token_ciphertext: ciphertext,
      token_expires_at: tokenData.expires_in ? new Date(Date.now() + tokenData.expires_in * 1000).toISOString() : null,
      connected_by: oauth.user_id,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'company_id' })

    if (saveError) throw saveError

    return Response.json({
      success: true,
      company_id: oauth.company_id,
      waba_id,
      phone_number_id,
      display_phone_number: phone.display_phone_number || null,
      verified_name: phone.verified_name || null,
      status: 'connected',
    }, { headers: cors })
  } catch (error) {
    console.error('WhatsApp OAuth callback failed', error)
    return Response.json({ error: error instanceof Error ? error.message : 'Unexpected error' }, { status: 400, headers: cors })
  }
})
