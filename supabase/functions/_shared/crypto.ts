export async function encryptToken(token: string): Promise<string> {
  const secret = Deno.env.get('TOKEN_ENCRYPTION_KEY')
  if (!secret) throw new Error('TOKEN_ENCRYPTION_KEY is not configured')
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt','decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, new TextEncoder().encode(token))
  const bytes = new Uint8Array(iv.length + encrypted.byteLength)
  bytes.set(iv); bytes.set(new Uint8Array(encrypted), iv.length)
  return btoa(String.fromCharCode(...bytes))
}
export async function decryptToken(value: string): Promise<string> {
  const secret = Deno.env.get('TOKEN_ENCRYPTION_KEY')
  if (!secret) throw new Error('TOKEN_ENCRYPTION_KEY is not configured')
  const bytes = Uint8Array.from(atob(value), c => c.charCodeAt(0))
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt'])
  const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv:bytes.slice(0,12) }, key, bytes.slice(12))
  return new TextDecoder().decode(plain)
}
