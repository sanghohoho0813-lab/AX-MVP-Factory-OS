/**
 * D-953 올린 글 묻기 — '이번 주 몇 편 올렸어 · 이번 주에 올린 글 뭐야 · 오늘 올린 글 몇 개야 · 지난주 몇 편 올렸어 · 이번 달 올린 글'.
 *
 * 스레드 · 릴스 글 보관함의 [올렸어요] 표시(status 'posted' · postedOn) 그대로 센다 —
 * 마케팅 첫 화면 '이번 주 n편'(mkPath postedThisWeek)과 같은 기록 · 같은 주(월요일부터). 새 계산 0 · AI 에 넘기지 않는다(한 장으로 끝).
 * 전에는 '이번 주 몇 편 올렸어' 가 할 일 끝내기('이번 · 주 · 몇 · 편' 낱말)로 읽혔다.
 */
import { madeWeekOf } from '../marketing/weekRunFlag'
import { dailyMission, weekStart, weekdayOf } from '../marketing/mkPath'
import type { CommandResult, CommandRow } from './types'

export type PostedSpan = 'today' | 'yesterday' | 'week' | 'lastWeek' | 'month'
export interface PostedAsk {
  span: PostedSpan
  /** 말한 갈래(스레드 · 릴스) — 비면 둘 다 */
  kind?: 'thread' | 'short'
  /** D-953 '오늘 마케팅 뭐 해 · 마케팅 숙제 뭐야' — 마케팅 화면 '오늘의 한 가지'(요일마다 · dailyMission) + 이번 주 올린 편 수 */
  mission?: boolean
  /** D-1047 '어떤 글이 고객을 데려왔어 · 어느 글 보고 상담 신청이 왔어' — 글마다 다른 상담 신청 주소로 들어온 업체를 세기만 */
  best?: boolean
  heard: string
}

const MISSION = /^(?:오늘\s*)?(?:마케팅|홍보)\s*(?:숙제|할\s*(?:거|것|일)|미션)\s*(?:은|는|이|가)?\s*(?:뭐|뭘|있어|알려|보여)?|^오늘\s*(?:마케팅|홍보)\s*(?:은|는)?\s*(?:뭐|뭘|무엇)\s*(?:해|하지|할까|하면\s*돼|해야\s*(?:돼|해))|^오늘의\s*한\s*가지/

const SPAN: readonly [PostedSpan, RegExp, string][] = [
  ['today', /^오늘/, '오늘'],
  ['yesterday', /^어제/, '어제'],
  ['lastWeek', /^(?:지난|저번)\s*주/, '지난주'],
  ['week', /^(?:이번\s*주|금주)/, '이번 주'],
  ['month', /^(?:이번\s*달|이달|금월)/, '이번 달'],
]
/** '(기간) (스레드 · 릴스 · 글) 몇 편 올렸어 · (기간) 올린 글 뭐야 · 몇 개 · 있어' — 기간을 말한 묻는 꼴만 */
const POSTED =
  /^(?:오늘|어제|이번\s*주|금주|지난\s*주|저번\s*주|이번\s*달|이달|금월)\s*(?:에|에는|동안)?\s*(?:(?:스레드|쓰레드|릴스|쇼츠|틱톡|글|콘텐츠|영상)(?:는|은|을|를)?\s*)?(?:몇\s*(?:편|개|건)(?:이나)?\s*올렸|올린\s*(?:글|거|것|콘텐츠|영상|스레드|릴스|편)(?:이|은|는|가)?\s*(?:뭐|몇|있|알려|보여|얼마))/

/** D-1047 어느 글이 고객을 데려왔나 — 글 이야기 + 고객 · 신청이 온 이야기가 같이 있을 때만(글을 써 달라는 말 · 어떻게는 아니다) */
const BEST =
  /^(?:어떤|어느|무슨)\s*(?:글|스레드|콘텐츠|게시물)(?:을|이|가|에서)?\s*(?:고객|손님|상담|신청|문의|계약)?(?:을|를|이|가)?\s*(?:(?:제일|가장)\s*)?(?:많이\s*)?(?:보고\s*(?:(?:고객|손님|상담|신청|문의)\s*(?:신청)?(?:이|을|가)?\s*)?(?:왔|들어왔|연락)|데려\s*왔|데리고\s*왔|(?:문의|신청|상담|고객|손님)?\s*(?:신청)?(?:이|가)?\s*(?:제일|가장)?\s*많이?\s*(?:왔|들어왔))|^고객(?:을|이)?\s*(?:제일\s*|가장\s*)?(?:많이\s*)?데려\s*온\s*(?:글|스레드)/

export function postedAsk(text: string): PostedAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[?.!~]+$/, '')
  if (t.length >= 6 && t.length <= 24 && MISSION.test(t) && !/(?:어떻게|왜|방법|전략)/.test(t)) return { span: 'week', mission: true, heard: '오늘 마케팅 할 것' }
  if (t.length >= 6 && t.length <= 34 && BEST.test(t) && !/(?:어떻게|써\s*줘|만들어|추천)/.test(t)) return { span: 'month', best: true, heard: '고객을 데려온 글' }
  if (t.length < 6 || t.length > 40 || !POSTED.test(t) || /(?:어떻게|왜|올려\s*줘|올려야|올릴까)/.test(t)) return null
  const span = SPAN.find(([, re]) => re.test(t))
  if (!span) return null
  const kind = /스레드|쓰레드/.test(t) ? 'thread' : /릴스|쇼츠|틱톡/.test(t) ? 'short' : undefined
  const what = kind === 'thread' ? '스레드 글' : kind === 'short' ? '릴스 · 쇼츠' : '글'
  return { span: span[0], ...(kind ? { kind } : {}), heard: `${span[2]} 올린 ${what}` }
}

const plus = (d: string, n: number) => {
  const t = new Date(`${d}T00:00:00Z`)
  t.setUTCDate(t.getUTCDate() + n)
  return t.toISOString().slice(0, 10)
}
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 기간 — 주는 월요일부터(마케팅 첫 화면 '이번 주 n편' 과 같다) */
export function postedRange(span: PostedSpan, today: string): { from: string; to: string; label: string } {
  if (span === 'today') return { from: today, to: today, label: '오늘' }
  if (span === 'yesterday') { const y = plus(today, -1); return { from: y, to: y, label: '어제' } }
  const mon = weekStart(today)
  if (span === 'week') return { from: mon, to: today, label: '이번 주' }
  if (span === 'lastWeek') return { from: plus(mon, -7), to: plus(mon, -1), label: '지난주' }
  return { from: `${today.slice(0, 7)}-01`, to: today, label: `이번 달(${Number(today.slice(5, 7))}월)` }
}

export interface PostedItem {
  kind: 'thread' | 'short'
  status: string
  postedOn: string
  /** 주제 · 없으면 글 첫 줄 */
  title: string
}

const MAKE = { label: '내 콘텐츠 열기', path: '/marketing/youtube?view=make' }

export function postedResult(ask: PostedAsk, items: readonly PostedItem[] | null, today: string): CommandResult {
  const { from, to, label } = postedRange(ask.span, today)
  const base = { kind: 'posted', heard: [ask.heard], aiText: '' }
  if (ask.mission) {
    // 마케팅 화면 '오늘의 한 가지' 카드와 같은 글(요일마다) + 이번 주 올린 편 수(그 카드의 '이번 주 n편' 과 같은 셈)
    const m = dailyMission(weekdayOf(today), '', madeWeekOf(today))
    const n = items ? items.filter((p) => p.status === 'posted' && p.postedOn >= from && p.postedOn <= to).length : null
    return {
      ...base,
      ok: true,
      title: `오늘 마케팅 할 것 — ${m.title}`,
      rows: [{ label: '왜', value: m.why }, ...(n !== null ? [{ label: '이번 주 올린 글', value: `${n}편` }] : [])],
      notes: ["마케팅 화면 '오늘의 한 가지' 와 같아요(요일마다 바뀌어요)"],
      links: [{ label: m.action, path: m.href }],
    }
  }
  if (!items) {
    return { ...base, ok: false, title: '올린 글 기록을 읽지 못했어요 — 내 콘텐츠에서 볼 수 있어요', rows: [], links: [MAKE] }
  }
  const mine = items.filter((p) => p.status === 'posted' && /^\d{4}-\d{2}-\d{2}$/.test(p.postedOn) && p.postedOn >= from && p.postedOn <= to && (!ask.kind || p.kind === ask.kind))
  const what = ask.kind === 'thread' ? '스레드 글' : ask.kind === 'short' ? '릴스 · 쇼츠' : '글'
  if (!mine.length) {
    return {
      ...base,
      ok: true,
      title: `${label} 올렸다고 표시한 ${what}이 없어요`,
      rows: [],
      notes: ['스레드 · 릴스 화면 써 둔 글의 [올렸어요] 를 눌러 두면 여기와 마케팅 첫 화면 \'이번 주 n편\' 에 세요'],
      links: [MAKE],
    }
  }
  const sorted = [...mine].sort((a, b) => (a.postedOn < b.postedOn ? 1 : a.postedOn > b.postedOn ? -1 : 0))
  const threads = mine.filter((p) => p.kind === 'thread').length
  const shorts = mine.length - threads
  const split = ask.kind ? '' : ` — ${[threads ? `스레드 ${threads}` : '', shorts ? `릴스 · 쇼츠 ${shorts}` : ''].filter(Boolean).join(' · ')}`
  const rows: CommandRow[] = sorted.slice(0, 5).map((p, i) => ({ label: md(p.postedOn), value: `${p.kind === 'thread' ? '스레드' : '릴스'} · ${p.title.replace(/\s+/g, ' ').trim().slice(0, 28) || '제목 없음'}`, strong: i === 0 }))
  return {
    ...base,
    ok: true,
    title: `${label} 올린 ${what} ${mine.length}편${split}`,
    rows,
    notes: [
      ...(sorted.length > 5 ? [`그 밖에 ${sorted.length - 5}편 — [내 콘텐츠] 에서 모두 볼 수 있어요`] : []),
      `글 보관함의 [올렸어요] 표시로 세요(${from === to ? md(from) : `${md(from)} ~ ${md(to)}`}) — 마케팅 첫 화면 '이번 주 n편' 과 같은 기록`,
    ],
    links: [MAKE],
  }
}

/** 보관함 글 → 센 줄(주제 · 없으면 글 첫 줄) */
export function postedItems(threads: readonly { status: string; postedOn: string; topic: string; body: string }[], shorts: readonly { status: string; postedOn: string; topic: string; script: string }[]): PostedItem[] {
  const first = (s: string) => (s.split('\n').find((l) => l.trim()) ?? '').trim()
  return [
    ...threads.map((p) => ({ kind: 'thread' as const, status: p.status, postedOn: p.postedOn, title: p.topic.trim() || first(p.body) })),
    ...shorts.map((p) => ({ kind: 'short' as const, status: p.status, postedOn: p.postedOn, title: p.topic.trim() || first(p.script) })),
  ]
}


/** D-1047 고객을 데려온 글 — 마케팅 화면 · 글 기록표와 같은 셈(postLeads). null = 못 읽음 */
export function bestPostResult(ask: PostedAsk, list: readonly { where: string; title: string; postedOn: string; topic: string; href: string; leads: number; signed: number }[] | null, anyLead: boolean): CommandResult {
  const base = { kind: 'posted', heard: [ask.heard], aiText: '' }
  const RECORDS = { label: '글 기록표 열기', path: '/marketing/threads?tab=records' }
  if (!list) return { ...base, ok: false, title: '글 기록을 읽지 못했어요 — 잠시 뒤 다시 물어봐 주세요', rows: [], links: [RECORDS] }
  if (!list.length)
    return {
      ...base,
      ok: true,
      title: anyLead ? '어느 글을 보고 왔는지 이을 수 있는 신청이 없어요' : '아직 글의 주소로 들어온 상담 신청이 없어요',
      rows: [],
      notes: ["상담 신청 링크를 만들어 끝인사에 넣어 두면, 새로 쓰는 글마다 주소가 달라져 어느 글을 보고 신청했는지 알 수 있어요(예전에 올린 글은 알 수 없어요)"],
      links: [{ label: '상담 신청 링크 보기', path: '/marketing/basics?open=intake' }, RECORDS],
    }
  const top = list[0]
  const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n)}…` : t)
  return {
    ...base,
    ok: true,
    title: `고객을 데려온 글 — ‘${cut(top.title, 24)}’ ${top.leads}곳${top.signed ? ` · 계약 ${top.signed}곳` : ''}`,
    rows: list.slice(0, 5).map((p, i) => ({ label: `${p.where}${p.postedOn ? ` ${md(p.postedOn)}` : ''}`, value: `${cut(p.title, 24)} · 신청 ${p.leads}곳${p.signed ? ` · 계약 ${p.signed}곳` : ''}`, strong: i === 0 })),
    notes: ['글에 넣은 상담 신청 주소로 들어온 곳만 세요(댓글 · 전화로 온 문의는 빠져요)'],
    links: [...(top.topic ? [{ label: '비슷한 글 쓰기', path: `/marketing/threads?topic=${encodeURIComponent(top.topic)}` }] : []), RECORDS],
  }
}
