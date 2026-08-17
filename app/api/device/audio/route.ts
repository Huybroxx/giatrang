import { NextResponse } from 'next/server'
import { authenticateDevice } from '@/lib/device-auth'
import { createAdminClient } from '@/lib/supabase/admin'
import { createReply, synthesizeSpeech, transcribeAudio } from '@/lib/ai-pipeline'

export const maxDuration = 60

export async function POST(request: Request) {
  const started = Date.now()
  const device = await authenticateDevice(request)
  if (!device) return NextResponse.json({ error: 'Unauthorized device' }, { status: 401 })
  const form = await request.formData()
  const audio = form.get('audio')
  if (!(audio instanceof File) || audio.size === 0 || audio.size > 10 * 1024 * 1024) return NextResponse.json({ error: 'Audio file must be 1–10 MB' }, { status: 400 })
  if (!audio.type.startsWith('audio/')) return NextResponse.json({ error: 'Unsupported audio type' }, { status: 415 })

  const supabase = createAdminClient()
  const { data: config } = await supabase.from('device_configs').select('*').eq('device_id', device.id).maybeSingle()
  const active = config ?? { stt_model: 'openai/gpt-4o-mini-transcribe', llm_model: 'openai/gpt-4.1-mini', tts_model: 'openai/tts-1', tts_voice: 'alloy', system_prompt: 'Bạn là một chú gấu thân thiện. Hãy trả lời ngắn gọn và phù hợp với trẻ em.' }
  const { data: interaction } = await supabase.from('interactions').insert({ device_id: device.id }).select().single()
  const inputPath = `${device.device_code}/${interaction.id}/input-${Date.now()}`

  try {
    const bytes = await audio.arrayBuffer()
    const { error: uploadError } = await supabase.storage.from('bear-audio').upload(inputPath, bytes, { contentType: audio.type, upsert: false })
    if (uploadError) throw uploadError
    const transcript = await transcribeAudio(audio, active.stt_model)
    const responseText = await createReply(transcript, active.llm_model, active.system_prompt)
    const speech = await synthesizeSpeech(responseText, active.tts_model, active.tts_voice)
    const outputPath = `${device.device_code}/${interaction.id}/response.mp3`
    const { error: outputError } = await supabase.storage.from('bear-audio').upload(outputPath, speech, { contentType: 'audio/mpeg', upsert: false })
    if (outputError) throw outputError
    const latency = Date.now() - started
    await Promise.all([
      supabase.from('interactions').update({ input_audio_path: inputPath, output_audio_path: outputPath, transcript, response_text: responseText, status: 'completed', latency_ms: latency, completed_at: new Date().toISOString() }).eq('id', interaction.id),
      supabase.from('conversations').insert([{ device_id: device.id, role: 'user', content: transcript, audio_path: inputPath }, { device_id: device.id, role: 'assistant', content: responseText, audio_path: outputPath }]),
      supabase.from('devices').update({ status: 'online', last_seen_at: new Date().toISOString() }).eq('id', device.id),
    ])
    const { data: signed } = await supabase.storage.from('bear-audio').createSignedUrl(outputPath, 600)
    return NextResponse.json({ interaction_id: interaction.id, transcript, response: responseText, audio_url: signed?.signedUrl, latency_ms: latency })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Audio pipeline failed'
    await supabase.from('interactions').update({ status: 'failed', error_message: message, input_audio_path: inputPath, latency_ms: Date.now() - started, completed_at: new Date().toISOString() }).eq('id', interaction.id)
    await supabase.from('logs').insert({ device_id: device.id, level: 'error', message: 'Audio pipeline failed', metadata: { error: message } })
    return NextResponse.json({ error: message }, { status: 502 })
  }
}
