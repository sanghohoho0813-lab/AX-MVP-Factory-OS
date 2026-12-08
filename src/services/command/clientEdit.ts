/**
 * D-775 말로 영업 단계 옮기기 — "미래상사 2차 미팅으로 옮겨 줘" · "미래상사 보류로 해 줘"
 * D-776 말로 업체 정보 고치기 — "한솔테크 전화번호 010-1111-2222로 바꿔 줘" · "한솔테크 담당자 이과장으로 바꿔 줘" · "직원 수 12명으로"
 *
 * 분명히 시킨 말만(…로 옮겨 줘 · 바꿔 줘 · 고쳐 줘) — 바로 하고 [되돌리기](D-769). 규칙만 쓴다(AI 0).
 * 영업 단계는 보드와 같은 함수(withSalesStage · salesMoveBlocked)로 옮긴다 — 계약한 업체는 계약 전으로 안 옮기고,
 * '계약 완료' 는 계약 금액 · 받을 돈을 같이 적어야 해서 말로 하지 않는다(화면으로 안내).
 * 날짜가 있는 말('2차 미팅 금요일로 옮겨 줘')은 할 일 옮기기(D-764)다 — 여기서 받지 않는다.
 * 이 파일은 말 읽기만(가볍게) — 결과 글 · 저장은 clientEditResult.ts · useClientAct 가.
 */
import { SALES_STAGE_LABEL, type SalesStage } from '../../types/clientOps'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { talkNumbers, type TalkNumber } from '../homeAsk/homeTalk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { askish, negated } from './spoken'

export interface StageCommand {
  clientId: string
  stage: SalesStage
  heard: string
}

export const STAGE_WORDS: readonly [SalesStage, RegExp][] = [
  ['m1sched', /(?:1|일)\s*차\s*(?:미팅)?\s*예정|첫\s*미팅\s*예정/],
  ['m1done', /(?:1|일)\s*차\s*(?:미팅)?\s*(?:완료|끝)|첫\s*미팅\s*(?:완료|끝)/],
  ['m2', /(?:2|이)\s*차\s*(?:미팅)?/],
  ['closing', /(?:3|삼)\s*차\s*(?:클로징|미팅)?|클로징/],
  ['contracted', /계약\s*(?:완료|체결|고객)/],
  ['hold', /보류|장기\s*관리/],
  ['lost', /이탈/],
  ['lead', /잠재\s*고객|잠재/],
]
/** 단계 · 칸이라고 했거나 '…(으)로 옮겨 · 바꿔' 처럼 가는 곳을 말했을 때만 */
const STAGE_MOVE = /(?:단계|칸)\s*(?:로|으로)?\s*(?:옮겨|옮기|바꿔|변경|이동|넘겨|해\s*줘|해줘|해\s*주세요|처리|표시)|(?:로|으로)\s*(?:옮겨|옮기|바꿔|변경해|이동|넘겨|되돌려|돌려\s*놔)|(?:단계|칸)(?:로|으로)\s*$/
/** 보류 · 이탈은 '…로 해 줘 · 처리해 줘' 도(같은 이름의 할 일이 있을 일이 없다) */
const STAGE_SOFT = /(?:보류|장기\s*관리|이탈)\s*(?:로|으로)?\s*(?:해\s*줘|해줘|해\s*주세요|처리|표시|돌려)/
const HAS_DATE = /(오늘|내일|모레|글피|다음\s*주|담주|이번\s*주|[월화수목금토일]요일|\d+\s*월|\d+\s*일|\d+\s*시|오전|오후|아침|저녁)/
const NOT_EDIT = /(\?|일정|할\s*일|할일|메모|기록해|어떻게|방법|얼마|몇\s|뭐야|알려|보여)/

export function stageCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): StageCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // D-804 '…로 옮기지 마' 는 옮기라는 말이 아니다
  if (t.length < 6 || t.length > 50 || NOT_EDIT.test(t) || HAS_DATE.test(t) || negated(t) || askish(t)) return null
  const hit = STAGE_WORDS.find(([, re]) => re.test(t))
  if (!hit) return null
  const soft = (hit[0] === 'hold' || hit[0] === 'lost') && STAGE_SOFT.test(t)
  if (!STAGE_MOVE.test(t) && !soft) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  return { clientId: ids[0], stage: hit[0], heard: `${name} 영업 단계 → ${SALES_STAGE_LABEL[hit[0]]}` }
}

export type EditField = 'contactPhone' | 'contactName' | 'representativeName' | 'employeeCount' | 'contactEmail'

export interface ClientEditCommand {
  clientId: string
  /** 'fact' — 회사 숫자(D-800 · 아래 fact 에 무엇을 얼마로) */
  field: EditField | 'fact'
  value: string
  heard: string
  /**
   * D-800 회사 숫자(매출 · 영업이익 · 순이익 · 자산 · 부채) — '○○ 매출 30억으로 적어 줘'.
   * 오늘 대화창의 '말한 숫자 → [기록]'(D-503)과 같은 읽기(talkNumbers) · 같은 칸(사실 창고 · 출처 '상담 메모').
   */
  fact?: TalkNumber
}

export const EDIT_FIELD_LABEL: Record<EditField, string> = { contactPhone: '전화', contactName: '담당자', representativeName: '대표', employeeCount: '직원 수', contactEmail: '이메일' }

const EDIT_VERB = /(바꿔|고쳐|수정|변경|정정|업데이트|(?:로|으로)\s*(?:해\s*줘|해줘|해\s*주세요|적어|넣어))/
const PHONE = /(0\d{1,2})[-\s.]?(\d{3,4})[-\s.]?(\d{4})/
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
const TITLE = '(?:과장|대리|부장|팀장|실장|이사|주임|차장|사원|상무|전무|본부장|매니저)'
const PERSON = new RegExp(`담당(?:자)?(?:\\s*(?:이름|성함))?\\s*(?:을|를|은|는)?\\s*([가-힣]{2,4}?(?:\\s?${TITLE})?)\\s*(?:님|씨)?\\s*(?:으로|로)\\s`)
const CEO = /대표(?:님|자|이사)?(?:\s*(?:이름|성함))?\s*(?:을|를|은|는)?\s*([가-힣]{2,4}?)\s*(?:님|씨|대표)?\s*(?:으로|로)\s/
const STAFF = /(?:직원|인원|종업원|상시\s*근로자|근로자)\s*(?:수|숫자)?\s*(?:을|를|은|는)?\s*(\d{1,5})\s*명/

export function clientEditCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, today = ''): ClientEditCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 8 || t.length > 70 || NOT_EDIT.test(t) || !EDIT_VERB.test(t) || negated(t) || askish(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const mk = (field: EditField, value: string): ClientEditCommand => ({ clientId: ids[0], field, value, heard: `${name} ${EDIT_FIELD_LABEL[field]} 고치기` })
  const email = EMAIL.exec(t)
  if (email && /(이메일|메일|email)/i.test(t)) return mk('contactEmail', email[0])
  const ph = PHONE.exec(t)
  if (ph && /(전화|연락처|휴대폰|핸드폰|폰|번호)/.test(t) && !/사업자|법인\s*번호|등록\s*번호/.test(t)) return mk('contactPhone', `${ph[1]}-${ph[2]}-${ph[3]}`)
  const staff = STAFF.exec(t)
  if (staff) return mk('employeeCount', `${Number(staff[1])}명`)
  const person = PERSON.exec(t)
  if (person) return mk('contactName', person[1].replace(/\s+/g, ' ').trim())
  const ceo = CEO.exec(t)
  if (ceo) return mk('representativeName', ceo[1])
  // D-800 회사 숫자 — 한 가지를 분명히 말했을 때만(둘 넘게 말하면 상담 메모 카드가 한 번에 받는다)
  const year = Number(today.slice(0, 4)) || new Date().getFullYear()
  const nums = talkNumbers(t, year).filter((n) => n.key !== 'employeeCount')
  if (nums.length === 1) return { clientId: ids[0], field: 'fact', value: nums[0].display, heard: `${name} ${nums[0].label} 고치기`, fact: nums[0] }
  return null
}
