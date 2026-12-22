const base = process.env.VITE_SUPABASE_URL;
const apiKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!base || !apiKey) {
  throw new Error('VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required for backend smoke tests.');
}

const headers = { apikey: apiKey, 'content-type': 'application/json' };
const checks = [];
async function check(name, request, expectedStatus, expectedCorsOrigin) {
  const response = await fetch(request.url, request.options);
  const body = await response.text();
  const ok = response.status === expectedStatus &&
    (!expectedCorsOrigin || response.headers.get('access-control-allow-origin') === expectedCorsOrigin);
  checks.push({ name, status: response.status, expectedStatus, cors: response.headers.get('access-control-allow-origin'), ok });
  if (!ok) {
    throw new Error(name + ' failed: got HTTP ' + response.status + ', expected ' + expectedStatus + '. Response: ' + body.slice(0, 250));
  }
}

await check(
  'Webhook rejects invalid verification token',
  { url: base + '/functions/v1/meta-webhook-receiver?hub.mode=subscribe&hub.verify_token=invalid-smoke-token&hub.challenge=bp-smoke' },
  403
);
await check(
  'Webhook rejects unsigned POST',
  { url: base + '/functions/v1/meta-webhook-receiver', options: { method: 'POST', headers, body: '{}' } },
  401
);
await check(
  'OAuth callback validates required payload',
  { url: base + '/functions/v1/oauth-callback', options: { method: 'POST', headers: { ...headers, origin: 'https://akdev.is-a.dev' }, body: '{}' } },
  400,
  'https://akdev.is-a.dev'
);
for (const slug of ['whatsapp-oauth-start', 'send-whatsapp-message', 'whatsapp-disconnect']) {
  await check(
    slug + ' rejects unauthenticated requests',
    { url: base + '/functions/v1/' + slug, options: { method: 'POST', headers, body: '{}' } },
    401
  );
}
await check(
  'Capacitor Android origin receives CORS permission',
  { url: base + '/functions/v1/oauth-callback', options: { method: 'OPTIONS', headers: { origin: 'https://localhost', 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization, apikey, content-type' } } },
  200,
  'https://localhost'
);

textResult();
function textResult() {
  for (const item of checks) console.log((item.ok ? 'PASS' : 'FAIL') + ' — ' + item.name + ' (HTTP ' + item.status + ')');
  console.log('Backend smoke tests: ' + checks.filter(x => x.ok).length + '/' + checks.length + ' passed.');
}
