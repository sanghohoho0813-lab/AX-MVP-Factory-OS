/**
 * D-1007 말로 약속 결과 — '○○ 방문 다녀왔어 · 미팅 끝났어 · 통화했어 · 미팅 취소됐어 · 방문 목요일로 미뤄졌어'.
 *
 * 말한 업체의 '다음 약속' 과 맞을 때만 약속 결과 창으로 잇는다(창은 고른 채 열리고, 저장은 사람이 누른다).
 *  - 맞는 할 일이 있으면 예전처럼 그 할 일이 먼저다(useTodoEdit) — 없을 때만 약속으로.
 *  - 했다는 말은 날짜가 된 약속만(앞날의 약속을 '했어요' 로 열지 않는다) · 통화했다는 말로 방문 약속을 닫지 않는다.
 *  - 하지 말라는 말 · 안 했다는 말 · 묻는 말은 받지 않는다.
 *  - D-1027 못 닿았다는 말('전화했는데 안 받으셔 · 방문했다가 못 만났어')은 '안 받으셨어요 · 못 만났어요' 를 고른 창으로 — 약속을 닫지 않는다.
 *  - 이름을 안 말했으면 오늘 약속이 하나뿐이고 · 다른 사람 이야기가 섞이지 않았고('세무사 만났어') · 그 시각이 지났을 때만.
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { apptDue, apptPath, tidyTime, type ApptOpen } from '../apptDue'
import { apptName, isCallAppt, isMeetingAppt } from '../apptKind'
import { missKindOf, workdayFrom } from '../missed'
import { dateOfTalk } from '../homeAsk/homeTalk'
import { withRelClock, type TodoCommandItem } from '../homeAsk/todoCommand'
import { isFirstCall } from '../leftWords'
import { askish, negated } from './spoken'
import { pastDateOf } from './writeCommand'

export type ApptClient = NamedClient & { nextAction?: string; nextActionDueDate?: string }
export interface ApptSaid {
  clientId: string
  open: ApptOpen
  path: string
  /** 업체 이름 */
  name: string
}

const NOUN = '방문|미팅|회의|면담|상담|통화|전화|약속'
const TAIL = '(?:어요|어|었어요?|음|네요?|습니다|다)?\\s*[.!~]*$'
const BRISK = '(?:잘\\s*|다\\s*|방금\\s*|지금\\s*|막\\s*)?'
const DID = new RegExp(`(?:${NOUN})(?:을|를|은|는|도)?\\s*${BRISK}(?:했|하고\\s*왔|마쳤|마치고\\s*왔|끝났|끝냈|보고\\s*왔|완료(?:했|됐|함)?)${TAIL}`)
const WENT = new RegExp(`(?:다녀왔|갔다\\s*왔|만났|만나고\\s*왔|뵙고\\s*왔|뵀|뵈었)${TAIL}`)
/** 만남 낱말과 '취소' 사이에는 조사 · 때 말만 — '방문 알림 취소 · 방문 완료 취소 · 미팅 준비 취소' 는 약속을 취소한 것이 아니다 */
const CANCELED = new RegExp(
  `(?:${NOUN})(?:\\s*(?:약속|일정|건))?\\s*(?:이|가|은|는|을|를|도)?\\s*(?:(?:갑자기|급하게|오늘|내일|당일에?|또|결국|그냥|다)\\s*)?(?:취소\\s*(?:됐|되었|됬|했|하셨|하재|하자|한대|된대|래|해|시켜)|안\\s*하기로\\s*했|펑크\\s*났|무산\\s*됐)`,
)
/** D-1014 '새봄푸드 연락드렸어' — 상담 신청의 첫 할 일('연락드리기')일 때만 */
const CONTACTED = new RegExp(`연락(?:을|은|도)?\\s*${BRISK}(?:했|드렸|주고받았)${TAIL}`)
const ELSEWHERE = /(?:세무사|회계사|노무사|법무사|변호사|변리사|관세사|은행|공단|기관|보증\s*재단|재단|보험사|진흥원|구청|시청|거래처|직원)[가-힣]{0,5}(?:한테|에게|에|께|이랑|랑|하고|과|와)\s*(?:\S+\s+)?(?:연락|통화|전화)/
const NOT_CALLED = /문자|카톡|카카오|메일|부재\s*중|부재중|안\s*받|못\s*받|(?:대표|사장|담당|이사|과장|부장|실장)[가-힣]{0,3}(?:이|가|께서)\s*(?:먼저\s*)?연락|먼저\s*연락/
/** 결과를 적겠다는 말('방문 결과 남겨 줘') — 창만 연다(무엇을 고를지는 사람이) */
const RESULT = new RegExp(`(?:${NOUN})(?:\\s*약속)?\\s*결과(?:를|는)?\\s*(?:좀\\s*)?(?:남겨|남길|적어|적을|기록|입력)`)
/** 만남에 딸린 일('미팅 자료 정리 · 방문 준비') — 약속 그 자체가 아니다 */
const SIDE = new RegExp(`(?:${NOUN})\\s*(?:자료|준비|메모|기록|정리|보고|알림|알람|장소|안내|비용|비|시간표|명단|녹음|요약|일지)`)
const ASKING = /(\?|언제|누구|어디|뭐|무슨|몇|얼마|어떻게|왜\s|할까|될까|(?:줘|주세요|줄래)\s*[.!~]*$)/
/**
 * 못 만났다는 이야기 — 만남이 이루어지지 않았다. '연구소 신청을 못 했대 · 지원금 못 받았대 · 대출 안 됐대 · 제안 계약하재' 같은 들은 말은 아니다:
 * 통화는 '전화 (안 · 못) 받' 처럼 바로 붙었거나 사이에 사람 · 까닭만 있을 때만 · '안' 은 낱말의 끝 글자가 아닐 때만 · '안 나왔다 · 출장 중' 은 사람이 앞에 있을 때만 ·
 * '못 봤어' 는 바로 앞에서 본 것이 서류 · 물건이 아닐 때만('재무제표는 못 봤어' 는 만난 이야기다).
 */
const WHO = '(?:대표|사장|담당|이사|부장|과장|실장|팀장)[가-힣]{0,4}'
const NOT_MET = new RegExp(
  [
    `(?:통화|전화)\\s*(?:했|드렸|걸었)(?:는데|더니|지만)\\s*(?:계속\\s*)?(?:안|못)\\s*받`,
    `(?:통화|전화)(?:을|를|가|이|는|도)?\\s*(?:안|못)\\s*(?:받|됐|되|돼)`,
    `전화\\s*(?:했|드렸|걸었)(?:는데|더니|지만)\\s*(?:${WHO}\\s*)?(?:(?!자격|요건|조건|부족|심사|서류|신청)[가-힣\\s]{1,12}(?:서|라)\\s*)?(?:계속|또|아직)?\\s*(?:안|못)\\s*받`,
    `(?:안|못)\\s*통화|통화\\s*중이|연결(?:이|은)?\\s*안`,
    `못\\s*(?:만나|만났|만난|뵙|뵈|뵀)`,
    `못\\s*갔(?!대|다)`,
    `(?:${NOUN})(?:은|는|을|를)?\\s*못\\s*(?:했|하|해|가)`,
    `(?<![가-힣])안\\s*(?:계시|계셔|계셨|계신|오셔|오셨|만나|만났)`,
    `${WHO}\\s*안\\s*(?:나오|나왔)`,
    `(?:${WHO}|(?<!통화\\s*했)(?:는데|더니|지만))\\s*(?:출장|외근|휴가)\\s*(?:중|가)`,
    `헛걸음|자리에\\s*없|부재\\s*중|아무도\\s*(?:없(?!대|다)|안\\s*계)|문(?:이|을|은)?\\s*(?:닫혀|닫았(?!대|다)|잠겨|잠겼)|(?:전화기|핸드폰|휴대폰|폰)(?:이|가|은|는)?\\s*꺼(?:져|졌)`,
  ].join('|'),
)
/** '못 봤어' 의 바로 앞 낱말 — 사람이거나 까닭('바빠서 · 외근 중이라') · 만남 낱말이면 못 만난 것 */
const NOT_SEEN = new RegExp(`(?:${WHO}|(?:대표님\\s*)?얼굴(?:도|을|은)?|[가-힣]{1,8}(?:서|라)|(?:${NOUN}|찾아)[가-힣]{0,3}(?:는데|더니|지만|다가))\\s*(?:결국\\s*|또\\s*|잠깐도\\s*)?못\\s*(?:보고|봤|봐)`)
const SEEN_THING = /(?:자료|서류|제표|명부|증명서|계약서|견적서|통장|장부|시설|공장|설비|기계|장비|현장|정관|등본|도면|제품|소개서)(?:을|를|은|는|이|가|도)?\s*(?:[가-힣]{1,8}(?:서|라)\s*)?못\s*(?:보고|봤|봐)/
/** 그래도 만난 사람이 있다('대표님 출장 중이라 이사님 만났어 · 통화 중이라 기다렸다가 얘기했어') — 직원만 만난 것은 못 만난 쪽으로 둔다 */
const MET = /(?<!못\s?|안\s?|직원만\s?|직원이랑만\s?)(?:만났|뵀|뵈었|뵙고\s*왔|얘기했|이야기했|얘기\s*나눴|이야기\s*나눴|상담했)(?!대|다)/
/** '못 만났다' 고 분명히 말했으면 다른 사람과 이야기했어도 닫지 않는다(헷갈리면 닫지 않는 쪽) */
const MISSED = /못\s*(?:만나|만났|만난|뵙|뵈|뵀)/
/** '안 받으면 문자 보내' — 아직 걸지 않은 이야기다 */
const IF_NOT = /(?:안|못)\s*(?:받|되|돼|계시|계|만나|뵈)(?:으시|시)?(?:으면|면)|(?:받|되)지\s*(?:않|못)으?(?:시)?(?:으면|면)/
/** 안 받으셨다가 나중에 이야기가 됐다('안 받다가 나중에 통화했어 · 안 받으시더니 전화 왔어') */
const REACHED_LATER = /(?:안|못)\s*받.*(?:통화(?:를|도)?\s*(?:했|됐|됨|함)|(?:전화|연락)(?:가|이)?\s*(?:왔|옴|주셨|주심)|(?:나중에|결국|다시|이따가?)\s*(?:\S+\s+)?받으?셨)/
/** 아직 걸지 못했다('전화 못 했어') — 안 받으신 것이 아니다 */
const COULD_NOT_CALL = /(?:통화|전화|연락)(?:을|를|은|는|도)?\s*(?:아직\s*)?못\s*(?:했|하|해|드|걸)/
/** 걸었는데 이야기를 못 했다('전화했는데 통화 못 했어 · 안 받으셔서 통화를 못 했어') — 이건 걸어 본 것이다 */
const DID_CALL = /(?:전화|통화|연락)(?:를|을)?\s*(?:했|드렸|걸었|해\s*봤|시도했)(?:는데|지만|더니|으나)|(?:안|못)\s*받/
const notCalledYet = (t: string): boolean => COULD_NOT_CALL.test(t) && !DID_CALL.test(t)
const notMet = (t: string): boolean => !IF_NOT.test(t) && (MISSED.test(t) || (!REACHED_LATER.test(t) && notMetSaid(t)))
const notMetSaid = (t: string): boolean => !MET.test(t) && (NOT_MET.test(t) || (NOT_SEEN.test(t) && !SEEN_THING.test(t)))
const PUT_OFF = /미루|미뤄|미룬|미뤘|연기(?:하|됐|해|했|되)|취소|펑크|무산|바꾸(?:자|재|기로)/g
/** 그 만남을 미루자 · 취소하자는 이야기인가 — '계약은 다음 달로 미루재' 처럼 다른 것을 미룬 말은 아니다 */
function putOff(memo: string): boolean {
  for (const m of memo.matchAll(PUT_OFF)) {
    const topic = [...memo.slice(Math.max(0, m.index - 24), m.index).matchAll(/([가-힣A-Za-z0-9]+)(?:은|는|을|를)\s/g)].pop()?.[1] ?? ''
    if (!topic || new RegExp(`${NOUN}|날짜|시간|일정|대표|사장`).test(topic)) return true
  }
  return false
}

/** 날을 콕 집지 않은 지난 이야기 — 오늘 약속이 아니다 */
const EARLIER = /지난\s*(?:주|달|번)|저번|(?:며칠|얼마)\s*전|예전/
/**
 * '지난주 · 저번 주 · 지지난주 · 지난달에 방문했는데' — 약속한 날이 그 기간 안일 때만 그 약속이다(이번 주 약속이 밀려 있어도 지난주 이야기로 닫지 않는다).
 * 만남 말 바로 앞에 붙은 때만 본다(사이에는 업체 이름 · '잠깐' 같은 말 두 낱말까지) — '지난달 매출 5억 찍었대 방문했는데' 의 지난달은 매출 이야기다.
 */
const PAST_SPAN = /(지지난|저저번|지난|저번)\s*(주|달)(?:에|에는|엔)?\s*(?:[월화수목금토일]요일(?:에|날)?\s*)?(?:(?!\S*(?:이|가|은|는|을|를|대|래|서|고|억|만)\s)\S{1,14}\s+){0,2}$/
function outsidePast(lead: string, date: string, today: string): boolean {
  const m = PAST_SPAN.exec(lead)
  if (!m) return false
  const back = /지지난|저저번/.test(m[1]) ? 2 : 1
  if (m[2] === '달') {
    const d = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - back, 1))
    return date.slice(0, 7) !== d.toISOString().slice(0, 7)
  }
  const monday = new Date(`${today}T00:00:00Z`)
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7) - 7 * back)
  const from = monday.toISOString().slice(0, 10)
  monday.setUTCDate(monday.getUTCDate() + 7)
  return !(date >= from && date < monday.toISOString().slice(0, 10))
}

/** 말한 차수('2차 미팅했어')와 적어 둔 약속의 차수가 다르면 그 약속이 아니다 */
const nthOf = (t: string): string => /([1-9])\s*차/.exec(t)?.[1] ?? ''

/** 말한 만남과 적어 둔 약속이 같은 갈래인가 — 통화는 통화끼리 · 방문 · 미팅 · 상담은 대면끼리 · 말한 낱말이 약속 글에 그대로 있으면 언제나 */
export function apptFits(text: string, rawAppt: string): boolean {
  // D-1014 상담 신청의 첫 할 일('상담 신청 — 연락드리기 · 첫 통화')은 통화했다 · 상담했다는 말로 닫힌다
  if (isFirstCall(rawAppt)) return /통화|전화|상담|연락/.test(text)
  const appt = rawAppt
  const [said, kept] = [nthOf(text), nthOf(appt)]
  if (said && kept && said !== kept) return false
  const nouns = text.match(new RegExp(NOUN, 'g')) ?? []
  if (nouns.some((n) => n !== '약속' && appt.includes(n))) return true
  const call = nouns.some((n) => n === '통화' || n === '전화')
  if (call) return isCallAppt(appt)
  return isMeetingAppt(appt)
}

const has = (c: ApptClient): boolean => !!(c.nextAction ?? '').trim()

/** 이름 없이 한 말 — 만남 · 때 · 끝맺음 말을 다 빼고도 남는 낱말이 있으면('세무사 만났어 · 은행 다녀왔어 · 어제 미팅했어') 그 업체 이야기로 보지 않는다 */
const PLAIN_WORDS =
  /방문|미팅|회의|면담|상담|통화|전화|약속|일정|결과|[1-9]\s*차|오늘|방금|아까|지금|대표님|대표|사장님|담당자님?|거기|그\s*업체|그쪽|취소|안\s*하기로|펑크|무산|갑자기|급하게|당일에?|결국|완료|다녀왔|갔다\s*왔|만나고\s*왔|뵙고\s*왔|만났|뵀|뵈었|보고\s*왔|하고\s*왔|마치고\s*왔|마쳤|끝났|끝냈|했|됐|되었|하셨|났|함|하재|하자|한대|된대|시켜|남겨|남길|적어|적을|기록|입력|해|줘|주세요|게|어요|어|었|음|네요?|습니다|막|잘|다|좀|(?:을|를|은|는|이|가|도|랑|하고|께|에)(?=\s|$)|[\s.!~]/g
const plainOnly = (t: string): boolean => t.replace(PLAIN_WORDS, '') === ''

/** 어느 업체의 약속인가 — 이름을 말한 업체 하나 · 골라 둔 업체 · 아무 말이 없으면 오늘 약속이 하나뿐일 때만 그 업체 */
function whose(t: string, clients: readonly ApptClient[], aliases: Readonly<Record<string, string>>, focusId: string | null, today: string): { c: ApptClient; named: boolean } | null {
  const ids = findClients(t, clients, aliases)
  if (ids.length > 1) return null
  if (ids[0]) {
    const c = clients.find((x) => x.id === ids[0])
    return c ? { c, named: true } : null
  }
  if (focusId) {
    const c = clients.find((x) => x.id === focusId)
    return c ? { c, named: false } : null
  }
  const todays = clients.filter((c) => !c.archivedAt && has(c) && c.nextActionDueDate === today && apptFits(t, c.nextAction ?? ''))
  return todays.length === 1 && t.length <= 20 ? { c: todays[0], named: false } : null
}

export function apptSaid(
  text: string,
  clients: readonly ApptClient[],
  aliases: Readonly<Record<string, string>> = {},
  focusId: string | null = null,
  today = '',
  moved?: { date?: string; time?: string },
  /** 지금 몇 분 — 이름을 안 말한 '방문했어' 는 약속 시각이 지났을 때만(모르면 하루 끝으로 본다) */
  nowMin = 24 * 60,
): ApptSaid | null {
  const clockNow = nowMin < 24 * 60 ? nowMin : undefined
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 4 || t.length > 60 || !today || SIDE.test(t)) return null
  // '취소해 줘 · 결과 남겨 줘' 는 창만 연다(저장은 사람이) — 시키는 말끝도 받는다
  const quiet = !/(\?|언제|누구|어디|뭐|무슨|몇|얼마|어떻게|왜\s|할까|될까)/.test(t) && !negated(t) && !askish(t)
  const cancel = !moved && quiet && CANCELED.test(t)
  const result = !moved && !cancel && quiet && RESULT.test(t)
  if (!moved && !cancel && !result && (ASKING.test(t) || askish(t))) return null
  // '방문했다가 못 만났어 · 전화했는데 안 받아' — 닿지 못했다(D-1027 못 만난 것으로 고른 창 — 저장은 사람이)
  const missed = !moved && !cancel && !result && notMet(t) && new RegExp(`(?:${NOUN})`).test(t)
  let open: ApptOpen | null = moved ? 'moved' : cancel ? 'canceled' : result || missed ? '1' : (!negated(t) || REACHED_LATER.test(t)) && (DID.test(t) || WENT.test(t) || CONTACTED.test(t)) ? 'done' : null
  if (!open) return null
  const w = whose(t, clients, aliases, focusId, today)
  if (!w || !has(w.c)) return null
  const appt = w.c.nextAction ?? ''
  // 업체가 아닌 곳과 한 이야기('세무사랑 통화했어 · 은행에 연락했어')는 이 약속이 아니다
  if (open === 'done' && ELSEWHERE.test(t)) return null
  const contacted = open === 'done' && CONTACTED.test(t) && !DID.test(t) && !WENT.test(t)
  if (contacted) {
    if (!isFirstCall(appt)) return null
    // 문자만 남겼거나 그쪽에서 먼저 연락한 것 — 통화했다고 적지 않고 창만 연다(무엇으로 적을지는 사람이)
    if (NOT_CALLED.test(t)) open = '1'
  } else if (!apptFits(t, appt)) {
    // 첫 통화 전인데 바로 만났다('○○ 방문했어') — 창만 연다
    if (!isFirstCall(appt) || !w.named) return null
    if (open === 'done') open = '1'
  }
  const { c } = w
  const date = c.nextActionDueDate ?? ''
  // 말한 것과 적어 둔 약속이 같은 갈래일 때만 골라 준다(방문 약속인데 '전화했는데 안 받아' 면 창만)
  const again = missed && open === '1' && !notCalledYet(t) && apptFits(t, appt) && missKindOf(apptName(appt)) ? retryWhen(t, today, clockNow) : null
  if (again !== null) open = 'missed'
  if (!w.named && open !== 'moved' && !plainOnly(t)) return null
  if ((open === 'done' || open === '1' || open === 'missed') && !(date !== '' && date <= today)) return null
  if (!w.named && open === 'done' && !apptDue(date, c.nextAction ?? '', today, nowMin)) return null
  // 옮기라는 말은 무엇을 옮길지(방문 · 미팅 …) 말했을 때만 — '○○ 목요일로 옮겨 줘' 만으로 약속을 짚지 않는다
  if (open === 'moved' && !new RegExp(NOUN).test(t)) return null
  return { clientId: c.id, open, path: apptPath(c.id, open, open === 'missed' && again ? (again.date ? again : undefined) : moved), name: c.companyName }
}

/**
 * '전화했는데 안 받아 내일 오후 3시에 다시 걸게' 의 때 — 못 닿았다는 말 뒤에 나온 것만(앞의 '오늘 · 어제' 는 건 날이다).
 * '이따 4시에 · 오후에 · 30분 뒤에 다시 걸게' 는 오늘. 말하지 않았으면 date ''.
 */
function retryWhen(t: string, today: string, nowMin?: number): { date: string; time?: string } {
  const tail = withRelClock(/(?:안|못)\s*(?:받|만나|만났|계시|계셔|계셨|뵀|뵈|봤|됐|돼|되|했)\S*\s+(.+)$/.exec(t)?.[1] ?? '', nowMin)
  if (!tail) return { date: '' }
  const said = /(?:(?:오전|오후|아침|점심|저녁|밤)\s*)?\d{1,2}\s*시(?:\s*(?:반|\d{1,2}\s*분))?/.exec(tail)?.[0] ?? ''
  const time = said ? tidyTime(said) : ''
  const d = dateOfTalk(tail, today)
  if (d && d > today) return { date: d, ...(time ? { time } : {}) }
  const again = /다시|걸|전화|연락|해\s*볼/.test(tail)
  return again && (time || /이따|오늘|오후|저녁/.test(tail)) ? { date: today, ...(time ? { time } : {}) } : { date: '' }
}

/**
 * D-1027 적어 둔 약속 없이 건 전화를 안 받으셨다('우일산업 전화했는데 안 받아') → 다시 걸 할 일 한 줄(판에서 한 번 누르게).
 * 예전에는 AI 로 넘어가 아무것도 남지 않았다. 업체를 짚은 말만 · 세무사 · 은행 이야기는 아니다.
 */
export function missedCallTodo(text: string, clients: readonly ApptClient[], aliases: Readonly<Record<string, string>> = {}, today = '', nowMin?: number): TodoCommandItem | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 6 || t.length > 60 || !today || ASKING.test(t) || askish(t) || SIDE.test(t) || ELSEWHERE.test(t)) return null
  if (!/통화|전화/.test(t) || !notMet(t) || notCalledYet(t)) return null
  const ids = findClients(t, clients, aliases)
  const c = ids.length === 1 ? clients.find((x) => x.id === ids[0]) : null
  if (!c || c.archivedAt) return null
  const when = retryWhen(t, today, nowMin)
  return { content: `${when.time ? `${when.time} ` : ''}${c.companyName} 다시 전화하기`, date: when.date || workdayFrom(addDay(today)), daily: false, kind: 'work', clientId: c.id }
}
function addDay(day: string): string {
  const d = new Date(`${day}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/**
 * 만나고 온 말 한 마디(D-919) 속의 만남이 적어 둔 약속인가 — 그 약속을 '했어요' 로 닫을 날(말한 날 · 없으면 약속한 날).
 * 맨 앞의 만남 말('통화했는데 …' 의 통화)만 약속과 견준다 — 뒤에 나온 만남('… 방문은 다음 주로')은 앞으로의 이야기다.
 * 못 만났다 · 미루자 · 취소했다가 들어 있으면 닫지 않는다(말은 기록으로만 남는다).
 * 아직 그 시각 전인 오늘 약속 · 약속한 날보다 앞서 만난 이야기('지난주에 방문했는데')도 그 약속이 아니다.
 */
export function apptInMemo(memo: string, record: ApptClient, today: string, nowMin = 24 * 60): { doneOn: string } | null {
  const date = record.nextActionDueDate ?? ''
  if (!has(record) || !date || !apptDue(date, record.nextAction ?? '', today, nowMin) || notMet(memo) || putOff(memo)) return null
  const met = new RegExp(`(?:[1-9]\\s*차\\s*)?(?:${NOUN})(?:을|를|은|는|도)?\\s*(?:했|하고\\s*[왔옴]|끝났|끝냈|마쳤|마치고|나눴|다녀)|만났|만나고|다녀\\s*왔|갔다\\s*왔|뵙고|뵀|뵈었|들렀`).exec(memo)
  if (!met || !apptFits(met[0], record.nextAction ?? '')) return null
  const lead = memo.slice(0, met.index)
  const said = /오늘|방금|아까/.test(lead) ? today : (pastDateOf(lead, today)?.date ?? '')
  if (said ? said < date : (date === today && EARLIER.test(lead)) || outsidePast(lead, date, today)) return null
  return { doneOn: said && said <= today ? said : date }
}
