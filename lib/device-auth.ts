import 'server-only'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'

export const hashSecret = (secret: string) => createHash('sha256').update(secret).digest('hex')
export const generateSecret = () => randomBytes(24).toString('base64url')

export async function authenticateDevice(request: Request) {
  const deviceCode = request.headers.get('x-device-id')
  const secret = request.headers.get('x-device-secret')
  if (!deviceCode || !secret) return null

  const supabase = createAdminClient()
  const { data } = await supabase.from('devices').select('*').eq('device_code', deviceCode).maybeSingle()
  if (!data) return null
  const supplied = Buffer.from(hashSecret(secret))
  const stored = Buffer.from(data.secret_hash)
  if (supplied.length !== stored.length || !timingSafeEqual(supplied, stored)) return null
  return data
}
