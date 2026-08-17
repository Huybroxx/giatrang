import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authenticateDevice } from '@/lib/device-auth'
import { createAdminClient } from '@/lib/supabase/admin'

const schema = z.object({ battery_level: z.number().int().min(0).max(100).optional(), firmware_version: z.string().max(60).optional(), status: z.enum(['online','busy','error']).default('online') })

export async function POST(request: Request) {
  const device = await authenticateDevice(request)
  if (!device) return NextResponse.json({ error: 'Unauthorized device' }, { status: 401 })
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Invalid heartbeat' }, { status: 400 })
  const supabase = createAdminClient()
  await supabase.from('devices').update({ ...parsed.data, last_seen_at: new Date().toISOString() }).eq('id', device.id)
  const { data: config } = await supabase.from('device_configs').select('*').eq('device_id', device.id).maybeSingle()
  return NextResponse.json({ ok: true, config })
}
