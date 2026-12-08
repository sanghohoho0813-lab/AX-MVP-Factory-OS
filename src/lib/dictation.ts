/**
 * D-759 말로 적기 — 끊기지 않는 받아 적기의 규칙(순수 함수 · 시험은 test:homeask).
 *
 * 대표(2026-12-08): "말하다가 생각이 안 나서 '어…' 하거나 아무 말도 안 해도 3분 정도는 안 꺼졌으면 — GPT · Claude 처럼."
 *  - 브라우저 받아 적기는 몇 초 조용하면 스스로 끝난다. 끝날 때마다 다시 켜서, 마지막으로 말을 알아들은 때부터 3분까지 기다린다.
 *  - 한 번 켜면 최대 10분(켜 둔 채 잊는 것 막기). 너무 빨리 계속 끝나면(마이크 문제) 멈추고 알린다.
 *  - 안드로이드 크롬은 이어 받기 중 앞 글을 되풀이해 보내는 일이 있다 — 겹치는 글은 하나로 합친다.
 */
export const DICTATION_GRACE_MS = 180_000
export const DICTATION_MAX_MS = 600_000
/** 이보다 짧게 끝난 받아 적기가 이만큼 이어지면 마이크 문제로 본다 */
export const DICTATION_QUICK_END_MS = 700
export const DICTATION_QUICK_END_LIMIT = 6

/** 이번 받아 적기의 확정된 조각들을 한 글로 — 앞 조각을 되풀이한 조각(안드로이드)은 그 조각으로 바꾼다 */
export function mergeFinals(parts: readonly string[]): string {
  let out = ''
  for (const raw of parts) {
    const p = raw.trim()
    if (!p) continue
    if (!out) out = p
    else if (p.startsWith(out)) out = p
    else if (out.endsWith(p)) continue
    else out = `${out} ${p}`
  }
  return out
}

/** 적어 둔 글 + 새 글(띄어쓰기 하나) */
export function joinSpoken(...parts: readonly string[]): string {
  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .join(' ')
}

/** 받아 적기가 스스로 끝났을 때 — 다시 켤까(사람이 멈추지 않았고 · 3분 · 10분 안 · 마이크가 멀쩡할 때) */
export function shouldRestart(s: { stopped: boolean; now: number; startedAt: number; lastHeard: number; quickEnds: number; fatal?: boolean }): boolean {
  if (s.stopped || s.fatal) return false
  if (s.now - s.startedAt >= DICTATION_MAX_MS) return false
  if (s.now - s.lastHeard >= DICTATION_GRACE_MS) return false
  return s.quickEnds < DICTATION_QUICK_END_LIMIT
}

/** 오류 이름 → 사람 말(조용함 · 멈춤은 오류가 아니다 — 빈 글) */
export function dictationErrorText(error: string): { text: string; fatal: boolean } {
  switch (error) {
    case 'no-speech':
    case 'aborted':
      return { text: '', fatal: false }
    case 'not-allowed':
    case 'service-not-allowed':
      return { text: '마이크 사용을 허락해 주세요 — 주소창 왼쪽 자물쇠 › 마이크 › 허용', fatal: true }
    case 'audio-capture':
      return { text: '마이크를 찾지 못했어요 — 다른 앱이 마이크를 쓰고 있지 않은지 확인해 주세요', fatal: true }
    case 'network':
      return { text: '인터넷이 잠깐 끊겨 받아 적기가 멈췄어요 — 다시 눌러 주세요', fatal: true }
    case 'language-not-supported':
      return { text: '이 브라우저는 한국어 받아 적기를 지원하지 않아요', fatal: true }
    default:
      return { text: '받아 적기가 멈췄어요 — 다시 눌러 주세요', fatal: true }
  }
}

/** '0:12' · '2:41' */
export function clockOf(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
