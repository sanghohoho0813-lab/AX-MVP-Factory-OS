/**
 * D-653 오늘 고객에게 보낼 안내 — 알림톡을 열기 전 단계(L-42 앞).
 *
 * 컨설턴트가 매일 아침 머릿속으로 챙기던 '오늘 연락드릴 곳' 세 가지를 업체 기록에서 골라 문구까지 만든다.
 *   - 약속 안내   다음 약속이 미팅 · 상담 · 방문이고 내일(또는 오늘)이면 → '내일 ○시 미팅 확인차 연락드립니다'
 *   - 서류 독촉   보낸 서류 요청에 아직 안 온 것이 있고 3일이 지났으면 → 남은 것만 다시 부탁(D-512 다시 요청과 같은 글)
 *                 그 뒤로는 기다린 만큼 더 쉬었다가(D-1103 nudgeRest — 3일마다 끝없이 재촉하지 않는다) · 요청이 둘이어도 한 통
 *   - 받을 돈     받기로 한 날이 2일 안 · 오늘 · 지났으면(조건 대기는 빼고 — D-140 수금 상태 그대로) → 입금 안내
 *                 조건을 채웠다고 사람이 적었는데 날짜가 없는 돈(D-986) → 청구 안내 · 보낸 지 7일 넘게 아직이면 다시
 *   - 첫 인사     상담 신청 링크로 들어온 잠재고객에게 아직 연락 전이면(D-658) → '상담 신청 감사합니다 · 통화 편한 시간'
 *   - 받았어요    부탁한 서류가 들어왔으면(이틀 안 · D-666) → '잘 받았습니다 · 받은 서류 · 아직 남은 서류(+ 올리기 주소)'
 *   - 입금 확인   보내신 돈이 들어왔으면(사흘 안 · D-1139 paidLetter) → '○월 ○일 보내 주신 계약금 입금 확인했습니다'
 *   - 계약 첫 안내 계약 완료 창에서 저장했으면(이레 안 · D-1028 startNotice) → '맡겨 주신 일 · 비용과 내는 때 · 입금 계좌 · 보내 주실 서류'
 *   - 완료 안내   맡은 업무를 끝냈으면(14일 안 · D-994) → '맡겨 주신 ○○ 일을 마무리했습니다 · 결과와 앞으로 챙길 것을 말씀드릴 때'
 *   - 회신 부탁   업무를 '회신 대기' 로 둔 지 7일이 넘었으면(D-997) → '○○ 진행을 위해 여쭤본 내용을 아직 받지 못해 다시 연락드립니다'
 *   - 선정된 뒤   협약 마감 · 사업기간 끝 · 결과보고 마감이 가까우면 · 융자는 원금 갚기가 시작되기 두 달 전부터(D-1098 — 협약서 · 약정서를 보고 적어 둔 날만)
 *   - 뽑기 전에   채용 · 정규직 전환 · 육아휴직 계획을 들었으면 그달 한 달 전부터(D-1107 hirePlan — 먼저 뽑으면 못 받는 지원금이 있다)
 *   - 직원 수     직원이 5 · 10 · 30명을 넘은 것을 새로 알았으면(D-1108 staffSteps — 수당 · 연차 · 취업규칙 · 노사협의회)
 *   - 다시 연락   상담 · 제안 뒤 조용해진 잠재고객(D-1026 recontact — 하루 세 곳까지 · 업무 일기를 같이 볼 때만) → '지난번에 말씀드린 ○○ 제안은 살펴보셨는지'
 * 보내는 것은 사람이다 — 앱은 문구만 만든다(외부 발송 · 비용 0). [보냈어요] 를 누르면 업체 기록에 남고 목록에서 빠진다.
 *   약속 · 받을 돈은 `notices`(무엇을 · 언제 보냈나) · 서류는 그 요청의 '다시 부탁한 날'(withRequestResent — 서류함과 같은 기록).
 * 나중에 알림톡을 열면 같은 목록 · 같은 문구가 자동 발송으로 바뀐다(템플릿이 이 글).
 * 규칙 글이다 — AI 가 쓰지 않는다. 수수료(영업자 몫) · 업무 일기 · 내부 메모는 문구에 넣지 않는다.
 */
import { selfDocAt } from './docPaths'
import { contractStageOf, type ClientOpsRecord, type SentTrace } from '../types/clientOps'
import { WAITING_TOO_LONG_DAYS, serviceCallName } from '../content/clientOpsCatalog'
import { localDateOf, nowDate, todayLocalDate } from '../lib/appClock'
import { APPT_DONE_KEY, minutesNow } from './apptDue'
import { meetClock } from './notify/notifyPlan'
import { addDaysLocal, friendlyDate, splitNextTime } from './clientOpsNextAction'
import { leftAs, withoutLeft } from './leftClient'
import { isStuck, openRequests, requestProgress, resendText, resentTrace, todoStillWaiting, withRequestClosed, withRequestResent, withResentBack } from './docRequests'
import { uploadHintLines } from './uploadHint'
import { autoMetOn, feeStateOf, fundingFactsOf, isConditional, lateTogether, laterOfSameMonthly, quietMonth } from './feeStatus'
import { withActivity } from './clientOpsActivity'
import { CALL_HINT, longAsked, nudgeRest } from './nudgeRest'
import { customerWho } from './customerWho'
import { apptSayName, isOthersMeet, publicName, sayName, sayTerms } from './sayName'
import { HELLO_NEXT_ACTION, leftWords, type LeftWords } from './leftWords'
import { ASK_UNSURE, byText, callWord, type AskPicks } from '../lib/askPicks'
import { pickedSay } from './askedTopics'
import { metLines, readCardTodo } from './cardMet'
import { twinOf } from './clientTwin'
import { referIndex, referredBy, thanksNotices, type ReferIndex } from './referral'
import { AGAIN_LOG, journalTouch, recontactNow, recontactsToday, type Recontact } from './recontact'
import type { JournalEntry } from '../types/bridge'
import { startSentOn } from './contractStart'
import { typedPlaceOf } from './apptKind'
import { feeFamily, feeSayName, feeToldOn, lastPartPaid } from './feeParts'
import { feeNudge, lateFeeAsk, wonShortText } from './feeAsk'
import { startBody, startParts } from './startNotice'
import { waitingUploads } from './uploadWaiting'
import { FUND_ORG, fundDayWindow, fundSayName } from './fundDay'
import { afterDates, type AfterKey } from './grants/afterShape'
import { rateCut } from './grants/rateCut'
import { planLetter } from './hirePlan'
import { officerLetter } from './officerLetter'
import { keepLetter } from './keepRights'
import { staffLetter, staffWaited } from './staffSteps'
import { lateLetter } from './workPromise'
import { docSay, lastMet, metLetter, metToTell, promisedAt } from './metLetter'
import { paidKey, paidLetter, type PaidLetter } from './paidLetter'
import { josa } from '../lib/josa'
import { MEET_NOTICE_SKIP, MEET_NOTICE_WORDS } from './noticeShape'

export type NoticeKind = 'hello' | 'meet' | 'docs' | 'got' | 'fee' | 'done' | 'reply' | 'news' | 'refer' | 'thanks' | 'again' | 'start' | 'greet' | 'review' | 'apply' | 'fin' | 'renew' | 'hire' | 'staff' | 'officer' | 'keep' | 'facts' | 'late' | 'met' | 'slots' | 'paid'

/** 종류를 사람 말로 — 보낼 안내 판의 작은 머리 글 · 오늘 대화창 답의 꼬리표(D-670) */
export const NOTICE_KIND_WORD: Record<NoticeKind, string> = {
  hello: '첫 인사',
  meet: '약속 안내',
  docs: '서류 다시 부탁',
  got: '받았다고 알리기',
  fee: '입금 안내',
  start: '계약 첫 안내',
  done: '완료 안내',
  apply: '신청하는 날 안내',
  reply: '회신 부탁',
  news: '한 일 알리기',
  greet: '인사',
  refer: '소개 부탁',
  review: '후기 부탁',
  thanks: '감사 인사',
  again: '다시 연락',
  fin: '결산 이야기',
  renew: '재계약 제안서',
  hire: '뽑기 전에 챙기실 것',
  staff: '직원 수가 늘면 챙기실 것',
  officer: '임원 임기',
  keep: '인증 · 특허 이어 가기',
  facts: '회사 정보 여쭙기',
  slots: '만날 날 여쭙기',
  late: '일정이 늦어질 때',
  met: '만난 뒤 인사',
  paid: '입금 확인',
}

export interface OutboundNotice {
  /** 목록 안에서 하나뿐인 열쇠 */
  key: string
  kind: NoticeKind
  clientId: string
  companyName: string
  /** 한 줄 — '내일 2차 미팅 · 오후 2시' · '서류 3가지 · 5일째' · '착수금 330만원 · 예정일 3일 지남' */
  title: string
  /** 붙여 보낼 글 */
  text: string
  phone: string
  /**
   * 보냈다는 기록을 어디에 — notices 열쇠 또는 서류 요청 id.
   * '받았어요' 는 같이: 남은 서류를 같은 글로 부탁했으면 그 요청의 '다시 부탁한 날' 도(resendReqId) · 다 받았으면 그 요청을 끝낸다(closeReqId · D-668).
   */
  mark:
    | { type: 'notice'; id: string; resendReqId?: string; closeReqId?: string; /** D-1026 '다시 연락' 으로 잡아 둔 다음 약속 — 보냈으면 그 약속은 끝난 것 */ closeNext?: { text: string; date: string }; /** D-1016 한 글로 같이 말한 다른 요청들 */ more?: { ids: string[]; resend: string[]; close: string[] }; /** D-1134 '받았어요' 를 같이 담은 글 — 답을 주신 분이라 다시 부탁한 횟수를 처음부터 */ answered?: true }
    | { type: 'resend'; reqId: string; /** D-1103 같은 통에 모은 다른 요청 */ more?: string[] }
  /** D-668 그 요청으로 만든 '받았는지 확인' 할 일 — 다 받았다고 알리면 화면이 같이 끝낸다(이 파일은 업무 일기를 건드리지 않는다) */
  todoId?: string
  /** 같은 글로 끝난 다른 요청의 확인 할 일 */
  moreTodoIds?: string[]
  /** 작을수록 위 */
  rank: number
  /** D-1063 같은 차례 안에서 그날 몇 시(분) — 이른 약속부터 */
  at?: number
  /** D-1014 신청하며 남긴 말 — 화면에만(문구에는 넣지 않는다) */
  said?: LeftWords | null
  /** D-1014 · D-1018 같은 분의 다른 기록(이미 있는 고객이 또 신청했을 수 있다) — 화면에만 */
  same?: { id: string; name: string } | null
  /** D-1023 소개해 주신 분('정가람 대표님 (가람정밀)') — 화면에만 */
  from?: string
  /** D-1047 어느 글을 보고 온 신청인지 7자리(lib/postTag) — 화면에만 */
  postCode?: string
  /** D-1023 보내기 전에 사람이 볼 것(이름만 같은 소개한 분) — 화면에만 */
  doubt?: string
  /** D-1131 귀띔한 것을 바로잡는 곳(요청한 서류) — 화면에만 */
  fix?: string
  /** D-1070 한 통으로 묶을 때 쓰는 이 안내의 조각(머리말 · 인사와 끝인사를 뺀 줄) — 있는 안내만 묶을 수 있다 */
  piece?: NoticePiece
  /** D-1107 이 안내의 까닭이 된 말('1/13에 들은 말 — “…”') — 보내기 전에 사람이 견줘 보게 화면에만 */
  heard?: string
  /** D-1107 이 안내의 까닭을 마지막으로 확인한 때 — 업무 일기를 읽었으면 그 뒤에 나눈 이야기를 같이 보여 준다 */
  since?: string
  /** D-986 종류 이름을 따로 — 청구 안내('입금 안내' 종류 안의 한 갈래 · 고르는 말 · 표는 kind 그대로) */
  kindWord?: string
}


/** 약속 안내를 가르는 낱말 · 저장할 때 다듬는 함수는 가벼운 파일에(noticeShape — 업체 기록을 읽는 곳마다 이 파일 전체를 끌어오지 않게) */
export { MEET_NOTICE_SKIP, MEET_NOTICE_WORDS, normalizeNotices, normalizeSentTrace } from './noticeShape'

/** 상담 신청 링크로 들어온 잠재고객의 첫 할 일 — 글은 leftWords 한 곳(D-658 · D-1014) */
export { HELLO_NEXT_ACTION }
/** 신청한 지 이만큼 지나도록 연락 전이면 '첫 인사' 는 더 띄우지 않는다(할 일 목록에는 그대로 남는다) */
export const HELLO_KEEP_DAYS = 14
/** 서류 요청을 보낸(다시 보낸) 뒤 며칠이 지나면 다시 부탁할까 */
export const DOCS_NUDGE_DAYS = 3
/** D-666 서류를 받은 지 이만큼 지나면 '받았어요' 안내는 더 띄우지 않는다(늦은 인사는 어색하다) */
export const GOT_KEEP_DAYS = 2
/** 받을 돈 — 예정일 며칠 전부터 미리 안내할까 */
export const FEE_AHEAD_DAYS = 2
/** 받을 돈 — 안내를 보낸 뒤 며칠 동안은 다시 띄우지 않나 */
export const FEE_QUIET_DAYS = 7
/** D-1103 받을 돈 — 몇 번 말씀드린 뒤에는 이만큼까지 쉬었다가(돈은 너무 오래 놓아 두지 않는다) */
export const FEE_REST_MAX = 14
/** D-1103 서류 — 몇 번 부탁드린 뒤에도 이만큼까지만 쉰다. 오래된 요청을 사람이 오늘 다시 부탁한 것인데 '기다린 만큼' 쉬면 석 달 동안 조용했다 */
export const DOCS_REST_MAX = 14
/** D-1103 다른 돈을 안내하는 날 같은 통에 넣으려면 이만큼은 지났어야(어제 말씀드린 돈을 또 적지 않는다) */
const FEE_JOIN_DAYS = 3
/** 받을 돈 — 이보다 오래 지난 미수금은 여기 말고 수금 탭에서(오래된 기록이 매일 쌓이지 않게) */
export const FEE_STALE_DAYS = 90
/** 보낸 기록을 얼마나 남기나(지난 약속 · 받은 돈 기록이 끝없이 늘지 않게) */
export const NOTICE_KEEP_DAYS = 120

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** from → to 날 수(to 가 뒤면 +) */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`)
  const b = Date.parse(`${to}T00:00:00Z`)
  return Number.isFinite(a) && Number.isFinite(b) ? Math.round((b - a) / 86_400_000) : 0
}

/** 한 통으로 묶은 글의 한 칸 — [일정] · [서류] · [입금] … */
export interface NoticePiece {
  head: string
  lines: string[]
}

/** 다 쓴 글에서 인사와 끝인사만 뗀 줄 — 서류 목록처럼 긴 글은 따로 짓지 않고 그대로 쓴다 */
function bodyOf(lines: readonly string[]): string[] {
  const body = lines.slice(1).join('\n').replace(/\s*감사합니다\.\s*$/, '')
  return body.replace(/^\n+|\n+$/g, '').split('\n')
}

/** '홍길동 대표님' · '이과장님' · '대표님' — 부르는 말은 customerWho 한 곳(D-1014) */
export const noticeWho = customerWho

export { wonShortText }

/**
 * D-1028 입금 계좌 한 줄 — 컨설턴트가 '내 정보' 에 적어 둔 것 그대로. 번호가 안 보이면(은행 이름만 적은 것) 넣지 않는다.
 * 계좌는 늘 부르는 쪽이 넘긴다 — 지금 작업공간의 내 정보에서만(다른 사람 계좌가 섞이지 않게).
 */
export const accountText = (bank: string): string => (bank.replace(/\D/g, '').length >= 6 ? bank.replace(/\s+/g, ' ').trim() : '')
const accountLine = (bank: string): string[] => (accountText(bank) ? [`입금 계좌: ${accountText(bank)}`] : [])

function greet(record: ClientOpsRecord, sender: string): string {
  const me = sender.trim()
  return `안녕하세요, ${noticeWho(record)}.${me ? ` ${me}입니다.` : ''}`
}

/* ------------------------------------------------------------------ */
/* 하나씩                                                               */
/* ------------------------------------------------------------------ */

/**
 * D-658 새 상담 신청 → 첫 인사. 신청이 들어오면 서버가 '상담 신청 — 연락드리기' 를 그날 할 일로 적는다.
 * 그 할 일이 그대로 남아 있고(아직 연락 전) 14일이 안 지났으면 한 번만 — [보냈어요] 뒤에는 다시 안 뜬다(할 일은 사람이 끝낸다).
 */
/** D-1116 신청할 때 눌러 준 것 → 첫 인사 두 줄. 그분이 고른 것만 말한다(되는지 · 금액은 말하지 않는다) */
function helloLines(asked: AskPicks | undefined, phone: string): string[] {
  // 세금은 남이 볼 수 있는 글에 꺼내지 않는다(다시 연락하는 글과 같게) — 나머지만, 셋이 넘으면 두 가지만 적는다
  const picked = (asked?.topics ?? []).filter((t) => t !== ASK_UNSURE)
  const topics = pickedSay(asked)
  // 번호를 안 남긴 분께 '전화드리겠습니다' 라고 하지 않는다
  const call = phone ? (asked?.call ?? '') : ''
  return [
    topics.length ? `고르신 ${topics.slice(0, 2).map((t) => `'${t}'`).join(', ')}${topics.length > 2 ? ' 등의' : ''} 이야기를 준비해서 연락드리겠습니다.` : picked.length ? '고르신 내용을 미리 살펴보고 연락드리겠습니다.' : asked?.topics.length ? '무엇이 맞는지부터 함께 살펴보겠습니다.' : '',
    byText(call)
      ? '문자가 편하다고 하셔서 이렇게 먼저 인사드립니다. 궁금하신 점은 편하게 답장 주세요. 감사합니다.'
      : call
        ? `전화는 ${josa(call, '이/가')} 편하다고 하셔서 그때 드리겠습니다. 다른 때가 좋으시면 편하게 알려 주세요. 감사합니다.`
        : phone
          ? '통화 편하신 시간을 알려 주시면 그때 연락드리겠습니다. 감사합니다.'
          : '궁금하신 점은 편하게 답장 주세요. 감사합니다.',
  ].filter(Boolean)
}

function helloNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  if ((record.nextAction ?? '').trim() !== HELLO_NEXT_ACTION) return null
  const date = record.nextActionDueDate
  if (!date || !DAY.test(date)) return null
  const waited = daysBetween(date, today)
  if (waited < 0 || waited > HELLO_KEEP_DAYS) return null
  const id = `hello:${date}`
  if (record.notices?.[id]) return null
  return {
    key: `${record.id}|${id}`,
    kind: 'hello',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: `새 상담 신청 · ${waited === 0 ? '오늘 들어옴' : `${waited}일째 연락 전`}${record.sales?.asked?.call && record.contactPhone ? ` · ${callWord(record.sales.asked.call)}` : ''}`,
    text: [
      greet(record, sender),
      record.sales?.concern?.trim() || record.sales?.asked ? '상담 신청해 주셔서 감사합니다. 남겨 주신 내용 잘 확인했습니다.' : '상담 신청해 주셔서 감사합니다.',
      ...helloLines(record.sales?.asked, (record.contactPhone ?? '').trim()),
    ].join('\n'),
    said: leftWords(record),
    ...(record.sales?.postCode ? { postCode: record.sales.postCode } : {}),
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    // 새 문의는 맨 위 — 오래 기다린 곳이 먼저
    rank: -1 - Math.min(waited, 99) / 100,
  }
}

/** D-1037 명함을 받은 분께 첫 인사 — 만난 날 · 곳은 내가 적은 그대로. 보내면 '명함 인사 드리기' 는 끝난 일이다 */
function cardNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  const text = (record.nextAction ?? '').trim()
  const met = readCardTodo(text)
  const date = record.nextActionDueDate
  if (!met || !date || !DAY.test(date)) return null
  const waited = daysBetween(date, today)
  if (waited < 0 || waited > HELLO_KEEP_DAYS) return null
  const id = `hello:${date}`
  if (record.notices?.[id]) return null
  return {
    key: `${record.id}|${id}`,
    kind: 'hello',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: `명함 받은 분 · ${waited === 0 ? '오늘 등록' : `${waited}일째 인사 전`}`,
    text: [greet(record, sender), ...metLines(met, today)].join('\n'),
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id, closeNext: { text: record.nextAction, date } },
    rank: -0.8 - Math.min(waited, 99) / 1000,
  }
}

function meetNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  const date = record.nextActionDueDate
  if (!date || !DAY.test(date)) return null
  const tomorrow = addDaysLocal(today, 1)
  if (date !== today && date !== tomorrow) return null
  const text = (record.nextAction ?? '').trim()
  if (!text || !MEET_NOTICE_WORDS.test(text) || MEET_NOTICE_SKIP.test(text)) return null
  // D-1059 고객 없이 하는 만남('세무사 미팅 · 팀 회의')과, 보류 · 이탈로 옮긴 곳에 남아 있는 예전 약속은 안내하지 않는다
  if (isOthersMeet(splitNextTime(text).base || text) || (contractStageOf(record.status) === 'pre' && (record.sales?.stage === 'hold' || record.sales?.stage === 'lost'))) return null
  const id = `meet:${date}`
  if (record.notices?.[id]) return null
  // D-1063 이미 만났을 시각이면 '일정 확인차 연락드립니다' 를 권하지 않는다 — 다녀온 고객에게 엉뚱한 문자가 가고 '안 보낸 안내' 수도 부풀었다
  const clock = meetClock(text)?.clock
  if (clock !== undefined && date === today && today === todayLocalDate() && minutesNow(nowDate()) >= clock) return null
  const { base, time } = splitNextTime(text)
  const what = (base || text).slice(0, 40)
  const when = date === today ? '오늘' : '내일'
  // D-1043 회사가 아닌 다른 곳에서 만나기로 적어 두었으면 그 곳도 같이 확인한다(회사 주소는 고객이 아는 곳이라 적지 않는다)
  const place = typedPlaceOf(record)
  const at = `${when} ${friendlyDate(date)}${time ? ` ${time}` : ''}`
  return {
    key: `${record.id}|${id}`,
    kind: 'meet',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: `${when} ${what}${time ? ` · ${time}` : ''}`,
    text: [
      greet(record, sender),
      `${at} ${apptSayName(what)} 일정 확인차 연락드립니다.`,
      ...(place ? [`장소: ${place}`] : []),
      '혹시 시간이 바뀌셨으면 편하게 말씀해 주세요. 감사합니다.',
    ].join('\n'),
    piece: { head: '일정', lines: [`${at} ${apptSayName(what)} 일정을 확인드립니다.`, ...(place ? [`장소: ${place}`] : []), '혹시 시간이 바뀌셨으면 편하게 말씀해 주세요.'] },
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    rank: date === today ? 0 : 1,
    // 같은 날이면 이른 약속부터(예전에는 업체 이름순)
    at: clock ?? 1440,
  }
}

/**
 * D-666 부탁한 서류가 들어왔다 → '잘 받았습니다' 안내. 고객이 올리기 링크 · 카톡으로 보낸 뒤 받았는지 몰라 다시 묻지 않게.
 * 받은 날이 확실한 줄(파일이 올라온 날 · 사람이 [받았어요] 한 날)이 이틀 안에 있을 때만 — 열쇠는 '요청 · 받은 수' 라서
 * 하나 더 들어오면 한 번 더 뜨고, 같은 수에서는 한 번만. 남은 서류가 있으면 같은 글에 다시 부탁(+ 열린 올리기 주소)이 들어 있다.
 * D-1016 한 업체에 한 통 — 요청이 여럿이면(날을 달리 말씀해 줄이 나뉜 것 포함) 받은 것 · 아직 기다리는 것을 한 글에.
 *  다른 요청의 서류를 아직 기다리는데 '모두 잘 받았습니다' 가 나가지 않게 · 주시기로 한 날이 있는 것은 그 날과 함께(독촉하지 않는다).
 */
function gotNotices(record: ClientOpsRecord, today: string, sender: string): OutboundNotice[] {
  const all = (record.docRequests ?? []).map((req) => ({ req, p: requestProgress(record, req, today) }))
  const hits = all.flatMap(({ req, p }) => {
    // 다 받고 [요청 끝내기] 를 먼저 눌렀어도 이틀은 본다
    if (req.closedAt && (!DAY.test(req.closedAt) || daysBetween(req.closedAt, today) > GOT_KEEP_DAYS)) return []
    // 받은 날은 올린 시각의 날짜(세계시)라 한국 아침에 올린 것은 하루 앞 날짜로 적힌다 — 부탁한 날과 견주지 않고 '며칠 전' 으로만 본다
    // (부탁하기 전에 이미 있던 칸은 itemView 가 부탁한 시각 뒤에 올라온 파일만 받음으로 센다)
    const fresh = p.items.some((x) => {
      if (!x.got || !x.sure || !DAY.test(x.gotAt)) return false
      const ago = daysBetween(x.gotAt, today)
      return ago >= -1 && ago <= GOT_KEEP_DAYS
    })
    const id = `got:${req.id}:${p.got}`
    return fresh && !record.notices?.[id] ? [{ req, p, id }] : []
  })
  if (!hits.length) return []
  const hitIds = new Set(hits.map((h) => h.req.id))
  // 이 글이 말하지 않으면 '모두 받았다' 가 거짓이 되는 요청 — 아직 기다리는 것이 있는 다른 열린 요청
  const others = all.filter(({ req, p }) => !req.closedAt && !hitIds.has(req.id) && p.pending.length > 0)
  const once = new Set<string>()
  const fresh = (label: string) => !once.has(label) && !!once.add(label)
  const gotItems = hits.flatMap((h) => h.p.items.filter((x) => x.got)).filter((x) => fresh(x.item.label))
  const waiting = [...hits, ...others].flatMap(({ p }) => p.pending.filter((v) => fresh(v.item.label)).map((v) => ({ v, due: p.due })))
  const left = waiting.filter((w) => !w.due)
  const promised = waiting.filter((w) => w.due)
  const rows = (list: typeof waiting) =>
    list.map(({ v, due }, i) => [`${i + 1}. ${v.item.label}${due ? ` (${Number(due.slice(5, 7))}월 ${Number(due.slice(8, 10))}일까지 주시기로 하신 것)` : ''}`, v.item.where && !due ? `   - ${v.item.where}` : ''].filter(Boolean).join('\n'))
  const gotLines = gotItems.map((x, i) => `${i + 1}. ${x.item.label}`)
  const text = waiting.length
    ? [
        greet(record, sender),
        '보내 주신 서류 잘 받았습니다.',
        '',
        '받은 서류',
        ...gotLines,
        '',
        ...(left.length ? ['아직 남은 서류', ...rows(left)] : []),
        ...(promised.length ? [...(left.length ? [''] : []), left.length ? '말씀하신 날에 주실 서류' : '아직 남은 서류', ...rows(promised)] : []),
        ...uploadHintLines(record, today),
        '',
        left.length ? '편하실 때 보내 주세요. 감사합니다.' : '말씀하신 날에 맞춰 보내 주시면 됩니다. 감사합니다.',
      ]
    : [greet(record, sender), '부탁드린 서류를 모두 잘 받았습니다.', '', '받은 서류', ...gotLines, '', '검토한 뒤 다시 연락드리겠습니다. 감사합니다.']
  // 남은 것을 같은 글로 다시 부탁했으니 기다린 날도 오늘부터 다시 센다(사흘 뒤 독촉과 겹치지 않게 · 주시기로 한 날은 그대로 둔다) · 다 받은 요청은 여기서 끝(D-668)
  const resend = [...hits, ...others].filter(({ req, p }) => !req.closedAt && p.pending.length > 0 && !p.due && (hitIds.has(req.id) || req.sentAt !== today)).map((h) => h.req.id)
  const close = hits.filter(({ req, p }) => !req.closedAt && !p.pending.length).map((h) => h.req)
  const todos = [...new Set(close.map((r) => (r.todoId && todoStillWaiting(record, r, today) ? '' : (r.todoId ?? ''))).filter(Boolean))]
  const [first] = hits
  const more = { ids: hits.slice(1).map((h) => h.id), resend: resend.filter((x) => x !== first.req.id), close: close.map((r) => r.id).filter((x) => x !== first.req.id) }
  return [
    {
      key: `${record.id}|${first.id}`,
      kind: 'got',
      clientId: record.id,
      companyName: record.companyName || '(이름 없음)',
      title: waiting.length ? `서류 ${gotItems.length}가지 받음 · 남은 ${waiting.length}가지` : `부탁한 서류 ${gotItems.length}가지 다 받음`,
      text: text.join('\n'),
      piece: { head: '서류', lines: bodyOf(text) },
      phone: record.contactPhone ?? '',
      mark: {
        type: 'notice',
        id: first.id,
        ...(resend.includes(first.req.id) ? { resendReqId: first.req.id } : close.some((r) => r.id === first.req.id) ? { closeReqId: first.req.id } : {}),
        ...(more.ids.length || more.resend.length || more.close.length ? { more } : {}),
      },
      ...(todos[0] ? { todoId: todos[0] } : {}),
      ...(todos.length > 1 ? { moreTodoIds: todos.slice(1) } : {}),
      // 서류 독촉(3) 다음 · 오늘 받을 돈(4) 앞
      rank: 3.5,
    },
  ]
}

/** 이 부탁을 언제부터 드리고 있나 — 주시기로 한 날이 있으면 그날부터 · 일부를 보내 주셔서 '받았어요' 를 드렸으면 그때부터(답을 주신 분이다) */
function askedFrom(record: ClientOpsRecord, req: NonNullable<ClientOpsRecord['docRequests']>[number]): string {
  const first = req.dueOn && (!req.resentAt || req.dueOn < req.resentAt) ? req.dueOn : req.sentAt
  const got = Object.entries(record.notices ?? {}).filter(([k, v]) => k.startsWith(`got:${req.id}:`) && DAY.test(v)).map(([, v]) => v).sort().at(-1) ?? ''
  return got > first ? got : first
}

function docsNotices(record: ClientOpsRecord, today: string, sender: string, skip: ReadonlySet<string>): OutboundNotice[] {
  // D-1073 이미 올리셨는데 우리가 아직 칸에 안 넣었다 — '도착하지 않아 다시 부탁' 이라고 보내지 않는다(오늘 '받은 서류' 줄이 먼저)
  if (waitingUploads(record.id) > 0) return []
  // D-1134 만난 뒤 인사를 드린 지 사흘 안이면 재촉하지 않는다(그 글에서 서류를 말씀드렸다)
  if (metSentWithin(record, today, DOCS_NUDGE_DAYS)) return []
  // D-666 '받았어요' 안내가 남은 서류를 같이 부탁한다 — 같은 요청을 두 줄로 띄우지 않는다
  const open = openRequests(record)
    .filter((req) => !skip.has(req.id))
    .map((req) => ({ req, p: requestProgress(record, req, today), first: askedFrom(record, req) }))
    .filter((x) => x.p.pending.length > 0)
  // D-1103 다른 요청을 다시 부탁드린 지 사흘 안이거나 오늘 새로 부탁드렸으면 또 재촉하지 않는다 — 며칠 뒤 한 통으로
  if (open.some((x) => (x.req.resentAt ? daysBetween(x.req.resentAt, today) < DOCS_NUDGE_DAYS : x.req.sentAt === today))) return []
  // D-1133 네 번 부탁해도 안 온 것은 확인할 것에서 어떻게 할지 정한 뒤에(쉬는 날은 위에서 같이 셌다)
  const waiting = open.filter((x) => !isStuck(record, x.req))
  const restOf = (x: (typeof waiting)[number]) => (x.req.resentAt ? nudgeRest(DOCS_NUDGE_DAYS, x.first, x.req.resentAt, DOCS_REST_MAX) : DOCS_NUDGE_DAYS)
  const ripe = waiting.filter((x) => x.p.waitingDays >= restOf(x))
  if (!ripe.length) return []
  // 한 요청을 다시 부탁할 때면 곧 때가 되는 다른 요청도 같은 통에(사흘 뒤 또 한 통 나가지 않게)
  const list = waiting.filter((x) => x.p.waitingDays >= DOCS_NUDGE_DAYS && x.p.waitingDays >= restOf(x) - DOCS_NUDGE_DAYS)
  const asked = list.length === 1 ? list[0].req : list.map((x) => x.req)
  const body = resendText(record, asked, today)
  if (!body) return []
  // 다시 요청 글의 첫 줄(인사)만 이 목록의 인사로 — 본문 · 서류 목록 · 끝인사는 서류함 [다시 요청] 과 글자까지 같다
  const lines = body.split('\n')
  lines[0] = greet(record, sender)
  // 처음 부탁한 날부터 — 다시 부탁할 때마다 '14일째' 로 돌아가면 석 달째 안 온 것을 모른다(D-1130)
  const waited = Math.max(...list.map((x) => daysBetween(x.first, today)))
  const count = new Set(list.flatMap((x) => x.p.pending.map((v) => v.item.label))).size
  // D-1131 여러 안내를 한 통으로 묶을 때는 사무소에 보낼 글을 빼고(편지 속의 편지가 되지 않게)
  const plain = resendText(record, asked, today, undefined, false).split('\n')
  const mine = [...new Set(list.flatMap((x) => x.p.pending.map((v) => v.item.label)))].filter((l) => selfDocAt(l))
  const long = list.some((x) => !!x.req.resentAt && longAsked(DOCS_NUDGE_DAYS, x.first, x.req.resentAt, today))
  return [
    {
      key: `${record.id}|docs:${list[0].req.id}`,
      kind: 'docs',
      clientId: record.id,
      companyName: record.companyName || '(이름 없음)',
      title: `서류 ${count}가지 · ${waited}일째 안 옴`,
      text: lines.join('\n'),
      piece: { head: '서류', lines: bodyOf(plain) },
      phone: record.contactPhone ?? '',
      mark: { type: 'resend', reqId: list[0].req.id, ...(list.length > 1 ? { more: list.slice(1).map((x) => x.req.id) } : {}) },
      ...(long || mine.length ? { doubt: [long ? CALL_HINT : '', mine.length ? `${josa(mine[0], '은/는')} 대표님께 부탁하지 않아도 돼요 — ${selfDocAt(mine[0])}에서 누구나 뗄 수 있어요` : ''].filter(Boolean).join(' · '), fix: `/ops/clients/${encodeURIComponent(record.id)}?tab=docs` } : {}),
      // 오래 기다린 것이 위 — rank 3 안에서 기다린 날로 한 번 더 줄 세운다
      rank: 3 - Math.min(waited, 99) / 100,
    },
  ]
}

/**
 * D-986 청구 안내 — 조건을 채웠다고 사람이 적은 돈(확인함 [네, 받을 때예요] · 수금 탭 [조건 충족됨])인데 받을 날이 없으면,
 * 날짜가 없다는 까닭으로 보낼 안내 판에 안 떴다(입금 안내는 받기로 한 날이 있는 돈만). 그 돈을 '청구할 때' 로 띄운다.
 *  - 처음: '맡겨 주신 일을 마무리해 잔금 1,000만원 청구드립니다' · [보냈어요] 뒤 7일 동안은 다시 안 띄움 · 그 뒤 아직이면 '청구드린 … 건이 아직 확인되지 않아'
 *  - 조건을 채운 지 90일이 넘으면 여기 말고 수금 탭에서(오래된 기록이 매일 쌓이지 않게 — 입금 안내와 같은 날 수)
 *  - 저절로 채워지는 정책자금 조건(실제 입금 · 사람이 적은 날 없음)은 아직 띄우지 않는다
 */
function claimNotice(record: ClientOpsRecord, fee: ClientOpsRecord['fees'][number], today: string, sender: string, bank = ''): FeeNotice | null {
  // D-991 사람이 채운 날이 없으면 정책자금 실제 입금으로 채워진 날(입금일 — 모르면 '' 라 안 띄움)
  const metAt = fee.conditionMetAt || autoMetOn(fee.conditionKind, record.fundingApplications, fee.conditionFrom)
  if (fee.receivedAt || DAY.test(fee.dueDate ?? '') || !isConditional(fee) || !DAY.test(metAt)) return null
  if (daysBetween(metAt, today) > FEE_STALE_DAYS || metAt > today) return null
  const id = `fee:${fee.id}`
  // D-1039 일부만 받아 나눈 나머지 — 나누기 전에 청구한 날이 곧 이 돈을 청구한 날이다 · 일부가 들어온 지 이레 안에는 또 재촉하지 않는다
  const sentAt = feeToldOn(record, fee)
  if (sentAt && daysBetween(sentAt, today) < FEE_JOIN_DAYS) return null
  const ready = !sentAt || daysBetween(sentAt, today) >= nudgeRest(FEE_QUIET_DAYS, metAt, sentAt, FEE_REST_MAX)
  // 조건이 되기 전에 먼저 일부를 보내셨으면(착수 때 선입금) 나머지는 이제 처음 청구하는 것 — 이레를 기다리지 않는다
  const got = lastPartPaid(record, fee)
  if (got && (sentAt || got.on >= metAt) && daysBetween(got.on, today) < FEE_QUIET_DAYS) return null
  const label = feeSayName(fee.label ?? '') || '대금'
  const amount = typeof fee.amount === 'number' && Number.isFinite(fee.amount) && fee.amount > 0 ? fee.amount : null
  const money = amount ? ` ${wonShortText(amount)}` : ''
  const why =
    fee.conditionKind === 'project_done'
      ? '맡겨 주신 일을 마무리해'
      : fee.conditionKind === 'funding_executed' || fee.conditionKind === 'funding_50m' || fee.conditionKind === 'funding_100m'
        ? '정책자금이 입금되어 말씀드린'
      : fee.conditionKind === 'custom' && sayTerms(fee.conditionText)
        ? `말씀드린 조건(${sayTerms(fee.conditionText)})이 되어`
        : '말씀드린 조건이 되어'
  const again = !!sentAt
  const times = feeTimes(record, id, again)
  const title = again ? `${label}${money} · 청구한 지 ${daysBetween(sentAt as string, today)}일 · 입금 전` : `${label}${money} · 청구할 때`
  const thanks = got ? `${friendlyDate(got.on)} 보내 주신 ${wonShortText(got.amount)}은 잘 확인했습니다. ` : ''
  const ask = got && again
    ? `${thanks}${label}${money} 건이 아직 확인되지 않아 연락드립니다. 혹시 이미 보내셨다면 알려 주세요. 바로 확인해 보겠습니다.`
    : times >= 2
    ? `말씀드린 ${label}${money} 건으로 연락드립니다. ${feeNudge(times)}`
    : again
    ? `${friendlyDate(sentAt as string)} 청구드린 ${label}${money} 건이 아직 확인되지 않아 연락드립니다. 혹시 이미 보내셨다면 알려 주세요. 바로 확인해 보겠습니다.`
    : `${thanks}${why} ${label}${money} 청구드립니다. 편하실 때 입금 부탁드립니다. 이미 보내셨다면 이 메시지는 넘기셔도 됩니다.`
  return {
    key: `${record.id}|${id}`,
    kind: 'fee',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title,
    text: [greet(record, sender), ask, ...accountLine(bank), '감사합니다.'].join('\n'),
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    // 지난 돈(2) 다음 · 오늘 돈(4)과 같은 자리 — 받을 때가 된 돈
    rank: 4,
    kindWord: '청구 안내',
    part: {
      name: `${label}${money}`,
      amount,
      say: again ? `${friendlyDate(sentAt as string)} 청구드렸으나 아직 확인되지 않았습니다` : `${partWhy(fee, label, why)} 청구드립니다`,
      when: again ? `청구한 지 ${daysBetween(sentAt as string, today)}일` : '청구할 때',
      ready,
      again,
      long: again && longAsked(FEE_QUIET_DAYS, metAt, sentAt, today),
      times,
    },
  }
}

/** D-1133 이 돈을 몇 번 안내했나 — 활동 기록의 [보냈어요] 로 센다(되돌린 것은 없다). 기록이 밀려 나갔어도 보낸 날이 있으면 한 번 */
const feeTimes = (record: ClientOpsRecord, id: string, told: boolean, after = ''): number => (told ? Math.max(1, record.activity.filter((a) => a.sent && a.sent.on > after && a.sent.notices?.some(([k]) => k === id)).length) : 0)

/** D-1033 받을 돈 안내 하나 — 같은 업체에 둘이 넘으면 한 통으로 묶을 때 쓸 조각을 같이 들고 다닌다(화면 · 저장에는 안 나간다) */
type FeeNotice = OutboundNotice & { part: { /** '잔금 200만원' */ name: string; amount: number | null; /** 고객 글의 한 줄 */ say: string; /** 우리 화면의 때 — '예정일 3일 지남' */ when: string; /** D-1103 이 돈만으로도 오늘 보낼 때인가(아니면 다른 돈이 나갈 때 같이) */ ready: boolean; /** 이미 한 번 말씀드린 돈 */ again: boolean; /** 여러 번 말씀드렸다 — 전화를 권한다 */ long: boolean; /** D-1133 몇 번 말씀드렸나 */ times: number } }

/** 묶은 글에서는 어느 일의 돈인지도 — '맡겨 주신 일' 이 두 줄이면 고객이 가르지 못한다(이름에 이미 있으면 그대로) */
function partWhy(fee: ClientOpsRecord['fees'][number], label: string, why: string): string {
  const work = fee.conditionKind === 'project_done' && fee.serviceKey ? serviceCallName(fee.serviceKey) : ''
  return work && !label.includes(work) ? `맡겨 주신 ${work} 일을 마무리해` : why.replace(/\s*말씀드린$/, '')
}

/**
 * D-1033 같은 업체에 받을 돈 안내가 둘 넘으면 한 통으로 — 계약금은 지났고 잔금은 오늘이면 카톡이 두 통 나갔다.
 * 돈마다 한 줄 · 금액을 다 알면 합계 · [보냈어요] 는 그 돈 모두에(되돌리기도 한 번에). 하나뿐이면 예전 글 그대로.
 */
function oneFeeLetter(record: ClientOpsRecord, list: readonly FeeNotice[], sender: string, bank: string): OutboundNotice[] {
  /** D-1070 다른 안내와 한 통으로 묶을 때 — 돈마다 한 줄 · 계좌 */
  const piece = (of: readonly FeeNotice[], total = 0): NoticePiece => ({
    head: '입금',
    lines: [
      ...of.map((n) => `${of.length > 1 ? '- ' : ''}${n.part.name}: ${n.part.say}.`),
      ...(total ? [`모두 ${wonShortText(total)}입니다.`] : []),
      ...accountLine(bank),
      of.some((n) => /확인되지/.test(n.part.say)) ? '혹시 이미 보내셨다면 알려 주세요.' : '이미 보내셨다면 넘기셔도 됩니다.',
    ],
  })
  const plain = (n: FeeNotice): OutboundNotice => {
    const { part: _part, ...rest } = n
    void _part
    return { ...rest, piece: piece([n]), ...(list.some((x) => x.part.long) ? { doubt: CALL_HINT } : {}) }
  }
  if (list.length < 2) return list.map(plain)
  const sorted = [...list].sort((a, b) => a.rank - b.rank)
  const first = sorted[0]
  const ids = sorted.flatMap((n) => (n.mark.type === 'notice' ? [n.mark.id] : []))
  const total = sorted.every((n) => n.part.amount !== null) ? sorted.reduce((sum, n) => sum + (n.part.amount ?? 0), 0) : null
  const claims = sorted.every((n) => n.kindWord)
  // D-1133 모두 이미 말씀드린 돈이면 처음 글을 되풀이하지 않는다 · 새로 부탁드릴 돈이 섞이면 처음 글에 한마디만
  const least = Math.min(...sorted.map((n) => n.part.times))
  const most = Math.max(...sorted.map((n) => n.part.times))
  const open =
    least >= 1
      ? `${['지난번에 안내드린 입금 건으로 다시 연락드립니다.', '말씀드린 입금 건으로 다시 여쭙니다.', '전에 안내드린 입금 건으로 연락드립니다.'][(least - 1) % 3]} 모두 ${sorted.length}건입니다.`
      : most >= 1
        ? `지난번에 안내드린 것과 이번에 부탁드릴 것을 함께 안내드립니다. 모두 ${sorted.length}건입니다.`
        : `입금 부탁드릴 것이 ${sorted.length}건 있어 한 번에 안내드립니다.`
  const close = least >= 2 ? feeNudge(least) : least === 1 ? '사정이 있으시면 언제쯤 가능하실지만 알려 주셔도 괜찮습니다. 이미 보내셨다면 바로 확인하겠습니다.' : '혹시 이미 보내셨다면 알려 주세요. 바로 확인해 보겠습니다.'
  return [
    {
      ...plain(first),
      title: `받을 돈 ${sorted.length}건${total ? ` ${wonShortText(total)}` : ''} · ${first.part.when}`,
      text: [
        greet(record, sender),
        open,
        ...sorted.map((n) => `- ${n.part.name}: ${n.part.say}`),
        ...(total ? [`모두 ${wonShortText(total)}입니다.`] : []),
        ...accountLine(bank),
        close,
        '감사합니다.',
      ].join('\n'),
      piece: piece(sorted, total ?? 0),
      mark: { type: 'notice', id: ids[0], more: { ids: ids.slice(1), resend: [], close: [] } },
      kindWord: claims ? '청구 안내' : undefined,
    },
  ]
}

/** D-994 업무를 끝낸 지 며칠 안에 완료 안내를 띄울까 */
export const DONE_NOTICE_DAYS = 14

/**
 * D-994 맡은 업무를 끝냈다고 알리기 — 업무 탭에서 '완료' 로 바꾼(이 기기 날짜) 업무가 14일 안에 있고 아직 안 알렸으면 한 줄.
 *   - 업체마다 한 줄 · 아직 알리지 않은 업무만(열쇠 'done:<가장 늦게 끝낸 날>@<업무+업무>' — 같은 날 나중에 끝낸 업무 · 다시 열었다 끝낸 업무도 새로)
 *   - 글은 한 일만 — '맡겨 주신 벤처인증 일을 마무리했습니다' · 결과를 따로 전했다고 쓰지 않는다 · 금액 · 수수료 · 판정 0
 *   - 다음 대화를 여는 말('결과와 앞으로 챙기실 것을 말씀드리고 싶은데 편하신 때') — 사후 관리 · 다음 제안의 첫 단추
 * 계약 전 업체는 띄우지 않는다(업무는 계약한 업체의 것) · 끝낸 뒤 '프로젝트 완료 후' 돈을 받을 때라고 적었으면 그 청구 안내가 같은 말을 하니 띄우지 않는다.
 */
function doneNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  if (contractStageOf(record.status) === 'pre') return null
  const notices = record.notices ?? {}
  // 이미 알린 업무 — 'done:<날>@<업무+업무>'(그날 그 업무들) · 예전 열쇠 'done:<날>' 은 그날까지 끝낸 업무를 다 알린 것으로
  const told = new Set<string>()
  let toldUpTo = ''
  for (const k of Object.keys(notices)) {
    if (!k.startsWith('done:')) continue
    const [day, list] = k.slice(5).split('@')
    if (!DAY.test(day)) continue
    if (list === undefined) toldUpTo = day > toldUpTo ? day : toldUpTo
    else for (const key of list.split('+')) told.add(`${key}@${day}`)
  }
  const fees = record.fees ?? []
  // '프로젝트 완료 후' 돈을 이 업무를 끝낸 뒤에 받을 때라고 적었고 그 청구 안내가 실제로 뜨거나(이미 보냈으면) — '맡겨 주신 일을 마무리해 …' 가 같은 말을 하니 이 업무는 빼고 알린다
  const claimTold = (key: string, day: string) =>
    fees.some((f) => {
      if (f.conditionKind !== 'project_done' || !DAY.test(f.conditionMetAt ?? '') || (f.conditionMetAt ?? '') < day) return false
      if (f.serviceKey && f.serviceKey !== key) return false
      const sent = feeToldOn(record, f)
      return claimNotice(record, f, today, '') !== null || (DAY.test(sent) && sent >= day)
    })
  const done = Object.entries(record.services ?? {})
    .filter(([, v]) => !!v && v.status === 'done' && !!v.completedAt)
    .map(([key, v]) => ({ key, day: localDateOf(v.completedAt ?? null) }))
    .filter((x) => DAY.test(x.day) && x.day <= today && daysBetween(x.day, today) <= DONE_NOTICE_DAYS && !told.has(`${x.key}@${x.day}`) && !(toldUpTo && x.day <= toldUpTo) && !claimTold(x.key, x.day))
    .sort((a, b) => a.day.localeCompare(b.day) || a.key.localeCompare(b.key))
  if (!done.length) return null
  const latest = done[done.length - 1].day
  // 같은 날 나중에 끝낸 업무도 따로 알리게 — 열쇠에 업무를 담는다(너무 길면 예전 꼴 — 그날까지 다 알린 것으로)
  const listed = `done:${latest}@${done.map((x) => x.key).join('+')}`
  const id = listed.length <= 125 ? listed : `done:${latest}`
  if (notices[id]) return null
  const names = [...new Set(done.map((x) => serviceCallName(x.key)).filter(Boolean))].slice(0, 3)
  // D-1059 문자 알림에 뜨면 곤란한 일은 이름 없이('맡겨 주신 일을 마무리했습니다') — 화면 제목에는 그대로
  const said = names.map(publicName).filter(Boolean)
  return {
    key: `${record.id}|${id}`,
    kind: 'done',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: `${names.length ? names.join(' · ') : '업무'} 마무리 · 알려 드릴 때`,
    text: [greet(record, sender), `맡겨 주신 ${said.length ? `${said.join(' · ')} ` : ''}일을 마무리했습니다.`, '진행 결과와 앞으로 챙기실 것을 간단히 말씀드리고 싶은데, 편하신 때 알려 주세요.', '감사합니다.'].join('\n'),
    piece: { head: '마무리한 일', lines: [`맡겨 주신 ${said.length ? `${said.join(' · ')} ` : ''}일을 마무리했습니다.`, '진행 결과와 앞으로 챙기실 것은 편하신 때 말씀드리겠습니다.'] },
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    // 돈 · 약속 · 서류(1 ~ 4) 다음 — 급한 연락을 밀어내지 않는다
    rank: 5,
  }
}

/**
 * D-1080 정책자금 신청하는 날 — 준비 중인 건에 여는 날이 적혀 있으면 사흘 전부터(마지막 날까지 · 마지막 날이 없으면 연 지 사흘까지) 한 줄.
 * 신청은 회사가 직접 내는 것이 원칙이라(소상공인 공고 '본인 신청을 원칙' · 중진공 공고 ⑥ 제3자 부당개입) 대표님이 그날을 아셔야 한다.
 *   - 글은 날짜 · 어디서 · 직접 내신다는 것까지 — 한도 · 금리 · 가능성 · 금액은 쓰지 않는다
 *   - 열쇠 'apply:<여는 날>@<신청 건>' — 날짜가 바뀌면 다시
 */
function fundDayNotices(record: ClientOpsRecord, today: string, sender: string): OutboundNotice[] {
  const out: OutboundNotice[] = []
  for (const a of record.fundingApplications ?? []) {
    if (!a.fund || !(a.status === 'preparing' || a.status === 'watching')) continue
    const w = fundDayWindow(a, today)
    const id = w ? `apply:${w.open}@${a.id}` : ''
    if (!w || record.notices?.[id]) continue
    const org = FUND_ORG[a.fund.org]
    const name = fundSayName(a)
    // 마지막 날에는 지난 첫날을 다시 말하지 않는다
    const span = w.due === today && w.due !== w.open ? `오늘(${friendlyDate(w.due)})까지` : w.due && w.due !== w.open ? `${friendlyDate(w.open)} ~ ${friendlyDate(w.due)}` : w.due ? friendlyDate(w.open) : `${friendlyDate(w.open)}부터`
    const when = w.toOpen > 1 ? `${w.toOpen}일 뒤부터` : w.toOpen === 1 ? '내일부터' : w.due === today ? '오늘까지' : w.toOpen === 0 ? '오늘부터' : '받는 중'
    const lines = [
      `· 신청하는 날: ${span}${w.due ? '' : ' (예산이 다 쓰이면 일찍 닫힐 수 있습니다)'}`,
      `· 신청하는 곳: ${org.short} 누리집(${org.site})`,
      '· 신청서는 대표님께서 직접 내셔야 합니다. 작성하시다 막히는 곳이 있으면 바로 연락 주세요.',
    ]
    out.push({
      key: `${record.id}|${id}`,
      kind: 'apply',
      clientId: record.id,
      companyName: record.companyName || '(이름 없음)',
      title: `${name} 신청 · ${when}`,
      text: [greet(record, sender), `준비하고 있는 ${name} 신청일을 알려 드립니다.`, '', ...lines, '', '감사합니다.'].join('\n'),
      piece: { head: '신청하는 날', lines: [`준비하고 있는 ${name} 신청일입니다.`, ...lines] },
      phone: record.contactPhone ?? '',
      mark: { type: 'notice', id },
      // 날짜가 정해진 일 — 내일부터 · 이미 받는 중이면 오늘 약속 다음, 아니면 지난 돈 다음
      rank: w.toOpen <= 1 ? 1.5 : 3.5,
    })
  }
  return out
}

/** D-1098 선정된 뒤 — 며칠 전부터 알릴까(그날까지) */
const AFTER_AHEAD: Readonly<Record<AfterKey, number>> = { agree: 10, own: 7, end: 30, report: 21, repay: 60 }

/**
 * D-1098 선정 · 실행된 뒤 — 협약서 · 약정서를 보고 적어 둔 날이 가까우면 한 줄(신청 건마다 가장 가까운 하나).
 * 글은 날짜와 무엇을 챙기면 되는지까지 — 금액 · 불이익을 단정하지 않는다. 열쇠 'apply:<그날>@<무엇>.<신청 건>' 이라 날짜를 고치면 다시.
 */
function afterNotices(record: ClientOpsRecord, today: string, sender: string): OutboundNotice[] {
  const out: OutboundNotice[] = []
  for (const a of record.fundingApplications ?? []) {
    const cut = rateCut(record, a)
    const cutId = cut ? `apply:${cut.on}@rate.${a.id}` : ''
    if (cut && cut.on <= today && daysBetween(cut.on, today) <= 90 && !record.notices?.[cutId]) {
      const name = fundSayName(a)
      const lines = [`${josa(name, '을/를')} 받으신 지 1년이 되었습니다.`, cut.ask, '해당되시는지 같이 확인해 보고 싶습니다. 편하신 때를 알려 주세요.']
      out.push({
        key: `${record.id}|${cutId}`,
        kind: 'apply',
        kindWord: '대출 안내',
        clientId: record.id,
        companyName: record.companyName || '(이름 없음)',
        title: `${name} 이자 낮추기 · 확인해 볼 때`,
        text: [greet(record, sender), ...lines, '', '감사합니다.'].join('\n'),
        piece: { head: '이자 낮추기', lines },
        phone: record.contactPhone ?? '',
        mark: { type: 'notice', id: cutId },
        rank: 3.7,
      })
    }
    const near = afterDates(a).find((d) => d.on >= today && daysBetween(today, d.on) <= AFTER_AHEAD[d.key] && !record.notices?.[`apply:${d.on}@${d.key}.${a.id}`])
    if (!near) continue
    const id = `apply:${near.on}@${near.key}.${a.id}`
    const name = sayName(a.programName) || (near.key === 'repay' ? '정책자금' : '지원사업')
    const day = friendlyDate(near.on)
    const left = daysBetween(today, near.on)
    const say: Record<AfterKey, { title: string; lines: string[] }> = {
      agree: { title: '협약 마감', lines: [`${name} 협약은 ${day}까지입니다.`, `협약에 필요한 서류${a.after?.ownNone || a.after?.ownOn ? '가' : '와 회사가 내는 돈이'} 준비되셨는지 함께 확인하고 싶습니다. 막히는 곳이 있으면 바로 연락 주세요.`] },
      own: { title: '회사 부담금', lines: [`${name}에서 회사가 내는 돈은 ${day}까지 넣으시면 됩니다.`, '넣으신 뒤 이체 확인증을 남겨 두세요.'] },
      end: { title: '사업기간 끝', lines: [`${name} 사업기간이 ${day}에 끝납니다.`, '남은 사업비가 있는지, 쓰신 것마다 증빙(계약서 · 세금계산서 · 이체 확인증 · 사진)이 모여 있는지 지금 한 번 보시면 좋습니다.'] },
      report: { title: '결과보고 · 정산', lines: [`${name} 결과보고와 정산은 ${day}까지입니다.`, '대표님이 내실 자료가 빠지지 않았는지 같이 살펴보겠습니다. 편하신 때를 알려 주세요.'] },
      repay: { title: '원금 갚기 시작', lines: [`${name} 원금은 ${day}부터 갚기 시작하십니다.`, '그달부터 나가는 돈이 늘어나니, 앞으로의 자금 계획을 미리 같이 보면 좋겠습니다. 편하신 때를 알려 주세요.'] },
    }
    const s = say[near.key]
    out.push({
      key: `${record.id}|${id}`,
      kind: 'apply',
      clientId: record.id,
      companyName: record.companyName || '(이름 없음)',
      kindWord: near.key === 'repay' ? '대출 안내' : '선정된 뒤 안내',
      title: `${name} ${s.title} · ${left === 0 ? '오늘' : left === 1 ? '내일' : `${left}일 뒤`}`,
      text: [greet(record, sender), ...s.lines, '', '감사합니다.'].join('\n'),
      piece: { head: s.title, lines: s.lines },
      phone: record.contactPhone ?? '',
      mark: { type: 'notice', id },
      rank: near.hard && left <= 3 ? 1.5 : 3.6,
    })
  }
  return out
}

/** D-1107 채용 · 정규직 전환 · 육아휴직 계획 — 그달 한 달 전부터 한 번(먼저 신청해야 하는 것을 뽑은 뒤에 아시지 않게) */
export function hireNotice(record: ClientOpsRecord, today: string, sender: string, /** 창에서 고른 계획 하나(때가 아직이어도) */ only?: string): OutboundNotice | null {
  const l = planLetter(record, today, only)
  if (!l) return null
  const [id, ...rest] = l.ids
  return {
    key: `${record.id}|${id}`,
    kind: 'hire',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: l.title,
    text: [greet(record, sender), ...l.lines, '', '감사합니다.'].join('\n'),
    piece: { head: '미리 챙기실 것', lines: l.lines.filter(Boolean) },
    ...(l.heard ? { heard: l.heard } : {}),
    since: l.since,
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id, ...(rest.length ? { more: { ids: rest, resend: [], close: [] } } : {}) },
    // 이레 안이면 약속 다음, 아니면 급한 연락 뒤
    rank: l.left !== null && l.left <= 7 ? 1.6 : 3.8,
  }
}

/**
 * 계획을 적은 뒤에 나눈 이야기 — 계획이 바뀌었다는 말을 우리가 못 알아들었을 수 있다('그 계획은 물 건너갔대요' 처럼 채용이라는 말이 없는 말).
 * 말을 더 가르치는 대신, 보내기 전에 그 기록을 눈으로 보게 한다(화면에만).
 */
function laterSaid(journal: readonly JournalEntry[] | null | undefined, clientId: string, since: string, today: string): Pick<OutboundNotice, 'doubt'> {
  if (!journal || !since) return {}
  const after = new Date(Date.parse(since) + 120_000).toISOString()
  const last = journal
    .filter((j) => j.clientId === clientId && j.serviceKey !== 'personal' && (j.entryType === 'note' || j.entryType === 'call' || j.entryType === 'decision' || j.serviceKey === APPT_DONE_KEY) && !(j.dueDate && !j.completed) && j.entryDate <= today && j.createdAt > after)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
  const said = last?.content.replace(/\s+/g, ' ').trim() ?? ''
  if (!last || said.length < 4) return {}
  return { doubt: `그 뒤 ${Number(last.entryDate.slice(5, 7))}/${Number(last.entryDate.slice(8, 10))}에도 기록이 있어요 — “${said.slice(0, 90)}${said.length > 90 ? '…' : ''}” 계획이 그대로인지 보고 보내 주세요` }
}

/** D-997 고객 회신을 이만큼 넘게 기다린 업무는 여기 말고 확인함에서만(오래된 줄이 매일 쌓이지 않게) */
export const REPLY_STALE_DAYS = 60

/**
 * D-997 회신 부탁 — 업무 탭에서 '회신 대기' 로 둔 업무가 7일 넘게 그대로면(확인함 '고객 회신을 n일째 기다리는 중' 과 같은 날 수) 다시 여쭤볼 문구 한 줄.
 *   - 업체마다 한 줄(둘이면 '벤처인증 · 정책자금') · 열쇠 'reply:<가장 늦게 기다리기 시작한 날>' — 새로 회신 대기로 둔 업무가 생기면 다시
 *   - [보냈어요] 뒤 7일 조용 · 그 뒤 아직이면 '○/○ 다시 여쭤본 … 아직' · 기다린 지 60일 넘으면 확인함에서만
 *   - 무엇을 기다리는지는 쓰지 않는다(업무 탭 '다음 할 일' · 메모는 내부 글) — 업무 이름과 '여쭤본 내용' 까지만
 *   - 같은 날 서류 다시 부탁 · 받았다고 알리기가 뜬 업체는 띄우지 않는다(한 업체에 '보내 주세요' 두 통 0)
 * 업무 상태는 바꾸지 않는다(회신이 오면 사람이 업무 탭에서).
 */
function replyNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  // 종료한 업체에 '진행을 위해' 답을 재촉하지 않는다(끝난 뒤 이어서 부탁할 것이 있으면 사람이 직접)
  if (contractStageOf(record.status) !== 'signed') return null
  const waiting = Object.entries(record.services ?? {})
    .filter(([, v]) => !!v && v.status === 'waiting_client' && !!v.waitingSince)
    .map(([key, v]) => ({ key, day: localDateOf(v.waitingSince ?? null) }))
    .filter((x) => DAY.test(x.day) && x.day <= today && daysBetween(x.day, today) >= WAITING_TOO_LONG_DAYS && daysBetween(x.day, today) <= REPLY_STALE_DAYS)
    .sort((a, b) => a.day.localeCompare(b.day))
  if (!waiting.length) return null
  const notices = record.notices ?? {}
  const recent = (d: string) => DAY.test(d) && d <= today && daysBetween(d, today) < FEE_QUIET_DAYS
  // 고객이 '1/20 에 주신다' 고 한 서류가 있으면 그날(+ 독촉 날)까지는 재촉하지 않는다
  // 서류를 부탁 · 다시 부탁했거나 받았다고 알렸거나 고객이 서류를 올린 지 7일 안이면 — 그 연락에 맡긴다('다 받았습니다' 바로 뒤 '아직 못 받아' 0)
  const docTouched =
    (record.docRequests ?? []).some((r) => recent(r.resentAt ?? r.sentAt ?? '') || recent(r.closedAt ?? '') || (!r.closedAt && !r.resentAt && !!r.dueOn && today < addDaysLocal(r.dueOn, DOCS_NUDGE_DAYS))) ||
    Object.entries(notices).some(([k, v]) => k.startsWith('got:') && recent(v)) ||
    (record.docUploads ?? []).some((u) => { const d = localDateOf(u.at ?? null); return recent(d) && d >= waiting[0].day })
  if (docTouched) return null
  // 7일 조용은 업체마다 — 가장 최근에 보낸 회신 부탁부터(업무가 하나 더 기준을 넘어도 이틀 만에 또 띄우지 않는다)
  const lastSent = Object.entries(notices).filter(([k, v]) => k.startsWith('reply:') && DAY.test(v)).map(([, v]) => v).sort().at(-1) ?? ''
  if (lastSent && daysBetween(lastSent, today) < (lastSent >= waiting[0].day ? nudgeRest(FEE_QUIET_DAYS, waiting[0].day, lastSent) : FEE_QUIET_DAYS)) return null
  const latest = waiting[waiting.length - 1].day
  const id = `reply:${latest}`
  // 이번에 기다리기 시작한 뒤에 보낸 회신 부탁이 있으면 '다시 여쭤본'
  const sentAt = lastSent && lastSent >= waiting[0].day ? lastSent : ''
  const names = [...new Set(waiting.map((x) => serviceCallName(x.key)).filter(Boolean))].slice(0, 3)
  const said = names.map(publicName).filter(Boolean)
  const what = said.length ? `${said.join(' · ')} 진행을 위해` : '진행을 위해'
  const waited = daysBetween(waiting[0].day, today)
  const again = !!sentAt && DAY.test(sentAt)
  const ask = again
    ? `${friendlyDate(sentAt as string)} 다시 여쭤본 내용을 아직 확인하지 못해 연락드립니다. ${what} 필요한 부분이라, 편하실 때 알려 주시면 바로 이어서 진행하겠습니다.`
    : `${what} 여쭤본 내용을 아직 받지 못해 다시 연락드립니다. 편하실 때 알려 주시면 바로 이어서 진행하겠습니다. 이미 보내셨다면 말씀해 주세요.`
  return {
    key: `${record.id}|${id}`,
    kind: 'reply',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: again ? `${names.length ? names.join(' · ') : '업무'} 회신 · 다시 여쭤본 지 ${daysBetween(sentAt as string, today)}일` : `${names.length ? names.join(' · ') : '업무'} 회신 · ${waited}일째 기다림`,
    text: [greet(record, sender), ask, '감사합니다.'].join('\n'),
    piece: { head: '여쭤본 것', lines: [`${what} 여쭤본 내용을 아직 받지 못했습니다. 편하실 때 알려 주시면 바로 이어서 진행하겠습니다.`] },
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id },
    ...(again && longAsked(FEE_QUIET_DAYS, waiting[0].day, sentAt, today) ? { doubt: CALL_HINT } : {}),
    // 서류 다시 부탁(3) 다음 · 오늘 돈(4) 앞 — 둘 다 고객을 기다리는 일
    rank: 3.5,
  }
}

function feeNotices(record: ClientOpsRecord, today: string, sender: string, bank: string, skip?: ReadonlySet<string>): OutboundNotice[] {
  const out: FeeNotice[] = []
  const funding = fundingFactsOf(record.fundingApplications)
  for (const fee of record.fees ?? []) {
    if (skip?.has(`fee:${fee.id}`)) continue
    const claim = claimNotice(record, fee, today, sender, bank)
    if (claim) {
      out.push(claim)
      continue
    }
    if (fee.receivedAt || !DAY.test(fee.dueDate ?? '')) continue
    // D-1019 매달 받는 돈 — 달마다 '내일 입금일' 을 업체마다 띄우지 않는다(며칠 지나도 안 들어온 것만 · 여러 달 밀렸으면 한 줄)
    if (quietMonth(fee, today) || laterOfSameMonthly(fee, record.fees)) continue
    const state = feeStateOf(fee, today, funding)
    const left = daysBetween(today, fee.dueDate)
    const owed = lateTogether(fee, record.fees, today)
    const due =
      state === 'overdue' ? daysBetween(owed.newest, today) <= FEE_STALE_DAYS : state === 'claimable' ? left === 0 : state === 'scheduled' ? left >= 1 && left <= FEE_AHEAD_DAYS : false
    if (!due) continue
    const id = `fee:${fee.id}`
    // D-1039 나눈 나머지 — 받을 날이 그대로면 나누기 전에 보낸 글이 곧 이 돈의 글이고(새 날을 정했으면 그날 다시 알린다), 일부가 들어온 지 이레 안에는 재촉하지 않는다
    const sameDay = feeFamily(record.fees, fee.id).some((f) => f.id !== fee.id && f.dueDate === fee.dueDate)
    const sentAt = sameDay ? feeToldOn(record, fee) : record.notices?.[id]
    if (sentAt && daysBetween(sentAt, today) < FEE_JOIN_DAYS) continue
    const since = state === 'overdue' && sentAt && sentAt > fee.dueDate ? fee.dueDate : ''
    const ready = !sentAt || daysBetween(sentAt, today) >= (since ? nudgeRest(FEE_QUIET_DAYS, since, sentAt, FEE_REST_MAX) : FEE_QUIET_DAYS)
    const part = sameDay ? lastPartPaid(record, fee) : null
    if (part && daysBetween(part.on, today) < FEE_QUIET_DAYS) continue
    // D-1028 계약 첫 안내가 이 돈을 말했으면 그날은 또 보내지 않고, 며칠 뒤 입금일을 미리 알리는 글도 건너뛴다(입금 당일 · 지난 돈은 그대로 알린다)
    const told = startSentOn(record, fee.id)
    if (told && (told === today || (state === 'scheduled' && daysBetween(told, today) < FEE_QUIET_DAYS))) continue
    const label = feeSayName(owed.label ?? '') || '대금'
    const amount = typeof owed.amount === 'number' && Number.isFinite(owed.amount) && owed.amount > 0 ? owed.amount : null
    const money = amount ? ` ${wonShortText(amount)}` : ''
    const dayText = friendlyDate(fee.dueDate)
    let title: string
    let ask: string
    const long = !!since && !!sentAt && longAsked(FEE_QUIET_DAYS, since, sentAt, today)
    // 받을 날이 지난 뒤에 여쭌 것만 센다(미리 · 당일 안내는 재촉이 아니다)
    const times = feeTimes(record, id, since !== '', fee.dueDate)
    const when = state === 'overdue' ? `예정일 ${-left}일 지남` : left === 0 ? '오늘 입금 예정' : `${left === 1 ? '내일' : `${left}일 뒤`} 입금 예정`
    const say = state === 'overdue' ? (owed.count > 1 ? '아직 확인되지 않았습니다' : `${dayText} 입금 예정이었으나 아직 확인되지 않았습니다`) : left === 0 ? `오늘 ${dayText} 입금 예정입니다` : `입금 예정일은 ${dayText}입니다`
    if (state === 'overdue') {
      title = `${label}${money} · 예정일 ${-left}일 지남`
      ask = lateFeeAsk(label, amount, owed.count > 1 ? '' : fee.dueDate, times)
    } else if (left === 0) {
      title = `${label}${money} · 오늘 입금 예정`
      ask = `오늘(${dayText})은 ${label}${money} 입금 예정일입니다. 이미 보내셨다면 이 메시지는 넘기셔도 됩니다.`
    } else {
      title = `${label}${money} · ${left === 1 ? '내일' : `${left}일 뒤`} 입금 예정`
      ask = `${label}${money} 입금 예정일이 ${dayText}입니다. 미리 안내드려요. 이미 보내셨다면 이 메시지는 넘기셔도 됩니다.`
    }
    out.push({
      key: `${record.id}|${id}`,
      kind: 'fee',
      clientId: record.id,
      companyName: record.companyName || '(이름 없음)',
      title,
      text: [greet(record, sender), ask, ...accountLine(bank), '감사합니다.'].join('\n'),
      phone: record.contactPhone ?? '',
      mark: { type: 'notice', id },
      // 지난 돈(2) → 오늘(4) → 곧(5) · 지난 돈은 오래 지난 것이 위
      rank: state === 'overdue' ? 2 - Math.min(-left, 99) / 100 : left === 0 ? 4 : 5,
      part: { name: `${label}${money}`, amount, say, when, ready, again: !!sentAt, long, times },
    })
  }
  // D-1103 돈마다 따로 이레를 세면 계약금 · 중도금이 밀린 분께 사나흘마다 한 통씩 나간다 — 다시 재촉하는 것은 업체마다 이레에 한 통
  if (!out.some((n) => n.part.ready)) return []
  const last = Object.entries(record.notices ?? {}).reduce((m, [k, v]) => (k.startsWith('fee:') && DAY.test(v) && v <= today && v > m ? v : m), '')
  if (!out.some((n) => !n.part.again) && last && daysBetween(last, today) < FEE_QUIET_DAYS) return []
  return oneFeeLetter(record, out, sender, bank)
}

/* ------------------------------------------------------------------ */
/* 목록 · 보냈어요                                                        */
/* ------------------------------------------------------------------ */

/**
 * D-1028 계약 첫 안내 — 계약 완료 창에서 저장한 날부터 이레. 맡겨 주신 일 · 비용과 내는 때 · 계좌 · 보내 주실 서류를 한 통에.
 * 이 글이 말한 받을 돈(날짜가 있는 것) · 기다리는 서류는 같은 날 따로 띄우지 않는다. 보낸 뒤에도 입금 당일 · 지난 돈 안내는 제때 뜬다(startSentOn).
 */
function startNotice(record: ClientOpsRecord, today: string, sender: string, bank: string, gotToday: boolean): { notice: OutboundNotice; fees: ReadonlySet<string>; reqs: readonly string[] } | null {
  const p = startParts(record, today, wonShortText, gotToday)
  if (!p) return null
  const id = `start:${p.id}`
  const fees = p.told.map((f) => `fee:${f}`)
  const [first, ...rest] = p.resend
  return {
    fees: new Set(fees),
    reqs: p.asked,
    notice: {
      key: `${record.id}|${id}`,
      kind: 'start',
      clientId: record.id,
      companyName: record.companyName || '(이름 없음)',
      title: `${p.more ? '추가 계약' : '새 계약'} · ${p.waited === 0 ? '오늘' : `${p.waited}일 전`}`,
      text: [greet(record, sender), ...startBody(p, accountText(bank), wonShortText, p.docs.length ? uploadHintLines(record, today) : [])].join('\n'),
      phone: record.contactPhone ?? '',
      mark: { type: 'notice', id, ...(first ? { resendReqId: first } : {}), ...(rest.length || p.goals.length || p.paid.length ? { more: { ids: [...p.goals, ...p.paid.map(paidKey)], resend: rest, close: [] } } : {}) },
      // 새 문의 · 오늘 약속 다음 — 계약한 날 바로 보내는 글
      rank: 0.5,
    },
  }
}

/** D-1026 다시 연락 한 줄 — 늦은 첫 연락은 첫 인사 다음 · 약속한 연락은 오늘 돈 앞 · 나머지는 맨 아래(제안 뒤가 먼저) */
export function againNotice(x: Recontact, today: string, at = 0): OutboundNotice {
  const id = `again:${today}`
  const closeNext = x.why === 'planned' ? { text: x.record.nextAction, date: x.record.nextActionDueDate } : null
  const said: LeftWords | null = x.said ? { label: '말씀하신 것', text: x.said } : leftWords(x.record)
  return {
    key: `${x.record.id}|${id}`,
    kind: 'again',
    clientId: x.record.id,
    companyName: x.record.companyName || '(이름 없음)',
    title: `${x.title}${x.tries > 0 ? ' · 두 번째' : ''}`,
    text: x.text,
    said,
    phone: x.record.contactPhone ?? '',
    mark: { type: 'notice', id, ...(closeNext ? { closeNext } : {}) },
    rank: x.why === 'late' ? -0.5 : x.why === 'planned' ? 3.8 : 6 + at / 100,
  }
}

/** D-1026 말로 달라고 한 다시 연락 글 · 영업 보드의 한 줄 — 아직 때가 아니어도(계약 전 업체만) */
export function againNoticeNow(record: ClientOpsRecord, today: string, sender = '', journal?: readonly JournalEntry[] | null): OutboundNotice | null {
  const x = recontactNow(record, today, sender, journal ? journalTouch(journal, today).get(record.id) : undefined, !!journal)
  return x ? againNotice(x, today) : null
}

/**
 * 오늘 고객에게 보낼 안내 — 보관한 업체는 빼고 · 급한 것부터. among = 같은 분 · 소개한 분을 찾아볼 전체 목록(업체 하나만 볼 때).
 * bank = 내 정보의 받을 계좌(D-1028) — 입금 · 청구 · 계약 첫 안내 글에 한 줄.
 * journal = 업무 일기(D-1026) — 넘겨야 '다시 연락' 이 나온다. 못 읽었거나 남의 화면(팀장 화면 보기)이면 넘기지 않는다 — 어제 통화한 곳에 다시 연락하라고 하지 않게.
 */
export function outboundNotices(clients: readonly ClientOpsRecord[], today: string, sender = '', among: readonly ClientOpsRecord[] = clients, journal?: readonly JournalEntry[] | null, bank = ''): OutboundNotice[] {
  const out: OutboundNotice[] = []
  let index: ReferIndex | undefined
  for (const whole of clients) {
    if (whole.archivedAt) continue
    // D-1040 이탈 · 계약을 되돌린 곳은 남은 돈 · 그때 부탁한 서류를 재촉하지 않는다('받지 않기로 했나요?' 에 [아니요] 라고 답하면 예전처럼)
    const c = withoutLeft(whole)
    const hello = helloNotice(c, today, sender) ?? cardNotice(c, today, sender)
    if (hello) {
      const twin = twinOf(c, among)
      // D-1023 누구 소개로 온 분인지 보고 전화한다(화면에만 — 문구에는 넣지 않는다)
      const by = referredBy(c, (index ??= referIndex(among)))
      out.push({ ...hello, same: twin ? { id: twin.id, name: twin.companyName || '(이름 없음)' } : null, ...(by ? { from: by.label } : {}) })
    }
    // D-1134 만난 뒤 한 통이 내일 약속까지 말하면 약속 안내는 그 글에 맡긴다
    const met = metNotice(c, today, sender)
    const metIds = met?.mark.type === 'notice' ? (met.mark.more?.ids ?? []) : []
    const meet = metIds.some((id) => id.startsWith('meet:')) ? null : meetNotice(c, today, sender)
    if (meet) out.push(meet)
    // 올리셨는데 아직 안 넣은 서류가 있으면 '받았어요 · 남은 서류는 …' 도 다 넣은 뒤에(이미 올리신 것을 또 부탁하지 않게)
    const unplaced = waitingUploads(c.id) > 0
    const got = gotNotices(c, today, sender).filter((g) => !(g.mark.type === 'notice' && metIds.includes(g.mark.id))).filter((g) => !unplaced || g.mark.type !== 'notice' || !(g.mark.resendReqId || g.mark.more?.resend.length))
    // '받았어요' 글이 남은 서류를 같이 부탁했으면 그 요청의 독촉은 따로 띄우지 않는다
    const gotReqs = new Set(got.flatMap((g) => (g.mark.type === 'notice' ? [g.mark.resendReqId ?? '', ...(g.mark.more?.resend ?? [])] : [])).filter(Boolean))
    // D-1028 계약하고 처음 보내는 글 — 같은 돈 · 같은 서류를 말하는 안내는 그 글에 맡긴다(한 업체에 두 통 0)
    const start = startNotice(c, today, sender, bank, got.length > 0)
    if (met) {
      out.push(met)
      // 그 만남에서 말씀하신 서류 · 이 글이 다시 부탁한 서류는 따로 재촉하지 않는다
      for (const r of promisedAt(c, lastMet(c, today)?.on ?? '')) gotReqs.add(r.id)
      if (met.mark.type === 'notice') for (const id of met.mark.more?.resend ?? []) gotReqs.add(id)
    }
    if (start) {
      out.push(start.notice)
      for (const id of start.reqs) gotReqs.add(id)
    }
    // D-1139 보내신 돈을 받았다는 답 — 첫 안내가 아직이면 그 글이 말한다
    const paid = start || leftAs(c) ? null : paidLetter(c, today)
    const fees = feeNotices(c, today, sender, bank, start?.fees)
    // 같은 날 다른 돈을 부탁드릴 것이 있으면 그 글 첫 줄에 — 한 분께 돈 이야기 두 통 0
    const withPaid = paid && fees.length ? [thanksFor(fees[0], paid), ...fees.slice(1)] : fees
    if (paid && !fees.length) out.push(paidNotice(c, sender, paid))
    const docs = docsNotices(c, today, sender, gotReqs)
    out.push(...got, ...docs, ...withPaid)
    // D-1094 떠난 고객 · 계약을 되돌린 곳에는 '준비하고 있는 … 신청일' 을 보내지 않는다
    if (!leftAs(c)) out.push(...fundDayNotices(c, today, sender), ...afterNotices(c, today, sender))
    // D-1107 뽑기 전에 챙기실 것 — 계획이 여럿이어도 한 통
    const hire = leftAs(c) ? null : hireNotice(c, today, sender)
    // D-1134 만난 뒤 글이 나가는 사흘 동안은 급하지 않은 안내를 미룬다(만나고 온 날 세 통이 한꺼번에 가지 않게) — 이레 안에 뽑으시는 분은 그대로
    const calm = !!met || metSentWithin(c, today, 3)
    if (hire && !(calm && hire.rank > 2)) out.push({ ...hire, ...laterSaid(journal, c.id, hire.since ?? '', today) })
    const done = doneNotice(c, today, sender)
    // 완료 안내는 열나흘만 뜨므로 곧 사라질 것은 미루지 않는다
    if (done && !(calm && done.mark.type === 'notice' && daysBetween(done.mark.id.slice(5, 15), today) < DONE_NOTICE_DAYS - 4)) out.push(done)
    // D-997 서류를 다시 부탁하거나 받았다고 알리는 날이면 회신 부탁은 그 글에 맡긴다
    const reply = got.length || docs.length || start || unplaced || calm ? null : replyNotice(c, today, sender)
    if (reply) out.push(reply)
    // D-1126 계약할 때 잡은 날보다 늦어지면 — 고객이 묻기 전에. 첫 안내를 보내는 날 · 떠난 곳에는 띄우지 않는다
    const late = start || leftAs(c) ? null : lateNotice(c, today, sender)
    if (late) out.push(late)
    // D-1109 임원 임기 — 등기 기한(2주)이 있어 다른 안내가 있어도 뜬다
    const officer = leftAs(c) ? null : officerNotice(c, today, sender)
    if (officer) out.push(officer)
    // D-1110 인증 · 특허가 끊기기 전에 — 아직 여유가 있으면 다른 안내가 없는 날에, 마지막 날이 다가왔으면 언제든
    const keep = leftAs(c) ? null : keepNotice(c, today, sender)
    if (keep && (keep.urgent || !out.some((n) => n.clientId === c.id))) out.push(keep.notice)
    // D-1108 직원 수가 문턱을 넘었으면 — 급한 일이 아니라, 같은 날 다른 안내가 없는 업체에(한 분께 글이 몰리지 않게). 밀린 돈 안내처럼 내내 떠 있는 글이 있으면 두 주 뒤부터는 같이 띄운다
    const crossed = leftAs(c) ? null : staffNotice(c, today, sender)
    if (crossed && !calm && (!out.some((n) => n.clientId === c.id) || staffWaited(c, today))) out.push(crossed)
  }
  // D-1023 소개해 주신 분께 고맙다는 인사
  const thanks = thanksNotices(among, today, sender)
  out.push(...(among === clients ? thanks : thanks.filter((n) => clients.some((c) => c.id === n.clientId))))
  if (journal) {
    // 다른 안내가 있는 곳은 그 글에 맡긴다(한 업체에 두 통 0)
    const busy = new Set(out.map((n) => n.clientId))
    recontactsToday(clients.filter((c) => !busy.has(c.id)), today, sender, journalTouch(journal, today)).forEach((x, i) => out.push(againNotice(x, today, i)))
  }
  return out.sort((a, b) => a.rank - b.rank || (a.at ?? 1440) - (b.at ?? 1440) || a.companyName.localeCompare(b.companyName, 'ko'))
}

/** 보낸 기록 다듬기 — 오래된 것(NOTICE_KEEP_DAYS 넘게 지난)은 버린다. 채용 계획은 반년 뒤 일도 있어 표시를 더 오래 둔다(D-1107 — 버리면 같은 글이 또 나간다) */
export function pruneNotices(notices: Record<string, string> | undefined, today: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(notices ?? {})) {
    if (DAY.test(v) && daysBetween(v, today) <= (/^(?:hire|staff|keep|late):/.test(k) ? 550 : NOTICE_KEEP_DAYS)) out[k] = v
  }
  return out
}

/** 보낸 기록에 남길 이름 — '새 계약 · 오늘' 은 나중에 읽으면 무엇인지 모른다 */
export const sentTitle = (n: Pick<OutboundNotice, 'kind' | 'title'>): string => (n.kind === 'start' ? `${NOTICE_KIND_WORD.start}${n.title.startsWith('추가') ? '(추가 계약)' : ''}` : n.title)

/**
 * [보냈어요] — 기록에 남기고(업체 활동 기록 한 줄 포함) 되돌리는 함수를 같이 준다.
 * D-1051 무엇을 바꿨는지는 그 활동 기록 줄(sent)에 남는다 — 알림이 사라진 뒤에도 업체 활동 기록에서 [안 보냈어요] 로 되돌린다.
 */
export function withNoticeSent(
  record: ClientOpsRecord,
  notice: Pick<OutboundNotice, 'mark' | 'title' | 'kind'> & Partial<Pick<OutboundNotice, 'todoId' | 'moreTodoIds'>>,
  today: string,
  at: string = new Date().toISOString(),
): { record: ClientOpsRecord; undo: (latest: ClientOpsRecord) => ClientOpsRecord } {
  const { mark } = notice
  const trace: SentTrace = { on: today }
  let next = record
  const resentOf = (reqId: string) => {
    const q = (record.docRequests ?? []).find((x) => x.id === reqId)
    return q ? resentTrace(q) : ''
  }
  if (mark.type === 'notice') {
    const ids = [mark.id, ...(mark.more?.ids ?? [])]
    trace.notices = ids.map((id) => [id, record.notices?.[id] ?? ''])
    next = { ...record, notices: { ...pruneNotices(record.notices, today), ...Object.fromEntries(ids.map((id) => [id, today])) } }
    // D-666 '받았어요' 글에 남은 서류를 같이 부탁했다 — 그 요청의 기다린 날도 오늘부터
    const resend = [mark.resendReqId, ...(mark.more?.resend ?? [])].filter((x): x is string => !!x)
    if (resend.length) trace.resent = resend.map((id) => [id, resentOf(id)])
    // 받았다고 알린 글이면 답을 주신 분 · 만난 뒤 글은 다시 부탁한 것 · 첫 안내와 한 일 알리기는 한 줄 적은 것
    for (const reqId of resend) next = withRequestResent(next, reqId, today, notice.kind === 'got' || mark.answered ? 'answered' : notice.kind === 'met' ? 'again' : 'keep')
    // D-668 다 받았다고 알렸다 — 그 요청은 끝(서류함 [끝내기] 와 같은 기록). 되돌리면 다시 열린다
    const close = [mark.closeReqId, ...(mark.more?.close ?? [])].filter((x): x is string => !!x)
    if (close.length) trace.closed = close
    for (const reqId of close) next = withRequestClosed(next, reqId, today)
    // D-1026 다시 연락하기로 한 날의 글을 보냈다 — 그 약속은 끝난 것(남겨 두면 '날짜가 지났습니다' 로 또 묻는다). 되돌리면 그 사이 새 약속이 없을 때만 다시
    const plan = mark.closeNext
    if (plan && next.nextAction === plan.text && next.nextActionDueDate === plan.date) {
      next = { ...next, nextAction: '', nextActionDueDate: '' }
      trace.next = { text: plan.text, date: plan.date }
    }
  } else {
    const ids = [mark.reqId, ...(mark.more ?? [])]
    trace.resent = ids.map((id) => [id, resentOf(id)])
    for (const id of ids) next = withRequestResent(next, id, today)
  }
  const todos = [notice.todoId, ...(notice.moreTodoIds ?? [])].filter((x): x is string => !!x)
  if (todos.length) trace.todos = todos
  // '다시 연락' 은 앞머리로 갈라 적는다 — 그 연락 스스로를 '마지막 연락' 으로 세지 않게(recontact lastContact)
  const again = mark.type === 'notice' && mark.id.startsWith('again:')
  next = withActivity(next, 'notice', `고객에게 안내 보냄 — ${again ? `${AGAIN_LOG} · ` : ''}${sentTitle(notice)}`, null, at)
  const [entry, ...older] = next.activity
  next = { ...next, activity: [{ ...entry, sent: trace }, ...older] }
  return { record: next, undo: (latest) => withNoticeUnsent(latest, entry.id, trace) }
}

/**
 * 보냈다고 적은 한 번만 거꾸로 — 그때의 최신 기록에 얹는다(그 사이 다른 칸을 고쳤어도 그대로).
 * 그 뒤에 같은 안내를 또 보냈거나 다시 부탁한 것은 건드리지 않는다.
 */
export function withNoticeUnsent(latest: ClientOpsRecord, entryId: string, known?: SentTrace): ClientOpsRecord {
  const t = known ?? latest.activity.find((a) => a.id === entryId)?.sent
  if (!t) return latest
  let r = latest
  if (t.notices?.length) {
    const ns = { ...(r.notices ?? {}) }
    for (const [id, was] of t.notices) {
      if (ns[id] !== undefined && ns[id] !== t.on) continue
      if (was) ns[id] = was
      else delete ns[id]
    }
    const { notices: _drop, ...rest } = r
    void _drop
    r = Object.keys(ns).length ? { ...rest, notices: ns } : rest
  }
  if (t.resent?.length || t.closed?.length) {
    const was = new Map(t.resent ?? [])
    const closed = new Set(t.closed ?? [])
    r = {
      ...r,
      docRequests: (r.docRequests ?? []).map((q) => {
        let next = q
        if (was.has(q.id) && q.resentAt === t.on) next = withResentBack(next, was.get(q.id) ?? '')
        if (closed.has(q.id) && q.closedAt === t.on) {
          const { closedAt: _done, ...rest } = next
          void _done
          next = rest
        }
        return next
      }),
    }
  }
  if (t.next && !r.nextAction && !r.nextActionDueDate) r = { ...r, nextAction: t.next.text, nextActionDueDate: t.next.date }
  return { ...r, activity: r.activity.filter((a) => a.id !== entryId) }
}

/** D-1108 직원 수가 5 · 10 · 30명을 넘은 것을 새로 알았을 때 한 번 */
export function staffNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  const l = staffLetter(record, today)
  if (!l) return null
  const [id, ...rest] = l.ids
  return {
    key: `${record.id}|${id}`,
    kind: 'staff',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: l.title,
    text: [greet(record, sender), ...l.lines, '', '감사합니다.'].join('\n'),
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id, ...(rest.length ? { more: { ids: rest, resend: [], close: [] } } : {}) },
    rank: 4.6,
  }
}

/** D-1110 인증 · 확인서 · 특허가 끊기기 전에(services/keepRights) — 한 분께 한 통 */
function keepNotice(record: ClientOpsRecord, today: string, sender: string): { notice: OutboundNotice; urgent: boolean } | null {
  const l = keepLetter(record, today)
  if (!l) return null
  return {
    urgent: l.urgent,
    notice: {
      key: `${record.id}|${l.ids[0]}`,
      kind: 'keep',
      clientId: record.id,
      companyName: record.companyName || '(이름 없음)',
      title: l.title,
      text: [greet(record, sender), ...l.lines, '', '감사합니다.'].join('\n'),
      phone: record.contactPhone ?? '',
      mark: { type: 'notice', id: l.ids[0], ...(l.ids.length > 1 ? { more: { ids: l.ids.slice(1), resend: [], close: [] } } : {}) },
      rank: l.urgent ? 4.4 : 4.7,
    },
  }
}

/** D-1139 보내신 돈을 받았다는 답(services/paidLetter) — 사흘까지 · 업체마다 한 통 */
function paidNotice(record: ClientOpsRecord, sender: string, l: PaidLetter): OutboundNotice {
  return {
    key: `${record.id}|${l.ids[0]}`,
    kind: 'paid',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: l.title,
    text: [greet(record, sender), ...l.lines].join('\n'),
    piece: { head: '입금 확인', lines: l.lines },
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id: l.ids[0], ...(l.ids.length > 1 ? { more: { ids: l.ids.slice(1), resend: [], close: [] } } : {}) },
    // '받았어요'(서류) 다음 · 다시 부탁할 서류 앞 — 고객이 답을 기다리는 일
    rank: 2.2,
  }
}

/** 입금을 부탁드리는 글 맨 앞에 '앞서 보내 주신 것은 잘 받았습니다' 를 얹는다 — [보냈어요] 하나로 둘 다 적힌다 */
function thanksFor(n: OutboundNotice, l: PaidLetter): OutboundNotice {
  const [first, ...rest] = n.text.split('\n')
  const more = n.mark.type === 'notice' ? n.mark.more : undefined
  // 이 글이 부탁하는 것이 바로 그 나머지면 남은 금액은 이 글이 말한다 · 나머지를 처음 청구하는 글은 '보내 주신 …은 잘 확인했습니다' 까지 이미 말한다
  const asked = n.mark.type === 'notice' ? [n.mark.id, ...(more?.ids ?? [])] : []
  const said = l.ids.length === 1 && n.text.includes('잘 확인했습니다')
  const line = said ? '' : [l.short, ...l.rests.filter((x) => !x.left.some((id) => asked.includes(`fee:${id}`))).map((x) => x.text)].join(' ')
  return {
    ...n,
    text: [first, ...(line ? [line] : []), ...rest].join('\n'),
    ...(n.piece && line ? { piece: { ...n.piece, lines: [line, ...n.piece.lines] } } : {}),
    mark: n.mark.type === 'notice' ? { ...n.mark, more: { ids: [...(more?.ids ?? []), ...l.ids], resend: more?.resend ?? [], close: more?.close ?? [] } } : n.mark,
  }
}

/** D-1126 계약할 때 잡은 마무리 날보다 늦어질 때(services/workPromise) — 까닭은 지어내지 않고 사람이 보태게 */
function lateNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  if (contractStageOf(record.status) !== 'signed') return null
  const l = lateLetter(record, today)
  if (!l) return null
  return {
    key: `${record.id}|${l.id}`,
    kind: 'late',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: l.title,
    text: [greet(record, sender), l.line, '늦어져 죄송합니다. 그 사이 달라지는 것이 있으면 바로 말씀드리겠습니다.', '', '감사합니다.'].join('\n'),
    piece: { head: '진행 일정', lines: [l.line] },
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id: l.id },
    rank: 3.4,
  }
}

/** 만난 뒤 글을 며칠 안에 드렸나 */
const metSentWithin = (record: ClientOpsRecord, today: string, days: number): boolean =>
  Object.entries(record.notices ?? {}).some(([k, sent]) => k.startsWith('met:') && DAY.test(sent) && daysBetween(sent, today) >= 0 && daysBetween(sent, today) < days)

/** D-1134 만난 뒤 한 통(services/metLetter) — 보류 · 이탈로 옮긴 곳에는 내지 않는다 */
export function metNotice(record: ClientOpsRecord, today: string, sender: string, /** 약속 이름으로는 모르지만 사람이 이 고객께 드리겠다고 켰다 */ any = false): OutboundNotice | null {
  if (record.archivedAt || leftAs(record) || (contractStageOf(record.status) === 'pre' && (record.sales?.stage === 'hold' || record.sales?.stage === 'lost'))) return null
  const met = metToTell(record, today, any)
  if (!met) return null
  // D-1028 계약 첫 안내를 드릴 때면 그 글에 맡긴다 · 그 만남 뒤에 첫 안내를 드렸으면 그걸로 됐다(계약한 날 두 통이 가지 않게)
  if (startNotice(record, today, sender, '', false)) return null
  if (Object.entries(record.notices ?? {}).some(([k, v]) => k.startsWith('start:') && v >= met.on)) return null
  const uploaded = waitingUploads(record.id) > 0
  // 오늘 '잘 받았습니다' 를 드릴 것이 있으면 이 글에 같이 — 남은 서류를 두 글에서 따로 부탁하지 않는다
  const got = uploaded ? undefined : gotNotices(record, today, sender)[0]
  const gotMark = got?.mark.type === 'notice' ? got.mark : null
  // 전에 부탁한 서류를 오늘 다시 부탁할 때면 이 글에 같이(그 요청은 '다시 부탁한 날' 로 적힌다)
  const mine = new Set(promisedAt(record, met.on).map((r) => r.id))
  const again = gotMark ? [] : docsNotices(record, today, sender, mine).flatMap((n) => (n.mark.type === 'resend' ? [n.mark.reqId, ...(n.mark.more ?? [])] : []))
  const older = openRequests(record)
    .filter((r) => again.includes(r.id))
    .flatMap((r) => requestProgress(record, r, today).pending.map((x) => docSay(x.item.label)))
  const l = metLetter(record, today, { older: [...new Set(older)], uploaded, got: got?.piece?.lines, any })
  if (!l) return null
  const ids = [...l.told, ...(gotMark ? [gotMark.id, ...(gotMark.more?.ids ?? [])] : [])]
  const resend = gotMark ? [gotMark.resendReqId, ...(gotMark.more?.resend ?? [])].filter((x): x is string => !!x) : again
  const close = gotMark ? [gotMark.closeReqId, ...(gotMark.more?.close ?? [])].filter((x): x is string => !!x) : []
  return {
    key: `${record.id}|${l.id}`,
    kind: 'met',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: l.title,
    text: [greet(record, sender), ...l.lines, '', '궁금하신 점은 편하게 말씀해 주세요. 감사합니다.'].join('\n'),
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id: l.id, ...(ids.length || resend.length || close.length ? { more: { ids, resend, close } } : {}), ...(gotMark ? { answered: true as const } : {}) },
    ...(got?.todoId ? { todoId: got.todoId } : {}),
    ...(got?.moreTodoIds ? { moreTodoIds: got.moreTodoIds } : {}),
    // 오늘 약속(0) 다음 · 내일 약속(1) 앞
    rank: 0.5,
  }
}

/** D-1109 임원 임기 — 끝나기 30일 전 · 끝난 뒤 등기 확인(services/agm) */
function officerNotice(record: ClientOpsRecord, today: string, sender: string): OutboundNotice | null {
  const l = officerLetter(record, today)
  if (!l) return null
  return {
    key: `${record.id}|${l.ids[0]}`,
    kind: 'officer',
    clientId: record.id,
    companyName: record.companyName || '(이름 없음)',
    title: l.title,
    text: [greet(record, sender), ...l.lines, '', '감사합니다.'].join('\n'),
    phone: record.contactPhone ?? '',
    mark: { type: 'notice', id: l.ids[0], ...(l.ids.length > 1 ? { more: { ids: l.ids.slice(1), resend: [], close: [] } } : {}) },
    rank: 4.3,
  }
}
