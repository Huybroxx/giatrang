import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { publishMqtt } from '@/lib/mqtt'

const schema = z.object({ llm_model: z.string().min(3), stt_model: z.string().min(3), tts_model: z.string().min(3), tts_voice: z.string().min(1), system_prompt: z.string().min(10).max(4000), settings: z.record(z.string(), z.unknown()) })

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'JSON cấu hình không hợp lệ' }, { status: 400 })
  const supabase = createAdminClient()
  const { data: device } = await supabase.from('devices').select('device_code').eq('id', id).single()
  if (!device) return NextResponse.json({ error: 'Không tìm thấy thiết bị' }, { status: 404 })
  const { data, error } = await supabase.from('device_configs').upsert({ device_id: id, llm_provider: 'vercel-ai-gateway', ...parsed.data, updated_at: new Date().toISOString() }).select().single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  try { await publishMqtt(`bears/${device.device_code}/config`, parsed.data) } catch { /* Config remains persisted for next device sync. */ }
  return NextResponse.json({ config: data })
}
