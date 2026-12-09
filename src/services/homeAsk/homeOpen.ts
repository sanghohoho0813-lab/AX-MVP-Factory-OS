/**
 * D-638 오늘 대화창 — '○○ 열어 줘' 처럼 화면을 여는 말은 묻지 않고 그 화면으로(대표 2026-11-19 "대화 한 번이면 원하는 걸").
 * 규칙 계산이다 — AI 가 아니다. 맞는 화면은 찾기(D-592)와 같은 표(이 계정에 보이는 화면만)에서.
 */
import type { ScreenHit } from '../../content/screenSearch'
import { plainSpeech } from '../command/spoken'

// D-842 '○○ 화면으로 가 줘 · 들어가 줘 · 띄워 줘 · 열어 볼래 · 열어 봐' 도 여는 말(전에는 화면 찾기 표로만 열리는 화면이 이 말끝으로는 안 열렸다)
const OPEN_TAIL = /\s*(?:화면\s*)?(?:을|를|으로|로)?\s*(?:좀\s*)?(열어|열기|켜\s*줘|가\s*줘|가자|가\s*볼래|가\s*보자|들어가\s*줘|들어가자|들어갈래|이동|띄워|틀어\s*줘|보여\s*줘|보여\s*줄래|화면|어디\s*(?:있어|있지|있나|야|서\s*봐)|어디에\s*있어)\s*(줘|주세요|줄래|해\s*줘|해\s*주세요|볼래|볼까|봐|보자)?\s*[.!?]*$/

/** '○○ 열어 줘' 의 ○○ — 화면을 여는 말이 아니면 null */
export function commandSubject(raw: string): string | null {
  // D-835 존댓말('열어 주세요 · 열어 주시겠어요 · 어디 있나요')도 같은 말 — 말끝만 반말로 읽는다
  const t = plainSpeech(raw.trim())
  if (!t || t.length > 40 || !OPEN_TAIL.test(t)) return null
  let subject = t.replace(OPEN_TAIL, '').trim()
  // D-799 '홈으로 가 줘 · 스레드로 이동' — 가자는 말 앞의 '(으)로' 는 화면 이름이 아니다
  if (/(가\s*줘|가자|가\s*볼래|가\s*보자|들어가|이동)/.test(t)) subject = subject.replace(/(?:으로|로)$/, '').replace(/\s*화면$/, '').trim()
  return subject.length >= 1 ? subject : null
}

/**
 * '○○ 열어 줘 · ○○ 가 줘 · ○○ 화면' — 화면을 여는 말이고 맞는 화면이 있으면 그 화면(규칙 · AI 아님).
 * search = 찾기와 같은 화면 찾기(이 계정에 보이는 화면만) — '열어 줘' 를 뗀 ○○ 로 찾는다.
 */
export function openCommandTarget(raw: string, search: (q: string) => readonly ScreenHit[]): ScreenHit | null {
  const subject = commandSubject(raw)
  if (!subject) return null
  return search(subject).find((h) => h.kind === 'screen') ?? null
}
