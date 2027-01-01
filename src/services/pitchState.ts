/**
 * D-971 기존 고객에게 제안한 뒤 — 지금 어디까지 왔나(규칙 계산 · AI 아님).
 *
 * 대표(2026-12-16): "컨설턴트가 기존 고객사를 다시 살펴보고 왜 지금 연락해야 하는지 · 무엇을 확인 · 제안할지 · 그다음 무엇을 할지를
 *                    빠르게 판단하고 실행할 수 있게 — 이미 처리한 제안이 되풀이해 나타나지 않게."
 *
 * 새 표 · 새 칸을 만들지 않는다. 읽는 것은 이미 있는 기록 둘뿐이다:
 *   ① 업체 기록의 진단서 기록(diagnosisGiven — [인쇄] · [카톡 요약] 을 누른 때 · 그때 판정이 같이 남는다)
 *   ② 그때 저절로 넣는 '전달 · 반응 확인' 할 일(업무 일기 할 일 · 그 업체 · service_key 'pitch:follow')
 *
 * 단계(오늘 화면이 이 차례로 줄을 세운다):
 *   fresh    뽑은 뒤 새로 추천할 것이 생김 — 다시 드릴 때(판정 견주기는 improvedSinceGiven 그대로)
 *   follow   확인할 날이 됐거나 지남(열린 할 일의 기한 ≤ 오늘) · 또는 확인 기록이 한 번도 없음(한 달 안)
 *   new      아직 제안 전(진단서 기록 없음)
 *   waiting  확인할 날이 아직 안 옴 — 오늘 줄에서 내린다(팀장 화면 보기에서는 '담당자 화면에서 보여요')
 *   settled  사람이 전달 · 반응 확인을 끝냄(checked) · 또는 확인 기록 없이 한 달이 넘음(checked 아님 — 따로 센다) — 오늘 줄에서 내린다
 *
 * 끝내기는 사람이 한다 — 확인 할 일을 끝내면(오늘 · 일정 · 말 어디서든) settled 가 된다. 저절로 보내거나 끝내지 않는다.
 *
 * D-974 인쇄 · 복사만으로 '고객이 받았다' 고 확정하지 않는다.
 *   - 기록(diagnosisGiven)이 아는 것은 '인쇄했다 · 요약을 복사했다' 뿐이다 — 글도 그렇게 쓴다('오늘 진단서 인쇄 — 12/19 에 전달 · 반응 확인').
 *   - 전달 · 반응을 확인했다는 것은 사람이 그 할 일을 끝냈을 때만(끝낸 때가 인쇄 · 복사한 때보다 뒤) → 'settled · checked'.
 *   - 확인 기록이 한 번도 없는 진단서(이 기능 전에 뽑은 것 · 할 일을 못 넣은 것)는 한 달 동안 '확인 기록이 없어요' 로 줄에 올린다
 *     (조용히 '끝난 것' 으로 내리지 않는다). 한 달이 지나면 줄에서 내리되 '확인 기록 없음' 으로 따로 센다.
 *   - 같은 길을 맞는 공고 알림(지원사업 문구 복사 · 한 장 인쇄)도 쓴다 — service_key 'pitch:grants'.
 *
 * D-975 확인한 '반응' 을 그 자리에서 남긴다 — 관심 있음 · 보류 · 필요 없음 · 아직 전달 전.
 *   - 반응은 업무 일기 메모 한 줄(service_key 'pitch:reply')이고, 다음 할 일은 보통 할 일 한 줄('pitch:next')이다. 새 표 · 새 칸 0.
 *   - 반응은 **보여 주기만** 한다(상태 줄 끝 '· 관심 있음'). 단계 · 줄 차례는 반응으로 가르지 않는다 —
 *     '보류' 를 시스템 상태로 만드는 것은 대표 결정이다(다시 연락할 날은 할 일의 기한일 뿐).
 *   - '아직 전달 전' 은 확인한 것이 아니다 — 확인 할 일의 기한만 옮긴다(확인함으로 읽히지 않는다).
 *
 * D-1011 영업 관리에서 고객에게 나간 제안(견적 전달 · 검토 중 …)도 같은 길 — service_key 'pitch:offer' · 3일 뒤 '영업 제안 반응 확인'.
 */
import type { DiagnosisGiven } from '../types/clientOps'
import { improvedSinceGiven } from './diagnosisGiven'
import { localDateOf } from '../lib/appClock'

/** 반응 확인 할 일의 표시 — 업무 일기 service_key(업무 종류로 보이지 않는 값 · 맡긴 일 'goal:…' 과 같은 꼴) */
export const PITCH_FOLLOW_KEY = 'pitch:follow'
/** D-974 맞는 공고를 알린 뒤의 반응 확인 할 일 */
export const GRANT_FOLLOW_KEY = 'pitch:grants'
/** D-1011 영업 관리에서 고객에게 나간 제안(상품 · 제안 화면에서 저장)의 반응 확인 할 일 */
export const OFFER_FOLLOW_KEY = 'pitch:offer'
/** D-1086 끝내는 것이 곧 '고객 반응을 확인했다' 는 기록이 되는 할 일 — 여럿을 한꺼번에 끝낼 때는 뺀다 */
export const isReplyTodo = (e: { serviceKey?: string | null }): boolean => [PITCH_FOLLOW_KEY, GRANT_FOLLOW_KEY, OFFER_FOLLOW_KEY].includes(e.serviceKey ?? '')
/** 무엇에 대한 반응인가 — 맞춤 진단서 · 맞는 공고 안내 · 영업 제안 */
export type PitchKind = 'diag' | 'grants' | 'offer'
/** D-975 확인한 반응 메모(업무 일기 메모 한 줄) · 반응 뒤의 다음 할 일 */
export const PITCH_REPLY_KEY = 'pitch:reply'
export const PITCH_NEXT_KEY = 'pitch:next'

/** 고객의 반응 — yes 관심 있음 · later 보류(나중에) · no 필요 없음 · unsent 아직 전달 전(확인한 것이 아니다) */
export type PitchReply = 'yes' | 'later' | 'no' | 'unsent'
export const PITCH_REPLIES: readonly PitchReply[] = ['yes', 'later', 'no', 'unsent']
export const PITCH_REPLY_LABEL: Record<PitchReply, string> = { yes: '관심 있음', later: '보류', no: '필요 없음', unsent: '아직 전달 전' }
/** 확인 기록이 없는 진단서를 며칠 동안 줄에 올릴지 — 그 뒤에는 '확인 기록 없음' 으로 세기만 */
export const PITCH_UNCHECKED_DAYS = 30
/** 인쇄 · 복사한 뒤 며칠 뒤에 전달 · 반응을 확인할지 — 서류 요청의 '받았는지 확인'(3일)과 같게 */
export const PITCH_FOLLOW_DAYS = 3

/** 기기마다 시계가 조금 다를 수 있다 — 이만큼은 같은 때로 본다 */
export const CLOCK_SLACK_MS = 10 * 60_000

export type PitchStage = 'fresh' | 'follow' | 'new' | 'waiting' | 'settled'

/** D-1011 영업 제안을 며칠 전 것까지 '제안했다' 로 말할지 */
export const OFFER_RECENT_DAYS = 90

/** D-1002 제안을 마친 업체를 곧 넘는 문턱 때문에 다시 줄에 올리는 앞날 수(문턱 날이 이 안이면) */
export const PITCH_SOON_REOPEN_DAYS = 60

/** 추천 칩에 실린 '지금 연락할 까닭'(올해 신청이 열림 · 해가 바뀌어 다시 낼 수 있음 — 카드의 now 그대로) */
export const nowOfChips = (chips: readonly { now?: string }[]): string => chips.find((c) => c.now)?.now ?? ''

/** D-999 추천 칩에 실린 곧 넘는 문턱 가운데 가장 이른 것(카드의 soon 그대로 — 오늘 줄 · 업체 화면 · AI 한 장이 같이 쓴다) */
export function soonOfChips(chips: readonly { soon?: { on: string; why: string } }[]): { on: string; why: string } | undefined {
  return chips.flatMap((c) => (c.soon ? [c.soon] : [])).sort((a, b) => a.on.localeCompare(b.on))[0]
}

/** 오늘 줄 차례 — 작을수록 먼저 */
export const PITCH_ORDER: Record<PitchStage, number> = { fresh: 0, follow: 1, new: 2, waiting: 3, settled: 4 }

/** 지금 손댈 것이 있는 단계인가(오늘 줄에 올린다) */
export const pitchActionable = (stage: PitchStage): boolean => PITCH_ORDER[stage] <= PITCH_ORDER.new

/** 업무 일기 한 줄에서 여기서 읽는 칸만 */
export interface PitchEntry {
  id: string
  entryType: string
  serviceKey?: string | null
  clientId: string | null
  dueDate: string
  completed: boolean
  /** 끝낸 때(ISO) — 인쇄 · 복사한 때보다 뒤면 '전달 · 반응을 확인함' */
  completedAt?: string | null
  /** D-975 반응 메모를 읽을 때만 — 글 · 적은 날 · 적은 때 */
  content?: string
  entryDate?: string
  createdAt?: string
}

export interface PitchState {
  stage: PitchStage
  /** 마지막으로 드린 날(YYYY-MM-DD) · 드린 적 없으면 '' */
  givenOn: string
  /** 드린 뒤 지난 날 수(드린 적 없으면 0) */
  days: number
  /** 드린 뒤 새로 추천할 수 있게 된 모듈 이름 */
  fresh: string[]
  /** 열려 있는 반응 확인 할 일(가장 이른 것) */
  follow: { id: string; dueDate: string } | null
  /** 사람이 전달 · 반응을 확인했다(그 할 일을 인쇄 · 복사한 뒤에 끝냄). settled 인데 false 면 '확인 기록 없이 오래된 것' */
  checked: boolean
  /** D-975 가장 최근에 남긴 반응('관심 있음' · '보류' · '필요 없음' · 없으면 '') — 보여 주기만 한다(단계를 가르지 않는다) */
  reply: string
  /** 무엇을 언제 했나 — '12/14 진단서 인쇄'(뽑은 적 없으면 '') */
  did: string
  /** 화면에 쓸 한 줄 — 왜 지금인가 */
  text: string
}

const DAY = /^\d{4}-\d{2}-\d{2}$/
const md = (day: string) => (DAY.test(day) ? `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))}` : '')
const utc = (day: string) => Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10))

/** 'YYYY-MM-DD' 에 n 일 */
export function pitchAddDays(day: string, n: number): string {
  return DAY.test(day) ? new Date(utc(day) + n * 86_400_000).toISOString().slice(0, 10) : ''
}

export const isPitchFollow = (e: Pick<PitchEntry, 'entryType' | 'serviceKey'>, key: string = PITCH_FOLLOW_KEY): boolean => e.entryType === 'follow_up' && e.serviceKey === key

/** 이 업체의 반응 확인 할 일(열린 것 · 기한 이른 순 — 기한 없는 것은 뒤) */
export function openPitchFollows<T extends PitchEntry>(journal: readonly T[], clientId: string, key: string = PITCH_FOLLOW_KEY): T[] {
  return journal
    .filter((e) => isPitchFollow(e, key) && e.clientId === clientId && !e.completed)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
}

/**
 * 진단서를 뽑은 뒤 넣을 할 일 한 줄 — 무엇을 제안했는지(셋까지)를 같이 적는다. 이름 · 금액 · 판정 숫자는 넣지 않는다.
 * '전달' 도 확인할 것이다 — 인쇄 · 복사만으로 받았다고 보지 않는다.
 */
export function pitchFollowText(picks: readonly string[]): string {
  const names = picks.map((p) => p.trim()).filter(Boolean).slice(0, 3)
  return `맞춤 진단서 전달 · 반응 확인${names.length ? ` — 제안: ${names.join(' · ')}` : ''}`
}

const GRANT_FOLLOW_HEAD = '맞는 공고 안내 전달 · 반응 확인'
const cutTitle = (t: string): string => {
  const one = t.replace(/\s+/g, ' ').trim()
  return one.length > 40 ? `${one.slice(0, 39)}…` : one
}

/**
 * D-974 맞는 공고를 알린 뒤 넣을 할 일 한 줄 — 첫 공고 이름 + '외 n건'. 금액 · 판정은 넣지 않는다.
 * prev(열려 있는 그 할 일의 글)를 주면:
 *   - 같은 묶음을 또 알린 것(첫 이름 · 건수가 같다 · 문구 복사 뒤 한 장 인쇄)이면 글 그대로 — 누를 때마다 건수가 불어나지 않는다.
 *   - 다른 공고가 더해졌으면 '첫 이름 외' — 앞 묶음과 겹치는지 글만으로는 알 수 없어 건수를 세지 않는다(틀린 숫자를 적지 않는다).
 *   - 사람이 고쳐 쓴 글(머리말이 다르다)은 덮지 않는다.
 * 무엇을 알렸는지 전부는 그 업체 지원사업 카드의 보낸 기록에 있다.
 */
export function grantFollowText(titles: readonly string[], prev = ''): string {
  const now = [...new Set(titles.map(cutTitle).filter(Boolean))]
  const fresh = now.length ? `${GRANT_FOLLOW_HEAD} — ${now[0]}${now.length > 1 ? ` 외 ${now.length - 1}건` : ''}` : GRANT_FOLLOW_HEAD
  if (!prev.trim()) return fresh
  if (prev === GRANT_FOLLOW_HEAD) return fresh
  if (!prev.startsWith(`${GRANT_FOLLOW_HEAD} — `)) return prev
  if (!now.length) return prev
  const tail = prev.slice(GRANT_FOLLOW_HEAD.length + 3)
  const counted = /^(.*) 외 (\d+)건$/.exec(tail)
  const loose = !counted && tail.endsWith(' 외')
  const first = counted ? counted[1] : loose ? tail.slice(0, -2) : tail
  const had = counted ? Number(counted[2]) + 1 : loose ? Number.POSITIVE_INFINITY : 1
  if (now[0] === first && (now.length === had || now.length === 1)) return prev
  return `${GRANT_FOLLOW_HEAD} — ${first} 외`
}

/** 공고 확인 할 일의 글에서 알린 공고 이름 — '첫 이름' 또는 '첫 이름 외 n건'('외' 까지 그대로 · 우리가 적은 꼴이 아니면 []) */
export function grantFollowNames(content: string): string[] {
  if (!content.startsWith(`${GRANT_FOLLOW_HEAD} — `)) return []
  const tail = content.slice(GRANT_FOLLOW_HEAD.length + 3).trim()
  return tail ? [tail] : []
}

/** D-1065 확인 할 일에 적힌 공고의 마감일 — 이름이 글자 그대로 같은 공고가 하나뿐일 때만(여럿을 알렸거나 모르면 '') */
export function grantFollowCloses(content: string, notices: readonly { title: string; applyEnd: string; deadlineKind: string }[]): string {
  const name = grantFollowNames(content)[0] ?? ''
  if (!name || / 외(?: \d+건)?$/.test(name)) return ''
  const hit = notices.filter((n) => cutTitle(n.title) === name)
  return hit.length === 1 && hit[0].deadlineKind !== 'always' && /^\d{4}-\d{2}-\d{2}$/.test(hit[0].applyEnd) ? hit[0].applyEnd : ''
}

/**
 * D-1065 '(공고) 신청 준비 — 자격 · 서류 확인' 할 일이 이번 저장으로 끝난 일인가 — 그 공고의 신청 건이 준비 중에서 접수 · 결과 · 포기로 넘어갔을 때만.
 * 예전에는 접수까지 마쳤는데도 이 할 일이 '늦음' 으로 남았다. 사람이 고쳐 쓴 글은 건드리지 않는다.
 */
export function applyPrepSettled(content: string, before: readonly { id: string; programName: string; status: string }[], after: readonly { id: string; status: string }[]): boolean {
  const name = /^(.+) 신청 준비 — 자격 · 서류 확인$/.exec(content.trim())?.[1] ?? ''
  if (!name) return false
  const prep = (s: string) => s === 'watching' || s === 'preparing'
  // 할 일에는 잘린 이름만 남는다 — 앞이 같은 공고('… 1차 · 2차')를 둘 준비 중이면 어느 것인지 몰라 끝내지 않는다
  const mine = before.filter((a) => prep(a.status) && cutTitle(a.programName) === name)
  if (mine.length !== 1) return false
  // 신청 건을 지웠어도 더 준비할 것이 없다
  const now = after.find((a) => a.id === mine[0].id)
  return !now || !prep(now.status)
}

/** D-1096 여쭙고 나서 남기는 할 일 — 신청 건마다 한 줄 */
export const planAskKey = (appId: string): string => `grant:plan:${appId}`
export const planAskTodo = (programName: string): string => `신청서에 쓸 답 받기 — ${programName.trim() || '신청 건'}`

export function needsPitchFollow(journal: readonly PitchEntry[], clientId: string, key: string = PITCH_FOLLOW_KEY): boolean {
  return openPitchFollows(journal, clientId, key).length === 0
}

/**
 * 드린 뒤 '반응 확인' 할 일을 어떻게 할까 — 넣기 · 기한 옮기기 · 그대로.
 *   열린 것이 없으면 새로(add) · 열린 것이 있는데 기한 · 글이 이번에 드린 것과 다르면 그 줄을 고친다(move — 밀린 채 다시 드리면 드린 날부터 다시 3일) · 같으면 그대로(keep).
 * 같은 날 인쇄 · 카톡 요약을 다 눌러도 한 줄이다.
 */
export function pitchFollowPlan(
  open: (Pick<PitchEntry, 'id' | 'dueDate'> & { content?: string }) | null,
  givenDay: string,
  content: string,
): { act: 'add' | 'move' | 'keep'; due: string; content: string } {
  const due = pitchAddDays(givenDay, PITCH_FOLLOW_DAYS)
  if (!open) return { act: 'add', due, content }
  return { act: open.dueDate === due && (open.content ?? content) === content ? 'keep' : 'move', due, content }
}

/** 반응 메모의 머리말 · 제안한 것을 부르는 말 · 지난 반응 줄의 괄호 말 */
const KIND_WORDS: Record<PitchKind, { head: string; what: string; short: string }> = {
  diag: { head: '맞춤 진단서 반응', what: '제안', short: '진단서' },
  grants: { head: '맞는 공고 안내 반응', what: '공고', short: '공고 안내' },
  offer: { head: '영업 제안 반응', what: '제안', short: '영업 제안' },
}
const PITCH_KINDS: readonly PitchKind[] = ['diag', 'grants', 'offer']

/** D-1011 고객에게 나간 제안의 상태 — 사람이 상품 · 제안 화면에서 고른 것('제안 전 · 제안서 작성' 은 아직 우리 쪽 · '계약 완료 · 보류' 는 확인할 것이 아니다) */
const OFFER_SENT = new Set(['제안 완료', '견적 전달', '검토 중', '조건 조율', '계약 예정'])
export const offerSent = (status: string | undefined): boolean => OFFER_SENT.has(status ?? '')

const OFFER_FOLLOW_HEAD = '영업 제안 반응 확인'
/** D-1011 영업 제안을 저장한 뒤 넣을 할 일 한 줄 — 상품 이름 셋까지(금액 0). 사람이 고쳐 쓴 글(prev)은 덮지 않는다 */
export function offerFollowText(packages: readonly string[], prev = ''): string {
  if (prev.trim() && !prev.startsWith(OFFER_FOLLOW_HEAD)) return prev
  const names = packages.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean)
  return `${OFFER_FOLLOW_HEAD}${names.length ? ` — 제안: ${names.slice(0, 3).join(' · ')}${names.length > 3 ? ` 외 ${names.length - 3}개` : ''}` : ''}`
}

/** 우리가 적은 확인 할 일의 글에서 제안한 상품 이름(셋까지 · '외 n개' 포함) — 사람이 고쳐 쓴 글이면 [] */
export function offerFollowNames(content: string): string[] {
  const at = content.startsWith(`${OFFER_FOLLOW_HEAD} — 제안: `) ? OFFER_FOLLOW_HEAD.length + ' — 제안: '.length : -1
  const tail = at < 0 ? '' : content.slice(at).trim()
  return tail ? [tail] : []
}

/** 저장된 영업 제안 한 마디 — '영업 제안(견적 전달 · 12/14 저장)'. 날은 마지막으로 저장한 날이다(언제 드렸는지는 기록에 없다) */
export function offerDidOf(offer: { at: string; status: string }, today: string): string {
  const when = offer.at === today ? '오늘' : md(offer.at)
  // D-1012 제안서 한 장 — '작성' 은 만든 것까지만(드렸는지는 이 창에서 사람이 고른다)
  if (offer.status === '제안서 작성') return `제안서${when ? `(${when} 만듦)` : ''}`
  return `영업 제안(${offer.status}${when ? ` · ${when} 저장` : ''})`
}

/** D-1011 영업 제안의 반응을 더 물을 일이 없어졌나 — 계약 · 이탈 · 보류한 업체, '계약 완료 · 보류' 로 저장한 제안 */
type OfferHolder = { stage: string; status: string | undefined }
const offerStageDone = (stage: string): boolean => stage === 'contracted' || stage === 'lost' || stage === 'hold'
const offerStatusDone = (status: string | undefined): boolean => status === '계약 완료' || status === '보류'
/**
 * 단계나 제안 상태가 바뀐 저장에서만 —
 *  'close' 방금 옮긴 단계 · 상태가 끝난 것(보류 → 이탈처럼 끝난 단계끼리 옮겨도 · 그 사이 새로 낸 제안의 할 일이 남지 않게)
 *  'open'  되돌림 — 단계도 상태도 더는 끝난 것이 아닐 때만(이미 계약한 업체의 다음 초안이 계약으로 끝난 앞 제안의 할 일을 되살리지 않게)
 *  ''      그대로
 */
export function offerSettleOf(before: OfferHolder, after: OfferHolder): 'close' | 'open' | '' {
  const stageMoved = before.stage !== after.stage
  const statusMoved = before.status !== after.status
  if ((stageMoved && offerStageDone(after.stage)) || (statusMoved && offerStatusDone(after.status))) return 'close'
  const was = offerStageDone(before.stage) || offerStatusDone(before.status)
  return was && !offerStageDone(after.stage) && !offerStatusDone(after.status) ? 'open' : ''
}

/**
 * D-975 반응 메모 한 줄 — '맞춤 진단서 반응 — 관심 있음 · 제안: 정책자금 · 연구소 · 들은 말: …'.
 * 무엇을 제안했는지(이름 셋까지)와 사람이 적은 말만 — 금액 · 판정 숫자를 지어 넣지 않는다.
 */
export function pitchReplyText(reply: Exclude<PitchReply, 'unsent'>, picks: readonly string[], memo = '', kind: PitchKind = 'diag'): string {
  const names = picks.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 3)
  const said = memo.replace(/\s+/g, ' ').trim().slice(0, 300)
  return `${KIND_WORDS[kind].head} — ${PITCH_REPLY_LABEL[reply]}${names.length ? ` · ${KIND_WORDS[kind].what}: ${names.join(' · ')}` : ''}${said ? ` · 들은 말: ${said}` : ''}`
}

/** 반응 메모에서 반응 이름만 — 우리가 적은 꼴이 아니면 '' */
export function pitchReplyOf(content: string, kind: PitchKind = 'diag'): string {
  const head = `${KIND_WORDS[kind].head} — `
  if (!content.startsWith(head)) return ''
  const rest = content.slice(head.length)
  return (['yes', 'later', 'no'] as const).map((k) => PITCH_REPLY_LABEL[k]).find((l) => rest === l || rest.startsWith(`${l} · `)) ?? ''
}

/** D-983 남긴 반응 메모 한 줄을 읽은 것 — 언제 · 무엇에(진단서 · 공고 안내 · 영업 제안) · 반응 · 제안한 이름 · 들은 말 */
export interface PitchReplyNote {
  /** 적은 날 YYYY-MM-DD */
  date: string
  kind: PitchKind
  label: string
  /** 제안 · 공고 이름(적은 그대로 · ' · ' 로 이은 글) */
  names: string
  /** 사람이 적은 들은 말(없으면 '') */
  said: string
}

/**
 * D-983 이 업체에 남긴 반응 메모(진단서 · 맞는 공고 안내) — 새것부터. 우리가 적은 꼴(pitchReplyText)만 읽는다.
 * 보여 주기만 한다 — 상태 단계 · 줄 차례 · 판정에는 쓰지 않는다(D-975 '반응은 보여 주기만').
 */
export function pitchReplyHistory(journal: readonly PitchEntry[], clientId: string): PitchReplyNote[] {
  const out: (PitchReplyNote & { at: string })[] = []
  for (const e of journal) {
    if (e.entryType !== 'note' || e.serviceKey !== PITCH_REPLY_KEY || e.clientId !== clientId) continue
    const content = (e.content ?? '').replace(/\s+/g, ' ').trim()
    const kind = PITCH_KINDS.find((k) => pitchReplyOf(content, k)) ?? null
    if (!kind) continue
    const label = pitchReplyOf(content, kind)
    const head = `${KIND_WORDS[kind].head} — ${label}`
    let rest = content.slice(head.length)
    const saidAt = rest.indexOf(' · 들은 말: ')
    const said = saidAt >= 0 ? rest.slice(saidAt + ' · 들은 말: '.length).trim() : ''
    if (saidAt >= 0) rest = rest.slice(0, saidAt)
    const tag = ` · ${KIND_WORDS[kind].what}: `
    const names = rest.startsWith(tag) ? rest.slice(tag.length).trim() : ''
    const date = (e.entryDate || (e.createdAt ?? '').slice(0, 10) || '').slice(0, 10)
    out.push({ date, kind, label, names, said, at: e.createdAt || date })
  }
  return out.sort((a, b) => b.at.localeCompare(a.at)).map(({ at: _at, ...n }) => n)
}

/**
 * D-983 다음 제안을 준비할 때 보는 한 줄 — '지난 반응 12/16 보류(진단서) — 들은 말: …'.
 * 화면에만 쓴다(고객에게 가는 종이 · 복사 글 · AI 자료에는 넣지 않는다 — 들은 말은 업무 일기 메모다). 들은 말은 80자까지.
 */
export function pitchReplyLine(n: PitchReplyNote | undefined, today: string): string {
  if (!n) return ''
  const when = n.date === today ? '오늘' : md(n.date)
  // 글자(이모지 포함)로 자른다 — 반쪽 글자가 남지 않게
  const chars = Array.from(n.said)
  const said = chars.length > 80 ? `${chars.slice(0, 80).join('')}…` : n.said
  return `지난 반응${when ? ` ${when}` : ''} ${n.label}(${KIND_WORDS[n.kind].short})${said ? ` — 들은 말: ${said}` : ''}`
}

/**
 * D-989 들은 말 없이 — '지난 반응 12/16 보류(진단서)'. AI 에 가는 한 장(AI 비서 '뭐부터 제안해?')에 쓴다 —
 * 반응 이름 · 날만 싣고 사람이 적은 들은 말(업무 일기 메모)은 싣지 않는다. 들은 말은 업체 화면 한 줄(pitchReplyLine)에서 본다.
 */
export function pitchReplyShort(n: PitchReplyNote | undefined, today: string): string {
  return n ? pitchReplyLine({ ...n, said: '' }, today) : ''
}

/** D-984 '관심 있음' 뒤 업무로 시작할 때 비어 있는 '다음 단계' 칸에 넣는 글(이미 적어 둔 글은 덮지 않는다) */
export const PITCH_START_NEXT = '진행 준비 — 서류 · 일정 잡기'

/**
 * D-984 제안한 것(이름) → 미리 골라 둘 업무 칸. **이름이 글자 그대로 같고(짧은 이름이나 전체 이름) 그런 칸이 하나뿐일 때만** —
 * 추천 모듈과 업무 항목(기본 6종 · 팀장 상품표 · 직접 만든 것)은 1:1 이 아니라서, 일부만 겹치는 이름('연구소' ↔ '연구소 사후관리')은 고르지 않고 사람이 고른다.
 */
export function pitchServiceMatch(picks: readonly string[], services: readonly { key: string; label: string; shortLabel: string }[]): string[] {
  const out: string[] = []
  for (const raw of picks) {
    const pick = raw.replace(/\s+/g, ' ').trim()
    if (pick.length < 2) continue
    const same = (t: string) => t.replace(/\s+/g, ' ').trim() === pick
    const hit = services.filter((s) => same(s.shortLabel) || same(s.label))
    if (hit.length === 1 && !out.includes(hit[0].key)) out.push(hit[0].key)
  }
  return out
}

/**
 * 반응마다 권하는 다음 할 일 — 글(고칠 수 있다) · 고를 날 수 · 처음 골라 둘 날 수.
 *   관심 있음 → 진행 준비(내일) · 보류 → 다시 연락(1달 뒤) · 아직 전달 전 → 확인 날 옮기기(3일 뒤 — 글은 확인 할 일 그대로).
 *   필요 없음은 다음 할 일이 없다(null).
 */
export function pitchReplyNext(reply: PitchReply, picks: readonly string[], kind: PitchKind = 'diag', /** D-1065 그 공고의 마감까지 남은 날(모르면 null) */ left: number | null = null): { content: string; days: readonly number[]; pick: number } | null {
  const names = picks.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean)
  const what = names.slice(0, 2).join(' · ')
  if (reply === 'yes') return { content: kind === 'grants' ? `${what || '공고'} 신청 준비 — 자격 · 서류 확인` : `${what || '제안'} 진행 준비 — 서류 · 일정 잡기`, days: [0, 1, 3], pick: 1 }
  // D-1065 공고는 마감이 있다 — 한 달 뒤로만 권하면 마감이 지난 뒤에 '다시 연락' 이 떴다
  if (reply === 'later' && kind === 'grants' && left !== null) {
    if (left < 2) return { content: `다음 모집 때 다시 안내${what ? ` — ${what}` : ''}`, days: [30, 90, 180], pick: 90 }
    const days = [1, 3, 7, 14, 30].filter((d) => d < left).slice(-3)
    return { content: `공고 마감 전에 다시 연락${what ? ` — ${what}` : ''}`, days, pick: [...days].reverse().find((d) => left - d >= 5) ?? days[0] }
  }
  if (reply === 'later') return { content: `${kind === 'grants' ? '공고 안내' : '제안'} 다시 연락${what ? ` — ${what}` : ''}`, days: [14, 30, 90], pick: 30 }
  if (reply === 'unsent') return { content: '', days: [1, 3, 7], pick: 3 }
  return null
}

/** 반응을 남긴 뒤 알림 띠의 글 — 한 일만 적는다('아직 전달 전' 은 확인한 것으로 적지 않았다고 밝힌다) */
export function pitchReplyDone(reply: PitchReply, next: { due: string } | null): string {
  const day = next ? `${Number(next.due.slice(5, 7))}/${Number(next.due.slice(8, 10))}` : ''
  if (reply === 'unsent') return `확인 날을 ${day} 로 옮겼어요 — 확인한 것으로는 적지 않았어요`
  return `반응을 기록했어요 — ${PITCH_REPLY_LABEL[reply]}${next ? ` · ${day} 할 일에 넣었어요` : ''}`
}

/** 날 수 칩의 이름 — 오늘 · 내일 · n일 뒤 · n주 뒤 · n달 뒤 */
export function daysLabel(days: number): string {
  if (days === 0) return '오늘'
  if (days === 1) return '내일'
  if (days === 7) return '다음 주'
  if (days % 30 === 0) return `${days / 30}달 뒤`
  if (days % 7 === 0) return `${days / 7}주 뒤`
  return `${days}일 뒤`
}

/**
 * 사람이 전달 · 반응을 확인했나 — 인쇄 · 복사한 때(givenAt)보다 뒤에 끝낸 확인 할 일이 있을 때만(앞선 진단서의 확인은 세지 않는다).
 * 기기마다 시계가 조금 다를 수 있어 10분까지는 같은 때로 본다(다른 기기에서 끝낸 확인이 '확인 안 함' 으로 읽히지 않게).
 * entries 는 그 업체 · 그 종류의 줄만 넘긴다.
 */
export function pitchChecked(entries: readonly Pick<PitchEntry, 'completed' | 'completedAt'>[], givenAt: string): boolean {
  const from = Date.parse(givenAt) - CLOCK_SLACK_MS
  if (!Number.isFinite(from)) return false
  return entries.some((e) => e.completed && !!e.completedAt && Date.parse(e.completedAt) >= from)
}

export interface PitchContext {
  /** 이 업체의 다가오는 약속 날(오늘 ~ 7일 안 · 없으면 '') — '아직 제안 전' 줄에 붙인다 */
  meetOn?: string
  /** 가장 최근에 서류를 받은 날(14일 안 · 없으면 '') */
  docsOn?: string
  /** D-995 최근(30일 안)에 마친 업무 — 날 · 이름('벤처인증 · 정책자금') · 없으면 비움. '아직 제안 전' 줄의 왜 지금 */
  doneOn?: { day: string; what: string }
  /** D-999 곧 넘는 문턱(정책자금 카드의 soon — '3/15 업력 7년 — 그 전에 창업기업지원융자 볼 때') · 없으면 비움. 약속 다음 · 마친 일 앞 */
  soon?: { on: string; why: string }
  /** 지금 연락할 까닭(카드의 now) — 그때가 지나면 비어 온다. 약속 다음 · 곧 넘는 문턱 앞 */
  now?: string
  /**
   * 이 화면은 담당자의 업무 일기를 못 읽는다(대표가 팀장 화면을 볼 때 — 업무 일기는 사람마다 따로).
   * 확인 할 일이 '없다' 가 아니라 '안 보인다' — 확인 기록이 없다고 줄에 올리지 않고, 담당자 화면에서 본다고만 적는다.
   */
  blind?: boolean
}

/** 무엇을 언제 했나 — '오늘 진단서 인쇄' · '12/14 진단서 요약 복사'(기록이 아는 것은 한 일뿐 — '드렸다' 고 쓰지 않는다) */
export function pitchDidOf(given: Pick<DiagnosisGiven, 'at' | 'how'>, today: string): string {
  const on = localDateOf(given.at)
  return `${on === today ? '오늘' : md(on)} 진단서 ${given.how === 'print' ? '인쇄' : '요약 복사'}`
}

/**
 * 이 업체의 제안 상태 — 추천 칩이 있는 업체에만 뜻이 있다(칩이 없으면 부르지 않는다).
 * chips 는 오늘 화면 · 고객 관리 카드의 추천 칩 그대로(판정을 따로 만들지 않는다).
 */
export function pitchStateOf(
  record: { id: string; diagnosisGiven?: readonly DiagnosisGiven[]; sales?: { stage?: string; movedAt?: string; proposal?: { at: string; status: string } } | null },
  chips: readonly { key: string; label: string; tone: string }[],
  journal: readonly PitchEntry[],
  today: string,
  ctx: PitchContext = {},
): PitchState {
  const last = record.diagnosisGiven?.[0]
  const givenOn = last ? localDateOf(last.at) : ''
  if (!last || !DAY.test(givenOn)) {
    // 약속이 가장 급하고 · 그다음 곧 넘는 문턱(D-999 — 그날이 지나면 후보가 빠진다) · 맡은 일을 마친 때(다음 제안의 때 — D-995) · 그다음 새로 받은 서류
    const done = ctx.doneOn && DAY.test(ctx.doneOn.day) ? `${ctx.doneOn.day === today ? '오늘' : md(ctx.doneOn.day)} ${ctx.doneOn.what ? `${ctx.doneOn.what} 일을` : '맡은 일을'} 마쳤어요 — 다음 제안할 때` : ''
    const soon = ctx.soon && DAY.test(ctx.soon.on) && ctx.soon.on > today ? ctx.soon.why : ''
    // D-1075 신청이 열린 때와 곧 넘는 문턱이 겹치면 둘 다 — '신청 1/4 ~ 1/5 · 2/20 업력 7년 되기 전'(먼저 오는 쪽만 말하면 문턱이 가려진다)
    const edge = soon.includes(' — 그 전에 ') ? soon.split(' — ')[0] : ''
    const now = ctx.now ? `${ctx.now}${edge ? ` · ${edge} 되기 전` : ''}` : ''
    // D-1011 영업 화면에서 이미 제안한 업체를 '아직 제안 전' 이라고 하지 않는다(석 달 안 · 글만 — 줄 차례는 그대로).
    // 그 제안으로 계약까지 간 업체는 뺀다(제안 상태를 고치지 않고 단계만 옮긴 때도) — 끝난 제안이라 다음 제안의 상태가 아니다
    const offer = record.sales?.proposal
    const closed = record.sales?.stage === 'contracted' && !!offer && localDateOf(record.sales.movedAt ?? '') >= offer.at
    const recent = !!offer && !closed && offerSent(offer.status) && DAY.test(offer.at) && offer.at <= today && (utc(today) - utc(offer.at)) / 86_400_000 <= OFFER_RECENT_DAYS
    const offered = offer && recent ? `${offerDidOf(offer, today)} — 맞춤 진단서는 아직` : ''
    const why = ctx.meetOn ? `${ctx.meetOn === today ? '오늘' : md(ctx.meetOn)} 약속 전에 준비할 때` : now || soon || done || (ctx.docsOn ? `${md(ctx.docsOn)} 받은 서류로 판정이 나왔어요` : '')
    return { stage: 'new', givenOn: '', days: 0, fresh: [], follow: null, checked: false, reply: '', did: '', text: `${offered || '아직 제안 전'}${why ? ` · ${why}` : ''}` }
  }
  const days = Math.max(0, Math.round((utc(today) - utc(givenOn)) / 86_400_000))
  const fresh = improvedSinceGiven(record.diagnosisGiven as DiagnosisGiven[] | undefined, chips)
  const mine = journal.filter((e) => isPitchFollow(e) && e.clientId === record.id)
  const open = openPitchFollows(journal, record.id)[0] ?? null
  const follow = open ? { id: open.id, dueDate: open.dueDate } : null
  // 사람이 확인했나 — 인쇄 · 복사한 때보다 뒤에 끝낸 확인 할 일이 있을 때만(앞선 진단서의 확인은 세지 않는다)
  const checked = pitchChecked(mine, last.at)
  // D-975 이 진단서 뒤에 남긴 가장 최근 반응 — 보여 주기만(아래 단계 판정에는 쓰지 않는다)
  const reply =
    journal
      // 이 진단서를 뽑은 뒤에 적은 것만 — 적은 때를 알면 때로(같은 날 다시 뽑기 전의 반응을 새 진단서의 반응으로 읽지 않게) · 모르면 날로
      .filter((e) => e.entryType === 'note' && e.serviceKey === PITCH_REPLY_KEY && e.clientId === record.id && !!pitchReplyOf(e.content ?? '') && (e.createdAt ? Date.parse(e.createdAt) >= Date.parse(last.at) - CLOCK_SLACK_MS : (e.entryDate ?? '') >= givenOn))
      .sort((a, b) => (b.createdAt ?? b.entryDate ?? '').localeCompare(a.createdAt ?? a.entryDate ?? ''))
      .map((e) => pitchReplyOf(e.content ?? ''))[0] ?? ''
  const when = givenOn === today ? '오늘' : md(givenOn)
  const did = pitchDidOf(last, today)
  const nth = days > 0 ? ` · ${days}일째` : ''
  const base = { givenOn, days, fresh, follow, checked, reply, did }
  if (fresh.length) return { ...base, stage: 'fresh', text: `${did} 뒤 판정이 좋아졌어요 — 다시 드릴 때` }
  if (open && DAY.test(open.dueDate) && open.dueDate <= today) return { ...base, stage: 'follow', text: `${did}${nth} — 전달 · 반응 확인할 때` }
  if (open) return { ...base, stage: 'waiting', text: `${did} — ${DAY.test(open.dueDate) ? `${md(open.dueDate)} 에 전달 · 반응 확인` : '전달 · 반응 확인 할 일 있음'}` }
  // D-1002 제안을 마친 업체라도 곧 넘는 문턱(D-999 · D-1000)이 두 달 안이면 다시 드릴 때 — 그날이 지나면 후보가 빠진다(줄 맨 앞 · 글에 그 문턱)
  // 문턱 하나에 한 번만 — 진단서가 그 두 달 창에 들어오기 전에 나갔을 때만(문턱 때문에 다시 드리고 확인까지 했으면 다시 올리지 않는다)
  const soonDays = ctx.soon && DAY.test(ctx.soon.on) ? Math.round((utc(ctx.soon.on) - utc(today)) / 86_400_000) : -1
  const givenBefore = ctx.soon && DAY.test(ctx.soon.on) ? Math.round((utc(ctx.soon.on) - utc(givenOn)) / 86_400_000) > PITCH_SOON_REOPEN_DAYS : false
  const reopen = ctx.soon && soonDays > 0 && soonDays <= PITCH_SOON_REOPEN_DAYS && givenBefore ? ctx.soon.why : ''
  if (checked) {
    if (reopen) return { ...base, stage: 'fresh', text: `${when} 진단서 전달 · 반응 확인함${reply ? ` · ${reply}` : ''} — ${reopen}` }
    return { ...base, stage: 'settled', text: `${when} 진단서 전달 · 반응 확인함${reply ? ` · ${reply}` : ''} — 그 뒤 새로 제안할 것 없음` }
  }
  if (ctx.blind) return { ...base, stage: 'waiting', text: `${did} — 전달 · 반응 확인은 담당자 화면에서 보여요` }
  // 확인 기록이 한 번도 없다(이 기능 전에 뽑았거나 · 할 일을 못 넣었거나 · 다른 사람이 뽑았거나) — 한 달 동안은 줄에 올려 묻는다
  if (days <= PITCH_UNCHECKED_DAYS) return { ...base, stage: 'follow', text: `${did}${nth} — 전달 · 반응 확인 기록이 없어요` }
  if (reopen) return { ...base, stage: 'fresh', text: `${did} — ${reopen}` }
  return { ...base, stage: 'settled', text: `${did} — 확인 기록 없이 ${days}일 지남` }
}
