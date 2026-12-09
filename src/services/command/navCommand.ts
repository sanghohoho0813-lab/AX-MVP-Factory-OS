/**
 * D-802 말로 하는 화면 손짓 — "뒤로 가 줘" · "앞으로 가 줘" · "새로 고침 해 줘" · "맨 위로" · "맨 아래로" · "인쇄해 줘"
 *
 * 대표(2026-12-08): "음성 하나로 OS 안에서 할 수 있는 모든 것이 컨트롤되게 — 진짜 사소한 것까지 다."
 * 손으로 누르던 가장 사소한 것(뒤로 · 새로 고침 · 맨 위로)도 말로. 짧고 그 말뿐일 때만 받는다 —
 * 다른 낱말이 섞인 말('진단서 인쇄해 줘' · '앞으로 할 일 뭐야')은 다른 길잡이 · 대화가 받는다.
 * 여기는 말 읽기만 — 실제 손짓은 lib/navAct(브라우저)에서.
 */
import { dropLeadFiller } from '../homeAsk/todoCommand'

export type NavAct = 'back' | 'forward' | 'reload' | 'print' | 'top' | 'bottom'

export interface NavCommand {
  act: NavAct
  heard: string
}

const GO = '(?:가\\s*줘요?|가줘|가\\s*주세요|가자|가기|이동\\s*해\\s*줘|이동|돌아가\\s*줘|돌아가자|돌아가|가)'
const DO = '(?:해\\s*줘요?|해줘|해\\s*주세요|하자|해)'
const RULES: readonly [NavAct, RegExp, string][] = [
  ['back', new RegExp(`^(?:뒤로|이전\\s*(?:화면|페이지)(?:으로)?|전\\s*(?:화면|페이지)(?:으로)?|방금\\s*(?:전\\s*)?(?:화면|페이지)(?:으로)?)\\s*${GO}$|^뒤로$`), '뒤로 가기'],
  ['forward', new RegExp(`^(?:앞으로|다음\\s*(?:화면|페이지)(?:으로)?)\\s*${GO}$`), '앞으로 가기'],
  ['reload', new RegExp(`^(?:화면\\s*)?(?:새로\\s*고침|리로드|다시\\s*불러\\s*와|다시\\s*읽어\\s*와)\\s*(?:${DO}|줘)?$`), '새로 고침'],
  ['print', new RegExp(`^(?:이\\s*화면\\s*|지금\\s*화면\\s*|화면\\s*)?(?:인쇄|프린트|출력)\\s*${DO}$`), '이 화면 인쇄'],
  ['top', new RegExp(`^(?:화면\\s*)?(?:맨|제일|가장)\\s*위(?:로|으로)?\\s*(?:${GO}|올려\\s*줘|올라가\\s*줘|올라가)?$`), '맨 위로'],
  ['bottom', new RegExp(`^(?:화면\\s*)?(?:맨|제일|가장)\\s*(?:아래|밑|끝)(?:로|으로)?\\s*(?:${GO}|내려\\s*줘|내려가\\s*줘|내려가)?$`), '맨 아래로'],
]

export function navCommand(text: string): NavCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
    .replace(/[.!~]+$/, '')
    .replace(/(?:^|\s)(?:좀|한\s*번)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (t.length < 2 || t.length > 18) return null
  const hit = RULES.find(([, re]) => re.test(t))
  return hit ? { act: hit[0], heard: hit[2] } : null
}

/** 하고 난 뒤 알림 한 줄 */
export const NAV_DONE: Record<NavAct, string> = {
  back: '앞 화면으로 돌아갔어요',
  forward: '다음 화면으로 갔어요',
  reload: '화면을 새로 읽어요',
  print: '인쇄 창을 열었어요',
  top: '맨 위로 올렸어요',
  bottom: '맨 아래로 내렸어요',
}
