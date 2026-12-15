/**
 * D-971 기존 고객에게 제안한 뒤 — 지금 어디까지 왔나(규칙 계산 · AI 아님).
 *
 * 대표(2026-12-16): "컨설턴트가 기존 고객사를 다시 살펴보고 왜 지금 연락해야 하는지 · 무엇을 확인 · 제안할지 · 그다음 무엇을 할지를
 *                    빠르게 판단하고 실행할 수 있게 — 이미 처리한 제안이 되풀이해 나타나지 않게."
 *
 * 새 표 · 새 칸을 만들지 않는다. 읽는 것은 이미 있는 기록 둘뿐이다:
 *   ① 업체 기록의 '진단서 드린 기록'(diagnosisGiven — 그때 판정이 같이 남는다)
 *   ② 드릴 때 저절로 넣는 '반응 확인' 할 일(업무 일기 할 일 · 그 업체 · service_key 'pitch:follow')
 *
 * 단계(오늘 화면이 이 차례로 줄을 세운다):
 *   fresh    드린 뒤 새로 추천할 것이 생김 — 다시 드릴 때(판정 견주기는 improvedSinceGiven 그대로)
 *   follow   드렸고 반응 확인할 날이 됐거나 지남(열린 할 일의 기한 ≤ 오늘)
 *   new      아직 제안 전(드린 기록 없음)
 *   waiting  드렸고 반응 확인할 날이 아직 안 옴 — 오늘 줄에서 내린다
 *   settled  드렸고 반응 확인도 끝남(또는 이 기능 전에 드려 할 일이 없음 · 다른 사람이 드려 내 할 일이 없음) · 새로 제안할 것 없음 — 오늘 줄에서 내린다
 *
 * 끝내기는 사람이 한다 — 반응 확인 할 일을 끝내면(오늘 · 일정 · 말 어디서든) settled 가 된다. 저절로 보내거나 끝내지 않는다.
 */
import type { DiagnosisGiven } from '../types/clientOps'
import { improvedSinceGiven } from './diagnosisGiven'
import { localDateOf } from '../lib/appClock'

/** 반응 확인 할 일의 표시 — 업무 일기 service_key(업무 종류로 보이지 않는 값 · 맡긴 일 'goal:…' 과 같은 꼴) */
export const PITCH_FOLLOW_KEY = 'pitch:follow'
/** 드린 뒤 며칠 뒤에 반응을 확인할지 — 서류 요청의 '받았는지 확인'(3일)과 같게 */
export const PITCH_FOLLOW_DAYS = 3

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

export const isPitchFollow = (e: Pick<PitchEntry, 'entryType' | 'serviceKey'>): boolean => e.entryType === 'follow_up' && e.serviceKey === PITCH_FOLLOW_KEY

/** 이 업체의 반응 확인 할 일(열린 것 · 기한 이른 순 — 기한 없는 것은 뒤) */
export function openPitchFollows<T extends PitchEntry>(journal: readonly T[], clientId: string): T[] {
  return journal
    .filter((e) => isPitchFollow(e) && e.clientId === clientId && !e.completed)
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
}

/** 드린 뒤 넣을 할 일 한 줄 — 무엇을 제안했는지(셋까지)를 같이 적는다. 이름 · 금액 · 판정 숫자는 넣지 않는다 */
export function pitchFollowText(picks: readonly string[]): string {
  const names = picks.map((p) => p.trim()).filter(Boolean).slice(0, 3)
  return `맞춤 진단서 드린 뒤 반응 확인${names.length ? ` — 제안: ${names.join(' · ')}` : ''}`
}

/**
 * 드린 뒤 반응 확인 할 일을 새로 넣을까 — 그 업체에 열린 것이 이미 있으면 넣지 않는다(같은 날 인쇄 · 카톡 요약을 다 눌러도 한 줄).
 * 끝낸 뒤에 다시 드리면 새로 넣는다(새 제안 = 새 확인).
 */
export function needsPitchFollow(journal: readonly PitchEntry[], clientId: string): boolean {
  return openPitchFollows(journal, clientId).length === 0
}

/**
 * 드린 뒤 '반응 확인' 할 일을 어떻게 할까 — 넣기 · 기한 옮기기 · 그대로.
 *   열린 것이 없으면 새로(add) · 열린 것이 있는데 기한 · 글이 이번에 드린 것과 다르면 그 줄을 고친다(move — 밀린 채 다시 드리면 드린 날부터 다시 3일) · 같으면 그대로(keep).
 * 같은 날 인쇄 · 카톡 요약을 다 눌러도 한 줄이다.
 */
export function pitchFollowPlan(
  open: Pick<PitchEntry, 'id' | 'dueDate'> & { content?: string } | null,
  givenDay: string,
  picks: readonly string[],
): { act: 'add' | 'move' | 'keep'; due: string; content: string } {
  const due = pitchAddDays(givenDay, PITCH_FOLLOW_DAYS)
  const content = pitchFollowText(picks)
  if (!open) return { act: 'add', due, content }
  return { act: open.dueDate === due && (open.content ?? content) === content ? 'keep' : 'move', due, content }
}

export interface PitchContext {
  /** 이 업체의 다가오는 약속 날(오늘 ~ 7일 안 · 없으면 '') — '아직 제안 전' 줄에 붙인다 */
  meetOn?: string
  /** 가장 최근에 서류를 받은 날(14일 안 · 없으면 '') */
  docsOn?: string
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
    return { stage: 'new', givenOn: '', days: 0, fresh: [], follow: null, text: `아직 제안 전${why ? ` · ${why}` : ''}` }
  }
  const days = Math.max(0, Math.round((utc(today) - utc(givenOn)) / 86_400_000))
  const fresh = improvedSinceGiven(record.diagnosisGiven as DiagnosisGiven[] | undefined, chips)
  const open = openPitchFollows(journal, record.id)[0] ?? null
  const follow = open ? { id: open.id, dueDate: open.dueDate } : null
  const when = givenOn === today ? '오늘' : md(givenOn)
  const base = { givenOn, days, fresh, follow }
  if (fresh.length) return { ...base, stage: 'fresh', text: `${when} 진단서 드린 뒤 판정이 좋아졌어요 — 다시 드릴 때` }
  if (open && DAY.test(open.dueDate) && open.dueDate <= today) return { ...base, stage: 'follow', text: `${when} 진단서 드림${days > 0 ? ` · ${days}일째` : ''} — 반응 확인할 때` }
  if (open) return { ...base, stage: 'waiting', text: `${when} 진단서 드림 — ${DAY.test(open.dueDate) ? `${md(open.dueDate)} 에 반응 확인` : '반응 확인 할 일 있음'}` }
  // '그대로' 라고 하지 않는다 — 판정이 나빠졌거나 자료를 받았을 수도 있다(그 견줌은 업체 화면 '드린 뒤 달라짐' 줄이 한다)
  return { ...base, stage: 'settled', text: `${when} 진단서 드림 — 그 뒤 새로 제안할 것 없음` }
}
