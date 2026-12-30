/**
 * D-566 마케팅 처음 시작 길 — 어디서부터 해야 할지 모르는 사람에게 '지금 할 한 가지' 를 차례로.
 * 대표(2026-11-10): "컨설턴트들이 가장 원하는 건 마케팅 — 고객 DB 확보다. 어디서부터 어떻게 시작해야 할지 모르는 사람이 대부분이라
 *                    그걸 이 OS 안에서 해결하고, 교육적인 면에서도 좋고, 매일 들어와서 하게."
 *
 *  - 다섯 걸음(내 채널 → 주제 → 글 한 편 → 올리기 → 연락 받는 길)을 실제 기록으로 본다 — 따로 저장하는 진행 기록 없음.
 *  - 걸음마다 '왜 하나요' 한 줄(배우면서 하게) + 큰 단추 하나(누르면 그 자리로).
 *  - 다섯 걸음을 다 하면 '오늘의 한 가지' — 요일마다 하나(월 주제 · 화목토 짧은 글 · 수금 짧은 영상 · 일 돌아보기) + 이번 주 올린 편 수.
 * 규칙 계산이다 — AI 가 아니다. 쉬운 말만 쓴다(D-507 — 업계 말 없이).
 */

import { particle } from '../../lib/josa'

export type PathKey = 'channel' | 'topic' | 'write' | 'post' | 'ending'

export interface PathStep {
  key: PathKey
  title: string
  /** 왜 하나요 — 한 줄 */
  why: string
  /** 큰 단추 글자 */
  action: string
  /** 누르면 가는 곳 */
  href: string
  done: boolean
}

export interface PathInput {
  /** 내 브랜드(이름 · 회사 · 분야)를 한 칸이라도 적었거나 올릴 주제 분야를 골랐다 */
  channel: boolean
  /** 담아 둔 주제 수 */
  ideas: number
  /** 써 둔 글 · 대본 수(스레드 + 짧은 영상) */
  written: number
  /** 올렸다고 표시한 글 · 대본 수 */
  posted: number
  /** 내 브랜드 '끝인사 · 바라는 행동' 을 적었다 */
  ending: boolean
  /** D-1024 담아 두고 아직 글로 쓰지 않은 주제(가장 최근 것) — 쓰러 갈 때 들고 간다 */
  nextTopic?: string
}

/**
 * D-1024 담아 둔 주제 가운데 아직 짧은 글 · 짧은 영상으로 쓰지 않은 것 하나(가장 최근에 담은 것) — 없으면 ''
 * D-1074 [콘텐츠에 담기] 는 늘 긴 영상 대본을 같이 담는다 — 대본이 있다고 빼면 방금 고른 주제가 다음 걸음에 안 나온다.
 *        1주일치에서 모은 줄('week:')은 짧은 글 · 영상까지 이미 있으니 뺀다.
 */
export function unwrittenTopic(ideas: ReadonlyArray<{ topic: string; savedAt: string; status?: string; key?: string }>, posts: ReadonlyArray<{ topic: string }>): string {
  const key = (t: string) => t.replace(/\s+/g, '')
  const used = new Set(posts.map((p) => key(p.topic)))
  return [...ideas].sort((a, b) => b.savedAt.localeCompare(a.savedAt)).find((i) => i.topic.trim() && !i.key?.startsWith('week:') && i.status !== 'filmed' && i.status !== 'published' && !used.has(key(i.topic)))?.topic.trim() ?? ''
}

/** 주제를 들고 쓰러 가는 주소 */
export const writeHref = (kind: 'threads' | 'shorts', topic?: string): string => `/marketing/${kind}${topic ? `?topic=${encodeURIComponent(topic)}` : ''}`

export function mkPathSteps(i: PathInput): PathStep[] {
  return [
    { key: 'channel', title: '내 채널 알려 주기', why: '누가 쓰는 글인지 정해져야 읽는 사람이 믿어요. 이름 · 분야만 적어도 글이 내 것으로 나와요.', action: '이름 · 분야 적기', href: '/settings', done: i.channel },
    // D-655 첫날 걷기 — 예전 글 '하나만 누르면 돼요' 와 달리 이 단계는 [콘텐츠에 담기](ideas > 0)로 끝난다. 누르기만 하고 돌아오면 2/5 그대로라 헷갈렸다
    { key: 'topic', title: '이번 주 주제 하나 고르기', why: '지금 찾는 주제로 써야 처음 보는 사람이 들어와요. 하나 골라 [콘텐츠에 담기] 하면 돼요.', action: '이번 주 주제 보기', href: '/marketing/youtube?view=plan', done: i.ideas > 0 || i.written > 0 },
    { key: 'write', title: '짧은 글 한 편 쓰기', why: i.nextTopic ? `담아 둔 주제 ‘${i.nextTopic}’${particle(i.nextTopic, '으로/로')} 바로 써요. 초안은 프로그램이 써 주니 고치기만 하면 돼요.` : '잘 쓴 한 편보다 꾸준한 열 편이 고객을 데려와요. 초안은 프로그램이 써 주니 고치기만 하면 돼요.', action: '짧은 글 쓰러 가기', href: writeHref('threads', i.nextTopic), done: i.written > 0 },
    { key: 'post', title: '올리고 [올렸어요] 누르기', why: '올려야 반응을 알 수 있어요. 올린 날을 남겨 두면 어떤 글이 잘됐는지 나중에 보여 드려요.', action: '써 둔 글 보기', href: '/marketing/threads', done: i.posted > 0 },
    { key: 'ending', title: '글 끝에 연락 받는 길 넣기', why: '글을 본 사람이 연락할 길이 없으면 고객이 되지 않아요. 한 번 적어 두면 짧은 글은 본인 댓글 칸에, 긴 영상은 설명란에 저절로 들어가요.', action: '끝인사 적기', href: '/settings?brand=more', done: i.ending },
  ]
}

/** 아직 안 한 첫 걸음(차례대로) — 다 했으면 null */
export function mkPathNext(steps: readonly PathStep[]): PathStep | null {
  return steps.find((s) => !s.done) ?? null
}

export interface DailyMission {
  key: 'topic' | 'thread' | 'short' | 'review'
  title: string
  why: string
  action: string
  href: string
}

const DAILY: Record<DailyMission['key'], DailyMission> = {
  topic: { key: 'topic', title: '이번 주 주제 고르기', why: '한 주를 시작할 때 주제를 정해 두면 나머지 요일은 쓰기만 하면 돼요.', action: '이번 주 주제 보기', href: '/marketing/youtube?view=plan' },
  thread: { key: 'thread', title: '짧은 글 한 편', why: '짧은 글은 자주 올릴수록 처음 보는 사람이 늘어요. 5분이면 돼요.', action: '짧은 글 쓰러 가기', href: '/marketing/threads' },
  short: { key: 'short', title: '짧은 영상 대본 한 편', why: '얼굴과 목소리가 나오면 믿음이 빨리 생겨요. 대본대로 1분만 찍으면 돼요.', action: '대본 만들러 가기', href: '/marketing/shorts' },
  review: { key: 'review', title: '이번 주 올린 글 돌아보기', why: '반응이 좋았던 글을 알아야 다음 주에 같은 방법으로 또 쓸 수 있어요.', action: '만든 것 보기', href: '/marketing/youtube?view=make' },
}

/** 요일(0 일 ~ 6 토)마다 오늘의 한 가지 — 월 주제 · 화목토 짧은 글 · 수금 짧은 영상 · 일 돌아보기. nextTopic: 담아 두고 아직 안 쓴 주제(글 · 대본 날에 들고 간다) */
export function dailyMission(weekday: number, nextTopic = '', week = ''): DailyMission {
  const d = ((Math.trunc(weekday) % 7) + 7) % 7
  if (d === 0) return DAILY.review
  // D-1074 이번 주 1주일치를 이미 만들었으면 월요일에 주제를 또 고르게 하지 않는다
  if (d === 1 && week) return { key: 'thread', title: '만들어 둔 글 올리기', why: '이번 주 글은 이미 만들어 두었어요. 오늘 것을 복사해 올리고 [올렸어요] 를 눌러 주세요.', action: '1주일치 열기', href: `/marketing?week=1&start=${week}&wt=threads` }
  if (d === 1) return DAILY.topic
  const m = d === 3 || d === 5 ? DAILY.short : DAILY.thread
  return nextTopic ? { ...m, why: `담아 둔 주제 ‘${nextTopic}’${particle(nextTopic, '으로/로')} 바로 써요.`, href: writeHref(m.key === 'short' ? 'shorts' : 'threads', nextTopic) } : m
}

/** YYYY-MM-DD 가 든 주의 월요일 */
export function weekStart(today: string): string {
  const [y, m, d] = today.split('-').map(Number)
  const t = new Date(Date.UTC(y, (m || 1) - 1, d || 1))
  const back = (t.getUTCDay() + 6) % 7
  t.setUTCDate(t.getUTCDate() - back)
  return t.toISOString().slice(0, 10)
}

/** 이번 주(월 ~ 오늘)에 올렸다고 표시한 편 수 */
export function postedThisWeek(posts: ReadonlyArray<{ status: string; postedOn: string }>, today: string): number {
  const from = weekStart(today)
  return posts.filter((p) => p.status === 'posted' && p.postedOn >= from && p.postedOn <= today).length
}

/**
 * D-574 글 · 영상을 보고 온 문의로 세는 유입 경로(영업 관리 '유입 경로' 값 그대로 — content/salesCatalog).
 * 마케팅의 끝은 '올린 편 수' 가 아니라 '적어 둔 고객' 이다 — 올린 글이 고객을 데려왔는지 같은 카드에서 보게.
 */
export const CONTENT_SOURCES: readonly string[] = ['블로그', '유튜브', '인스타', '스레드']

export interface LeadCount {
  /** 이번 달에 새로 적은 업체(잠재고객 포함) */
  all: number
  /** 그중 글 · 영상을 보고 온 곳 */
  fromContent: number
}

/**
 * D-609 상담 신청 링크(글 끝 · 프로필에 붙이는 주소)로 들어왔는데 경로를 안 고른 곳 — 서버가 적는 유입 경로(services/intakeLink 와 같은 글).
 * 링크는 글에 붙이는 것이라 '글을 보고 온 곳' 으로 센다. 손으로 등록하는 창의 '글 · 영상 경로' 목록에는 넣지 않는다.
 */
export const LINK_SOURCE = '상담 링크'

/** 이번 달(오늘이 든 달)에 새로 적은 업체 수 · 그중 글을 보고 온 수. day = 적은 날 YYYY-MM-DD(이 기기 날짜) */
export function leadsThisMonth(leads: ReadonlyArray<{ day: string; source: string }>, today: string): LeadCount {
  const month = today.slice(0, 7)
  const mine = leads.filter((l) => l.day.slice(0, 7) === month && l.day <= today)
  return { all: mine.length, fromContent: mine.filter((l) => CONTENT_SOURCES.includes(l.source) || l.source === LINK_SOURCE).length }
}

/** 잠재고객 등록 창을 '글을 보고 온 문의' 로 여는 주소(영업 관리가 유입 경로를 앞에 보여 준다) */
export const LEAD_FROM_CONTENT_HREF = '/sales/board?new=1&from=content'

/** 요일 숫자(0 일 ~ 6 토) — YYYY-MM-DD 에서 */
export function weekdayOf(today: string): number {
  const [y, m, d] = today.split('-').map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay()
}
