import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'

const updateSchema = z.object({ name: z.string().min(1).max(120).optional(), status: z.enum(['online','offline','busy','error']).optional(), firmware_version: z.string().max(60).nullable().optional(), battery_level: z.number().int().min(0).max(100).nullable().optional() })

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const supabase = createAdminClient()
  const [{ data: device, error }, { data: interactions }, { data: commands }, { data: config }] = await Promise.all([
    supabase.from('devices').select('id,device_code,name,status,firmware_version,battery_level,last_seen_at,config,created_at,updated_at').eq('id', id).single(),
    supabase.from('interactions').select('*').eq('device_id', id).order('created_at', { ascending: false }).limit(25),
    supabase.from('mqtt_commands').select('*').eq('device_id', id).order('created_at', { ascending: false }).limit(20),
    supabase.from('device_configs').select('*').eq('device_id', id).maybeSingle(),
  ])
  if (error) return NextResponse.json({ error: 'Không tìm thấy thiết bị' }, { status: 404 })
  const withAudio = await Promise.all((interactions ?? []).map(async (item) => {
    const [input, output] = await Promise.all([
      item.input_audio_path ? supabase.storage.from('bear-audio').createSignedUrl(item.input_audio_path, 600) : null,
      item.output_audio_path ? supabase.storage.from('bear-audio').createSignedUrl(item.output_audio_path, 600) : null,
    ])
    return { ...item, input_audio_url: input?.data?.signedUrl ?? null, output_audio_url: output?.data?.signedUrl ?? null }
  }))
  return NextResponse.json({ device, interactions: withAudio, commands, config })
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params
  const parsed = updateSchema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu cập nhật không hợp lệ' }, { status: 400 })
  const { data, error } = await createAdminClient().from('devices').update(parsed.data).eq('id', id).select('id,device_code,name,status,firmware_version,battery_level,last_seen_at,config,created_at,updated_at').single()
  if (error) return NextResponse.json({ error: error.message }, { status: 400 })
  return NextResponse.json({ device: data })
}
