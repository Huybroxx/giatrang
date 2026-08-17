import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { publishMqtt } from '@/lib/mqtt'

const schema = z.object({ topic_suffix: z.string().regex(/^[A-Za-z0-9_/-]{1,80}$/), payload: z.unknown(), qos: z.union([z.literal(0), z.literal(1), z.literal(2)]).default(1), retained: z.boolean().default(false) })

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Lệnh MQTT không hợp lệ' }, { status: 400 })
  const supabase = createAdminClient()
  const { data: device } = await supabase.from('devices').select('device_code').eq('id', id).single()
  if (!device) return NextResponse.json({ error: 'Không tìm thấy thiết bị' }, { status: 404 })
  const topic = `bears/${device.device_code}/${parsed.data.topic_suffix}`
  const { data: command } = await supabase.from('mqtt_commands').insert({ device_id: id, topic, payload: parsed.data.payload, qos: parsed.data.qos, retained: parsed.data.retained }).select().single()
  try {
    await publishMqtt(topic, parsed.data.payload, parsed.data.qos, parsed.data.retained)
    await supabase.from('mqtt_commands').update({ status: 'published', published_at: new Date().toISOString() }).eq('id', command.id)
    return NextResponse.json({ ok: true, topic })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'MQTT publish failed'
    await supabase.from('mqtt_commands').update({ status: 'failed', error_message: message }).eq('id', command.id)
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
