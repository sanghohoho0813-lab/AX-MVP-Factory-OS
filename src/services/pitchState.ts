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
 */
import type { DiagnosisGiven } from '../types/clientOps'
import { improvedSinceGiven } from './diagnosisGiven'
import { localDateOf } from '../lib/appClock'

/** 반응 확인 할 일의 표시 — 업무 일기 service_key(업무 종류로 보이지 않는 값 · 맡긴 일 'goal:…' 과 같은 꼴) */
export const PITCH_FOLLOW_KEY = 'pitch:follow'
/** D-974 맞는 공고를 알린 뒤의 반응 확인 할 일 */
export const GRANT_FOLLOW_KEY = 'pitch:grants'
/** 확인 기록이 없는 진단서를 며칠 동안 줄에 올릴지 — 그 뒤에는 '확인 기록 없음' 으로 세기만 */
export const PITCH_UNCHECKED_DAYS = 30
/** 인쇄 · 복사한 뒤 며칠 뒤에 전달 · 반응을 확인할지 — 서류 요청의 '받았는지 확인'(3일)과 같게 */
export const PITCH_FOLLOW_DAYS = 3

const CLOCK_SLACK_MS = 10 * 60_000

export type PitchStage = 'fresh' | 'follow' | 'new' | 'waiting' | 'settled'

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
  /**
   * 이 화면은 담당자의 업무 일기를 못 읽는다(대표가 팀장 화면을 볼 때 — 업무 일기는 사람마다 따로).
   * 확인 할 일이 '없다' 가 아니라 '안 보인다' — 확인 기록이 없다고 줄에 올리지 않고, 담당자 화면에서 본다고만 적는다.
   */
  blind?: boolean
}

/**
 * 이 업체의 제안 상태 — 추천 칩이 있는 업체에만 뜻이 있다(칩이 없으면 부르지 않는다).
 * chips 는 오늘 화면 · 고객 관리 카드의 추천 칩 그대로(판정을 따로 만들지 않는다).
 */
export function pitchStateOf(
  record: { id: string; diagnosisGiven?: readonly DiagnosisGiven[] },
  chips: readonly { key: string; label: string; tone: string }[],
  journal: readonly PitchEntry[],
  today: string,
  ctx: PitchContext = {},
): PitchState {
  const last = record.diagnosisGiven?.[0]
  const givenOn = last ? localDateOf(last.at) : ''
  if (!last || !DAY.test(givenOn)) {
    const why = ctx.meetOn ? `${ctx.meetOn === today ? '오늘' : md(ctx.meetOn)} 약속 전에 준비할 때` : ctx.docsOn ? `${md(ctx.docsOn)} 받은 서류로 판정이 나왔어요` : ''
    return { stage: 'new', givenOn: '', days: 0, fresh: [], follow: null, checked: false, text: `아직 제안 전${why ? ` · ${why}` : ''}` }
  }
  const days = Math.max(0, Math.round((utc(today) - utc(givenOn)) / 86_400_000))
  const fresh = improvedSinceGiven(record.diagnosisGiven as DiagnosisGiven[] | undefined, chips)
  const mine = journal.filter((e) => isPitchFollow(e) && e.clientId === record.id)
  const open = openPitchFollows(journal, record.id)[0] ?? null
  const follow = open ? { id: open.id, dueDate: open.dueDate } : null
  // 사람이 확인했나 — 인쇄 · 복사한 때보다 뒤에 끝낸 확인 할 일이 있을 때만(앞선 진단서의 확인은 세지 않는다)
  const checked = pitchChecked(mine, last.at)
  const when = givenOn === today ? '오늘' : md(givenOn)
  // 기록이 아는 것은 한 일뿐이다 — '드렸다' 고 쓰지 않는다
  const did = `${when} 진단서 ${last.how === 'print' ? '인쇄' : '요약 복사'}`
  const nth = days > 0 ? ` · ${days}일째` : ''
  const base = { givenOn, days, fresh, follow, checked }
  if (fresh.length) return { ...base, stage: 'fresh', text: `${did} 뒤 판정이 좋아졌어요 — 다시 드릴 때` }
  if (open && DAY.test(open.dueDate) && open.dueDate <= today) return { ...base, stage: 'follow', text: `${did}${nth} — 전달 · 반응 확인할 때` }
  if (open) return { ...base, stage: 'waiting', text: `${did} — ${DAY.test(open.dueDate) ? `${md(open.dueDate)} 에 전달 · 반응 확인` : '전달 · 반응 확인 할 일 있음'}` }
  if (checked) return { ...base, stage: 'settled', text: `${when} 진단서 전달 · 반응 확인함 — 그 뒤 새로 제안할 것 없음` }
  if (ctx.blind) return { ...base, stage: 'waiting', text: `${did} — 전달 · 반응 확인은 담당자 화면에서 보여요` }
  // 확인 기록이 한 번도 없다(이 기능 전에 뽑았거나 · 할 일을 못 넣었거나 · 다른 사람이 뽑았거나) — 한 달 동안은 줄에 올려 묻는다
  if (days <= PITCH_UNCHECKED_DAYS) return { ...base, stage: 'follow', text: `${did}${nth} — 전달 · 반응 확인 기록이 없어요` }
  return { ...base, stage: 'settled', text: `${did} — 확인 기록 없이 ${days}일 지남` }
}
