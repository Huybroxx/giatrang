import 'server-only'
import { generateText } from 'ai'

const gatewayBase = 'https://ai-gateway.vercel.sh/v1'

function gatewayHeaders(): Record<string, string> {
  const token = process.env.AI_GATEWAY_API_KEY ?? process.env.VERCEL_OIDC_TOKEN
  return token ? { Authorization: `Bearer ${token}` } : {}
}

export async function transcribeAudio(file: File, model: string) {
  const form = new FormData()
  form.append('file', file)
  form.append('model', model)
  form.append('language', 'vi')
  const response = await fetch(`${gatewayBase}/audio/transcriptions`, { method: 'POST', headers: gatewayHeaders(), body: form })
  if (!response.ok) throw new Error(`STT failed (${response.status})`)
  const result = await response.json() as { text: string }
  return result.text
}

export async function createReply(transcript: string, model: string, system: string) {
  const { text } = await generateText({ model, system, prompt: transcript })
  return text
}

export async function synthesizeSpeech(text: string, model: string, voice: string) {
  const response = await fetch(`${gatewayBase}/audio/speech`, {
    method: 'POST',
    headers: { ...gatewayHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, voice, input: text, response_format: 'mp3' }),
  })
  if (!response.ok) throw new Error(`TTS failed (${response.status})`)
  return response.arrayBuffer()
}
