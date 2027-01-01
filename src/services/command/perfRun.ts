/**
 * D-912 성과 한 장 — '이번 달 성과 알려 줘 · 지난달 실적 · 올해 성과' (대표 2026-12-13 개발 차례 ④ '쓸수록 쌓이는 성과판').
 *
 * 그 기간에 OS 에 쌓인 것을 그 화면의 값 그대로 센다(새 계산 0):
 *  - 들어온 돈 = 매출 · 비용 화면의 달 요약(monthSummary — 받은 매출) · 여러 달이면 더하기만
 *  - 계약 = 계약 칸의 계약일(목록 '이번 달 계약 몇 건' 과 같은 셈) · 새 고객 = 등록한 날
 *  - 끝낸 할 일(개인 일정 빼고) · 업체 기록(업무 일기 메모 · 통화) · 받은 서류(서류함에 넣은 기록 · 파일 수) · 끝낸 맡긴 일
 * 'OS 가 아껴 준 시간' 같은 어림은 넣지 않는다(잰 숫자만). 사람 이름 · 전화는 싣지 않는다 · AI 에 넘기지 않는다(한 장으로 끝).
 */
import { dayDeals } from './dayDeals'
import { namedSpan } from './moneyCompare'
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { isContractClient } from '../salesPipeline'
import type { CommandResult, CommandRow } from './types'
import { manWon } from './types'

export type PerfSpan = 'month' | 'lastMonth' | 'year' | 'lastYear'
export interface PerfAsk {
  span: PerfSpan
  /** D-1081 달을 이름으로('12월 성과 · 작년 11월 실적') — 그 달 하나 */
  ym?: string
  heard: string
}

/** '이번 달 성과 알려 줘 · 지난달 실적 어땠어 · 올해 성과 · 성적표 보여 줘' — 업체 이름 · 다른 낱말(매출 · 고객 …)이 붙지 않은 것만('결산' 은 회계 마감이라 받지 않는다) */
const PERF =
  /^(?:(이번\s*달|이달|금월|지난\s*달|저번\s*달|올해|금년|이번\s*해|올\s*한\s*해|(?:작년\s*|지난\s*해\s*|올해\s*)?(?:1[0-2]|[1-9])\s*월|작년|지난\s*해|전년)\s*(?:의|에)?\s*)?(?:내\s*|우리\s*|나의\s*)?(?:성과|실적|성적표)\s*(?:은|는|이|가|을|를|좀)?\s*(?:어때|어땠어|어떻게\s*돼|어떻게\s*됐어|알려\s*줘|보여\s*줘|정리해\s*줘|요약해\s*줘|뭐야|얼마야|볼래|보자)?\s*[?.!~]*$/
export function perfAsk(text: string, today = ''): PerfAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  const m = PERF.exec(t)
  if (!m) return null
  const when = (m[1] ?? '').replace(/\s/g, '')
  const named = /\d월$/.test(when) ? (today ? namedSpan(when, today) : null) : null
  if (/\d월$/.test(when)) return named ? { span: 'month', ym: named.from.slice(0, 7), heard: `${named.label} 성과` } : null
  // D-1060 1월에 가장 많이 묻는 말 — '작년 성과 알려 줘'(예전에는 AI 로 넘어갔다)
  const span: PerfSpan = /작년|지난해|전년/.test(when) ? 'lastYear' : /지난달|저번달/.test(when) ? 'lastMonth' : /올해|금년|이번해|올한해/.test(when) ? 'year' : 'month'
  return { span, heard: span === 'lastYear' ? '작년 성과' : span === 'lastMonth' ? '지난달 성과' : span === 'year' ? '올해 성과' : '이번 달 성과' }
}

const p2 = (n: number) => String(n).padStart(2, '0')
const localDay = (iso: string | null | undefined): string => {
  if (!iso) return ''
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

/** 기간(달 목록 · 날짜 범위) */
export function perfRange(span: PerfSpan, today: string, ym = ''): { from: string; to: string; months: string[]; label: string } {
  if (ym) {
    const [yy, mm] = ym.split('-').map(Number)
    const end = `${ym}-${p2(new Date(Date.UTC(yy, mm, 0)).getUTCDate())}`
    return { from: `${ym}-01`, to: end > today ? today : end, months: [ym], label: `${yy === Number(today.slice(0, 4)) ? '' : `${yy}년 `}${mm}월` }
  }
  const y = Number(today.slice(0, 4))
  const m = Number(today.slice(5, 7))
  if (span === 'year') return { from: `${y}-01-01`, to: today, months: Array.from({ length: m }, (_, i) => `${y}-${p2(i + 1)}`), label: `${y}년` }
  if (span === 'lastYear') return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, months: Array.from({ length: 12 }, (_, i) => `${y - 1}-${p2(i + 1)}`), label: `${y - 1}년` }
  if (span === 'lastMonth') {
    const ly = m === 1 ? y - 1 : y
    const lm = m === 1 ? 12 : m - 1
    const last = new Date(Date.UTC(ly, lm, 0)).getUTCDate()
    return { from: `${ly}-${p2(lm)}-01`, to: `${ly}-${p2(lm)}-${p2(last)}`, months: [`${ly}-${p2(lm)}`], label: `${lm}월` }
  }
  return { from: `${y}-${p2(m)}-01`, to: today, months: [`${y}-${p2(m)}`], label: `${m}월` }
}

export interface PerfInput {
  records: readonly ClientOpsRecord[]
  journal: readonly JournalEntry[]
  /** 달마다 받은 매출(매출 · 비용 화면의 달 요약 — 부르는 쪽이 monthSummary 로) · 못 읽었으면 null */
  receivedOf: ((ym: string) => number) | null
}

export function perfResult(ask: PerfAsk, inp: PerfInput, today: string): CommandResult {
  const r = perfRange(ask.span, today, ask.ym)
  const inRange = (d: string) => !!d && d >= r.from && d <= r.to
  const live = inp.records.filter((x) => !x.archivedAt)
  const signed = live.filter((x) => isContractClient(x) && inRange((x.contract.signedAt ?? '').slice(0, 10)))
  const added = live.filter((x) => inRange(localDay(x.createdAt)))
  const work = inp.journal.filter((e) => e.serviceKey !== 'personal')
  const done = work.filter((e) => e.entryType === 'follow_up' && e.completed && inRange(localDay(e.completedAt)))
  const goalsDone = done.filter((e) => String(e.serviceKey ?? '').startsWith('goal:'))
  const notes = work.filter((e) => e.entryType !== 'follow_up' && inRange(e.entryDate || localDay(e.createdAt)))
  const uploads = live.flatMap((x) => (x.docUploads ?? []).filter((u) => inRange(localDay(u.at))))
  const files = uploads.reduce((s, u) => s + (u.files || u.placed.length || 0), 0)
  const received = inp.receivedOf ? r.months.reduce((s, ym) => s + inp.receivedOf!(ym), 0) : null
  const rows: CommandRow[] = []
  rows.push({ label: '들어온 돈', value: received === null ? '매출 · 비용 기록을 읽지 못했어요' : received > 0 ? manWon(received) : '아직 없어요', strong: true })
  rows.push({ label: '계약', value: signed.length ? `${signed.length}건 — ${signed.slice(0, 3).map((x) => x.companyName).join(', ')}${signed.length > 3 ? ` 외 ${signed.length - 3}곳` : ''}` : '0건', strong: signed.length > 0 })
  rows.push({ label: '새 고객', value: `${added.length}곳` })
  // D-1081 마친 업무(업무 탭의 완료) — 할 일로 적지 않고 업무만 끝낸 달도 '한 일 0' 으로 보이지 않게
  const works = dayDeals(live, r.from, r.to, today, false).done
  if (works.length) rows.push({ label: '마친 업무', value: `${works.length}개 — ${works.slice(0, 3).join(', ')}${works.length > 3 ? ` 외 ${works.length - 3}개` : ''}`, strong: true })
  rows.push({ label: '끝낸 할 일', value: `${done.length}개${goalsDone.length ? ` · 맡긴 일 ${goalsDone.length}개 끝` : ''}` })
  rows.push({ label: '업체 기록', value: `${notes.length}건(메모 · 통화 · 상담)` })
  rows.push({ label: '받은 서류', value: files ? `${files}개 · 업체 ${new Set(live.filter((x) => (x.docUploads ?? []).some((u) => inRange(localDay(u.at)))).map((x) => x.id)).size}곳` : '0개' })
  const parts = [received ? `들어온 돈 ${manWon(received)}` : '', signed.length ? `계약 ${signed.length}건` : '', works.length ? `마친 업무 ${works.length}개` : '', `끝낸 일 ${done.length}개`].filter(Boolean)
  return {
    kind: 'perf',
    ok: true,
    title: `${r.label} 성과 — ${parts.join(' · ')}`,
    heard: [ask.heard],
    rows,
    notes: [`${r.from.slice(0, 4) === today.slice(0, 4) ? '' : `${r.from.slice(0, 4)}년 `}${r.from.slice(5).replace('-', '/')} ~ ${r.to.slice(5).replace('-', '/')} · 매출 · 비용 화면 · 계약 칸 · 할 일 · 업무 일기 · 서류함의 기록 그대로 센 숫자예요`],
    links: [
      { label: '매출 · 비용 열기', path: '/money' },
      { label: '일정 열기', path: '/ops/calendar' },
    ],
    says: ask.span === 'month' && !ask.ym ? ['지난달 성과 알려 줘', today.slice(5, 7) === '01' ? '작년 성과 알려 줘' : '올해 성과 알려 줘', '지난달보다 매출 늘었어'] : ['이번 달 성과 알려 줘'],
    aiText: '',
  }
}
