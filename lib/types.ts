export type DeviceStatus = 'online' | 'offline' | 'busy' | 'error'

export interface Device {
  id: string
  device_code: string
  name: string
  status: DeviceStatus
  firmware_version: string | null
  battery_level: number | null
  last_seen_at: string | null
  config: Record<string, unknown>
  created_at: string
  updated_at: string
}

export interface Interaction {
  id: string
  device_id: string
  transcript: string | null
  response_text: string | null
  status: 'processing' | 'completed' | 'failed'
  latency_ms: number | null
  created_at: string
  completed_at: string | null
  input_audio_url?: string | null
  output_audio_url?: string | null
}

export interface DeviceConfig {
  device_id: string
  llm_provider: string
  llm_model: string
  stt_model: string
  tts_model: string
  tts_voice: string
  system_prompt: string
  settings: Record<string, unknown>
  updated_at: string
}
