/**
 * D-1021 이번 달 한 일 알리기 — 매달 비용을 내는 고객에게 '한 일 · 하고 있는 일 · 앞으로 챙길 일 · 부탁드릴 것' 한 통.
 *
 * 매달 받는 계약은 '이번 달엔 뭘 해 주셨죠?' 에서 끊긴다. 한 일은 업체 기록 · 업무 일기에 흩어져 있어 달마다 새로 써야 했다.
 *
 *  - 기록에 있는 것만 — 끝낸 업무 · 신청 · 선정 · 입금 · 통화 · 만남 · 정리한 서류. 지어내지 않고, 적어 둔 것이 없으면 없다고 한다.
 *  - 내부 글(할 일 · 다음 할 일 · 떨어진 까닭)은 꺼 둔 채 '고객이 봐도 되면 켜기' — 업무 일기는 사람이 켜기 전에는 고객 글에 들어가지 않는다.
 *  - 영업자 · 수수료 · 메모 · 판정 · 예상 금액은 넣지 않는다.
 *  - 보내는 것은 사람이다. [보냈어요] 는 보낼 안내와 같은 길(notices `news:YYYY-MM`).
 *
 * D-1054 '지금 어디까지 됐어요?' — 달을 기다리지 않는 한 통(ym = 'now')도 같은 줄 · 같은 창 · 같은 [보냈어요](notices `news:now:<보낸 날>`).
 * 규칙으로 만든 글이다(AI 아님).
 */
import { afterDates } from './grants/afterShape'
import { feeFamily, feeSayName } from './feeParts'
import type { ClientOpsRecord, FeeItem, ServiceKey } from '../types/clientOps'
import { contractStageOf, isGrantBookmark } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { serviceFullName } from '../content/clientOpsCatalog'
import { sayName } from './sayName'
import { localDateOf } from '../lib/appClock'
import { allDocumentMetas } from './clientOpsDocuments'
import { documentsWithExpiry } from './clientOpsAlerts'
import { addDaysLocal, splitNextTime } from './clientOpsNextAction'
import { isStuck, openRequests, requestProgress } from './docRequests'
import { APPT_DONE_KEY } from './apptDue'
import { isCallAppt, isMeetingAppt, isPlainMeet } from './apptKind'
import { buildClientSchedule } from './clientOpsSchedule'
import { promisedDays, yearText } from './offerYear'
import { careDates } from './careSay'
import { kindOfEntry } from './journalKind'
import { everyOf } from './feeEvery'
import { addYm, dueIn, LAST_DAY, monthOf, termMonths, ymOfDay } from './monthlyFee'
import { MEET_NOTICE_SKIP, MEET_NOTICE_WORDS, wonShortText, type OutboundNotice } from './outbound'
import { EMPTY_SUBSIDY, subsidyLines, subsidyNote, type SubsidyBook } from './subsidyIncome'
import { careItemFor } from './clientCare'
import { customerWho } from './customerWho'
import { nextOf, stepCount, stepsDoneIn } from './workStepsCore'
import { isUsualStep } from './workStepsUsual'
import { CLOSED_DOC, openDoc } from './openDoc'
import type { ContactTouch } from './recontact'
import { depositsOf } from './grants/deposits'
import { goalsDoneIn } from './yearGoals'

export type NewsGroup = 'did' | 'doing' | 'next' | 'ask' | 'fee'
export const NEWS_GROUPS: readonly NewsGroup[] = ['did', 'doing', 'next', 'ask', 'fee']

export interface NewsLine {
  /** 기록마다 같은 이름 — 고친 글 · 켜고 끈 것을 다시 열어도 잇는다 */
  id: string
  group: NewsGroup
  text: string
  /** 처음에 켜 두나 */
  on: boolean
  /** 꺼 둔 까닭(화면에만) */
  why?: string
  /** 이 줄을 켜고 보내면 같이 적을 것 — 다시 부탁한 서류 요청 · 안내한 받을 돈 */
  resend?: string[]
  told?: string[]
}

export interface MonthNews {
  ym: string
  lines: NewsLine[]
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const YM = /^\d{4}-(?:0[1-9]|1[0-2])$/
export const NEWS_LINE_MAX = 80
/** 매달 이 날부터 다음 달 이 날까지 '한 일 알리기' 를 챙긴다 */
export const NEWS_FROM_DAY = 25
export const NEWS_UNTIL_DAY = 10
/** 켜 볼 수 있는 할 일은 이만큼까지 */
const TODO_MAX = 12

const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))
const md = (d: string): string => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
export const monthWord = (ym: string): string => `${Number(ym.slice(5, 7))}월`
export const newsKey = (ym: string): string => `news:${ym}`
/** D-1054 달이 아니라 '지금 어디까지' */
export const NOW_YM = 'now'
export const isNowNews = (ym: string): boolean => ym === NOW_YM
/** 창 · 알림에서 부르는 이름 — '12월 한 일' · '진행 상황' */
export const newsName = (ym: string): string => (isNowNews(ym) ? '진행 상황' : `${monthWord(ym)} 한 일`)
/** 지금 어디까지를 마지막으로 알린 날(한 일 알리기도 친다) — 없으면 '' */
export function newsTold(record: Pick<ClientOpsRecord, 'notices'>, nowOnly = false): string {
  let day = ''
  for (const [k, v] of Object.entries(record.notices ?? {})) if (k.startsWith(nowOnly ? `news:${NOW_YM}:` : 'news:') && DAY.test(v) && v > day) day = v
  return day
}
const plainDoc = (label: string): string => label.replace(/\s*\(\d+\)$/, '').trim()
export const tidyLine = (s: string): string => s.replace(/\s+/g, ' ').trim().slice(0, NEWS_LINE_MAX).trim()

/** 못 닿은 통화 · 못 만난 약속은 '한 일' 이 아니다 */
const MISSED =
  /부재|안\s*받|못\s*받|받[지질]\s*(?:않|못|안)|무응답|미응답|응답\s*(?:이\s*)?(?:없|안)|꺼져|꺼짐|신호만|끊김|불통|통화\s*중|통화\s*실패|음성\s*사서함|자리\s*(?:를\s*)?비|비서|연결\s*(?:안|불|실패|이\s*안)|연락\s*(?:안|두절)|못\s*(?:함|했|해|만|뵈|봤|뵀|닿)|안\s*(?:됨|됐|함|했|닿)|취소|불발|연기|미뤄|노쇼|헛걸음/
/** 끝낸 할 일이 통화 · 만남이었나 — 글이 그 말로 끝날 때만('미팅 자료 만들기' 는 아니다) */
const CALL_TODO = /(?:통화|전화)\s*(?:하기|드리기|드림|함|했음|완료)?$/
const MEET_TODO = /(?:미팅|방문|상담|면담|회의|실사|만남|뵙기)\s*(?:하기|함|했음|완료)?$/
/**
 * 통화 · 만남 글에서 이 고객이라고 볼 수 있는 말 — 이 말들과 이 업체의 이름 · 대표 · 담당자 이름을 다 빼고 남는 것이 있으면
 * ('신보 방문 · 주무관 통화 · 다움에너지 미팅') 누구를 만났는지 모르는 것이다 — 꺼 둔 채 묻는다(뵌 적 없는 날을 뵈었다고 적지 않게).
 */
const OUR_WORDS =
  /대표(?:이사|자)?님?|사장님?|담당자?님?|고객|업체|거래처|본사|공장|사무실|현장|사업장|매장|통화|전화|콜|미팅|방문|상담|면담|회의|만남|뵙기|찾아\s*뵙기|안부|인사|정기|월간|주간|분기|월례|중간|점검|진행|상황|경과|현황|보고|설명|안내|논의|협의|문의|답변|서류|자료|신청|접수|결과|일정|계획|께서|께|한테|에게|첫|초도|후속|추가|이번|다음|지난|\d+\s*(?:차|월|회차?)|하기|드리기|드림|드렸음|했음|완료|예정|약속|함|건|및|로|으로|에|와|과|의/g
const NOT_US = /세무|은행|노무|법무|변리|변호|회계|보험|공단|관공서|보증|기금|신보|기보|소진공|중진공|센터|기관|구청|시청|군청|협회|진흥|재단|주무관|심사|건물주|소개자|영업자|박람회|내부|직원|팀\s*회의|거래처|업체와|경쟁사|협력사/
const squashText = (v: string) => v.replace(/\(주\)|㈜|주식회사|유한회사|\(유\)/g, '').replace(/[\s·.,()[\]~:/-]/g, '')
/** 통화 기록의 앞말이 사람이 아니라 까닭인가('재무제표 관련 통화 · 이자 문의 통화') — 다른 사람 직함이 있으면 아니다 */
const isTopic = (who: string): boolean =>
  /(?:관련|관해서?|건으?로?|때문에|안내|확인|문의|상의|논의|설명)\s*$/.test(who) && !NOT_US.test(who) && !/(?:실장|과장|대리|부장|차장|팀장|이사|소장|주임|계장|사장)/.test(who)
function isThem(record: ClientOpsRecord, name: string): boolean {
  if (NOT_US.test(name)) return false
  let t = squashText(name)
  for (const own of [record.companyName, record.representativeName, record.contactName]) {
    const k = squashText(own ?? '').replace(/(?:대표(?:이사)?|사장|이사|부장|차장|과장|실장|팀장|대리|주임)?님?$/, '')
    if (k.length >= 2) t = t.split(k).join('')
  }
  return t.replace(OUR_WORDS, '').replace(/^(?:이사|부장|차장|과장|실장|팀장|대리|주임)?님?$/, '') === ''
}

/** 고객 글에 올릴 만한 할 일이 아니다 — 돈 · 영업 · 우리끼리 챙기는 일 */
const INNER_TODO =
  /독촉|미수|수금|입금|청구|수수료|영업자|정산|견적|제안|반응\s*확인|전달\s*확인|받았는지|안부|재계약|연락\s*(?:드리기|하기|주기)|카톡|문자|일정\s*잡|날짜\s*잡|챙기기|한\s*일\s*알리기|크레탑|추천|설득|클로징/
/** 달마다 떼는 증명서가 아니라 갱신할 것 */
const CERT_DOC = /확인서|인증서|인정서|허가증|면허|지정서/
/** 앱이 만든 할 일의 표시 — 제안 · 맡긴 일 · 종류 */
const INNER_KEY = /^(?:pitch|goal|appt|remind):/

/** 할 일 글에서 앞뒤의 시각 · 업체 이름을 뺀다 — 고객 글에 되풀이하지 않는다 */
function plainTodo(head: string, company: string): string {
  const core = company.replace(/\(주\)|㈜|주식회사|유한회사|\(유\)/g, '').trim()
  let t = splitNextTime(head).base
  for (const x of [company.trim(), core]) if (x.length >= 2) t = t.split(x).join(' ')
  return t
    .replace(/^\s*(?:(?:오전|오후|아침|저녁|낮|밤)\s*)?\d{1,2}(?:시(?:\s*(?:\d{1,2}\s*분|반))?|:\d{2})(?:\s*~\s*\S+)?\s*/, '')
    .replace(/^[\s·—:-]+|[\s·—:-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 여러 날을 짧게 — '12/3 · 12/10' · 많으면 '9일' */
const dayList = (days: Iterable<string>): string => {
  const list = [...new Set(days)].sort()
  return list.length > 5 ? `${list.length}일` : list.map(md).join(' · ')
}
const nameList = (names: readonly string[], max = 3): string => (names.length > max + 1 ? `${names.slice(0, max).join(' · ')} 외 ${names.length - max}가지` : names.join(' · '))

/** 줄 이름에 적힌 달이 먼저('기장료 12월분(부가세 별도)' · '자문료 1월분' 을 12월에 미리) — 받는 달에서 가장 가까운 해로 */
const NAMED_MONTH = /(?<!\d)(1[0-2]|0?[1-9])월(?:\s*분)?/
export function feeMonth(f: Pick<FeeItem, 'id' | 'dueDate' | 'label'>): string {
  const due = monthOf(f)
  const named = Number(NAMED_MONTH.exec(f.label)?.[1] ?? 0)
  if (!named || !YM.test(due)) return due
  const gap = ((named - Number(due.slice(5, 7)) + 18) % 12) - 6
  return addYm(due, gap)
}
/** 글에 쓸 돈 이름 — 달은 앞에 따로 적으니 뺀다('기장료 12월분(부가세 별도)' → '기장료(부가세 별도)') */
const feeName = (label: string): string => label.replace(NAMED_MONTH, '').replace(/\s+/g, ' ').replace(/\s+\(/g, '(').trim() || '자문료'

/** 달마다 한 일을 알릴 만한 돈인가 — 매달 · 석 달마다 받는 돈(반년 · 한 해에 한 번 내는 분께는 달마다 보내지 않는다) */
const steadyFee = (f: Pick<FeeItem, 'monthly'>): boolean => !!f.monthly && everyOf(f.monthly) <= 3
const covers = (f: FeeItem, ym: string): boolean => {
  if (everyOf(f.monthly) === 1) return feeMonth(f) === ym
  const [from, to] = termMonths(f)
  return from !== '' && from <= ym && ym <= to
}
/** 그 달에 매달(석 달마다) 받는 돈이 있나 — 몇 월분인지로 */
export function monthlyFeesFor(record: Pick<ClientOpsRecord, 'fees'>, ym: string): FeeItem[] {
  return record.fees.filter((f) => steadyFee(f) && covers(f, ym))
}

/** 오늘 챙길 달 — 25일부터는 이번 달, 10일까지는 지난달, 그 사이는 없음 */
export function newsMonthDue(today: string): string {
  const day = Number(today.slice(8, 10))
  return day >= NEWS_FROM_DAY ? ymOfDay(today) : day <= NEWS_UNTIL_DAY ? addYm(ymOfDay(today), -1) : ''
}
/** 창을 그냥 열었을 때의 달 — 10일까지는 지난달(이미 보냈으면 이번 달) */
export function newsMonthNow(record: Pick<ClientOpsRecord, 'notices'>, today: string): string {
  const cur = ymOfDay(today)
  const prev = addYm(cur, -1)
  return Number(today.slice(8, 10)) <= NEWS_UNTIL_DAY && !record.notices?.[newsKey(prev)] ? prev : cur
}

/** 한 일을 알릴 때인 업체 — 계약 중 · 그 달에 매달 받는 돈이 있고 · 아직 안 보냈고 · 넘긴다고 하지 않은 곳 */
export function monthNewsDue(records: readonly ClientOpsRecord[], today: string): { ym: string; clients: ClientOpsRecord[] } {
  const ym = newsMonthDue(today)
  if (!ym) return { ym: '', clients: [] }
  const key = newsKey(ym)
  return {
    ym,
    clients: records
      .filter((r) => !r.archivedAt && contractStageOf(r.status) === 'signed' && !r.notices?.[key] && r.decided?.[key]?.a !== 'no' && monthlyFeesFor(r, ym).length > 0)
      .sort((a, b) => a.companyName.localeCompare(b.companyName, 'ko')),
  }
}

/** '이번 달은 넘기기' */
export const withNewsSkipped = (record: ClientOpsRecord, ym: string, at: string): ClientOpsRecord => ({ ...record, decided: { ...(record.decided ?? {}), [newsKey(ym)]: { a: 'no', at } } })
export function withoutNewsSkipped(record: ClientOpsRecord, ym: string): ClientOpsRecord {
  const { [newsKey(ym)]: _drop, ...rest } = record.decided ?? {}
  void _drop
  return { ...record, decided: rest }
}

/* ------------------------------------------------------------------ */
/* D-1054 지금 어디까지 — 2주째 소식을 안 전한 곳                              */
/* ------------------------------------------------------------------ */

/** 맡은 일이 진행 중인데 이만큼 소식이 없으면 '진행 상황을 알릴 때' */
export const PROGRESS_DAYS = 14
/** 이보다 오래된 일까지 거슬러 적지 않는다 */
const PROGRESS_BACK = 120
const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)

/** 진행 중인 일의 시작 날들 — 업무 · 심사를 기다리는 신청 */
export function openWork(record: ClientOpsRecord): { name: string; from: string }[] {
  const out: { name: string; from: string }[] = []
  for (const [key, st] of Object.entries(record.services ?? {}) as [ServiceKey, ClientOpsRecord['services'][ServiceKey] | undefined][])
    if (st?.status === 'in_progress') out.push({ name: serviceFullName(key), from: dayOf(st.startedAt) })
  for (const a of record.fundingApplications ?? [])
    if (!isGrantBookmark(a) && (a.status === 'submitted' || a.status === 'reviewing')) out.push({ name: `${sayName(a.programName) || '지원사업'} 심사`, from: dayOf(a.submittedAt) })
  return out
}

/** 알릴 업무가 하나라도 있나 — 진행 중 · 회신을 기다리는 중 · 끝낸 업무 */
export const hasProgress = (record: ClientOpsRecord): boolean =>
  openWork(record).length > 0 || (Object.values(record.services ?? {}) as (ClientOpsRecord['services'][ServiceKey] | undefined)[]).some((st) => st?.status === 'done' || st?.status === 'waiting_client')

function progressSince(record: ClientOpsRecord, told: string, today: string): string {
  const back = addDaysLocal(today, -PROGRESS_BACK)
  // D-1057 보낸 그날부터 — 그날 보낸 뒤에 끝낸 일이 어느 글에도 안 실리던 것(언제 끝낸 것인지는 freshOn 이 가른다)
  if (DAY.test(told)) return told < back ? back : told
  const from = [...openWork(record).map((w) => w.from), dayOf(record.contract.signedAt)].filter((d) => DAY.test(d) && d <= today).sort()[0] ?? ''
  return !from || from < back ? back : from
}

export interface ProgressDue {
  client: ClientOpsRecord
  /** 마지막으로 소식을 전한(이야기한) 지 며칠째 */
  days: number
  /** 무슨 일이 진행 중인가 — '벤처인증 대행' · 여럿이면 ' 외 1건' */
  what: string
}

/**
 * 진행 상황을 알릴 때인 업체 — 계약 중 · 진행 중인 일이 있고 · 이야기하거나 글을 보낸 지 2주가 넘었고 · 사흘 안에 만날 약속이 없는 곳.
 * 매달 받는 고객은 '한 일 알리기' 가 챙기고 · 고객 답을 기다리는 일만 있으면 '회신 부탁' 이 챙기고 · 안부 · 재계약 줄에 이미 있는 고객은 거기서 챙긴다.
 * 업무 일기를 읽기 전(null)에는 모른다.
 */
export function progressDue(records: readonly ClientOpsRecord[], today: string, touch: ReadonlyMap<string, ContactTouch> | null | undefined): ProgressDue[] {
  if (!touch) return []
  const out: ProgressDue[] = []
  for (const r of records) {
    if (r.archivedAt || contractStageOf(r.status) !== 'signed') continue
    const open = openWork(r)
    if (!open.length || r.fees.some((f) => steadyFee(f) && !f.receivedAt && ((everyOf(f.monthly) === 1 ? feeMonth(f) : termMonths(f)[1]) >= ymOfDay(today) || (DAY.test(f.dueDate) && f.dueDate >= today)))) continue
    const skipped = r.decided?.[newsKey(NOW_YM)]
    if (skipped?.a === 'no' && gap(dayOf(skipped.at), today) < PROGRESS_DAYS) continue
    const next = r.nextActionDueDate ?? ''
    if (DAY.test(next) && next >= today && next <= addDaysLocal(today, 3) && MEET_NOTICE_WORDS.test(r.nextAction ?? '')) continue
    const t = touch.get(r.id)
    if (careItemFor(r, today, t)) continue
    const last = [
      // 입금 안내 · 명절 인사 · 소개 부탁은 일이 어디까지 왔는지 알린 것이 아니다
      ...Object.entries(r.notices ?? {}).flatMap(([k, v]) => (/^(?:fee|greet|refer|thanks):/.test(k) ? [] : [v])),
      t?.last ?? '',
      t?.talked ?? '',
      dayOf(r.care?.lastContactAt),
      dayOf(r.contract.signedAt),
      ...(r.sales?.meetings ?? []).map((m) => dayOf(m.at)),
      ...(r.docRequests ?? []).flatMap((q) => [dayOf(q.sentAt), dayOf(q.resentAt)]),
      // 이제 막 시작한 일은 아직 알릴 것이 없다(여럿이면 가장 먼저 시작한 일부터 센다)
      open.map((w) => w.from).filter((d) => DAY.test(d)).sort()[0] ?? '',
    ]
      .filter((d) => DAY.test(d) && d <= today)
      .sort()
      .at(-1)
    const days = last ? gap(last, today) : PROGRESS_DAYS
    if (days < PROGRESS_DAYS) continue
    out.push({ client: r, days, what: open.length > 1 ? `${open[0].name} 외 ${open.length - 1}건` : open[0].name })
  }
  return out.sort((a, b) => b.days - a.days || a.client.companyName.localeCompare(b.client.companyName, 'ko'))
}

export function buildMonthNews(
  record: ClientOpsRecord,
  journal: readonly JournalEntry[],
  today: string,
  ym: string,
  subsidy: SubsidyBook = EMPTY_SUBSIDY,
  /** D-1112 이날부터 — 지난 만남 뒤 한 일(미팅 준비). 글을 보낸 날과 상관없이 센다 */
  sinceOn = '',
): MonthNews {
  const live = isNowNews(ym)
  if (!live && !YM.test(ym)) return { ym, lines: [] }
  const from = live ? '' : `${ym}-01`
  const end = live ? today : dueIn(ym, LAST_DAY)
  const to = end < today ? end : today
  const until = live ? addDaysLocal(today, 31) : dueIn(addYm(ym, 1), LAST_DAY)
  // 지난달 글을 25일에 보냈으면 그 뒤 월말까지 한 일은 이번 달 글에(어느 달 글에도 안 실리는 날이 없게)
  const lastSent = live ? (sinceOn ? '' : newsTold(record)) : (record.notices?.[newsKey(addYm(ym, -1))] ?? '')
  const since = live ? sinceOn || progressSince(record, lastSent, today) : DAY.test(lastSent) && lastSent < from ? addDaysLocal(lastSent, 1) : from
  const inMonth = (d: string) => DAY.test(d) && d >= since && d <= to
  // D-1057 지난번 글을 보낸 그날의 일 — 시각을 알면 보낸 뒤 것만, 모르면 꺼 둔 채 묻는다(그 앞날 일은 지난번 글에 있다)
  const sentAt = live && DAY.test(lastSent) ? (record.activity ?? []).filter((a) => a.sent && dayOf(a.at) === lastSent && /진행 상황|한 일/.test(a.text)).map((a) => a.at).sort().at(-1) ?? '' : ''
  const SAME_DAY: Partial<NewsLine> = { on: false, why: '지난번 글을 보낸 날 끝낸 일이에요 — 그 글에 없었으면 켜세요' }
  const when = (v: string | null | undefined): 'no' | 'new' | 'ask' => {
    const day = dayOf(v)
    if (!inMonth(day)) return 'no'
    if (!live || day !== lastSent) return 'new'
    return v && !DAY.test(v) && sentAt ? (v > sentAt ? 'new' : 'no') : 'ask'
  }
  const sameDay = (v: string | null | undefined): Partial<NewsLine> => (when(v) === 'ask' ? SAME_DAY : {})
  const ahead = (d: string) => DAY.test(d) && d > today && d <= until
  const lines: NewsLine[] = []
  const add = (id: string, group: NewsGroup, text: string, more: Partial<NewsLine> = {}) => {
    const t = tidyLine(text)
    if (t) lines.push({ id, group, text: t, on: true, ...more })
  }
  const services = (Object.entries(record.services ?? {}) as [ServiceKey, ClientOpsRecord['services'][ServiceKey]][]).filter(([, st]) => !!st)

  /* 한 일 */
  for (const [key, st] of services.filter(([, s]) => s.status === 'done').sort(([, a], [, b]) => dayOf(a.completedAt).localeCompare(dayOf(b.completedAt)))) {
    const day = dayOf(st.completedAt)
    if (when(st.completedAt) !== 'no') add(`svc:${key}`, 'did', `${serviceFullName(key)} 마무리 (${md(day)})`, { told: [`done:${day}@${key}`], ...sameDay(st.completedAt) })
  }
  // D-1120 전문가에게 넘긴 일 — 끝난 것 · 들은 소식. 내 메모가 섞일 수 있어 꺼 둔 채
  for (const h of record.handed ?? []) {
    const news = (h.news ?? []).filter((n) => inMonth(n.on))
    if (h.status === 'done' && inMonth(h.doneOn ?? '')) add(`hand:${h.id}`, 'did', `${h.what} 끝남 (${md(h.doneOn as string)})`, { on: false, why: '전문가에게 넘긴 일이에요 — 고객이 봐도 되면 켜기' })
    else if (h.status !== 'off' && news.length) add(`hand:${h.id}`, 'did', `${h.what} — ${news[0].text} (${md(news[0].on)})`, { on: false, why: '내가 적은 소식이에요 — 고객이 봐도 되면 켜기' })
  }
  // D-1128 함께 정한 목표를 이룬 것
  for (const g of goalsDoneIn(record, since, to)) {
    if (g.yearOnly || when(g.on) === 'no') continue
    // 같은 인증을 업무 줄에서 이미 말했으면 두 번 말하지 않는다
    const twice = g.cert !== '' && lines.some((l) => l.group === 'did' && l.on && l.id.startsWith('svc:') && l.text.includes(g.cert))
    add(`goal:${g.id}`, 'did', `함께 정한 목표를 이룸 — ${g.text} (${md(g.on)})`, !g.say ? { on: false, why: '고객 글에 적기 곤란한 말이 있는 것 같아요 — 봐도 되면 켜기' } : twice ? { on: false, why: '위의 업무와 같은 일이에요 — 따로 말씀드리려면 켜기' } : sameDay(g.on))
  }
  const paidNames: string[] = []
  for (const a of record.fundingApplications ?? []) {
    if (isGrantBookmark(a)) continue
    const name = sayName(a.programName) || '지원사업'
    const id = `fund:${a.id}`
    const result = dayOf(a.resultAt)
    const sent = dayOf(a.submittedAt)
    const wait = ahead(a.resultDueDate ?? '') ? ` · 결과 ${md(a.resultDueDate as string)} 발표 예정` : ''
    // D-1065 나눠 들어왔으면 그 달에 들어온 것만 — 두 번째 입금이 들어온 달에 '적어 둔 것이 없어요' 가 되지 않게
    const paid = depositsOf(a).filter((d) => inMonth(d.on))
    if (paid.length) {
      paidNames.push(name)
      add(id, 'did', `${name} 입금 확인 — ${paid.map((d) => `${wonShortText(d.amount)} (${md(d.on)})`).join(' · ')}`, sameDay(paid[paid.length - 1].on))
    } else if (a.status === 'selected' && inMonth(result)) {
      add(id, 'did', `${name} 선정 (${md(result)})${(a.approvedAmount ?? 0) > 0 ? ` — 선정 금액 ${wonShortText(a.approvedAmount as number)}` : ''}`, sameDay(a.resultAt))
    } else if (a.status === 'rejected' && inMonth(result)) {
      add(id, 'did', `${name} 결과 — 이번에는 선정되지 않았습니다`, { on: false, why: '전화로 먼저 말씀드렸으면 켜세요' })
    } else if (a.status === 'submitted' || a.status === 'reviewing') {
      if (inMonth(sent)) add(id, 'did', `${name} 신청서 접수 (${md(sent)})${wait}`, sameDay(a.submittedAt))
      else add(id, 'doing', `${name} 심사 결과 기다리는 중${wait}`)
    } else if (inMonth(sent) && a.status !== 'preparing' && a.status !== 'watching') {
      // 그 달에 접수했는데 그 뒤 결과가 나온 것 — 접수는 그 달에 한 일이다
      add(id, 'did', `${name} 신청서 접수 (${md(sent)})`, a.status === 'rejected' ? { on: false, why: '그 뒤 결과가 나왔어요 — 먼저 말씀드렸으면 켜세요' } : sameDay(a.submittedAt))
    } else if (a.status === 'preparing') {
      const late = DAY.test(a.applyDueDate) && a.applyDueDate < today
      add(id, 'doing', `${name} 신청 준비${DAY.test(a.applyDueDate) && !late ? ` (마감 ${md(a.applyDueDate)})` : ''}`, late ? { on: false, why: `마감일(${md(a.applyDueDate)})이 지났어요 — 아직 준비 중이면 켜세요` } : {})
    }
    // D-1098 선정된 뒤 — 사업하는 중이라는 것과 다가오는 날(협약 · 결과보고 · 원금 갚기 시작)
    const afters = afterDates(a)
    if (a.status === 'selected' && !inMonth(result) && !paid.length && a.after?.agreedOn && a.after.endOn && a.after.endOn > today) add(`${id}:run`, 'doing', `${name} 진행 중 (${md(a.after.endOn)}까지)`)
    for (const d of afters) if (ahead(d.on)) add(`${id}:${d.key}`, 'next', `${name} ${d.word} (${md(d.on)})`)
    if (a.after?.closedOn && inMonth(a.after.closedOn)) add(`${id}:closed`, 'did', `${name} 결과보고 · 정산 마무리 (${md(a.after.closedOn)})`)
    if (a.status === 'watching' && ahead(a.applyDueDate)) add(id, 'next', `${name} 신청 여부 정하기 (마감 ${md(a.applyDueDate)})`, { on: false, why: '고객과 이야기한 공고면 켜세요' })
  }
  for (const s of subsidyLines(subsidy, paidNames, inMonth).lines) add(`sub:${s.name}`, 'did', `${s.name} 입금 확인 — ${wonShortText(s.amount)} (${subsidyNote(s)})`)

  /* 통화 · 만남 — 닿은 것만 · 같은 날은 한 번 */
  const mine = journal.filter((e) => e.clientId === record.id && kindOfEntry(e) === 'work')
  const calls: string[] = []
  const meets: string[] = []
  const todos: { id: string; day: string; text: string }[] = []
  for (const m of record.sales?.meetings ?? []) if (inMonth(dayOf(m.at))) meets.push(dayOf(m.at))
  // 누구와 한 것인지 모르는 통화 · 만남 — 할 일처럼 꺼 둔 채 한 줄로
  const other = (id: string, day: string, name: string) => {
    if (name && !INNER_TODO.test(name)) todos.push({ id, day, text: name })
  }
  const reqTodos = new Set((record.docRequests ?? []).map((r) => r.todoId).filter(Boolean))
  for (const e of mine) {
    const head = e.content.split('\n')[0].trim()
    if (e.serviceKey === APPT_DONE_KEY) {
      const name = head.replace(/\s*—\s*했어요.*$/, '')
      if (!inMonth(e.entryDate)) continue
      if (isThem(record, name)) (isCallAppt(name) ? calls : isMeetingAppt(name) ? meets : []).push(e.entryDate)
      else if (isCallAppt(name) || isMeetingAppt(name)) other(e.id, e.entryDate, name)
      continue
    }
    if (e.entryType === 'call') {
      if (!inMonth(e.entryDate) || MISSED.test(e.content)) continue
      const who = /^(.*?)(?:통화|전화|콜)/.exec(head)?.[1]
      if (who === undefined ? !NOT_US.test(head) : isThem(record, who) || isTopic(who)) calls.push(e.entryDate)
      else other(e.id, e.entryDate, head.split(/\s*[—:(（]/)[0].trim())
      continue
    }
    if (e.entryType !== 'follow_up' || !e.completed) continue
    const day = dayOf(e.completedAt)
    if (when(e.completedAt) === 'no') continue
    const text = plainTodo(head, record.companyName)
    if (!text || MISSED.test(text)) continue
    if (CALL_TODO.test(text) && isThem(record, text)) calls.push(day)
    else if (MEET_TODO.test(text) && isThem(record, text)) meets.push(day)
    else if (!INNER_TODO.test(text) && !INNER_KEY.test(e.serviceKey ?? '') && !reqTodos.has(e.id)) todos.push({ id: e.id, day, text })
  }
  // D-1054 '어디까지 됐나' 를 알리는 글에 통화한 날은 보통 적지 않는다
  const talkedOff = live ? { on: false, why: '만나거나 통화한 날도 적으려면 켜세요' } : {}
  if (meets.length) add('meet', 'did', `만나 뵌 날 — ${dayList(meets)}`, talkedOff)
  if (calls.length) add('call', 'did', `통화드린 날 — ${dayList(calls)}`, talkedOff)

  const docsBy = (ask: boolean) => [
    ...new Set(
      allDocumentMetas(record)
        .filter((m) => record.documents[m.key]?.received && when(record.documents[m.key]?.uploadedAt) === (ask ? 'ask' : 'new'))
        .map((m) => plainDoc(m.label)),
    ),
  ]
  const docNames = docsBy(false)
  const openDocs = docNames.filter(openDoc)
  const dayDocs = docsBy(true).filter((n) => openDoc(n) && !openDocs.includes(n))
  // 신분증 · 신용자료처럼 고객 글에 적을 일이 없는 것은 묻지도 않는다
  const askDocs = docNames.filter((n) => !openDoc(n) && !CLOSED_DOC.test(n))
  if (openDocs.length) add('docs', 'did', `서류 정리 — ${nameList(openDocs)}`)
  if (dayDocs.length) add('docs-day', 'did', `서류 정리 — ${nameList(dayDocs)}`, SAME_DAY)
  if (askDocs.length) add('docs-more', 'did', `서류 정리 — ${nameList(askDocs)}`, { on: false, why: '고객이 봐도 되는 서류면 켜세요' })
  for (const t of todos.sort((a, b) => a.day.localeCompare(b.day)).slice(-TODO_MAX)) add(`todo:${t.id}`, 'did', `${t.text} (${md(t.day)})`, { on: false, why: '내가 끝낸 할 일이에요 — 고객이 봐도 되면 켜세요' })

  // D-1052 이 달에 끝낸 걸음 — 내가 일하려고 적은 글이라 꺼 둔 채(고객이 봐도 되면 켠다)
  for (const s of stepsDoneIn(record, '0000-01-01', to).filter((x) => inMonth(x.on) && !INNER_TODO.test(x.text)).slice(-TODO_MAX))
    // D-1054 지금 어디까지에는 — '서류 받기 · 신청하기' 처럼 보통 순서 그대로인 글은 켠 채(고쳐 적은 글은 꺼 둔 채)
    add(`did-step:${s.key}:${s.id}`, 'did', `${serviceFullName(s.key)} — ${s.text} (${md(s.on)})`, live && isUsualStep(serviceFullName(s.key), s.text) ? sameDay(s.on) : { on: false, why: '업무 순서에서 끝낸 일이에요 — 고객이 봐도 되면 켜세요' })

  /* 하고 있는 일 */
  const waiting: { name: string; day: string }[] = []
  for (const [key, st] of services) {
    if (st.status !== 'in_progress' && st.status !== 'waiting_client') continue
    const name = serviceFullName(key)
    const goal = DAY.test(st.dueDate) && st.dueDate >= today ? ` (목표 ${md(st.dueDate)})` : ''
    if (st.status === 'waiting_client') waiting.push({ name, day: dayOf(st.waitingSince) })
    else {
      // D-1054 순서를 적어 둔 업무는 몇 단계까지 왔는지(숫자만 — 걸음 글은 따로 고른다)
      const n = stepCount(st)
      // D-1057 차례와 다르게 끝냈으면 '단계까지' 가 아니라 몇 가지인지
      const inOrder = !!n && !(st.steps ?? []).slice(0, n.done).some((x) => !x.doneOn)
      const far = n && n.done > 0 ? (n.next ? (inOrder ? `${n.all}단계 중 ${n.done}단계까지 마침` : `${n.all}가지 중 ${n.done}가지 마침`) : `${n.all}단계를 모두 마치고 마무리 중`) : ''
      add(`svc:${key}`, 'doing', far ? `${name} — ${far}${goal}` : `${name} ${inMonth(dayOf(st.startedAt)) && !live ? '시작' : '진행 중'}${goal}`)
    }
    const step = nextOf(st.steps)
    if (live && step && isUsualStep(name, step.text)) add(`step:${key}`, 'next', `${name} — ${step.text}${step.due && step.due >= today ? ` (${md(step.due)}까지)` : ''}`)
    else if (st.nextStep.trim()) add(`step:${key}`, 'next', `${name} — ${st.nextStep}`, { on: false, why: '업무에 적어 둔 다음 할 일이에요 — 고객이 봐도 되면 켜세요' })
  }

  /* 앞으로 챙길 일 */
  // 다음 약속 — 적어 둔 글은 나만 보는 글이다('재계약 제안 · 방문 — 기분 안 좋으심'). 켜 둔 채 내미는 것은 날짜 · 시각 · 무슨 만남인지만
  const { base: wrote, time } = splitNextTime((record.nextAction ?? '').trim())
  const base = wrote.replace(/(?:클로징|제안|계약|추가|영업|세일즈|설득)\s*(?=미팅|방문|상담|면담|회의)/g, '').trim()
  if (ahead(record.nextActionDueDate ?? '') && MEET_NOTICE_WORDS.test(base) && !MEET_NOTICE_SKIP.test(base)) {
    const at = `${md(record.nextActionDueDate)}${time ? ` ${time}` : ''}`
    const sure = !INNER_TODO.test(base) && isPlainMeet(base) && isThem(record, base)
    const plain = plainTodo(base, record.companyName)
    const kind = /(미팅|방문|상담|면담|회의|만남)(?!.*(?:미팅|방문|상담|면담|회의|만남))/.exec(base)?.[1] ?? '만남'
    add('appt', 'next', `${at} ${sure ? plain || kind : kind}`, sure ? {} : { on: false, why: `적어 둔 약속은 '${wrote.slice(0, 24)}' — 이 고객과 만나는 약속이면 켜세요` })
  }
  // D-1113 계약한 제안서에 챙겨 드리기로 적은 날 — 고객이 이미 받은 글이라 켠 채
  //   임원 임기 · 인증 갱신처럼 기록에서 온 날(ev:)은 지금도 일정에 남아 있을 때만, 지금 날짜로 — 이미 접수했거나 중임한 일을 앞으로 할 일로 적지 않게.
  //   신청 건 · 확인서 만료는 바로 위아래 줄이 지금 기록으로 말한다
  const promised = promisedDays(record, today)
  const alive = promised.some((r) => r.key.startsWith('ev:')) ? buildClientSchedule(record, today).filter((e) => !e.done) : []
  for (const r of promised) {
    const ev = r.key.startsWith('ev:') ? alive.find((e) => `ev:${e.id}` === r.key) : undefined
    if (r.key.startsWith('ev:') && !(ev && /:(?:officer|keep):/.test(ev.id))) continue
    const day = ev?.date ?? r.on
    const on = day.length === 7 ? dueIn(day, LAST_DAY) : day
    if (DAY.test(on) && on > today && (day.length === 7 ? day <= until.slice(0, 7) : on <= until)) add(`promise:${r.key}`, 'next', `${yearText(r, true)} (${day.length === 7 ? `${Number(day.slice(5, 7))}월` : md(day)})`)
  }
  // D-1133 이 회사에 곧 오는 신고일 — 일이 조용한 달에도 지난달과 같은 글이 되지 않게(모르는 회사는 없음 · 제안서에 이미 적은 날은 위의 줄이 말한다)
  if (!live)
    for (const d of careDates(record, addDaysLocal(today, 3), until))
      // 안부 글로 며칠 전에 이미 말씀드린 날은 되풀이하지 않는다
      if ((record.care?.said?.[`day:${d.id}`] ?? '') < addDaysLocal(today, -40) && !lines.some((l) => l.id.startsWith('promise:') && l.text.includes(d.name)))
        add(`year:${d.id}`, 'next', `${d.name} (${md(d.date)}까지) — ${d.short}`, d.unsure ? { on: false, why: d.unsure } : {})
  // 확인서 · 인증서만 — 한 달짜리 납세증명서까지 넣으면 달마다 '새로 발급' 이 줄줄이 나간다
  for (const { meta, view } of documentsWithExpiry(record, today)) if (CERT_DOC.test(meta.label) && ahead(view.expiresOn)) add(`exp:${meta.key}`, 'next', `${plainDoc(meta.label)} 갱신 (유효기간 ${md(view.expiresOn)}까지)`, openDoc(plainDoc(meta.label)) ? {} : { on: false, why: '고객이 봐도 되는 서류면 켜세요' })

  // 같은 날 '회신 부탁' 이 또 나가지 않게 — 보낼 안내와 같은 열쇠
  const lastWait = waiting.map((w) => w.day).filter((d) => DAY.test(d)).sort().at(-1) ?? ''
  const replied = lastWait ? [`reply:${lastWait}`] : []

  /* 부탁드릴 것 */
  // 고객이 '1/20까지 주신다' 고 한 서류는 재촉하지 않는다 — 언제까지인지만 적고 '다시 부탁한 날' 로 남기지 않는다
  const asks = openRequests(record)
    .map((req) => {
      const p = requestProgress(record, req, today)
      return { id: req.id, due: p.due, stuck: isStuck(record, req), names: p.pending.map((x) => x.item.label) }
    })
    .filter((a) => a.names.length)
  // D-1133 네 번 넘게 부탁한 서류는 여기서도 저절로 또 부탁하지 않는다 — 확인할 것에서 어떻게 할지 정한다
  const now = asks.filter((a) => !a.due && !a.stuck)
  const stuck = asks.filter((a) => !a.due && a.stuck)
  if (stuck.length) add('ask:stuck', 'ask', `보내 주실 서류 — ${nameList([...new Set(stuck.flatMap((a) => a.names))], 5)}`, { on: false, why: '여러 번 부탁한 서류예요 — 전화로 여쭤보셨으면 그대로 두고, 한 번 더 적으려면 켜세요', resend: stuck.map((a) => a.id) })
  if (now.length) add('ask:docs', 'ask', `보내 주실 서류 — ${nameList([...new Set(now.flatMap((a) => a.names))], 5)}`, { resend: now.map((a) => a.id) })
  for (const a of asks.filter((x) => x.due)) add(`ask:due:${a.id}`, 'ask', `${md(a.due)}까지 주시기로 하신 서류 — ${nameList([...new Set(a.names)], 5)}`)
  if (waiting.length) add('ask:reply', 'ask', `${waiting.slice(0, 3).map((w) => w.name).join(' · ')} — 여쭤본 내용 회신`, { told: replied })

  /* 입금 안내 */
  // 일부만 받은 달은 나머지 줄(매달 묶음 밖)이 아직 남은 돈이다
  // D-1054 지금 어디까지에는 돈 이야기를 싣지 않는다(입금 안내가 따로 있다)
  const monthRows = live ? [] : [...new Map(monthlyFeesFor(record, ym).flatMap((f) => feeFamily(record.fees, f.id)).map((f) => [f.id, f])).values()]
  for (const f of monthRows) {
    if (f.receivedAt || !(f.amount && f.amount > 0) || !DAY.test(f.dueDate)) continue
    // 석 달 치는 어느 때 치인지가 줄 이름에 있다 · 받는 날이 한참 남은 것은 아직 부탁하지 않는다
    const term = everyOf(f.monthly ?? record.fees.find((x) => x.id === f.partOf)?.monthly) > 1
    if (term && f.dueDate.slice(0, 7) > addYm(ym, 1)) continue
    add(`fee:${f.id}`, 'fee', `${term ? feeSayName(f.label) : `${monthWord(ym)}분 ${feeName(feeSayName(f.label))}`} ${wonShortText(f.amount)} — ${f.dueDate < today ? `${md(f.dueDate)} 예정일이 지나 확인 부탁드립니다` : `${md(f.dueDate)}까지 부탁드립니다`}`, {
      on: false,
      why: '같은 글로 입금도 부탁드리려면 켜세요',
      told: [`fee:${f.id}`],
    })
  }
  return { ym, lines }
}

export const NEWS_TITLE: Record<Exclude<NewsGroup, 'did'>, string> = { doing: '지금 하고 있는 일', next: '앞으로 챙길 일', ask: '부탁드릴 것', fee: '입금 안내' }
export const newsTitle = (group: NewsGroup, ym: string, older = false): string => (group === 'did' ? (isNowNews(ym) ? '그동안 한 일' : older ? '지난 소식 뒤에 한 일' : `${monthWord(ym)}에 한 일`) : NEWS_TITLE[group])
/** D-1133 지난달 글을 보낸 뒤 월말까지 한 일이 섞여 있나 — '8월에 한 일 · 마무리 (7/28)' 이라고 적지 않게 */
export const newsOlder = (lines: readonly Pick<NewsLine, 'group' | 'text'>[], ym: string): boolean =>
  // '결과 1/20 발표 예정' 은 앞날이다 — 지난달에 한 일(바로 앞 달의 날)이 있을 때만
  !isNowNews(ym) && lines.some((l) => l.group === 'did' && [...l.text.replace(/결과 \d{1,2}\/\d{1,2} 발표 예정/g, '').matchAll(/(\d{1,2})\/\d{1,2}/g)].some((m) => Number(m[1]) === Number(addYm(ym, -1).slice(5, 7))))

/** 켠 줄 → 묶음 */
export function newsSections(lines: readonly Pick<NewsLine, 'group' | 'text'>[], ym: string): { group: NewsGroup; title: string; lines: string[] }[] {
  const older = newsOlder(lines, ym)
  return NEWS_GROUPS.map((group) => ({ group, title: newsTitle(group, ym, older), lines: lines.filter((l) => l.group === group).map((l) => tidyLine(l.text)).filter(Boolean) })).filter((s) => s.lines.length)
}

/** 카톡 · 문자에 붙일 글 */
export function newsText(record: ClientOpsRecord, lines: readonly Pick<NewsLine, 'group' | 'text'>[], ym: string, sender: string): string {
  const secs = newsSections(lines, ym)
  if (!secs.length) return ''
  const has = (g: NewsGroup) => secs.some((s) => s.group === g)
  const what = has('did') ? `${newsTitle('did', ym, newsOlder(lines, ym))}${has('doing') || has('next') ? '과 앞으로 할 일' : ''}` : has('doing') ? '하고 있는 일과 앞으로 할 일' : '앞으로 챙길 일'
  return [
    `안녕하세요, ${customerWho(record)}.${sender.trim() ? ` ${sender.trim()}입니다.` : ''}`,
    isNowNews(ym) ? '맡겨 주신 일이 지금 어디까지 왔는지 알려 드립니다.' : `${what}을 정리해 드립니다.`,
    ...secs.flatMap((s) => ['', `[${s.title}]`, ...s.lines.map((l) => `· ${l}`)]),
    '',
    '궁금하신 점은 편하게 말씀해 주세요. 감사합니다.',
  ].join('\n')
}

/** [보냈어요] 가 남길 것 — 보낼 안내와 같은 모양(같은 저장 · 같은 되돌리기) */
export function newsNotice(record: ClientOpsRecord, lines: readonly NewsLine[], ym: string, text: string, today: string): OutboundNotice {
  const id = isNowNews(ym) ? `${newsKey(ym)}:${today}` : newsKey(ym)
  return {
    key: `${record.id}|${id}`,
    kind: 'news',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: `${newsName(ym)} 알리기`,
    text,
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id, more: { ids: lines.flatMap((l) => l.told ?? []), resend: lines.flatMap((l) => l.resend ?? []), close: [] } },
    rank: 6,
  }
}
