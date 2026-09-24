import { useCallback, useEffect, useRef, useState } from 'react'
import { encodeWav } from './wavEncoder'

export function useWhisperDictation(onText: (text: string) => void) {
  const [recording, setRecording] = useState(false)
  const [transcribing, setTranscribing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const contextRef = useRef<AudioContext | null>(null)
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null)
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const gainRef = useRef<GainNode | null>(null)
  const chunksRef = useRef<Float32Array[]>([])
  const sampleRateRef = useRef(16_000)
  const stopRef = useRef<() => Promise<void>>(() => Promise.resolve())
  const speechDetectedRef = useRef(false)
  const silenceTimerRef = useRef<number | null>(null)

  const stop = useCallback(async () => {
    if (!recording) return
    setRecording(false)
    const stream = streamRef.current
    const context = contextRef.current
    const source = sourceRef.current
    const processor = processorRef.current
    if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current)
    silenceTimerRef.current = null
    speechDetectedRef.current = false
    const gain = gainRef.current
    stream?.getTracks().forEach((track) => track.stop())
    source?.disconnect()
    processor?.disconnect()
    gain?.disconnect()
    streamRef.current = null
    contextRef.current = null
    sourceRef.current = null
    processorRef.current = null
    gainRef.current = null
    const chunks = chunksRef.current
    chunksRef.current = []
    if (!context || chunks.length === 0) return
    await context.close().catch(() => undefined)
    setTranscribing(true)
    setError(null)
    try {
      const transcript = await window.electronAPI.whisperTranscribe(encodeWav(chunks, sampleRateRef.current))
      if (transcript) onText(transcript)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Whisper transcription failed.')
    } finally {
      setTranscribing(false)
    }
  }, [onText, recording])
  stopRef.current = stop

  const start = useCallback(async () => {
    if (recording || transcribing) return
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone capture is unavailable in this environment.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const context = new AudioContext()
      const source = context.createMediaStreamSource(stream)
      const processor = context.createScriptProcessor(4096, 1, 1)
      const gain = context.createGain()
      gain.gain.value = 0
      processor.onaudioprocess = (event) => {
        const samples = new Float32Array(event.inputBuffer.getChannelData(0))
        chunksRef.current.push(samples)
        let energy = 0
        for (const sample of samples) energy += sample * sample
        const rms = Math.sqrt(energy / Math.max(samples.length, 1))
        if (rms > 0.015) {
          speechDetectedRef.current = true
          if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current)
          silenceTimerRef.current = null
        } else if (speechDetectedRef.current && silenceTimerRef.current === null) {
          silenceTimerRef.current = window.setTimeout(() => {
            silenceTimerRef.current = null
            void stopRef.current()
          }, 1_200)
        }
      }
      source.connect(processor)
      processor.connect(gain)
      gain.connect(context.destination)
      streamRef.current = stream
      contextRef.current = context
      sourceRef.current = source
      processorRef.current = processor
      gainRef.current = gain
      sampleRateRef.current = context.sampleRate
      speechDetectedRef.current = false
      if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
      setRecording(true)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not access the microphone.')
    }
  }, [recording, transcribing])

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    sourceRef.current?.disconnect()
    processorRef.current?.disconnect()
    gainRef.current?.disconnect()
    void contextRef.current?.close().catch(() => undefined)
    if (silenceTimerRef.current !== null) window.clearTimeout(silenceTimerRef.current)
  }, [])

  return { recording, transcribing, error, start, stop }
}
