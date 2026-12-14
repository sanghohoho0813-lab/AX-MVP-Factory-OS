/**
 * D-909 맡기기 말 — '○○ 서류 다 받을 때까지 챙겨 줘 · ○○ 잔금 받을 때까지 챙겨 줘 · ○○ 계약까지 챙겨 줘 · ○○ 정책자금 끝까지 챙겨 줘'
 * · '맡긴 일 어떻게 돼 가 · 맡긴 일 뭐 있어'.
 *
 * 맡기면 할 일 한 줄(맡긴 일)이 생기고, 어디까지 왔는지는 그 화면의 값 그대로 계산한다(goalProgress) — 다 되면 먼저 알린다(D-906).
 * 업체를 모르거나(이름 · 고른 업체 · 앞 말 없음) 무엇을 챙길지 모르는 말('연구소 끝까지 챙겨 줘' — 업무 칸에 없는 일)은 받지 않는다(대화로).
 * 규칙으로 읽는다 — AI 가 아니다.
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dateOfTalk } from '../homeAsk/homeTalk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { negated } from './spoken'
import type { Goal } from '../goalProgress'

export interface GoalCmd extends Goal {
  clientId: string
  /** 기한(말했으면 그날 · 아니면 '') */
  due: string
  heard: string
  /** D-903 가리키는 말('그 업체')로 이어받았으면 한 번 누르게 */
  ask?: boolean
}

/** 끝까지 따라가 달라는 말끝 */
const GOAL_TAIL =
  /(?:(?:때|날)\s*까지|끝까지|(?:계약|마무리|완료|입금|수금|마감)\s*(?:될\s*때\s*)?까지|(?:다\s*)?(?:받게|되게|끝나게|들어오게|계약하게|마무리되게))\s*(?:좀\s*|잘\s*|꼭\s*|계속\s*)?(?:챙겨|맡아|관리해|지켜\s*봐|신경\s*(?:좀\s*)?써|책임져|팔로\s*업\s*해|따라가)\s*(?:줘요|줘|주세요|줄래|줘라|달라고)?\s*[.!~]*$/
/** '○○ 서류 받는 거 맡길게 · 맡아 줘' */
const GOAL_HAND = /(?:받는|챙기는|관리하는|끝내는|마무리하는)\s*(?:거|것|일)\s*(?:좀\s*)?(?:맡길게|맡아\s*줘|너가\s*챙겨|네가\s*챙겨|부탁해)\s*[.!~]*$/
/** 묻는 말 · 조언 — 맡기는 말이 아니다('어떻게 챙겨야 돼 · 챙겨 줄 수 있어?' 는 plainSpeech 가 물음표를 뗀 꼴만) */
const NOT_GOAL = /(어떻게|어떡|방법|해야\s*(?:돼|해|하나|할까)|할까|될까|돼\?|\?|챙겼어|챙겼나|맡겼어|맡겼나)/

const MONEY = /(잔금|중도금|계약금|성공\s*보수|착수금|수수료|수금|입금|미수금|받을\s*돈|돈|대금|용역비|컨설팅비|비용)/
const DOCS = /(서류|자료|증명서|확인서|등본|재무제표|명부)/
const CONTRACT = /계약(?!서|금)/
/** 업무 칸(SERVICES)의 이름 → 열쇠 */
const SVC_WORDS: [RegExp, string][] = [
  [/정책\s*자금|정부\s*지원금/, 'policyFund'],
  [/벤처(?:\s*인증|\s*확인)?/, 'venture'],
  [/특허/, 'patent'],
  [/법인\s*설립/, 'incorporation'],
  [/업종\s*추가|목적\s*(?:사항\s*)?추가/, 'businessScope'],
  [/(?<![A-Za-z])AX(?![A-Za-z])|에이엑스/i, 'ax'],
]
/** 업무 칸에 없는 일(이름이 있으면 맡기기로 받지 않는다 — 대화로) */
const OTHER_WORK = /(연구소|고용\s*지원금|창업\s*감면|절세|세무|신고|인증(?!\s*서))/

export function goalCommand(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>>, today: string): GoalCmd | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 70) return null
  if (!GOAL_TAIL.test(t) && !GOAL_HAND.test(t)) return null
  if (NOT_GOAL.test(t) || negated(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const svc = SVC_WORDS.find(([re]) => re.test(t))
  let goal: Goal
  if (svc && !MONEY.test(t)) goal = { what: 'svc', svc: svc[1] }
  else if (DOCS.test(t)) goal = { what: 'docs' }
  else if (MONEY.test(t)) goal = { what: 'money' }
  else if (CONTRACT.test(t)) goal = { what: 'contract' }
  else if (OTHER_WORK.test(t)) return null
  else goal = { what: 'all' }
  // 기한 — '금요일까지 · 12월 20일까지'(때 말이 있을 때만 · '받을 때까지' 의 '때' 는 날짜가 아니다)
  const dated = /(오늘|내일|모레|글피|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|\d{1,2}\s*일|이번\s*주|다음\s*주|월말|연말|이달\s*말|다음\s*달)/.test(t.replace(GOAL_TAIL, ''))
  const due = dated ? dateOfTalk(t, today) || '' : ''
  const heard = goal.what === 'docs' ? '서류 다 받을 때까지 맡기기' : goal.what === 'money' ? '받을 돈 다 받을 때까지 맡기기' : goal.what === 'contract' ? '계약까지 맡기기' : goal.what === 'svc' ? '업무 끝까지 맡기기' : '끝까지 맡기기'
  return { ...goal, clientId: ids[0], due, heard }
}

/** '맡긴 일 어떻게 돼 가 · 맡긴 일 뭐 있어 · 챙기라고 한 거 어떻게 됐어' */
const GOAL_LIST =
  /^(?:(?:내가|제가)\s*)?(?:맡긴|맡겨\s*둔|맡겨\s*놓은|챙기라고\s*한|챙겨\s*달라고\s*한)\s*(?:일|거|것|것들|일들)\s*(?:은|는|이|가|들)?\s*(?:지금\s*)?(?:(?:현황|상황|진행\s*상황)\s*(?:좀\s*)?)?(?:어떻게\s*(?:돼|되어|됐어|되고)\s*(?:가|있어|어|가고\s*있어)?|어디까지\s*(?:왔어|됐어|했어|갔어)|뭐\s*(?:있어|있지|있나|야)|몇\s*(?:개|건)(?:\s*(?:야|이야|있어))?|알려\s*줘|보여\s*줘|정리해\s*줘|있어|있나|다\s*(?:됐어|끝났어|했어)|현황|상황)\s*[?.!~]*$/
export const goalListAsk = (text: string): boolean => GOAL_LIST.test(dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()))
