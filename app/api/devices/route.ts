import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { generateSecret, hashSecret } from '@/lib/device-auth'

const schema = z.object({ device_code: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/), name: z.string().min(1).max(120) })

export async function GET() {
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('devices').select('id,device_code,name,status,firmware_version,battery_level,last_seen_at,config,created_at,updated_at').order('created_at')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ devices: data })
}

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu thiết bị không hợp lệ' }, { status: 400 })
  const secret = generateSecret()
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('devices').insert({ ...parsed.data, secret_hash: hashSecret(secret) }).select('id,device_code,name,status,created_at').single()
  if (error) return NextResponse.json({ error: error.code === '23505' ? 'Mã thiết bị đã tồn tại' : error.message }, { status: 400 })
  await supabase.from('device_configs').insert({ device_id: data.id })
  return NextResponse.json({ device: data, secret }, { status: 201 })
}
