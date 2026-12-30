/**
 * D-1057 오늘 대화창에 적던 글 — 다른 화면에 다녀오거나 새로 고쳐도 이 탭 안에서는 남는다(80자쯤 적다가 고객 이름을 확인하러 다녀오면 다 사라졌다).
 * 누구의 화면인지(who) 같이 적어 두고, 다른 사람 화면이면 돌려주지 않는다.
 */
const DRAFT_KEY = 'axmvp.draft.homeask'
export function readAskDraft(who: string): string {
  try {
    const v = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as { who?: string; text?: string } | null
    return v?.who === who && typeof v.text === 'string' ? v.text : ''
  } catch {
    return ''
  }
}
export function keepAskDraft(who: string, text: string) {
  try {
    if (text.trim()) sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ who, text }))
    else sessionStorage.removeItem(DRAFT_KEY)
  } catch {
    /* 남지 않을 뿐 — 화면은 돈다 */
  }
}

/** D-638 오늘 대화창 크게 / 한 줄 — 이 기기에 기억(처음은 크게) */
const BIG_KEY = 'axmvp.ui.home_ask_big'
export function readHomeAskBig(): boolean {
  try {
    return localStorage.getItem(BIG_KEY) !== '0'
  } catch {
    return true
  }
}
export function saveHomeAskBig(on: boolean) {
  try {
    localStorage.setItem(BIG_KEY, on ? '1' : '0')
  } catch {
    /* 이번 화면에서만 */
  }
}
