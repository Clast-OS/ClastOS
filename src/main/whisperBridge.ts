import { execFile as execFileCallback } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import * as os from 'node:os'
import * as path from 'node:path'
import { promisify } from 'node:util'
import type { ElectronStore } from './backendManagerTypes'

const execFileAsync = promisify(execFileCallback)
const DEFAULT_WHISPER_ROOT = path.join(os.homedir(), '.local/share/clastos/whisper.cpp')
const DEFAULT_WHISPER_EXECUTABLE = path.join(DEFAULT_WHISPER_ROOT, 'build/bin/whisper-cli')
const DEFAULT_WHISPER_MODEL = path.join(DEFAULT_WHISPER_ROOT, 'models/ggml-small-q5_1.bin')
const CONFIG_KEY = 'whisperConfig'
const TRANSCRIPTION_TIMEOUT_MS = 120_000

export type WhisperLanguage = 'auto' | 'en' | 'es'

export interface WhisperConfig {
  executable: string
  modelPath: string
  language: WhisperLanguage
}

function storedConfig(store: ElectronStore): Partial<WhisperConfig> {
  const value = store.get(CONFIG_KEY)
  return value && typeof value === 'object' ? value as Partial<WhisperConfig> : {}
}

export function getWhisperConfig(store: ElectronStore): WhisperConfig {
  const stored = storedConfig(store)
  return {
    executable: stored.executable || process.env.CLASTOS_WHISPER_CLI || DEFAULT_WHISPER_EXECUTABLE,
    modelPath: stored.modelPath || process.env.CLASTOS_WHISPER_MODEL || DEFAULT_WHISPER_MODEL,
    language: stored.language || 'auto',
  }
}

export function setWhisperConfig(store: ElectronStore, config: Partial<WhisperConfig>): WhisperConfig {
  const current = getWhisperConfig(store)
  const next = {
    executable: config.executable?.trim() || current.executable,
    modelPath: config.modelPath?.trim() || '',
    language: config.language ?? current.language,
  }
  store.set(CONFIG_KEY, next)
  return next
}

export async function transcribeAudio(store: ElectronStore, audio: ArrayBuffer): Promise<string> {
  const config = getWhisperConfig(store)
  if (!config.modelPath) {
    throw new Error('Whisper model is not configured. Choose a local whisper.cpp model in the Agent panel.')
  }

  const workDir = await mkdtemp(path.join(os.tmpdir(), 'clastos-whisper-'))
  const wavPath = path.join(workDir, 'dictation.wav')
  const outputBase = path.join(workDir, 'dictation')
  try {
    await writeFile(wavPath, Buffer.from(audio))
    const languageArgs = config.language === 'auto' ? [] : ['-l', config.language]
    const result = await execFileAsync(config.executable, [
      '-m', config.modelPath,
      '-f', wavPath,
      ...languageArgs,
      '-nt',
      '-otxt',
      '-of', outputBase,
    ], { timeout: TRANSCRIPTION_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 })
    try {
      return (await readFile(`${outputBase}.txt`, 'utf8')).trim()
    } catch {
      return String(result.stdout).replace(/\[[^\]]+\]/g, '').trim()
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(`Whisper transcription failed: ${message}`)
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => undefined)
  }
}
