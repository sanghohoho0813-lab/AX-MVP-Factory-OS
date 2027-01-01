/**
 * D-505 말에서 읽은 것(사정 · 숫자 · 다음 약속)을 업체 기록에 — 오늘 대화창 · 업체 상세 업무 일기가 같은 길을 쓴다.
 *  - 사정 → 상황 예시 질문의 답(decided['scn.*'] · 맞춤 추천과 같은 칸) · D-1107 채용 · 전환 · 육아휴직은 때 · 사람 수까지(hirePlan)
 *  - 숫자 → 사실 창고(출처 '상담 메모' · 해)
 *  - 다음 약속 → 업체 '다음 할 일'(날짜 · 무엇 · 활동 기록)
 * 이미 업체에 같은 값이면 처음부터 뺀다(talkFound) — 다시 기록하자고 하지 않게.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { scenarioAnswer, withScenarioAnswer } from '../scenarioAnswers'
import { readFact, withFactValue } from '../customerFacts'
import { heardIsNew, withHeardPlan } from '../hirePlan'
import { friendlyDate, withNextAction } from '../clientOpsNextAction'
import { newFacts, newNumbers, talkAnswers, talkNumbers, type TalkAnswer, type TalkNumber } from './homeTalk'
import { talkNext, type TalkNext } from './talkAppt'

export interface TalkFound {
  answers: TalkAnswer[]
  numbers: TalkNumber[]
  next: TalkNext | null
}

/**
 * D-1016 이 숫자가 지금 값을 바꾸나 — 바꾸면 지금 값(화면 글)을 같이 보여 준다. 말한 숫자가 분명히 더 새 것이면('2026년 매출' ↔ 적힌 것은 2025년) 그냥 적는다.
 * 손으로 · 미팅에서 적은 값은 '10명 → 12명' 으로 보이며 적고, 명부 · 재무제표에서 읽은 값 · 확인한 값은 따로 묻는다(잘못 들은 한마디로 덮이지 않게).
 */
function replacing(n: TalkNumber, record: ClientOpsRecord): Pick<TalkNumber, 'was' | 'ask'> {
  const cur = readFact(record, n.key)
  const value = cur?.value?.trim() ?? ''
  if (!value) return {}
  const [had, said] = [Number(/\d{4}/.exec(cur?.asOf ?? '')?.[0] ?? 0), Number(n.asOf || 0)]
  if (had && said > had) return {}
  const byHand = !cur?.source || cur.source === 'manual' || cur.source === 'meeting'
  return { was: `${had && n.key !== 'employeeCount' ? `${had}년 ` : ''}${cur?.display || value}`, ...(byHand && cur?.status !== 'confirmed' ? {} : { ask: true }) }
}
/** 이 업체에 아직 없는 숫자(같은 값은 빼고) — 지금 값을 바꾸는 것은 was 를 달아서 */
export const freshNumbers = (nums: readonly TalkNumber[], record: ClientOpsRecord): TalkNumber[] =>
  newNumbers(nums, (k) => readFact(record, k)?.value ?? '')
    // '재작년 매출 20억' 이 적혀 있는 더 최근 해의 매출을 덮지 않게
    .filter((n) => !(n.asOf && Number(/\d{4}/.exec(readFact(record, n.key)?.asOf ?? '')?.[0] ?? 0) > Number(n.asOf)))
    .map((n) => ({ ...n, ...replacing(n, record) }))

/** 이 업체에 아직 없는 것만 — 사실(가정은 빼고) · 다른 숫자 · 다른 다음 약속 */
export function talkFound(text: string, record: ClientOpsRecord, today: string): TalkFound {
  const said = talkNext(text, today)
  // 아직 남은 약속 · 할 일이 적혀 있으면 그 글을 같이 — 바꾸는 줄을 사람이 보고, 저절로 적는 자리는 한 번 묻는다
  const left = record.nextAction && !(record.nextActionDueDate && record.nextActionDueDate < today) ? `${record.nextActionDueDate ? `${friendlyDate(record.nextActionDueDate)} ` : ''}${record.nextAction}` : ''
  return {
    answers: newFacts(talkAnswers(text, today), (k) => scenarioAnswer(record, k), (t) => heardIsNew(record, t)),
    numbers: freshNumbers(talkNumbers(text, Number(today.slice(0, 4))), record),
    next: said && !(record.nextActionDueDate === said.date && record.nextAction === said.text) ? { ...said, ...(left ? { was: left } : {}) } : null,
  }
}

export const hasTalk = (f: Pick<TalkFound, 'answers' | 'numbers' | 'next'>): boolean => f.answers.length > 0 || f.numbers.length > 0 || !!f.next

/** 읽은 것을 기록에 — 숫자 → 사정 → 다음 약속 순서(같은 저장 한 번) */
export function applyTalk(record: ClientOpsRecord, f: Pick<TalkFound, 'answers' | 'numbers' | 'next'>, now: string): ClientOpsRecord {
  const withNums = f.numbers.reduce((r, n) => withFactValue(r, n.key, n.value, { source: 'meeting', asOf: n.asOf, now }), record)
  // D-1107 때 · 사람 수까지 말한 계획은 계획 칸에도(뽑기 전에 챙기게)
  const withAnswers = f.answers.reduce((r, t) => withHeardPlan(t.keep ? r : withScenarioAnswer(r, t.key, t.a, now), t, now), withNums)
  return f.next ? withNextAction(withAnswers, f.next.text, f.next.date, { at: now }) : withAnswers
}
