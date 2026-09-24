import { expect, it } from 'vitest'
import { encodeWav } from './wavEncoder'

it('encodes mono float samples as a PCM16 WAV payload', () => {
  const buffer = encodeWav([new Float32Array([0, 1, -1])], 16_000)
  const view = new DataView(buffer)
  const sampleRate = view.getUint32(24, true)
  const first = view.getInt16(44, true)
  const second = view.getInt16(46, true)
  const third = view.getInt16(48, true)

  expect(String.fromCharCode(...new Uint8Array(buffer, 0, 4))).toBe('RIFF')
  expect(String.fromCharCode(...new Uint8Array(buffer, 8, 4))).toBe('WAVE')
  expect(sampleRate).toBe(16_000)
  expect(first).toBe(0)
  expect(second).toBeGreaterThan(30_000)
  expect(third).toBeLessThan(-30_000)
})
