/**
 * D-717 AI 비서 녹음 파일 넣기(대표만) — 강의 · 세미나 · 미팅 · 통화 녹음 파일 → 받아 적은 글 → 첨부.
 * 대표(2026-12-02) "외부에서 강의 들은 거 녹음 파일을 딱 넣으면 한 번에 나오게."
 *
 * 길: 브라우저가 파일을 풀어(8kHz 한 줄 소리) 80초씩 자른 WAV(16비트 · 약 1.3MB) → 서버 단추 assistant.transcribe(Gemini 만 · 대표만)
 *     → 조각마다 받아 적은 줄 → '[m:ss] 말' 글 → AI 비서 첨부(정리 · '배운 것' 기억은 평소 대화 그대로).
 * 미팅 녹음(D-654)과 같은 서버 길(소리 조각 · 형식 검사 · 녹음은 어디에도 저장하지 않음). 조용한 조각은 보내지 않는다.
 * 여기는 화면과 떨어진 규칙(자르기 · WAV 만들기 · 받아 적은 답 읽기)과 브라우저 풀기만.
 */
import type { AssistAnswer } from '../aiAssist/client'
import type { AssistContext } from '../aiAssist/context'
import { clockOf, secOf } from '../meetingRecord'

/** 풀어 쓰는 소리 빠르기(전화 품질 — 말소리 받아 적기에 충분 · 조각을 작게) */
export const AUDIO_FILE_RATE = 8000
/** 조각 길이(초) — 16비트 8kHz 80초 = 1.28MB(서버 한 조각 한도 1.5MB 안) */
export const AUDIO_FILE_CHUNK_SEC = 80
/** 넣을 수 있는 가장 긴 녹음(초) — AI 를 너무 많이 부르지 않게(2시간 = 90조각) */
export const AUDIO_FILE_MAX_SEC = 2 * 3600
/** 파일 크기 한도 — 풀면 메모리를 많이 쓴다 */
export const AUDIO_FILE_MAX_BYTES = 200_000_000
/** 이보다 조용하면(평균 크기) 말소리 없음으로 보고 보내지 않는다 */
export const QUIET_RMS = 0.004

export interface AudioChunkPlan {
  index: number
  /** 녹음 처음부터 몇 초 */
  start: number
  from: number
  to: number
}

/** 몇 조각 · 어디서 어디까지(표본 번호) */
export function chunkPlan(totalSamples: number, rate = AUDIO_FILE_RATE, chunkSec = AUDIO_FILE_CHUNK_SEC): AudioChunkPlan[] {
  const size = Math.max(1, Math.round(rate * chunkSec))
  const out: AudioChunkPlan[] = []
  for (let from = 0, i = 0; from < totalSamples; from += size, i++) out.push({ index: i, start: Math.round(from / rate), from, to: Math.min(totalSamples, from + size) })
  // 끝에 1초도 안 되는 꼬리는 앞 조각에 붙인다(한 조각 1.5MB 를 넘지 않을 만큼만)
  if (out.length > 1 && out[out.length - 1].to - out[out.length - 1].from < rate) {
    const tail = out.pop()!
    out[out.length - 1].to = tail.to
  }
  return out
}

/** 받아 적기에 AI 를 몇 번 부르나 · 대략 몇 분 걸리나(조각 하나 약 10초) */
export function audioCostOf(durationSec: number): { calls: number; minutes: number } {
  const calls = Math.max(1, Math.ceil(Math.max(0, durationSec) / AUDIO_FILE_CHUNK_SEC))
  return { calls, minutes: Math.max(1, Math.round((calls * 10) / 60)) }
}

/** 조용한 조각인가(평균 크기) */
export function isQuiet(s: Float32Array): boolean {
  if (!s.length) return true
  let sum = 0
  for (let i = 0; i < s.length; i++) sum += s[i] * s[i]
  return Math.sqrt(sum / s.length) < QUIET_RMS
}

/** 16비트 한 줄 WAV — 작게 녹음된 말소리는 키워서(최대 4배 · 넘치지 않게) */
export function encodeWav16(s: Float32Array, rate = AUDIO_FILE_RATE): Uint8Array {
  let peak = 0
  for (let i = 0; i < s.length; i++) peak = Math.max(peak, Math.abs(s[i]))
  const gain = peak > 0 ? Math.min(4, 0.9 / peak) : 1
  const data = s.length * 2
  const buf = new ArrayBuffer(44 + data)
  const v = new DataView(buf)
  const str = (o: number, t: string) => {
    for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i))
  }
  str(0, 'RIFF')
  v.setUint32(4, 36 + data, true)
  str(8, 'WAVE')
  str(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true) // PCM
  v.setUint16(22, 1, true) // 한 줄
  v.setUint32(24, rate, true)
  v.setUint32(28, rate * 2, true)
  v.setUint16(32, 2, true)
  v.setUint16(34, 16, true)
  str(36, 'data')
  v.setUint32(40, data, true)
  for (let i = 0; i < s.length; i++) {
    const x = Math.max(-1, Math.min(1, s[i] * gain))
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true)
  }
  return new Uint8Array(buf)
}

export function bytesToBase64(b: Uint8Array): string {
  let out = ''
  const step = 0x8000
  for (let i = 0; i < b.length; i += step) out += String.fromCharCode(...b.subarray(i, i + step))
  return btoa(out)
}

export interface FileHeard {
  at: number
  who: string
  text: string
}

/** 받아 적기 답(조각 하나) → 줄 — 시각은 조각 시작 + 조각 안 시각 · 말한 사람은 답이 붙인 이름표 그대로(짧게) */
export function fileLinesOf(answer: AssistAnswer | null | undefined, start: number, chunkSec = AUDIO_FILE_CHUNK_SEC): FileHeard[] {
  const items = Array.isArray(answer?.items) ? answer!.items : []
  const out: FileHeard[] = []
  for (const it of items) {
    const text = String(it?.body ?? it?.detail ?? '').replace(/\s+/g, ' ').trim()
    if (!text) continue
    const inside = secOf(String(it?.title ?? ''))
    const at = inside === null ? start : inside > chunkSec + 5 && inside >= start ? inside : start + inside
    out.push({ at, who: String(it?.tag ?? '').trim().slice(0, 10), text })
  }
  return out
}

/** 받아 적은 글 전체 — "[m:ss] 강사: 말" · 못 받아 적은 구간은 한 줄로 남긴다 */
export function fileHeardText(lines: readonly FileHeard[], failed: readonly AudioChunkPlan[] = []): string {
  const rows = [...lines.map((l) => ({ at: l.at, t: `[${clockOf(l.at)}] ${l.who ? `${l.who}: ` : ''}${l.text}` })), ...failed.map((c) => ({ at: c.start, t: `[${clockOf(c.start)}] (이 구간은 받아 적지 못했어요)` }))]
  return rows
    .sort((a, b) => a.at - b.at)
    .map((r) => r.t)
    .join('\n')
}

/** 받아 적기 자료(조각 하나) — 파일 이름 · 몇 번째 조각만 */
export function fileTranscribeContext(name: string, index: number, total: number, start: number, today: string): AssistContext {
  return { title: '녹음 파일', today, sections: [{ name: '파일', rows: [{ 파일: name.slice(0, 80), 조각: `${index + 1}/${total} · ${clockOf(start)} 부터` }] }] }
}

/** 브라우저 — 녹음 길이(초)만 먼저(파일을 다 풀지 않고) · 못 읽으면 null */
export function audioDurationOf(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    let url = ''
    try {
      url = URL.createObjectURL(file)
      const a = new Audio()
      const done = (v: number | null) => {
        URL.revokeObjectURL(url)
        resolve(v)
      }
      a.preload = 'metadata'
      a.onloadedmetadata = () => done(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : null)
      a.onerror = () => done(null)
      setTimeout(() => done(null), 8000)
      a.src = url
    } catch {
      if (url) URL.revokeObjectURL(url)
      resolve(null)
    }
  })
}

/** 브라우저 — 파일을 풀어 8kHz 한 줄 소리로(여러 줄은 평균) */
export async function decodeToMono(file: Blob): Promise<Float32Array> {
  const Ctx = (globalThis as unknown as { OfflineAudioContext?: typeof OfflineAudioContext }).OfflineAudioContext
  if (!Ctx) throw new Error('이 브라우저는 녹음 파일을 풀 수 없어요 — 크롬 · 엣지 · 사파리 최신판에서 해 주세요.')
  const ctx = new Ctx(1, AUDIO_FILE_RATE, AUDIO_FILE_RATE)
  let buf: AudioBuffer
  try {
    buf = await ctx.decodeAudioData(await file.arrayBuffer())
  } catch {
    throw new Error('녹음 파일을 열 수 없어요 — mp3 · m4a · wav 로 저장한 파일인지 확인해 주세요.')
  }
  const n = buf.length
  if (buf.numberOfChannels === 1) return buf.getChannelData(0).slice()
  const out = new Float32Array(n)
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < n; i++) out[i] += d[i] / buf.numberOfChannels
  }
  return out
}
