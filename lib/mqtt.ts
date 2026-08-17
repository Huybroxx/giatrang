import 'server-only'
import mqtt from 'mqtt'

export async function publishMqtt(topic: string, payload: unknown, qos: 0 | 1 | 2 = 1, retain = false) {
  const host = process.env.MQTT_HOST
  const port = Number(process.env.MQTT_PORT ?? 8883)
  if (!host || !process.env.MQTT_USERNAME || !process.env.MQTT_PASSWORD) {
    throw new Error('HiveMQ Cloud is not configured')
  }

  return new Promise<void>((resolve, reject) => {
    const client = mqtt.connect(`mqtts://${host}:${port}`, {
      username: process.env.MQTT_USERNAME,
      password: process.env.MQTT_PASSWORD,
      connectTimeout: 8_000,
      reconnectPeriod: 0,
      rejectUnauthorized: true,
    })
    const timer = setTimeout(() => {
      client.end(true)
      reject(new Error('MQTT publish timed out'))
    }, 10_000)
    client.once('error', (error) => {
      clearTimeout(timer)
      client.end(true)
      reject(error)
    })
    client.once('connect', () => {
      client.publish(topic, JSON.stringify(payload), { qos, retain }, (error) => {
        clearTimeout(timer)
        client.end(false, {}, () => error ? reject(error) : resolve())
      })
    })
  })
}
