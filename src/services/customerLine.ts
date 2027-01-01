/**
 * 판정 · 할 일 글을 고객 말로 — 고객에게 가는 종이 · 문자(맞춤 진단서 · 1년 일정표 · 말하기 대본)가 같이 쓴다.
 * 글자만 다루는 가벼운 파일이다(판정 · 저장 코드를 들여오지 않는다).
 */
import { josa } from '../lib/josa'

/** 화면 안내 말 · 내부 표시를 고객 말로 — '★ 세무사' 같은 표시 · '(추정)' 은 그대로 두지 않는다 */
export function customerText(s: string): string {
  return s
    .replace(/\s*\(★[^)]*\)/g, '')
    .replace(/★\s*/g, '')
    .replace(/\s*·\s*신고 때 빠졌으면[^·]*/g, '')
    // 자료 요청 표의 'PDF를 올리면 … 채워집니다' 는 우리 화면 안내 — 고객 종이에서는 뺀다(괄호 속 안내는 남김)
    .replace(/\s*—\s*[^—()]*올리면[^—()]*(?=\(|$)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** 우리 화면을 쓰는 사람에게 하는 말('… 넣으면 · 올리면 · 3칸') — 고객 종이 · 문자에는 쓰지 않는다 */
const SCREEN_TALK = /넣으면|올리면|누르면|눌러|화면|모듈|\d+칸|판정돼요|판정해요/

/** D-1059 판정 한 줄을 고객 말로 — '직원 수만 넣으면 바로 판정돼요' 는 '직원 수를 알려 주시면 확인해 드릴게요' */
export function customerLine(headline: string): string {
  const s = customerText(headline).replace(/^(?:.*— )?([^—]+?)만 넣으면 바로 판정돼요$/, (_, what: string) => `${josa(what.trim(), '을/를')} 알려 주시면 확인해 드릴게요`)
  if (!SCREEN_TALK.test(s)) return s
  // 앞마디가 고객에게 해도 되는 말이면 그것만
  const head = s.split(' — ')[0].trim()
  return head !== s && !SCREEN_TALK.test(head) ? head : ''
}

/** 할 일 문장을 고객 말로 — 우리 화면을 쓰는 사람에게 하는 말이면 ''(부르는 쪽이 짧은 제목을 쓴다) */
export function customerAction(action: string | null | undefined): string {
  const s = customerText(action ?? '')
  return SCREEN_TALK.test(s) ? '' : s
}
