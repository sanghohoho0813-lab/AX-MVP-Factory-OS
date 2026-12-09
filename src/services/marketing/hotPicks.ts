/**
 * D-761 이번 주 뜨는 주제 — 화면 밖에서도 같은 순위로(말로 "오늘 콘텐츠 3개 뽑아 줘, 제일 잘 터지는 걸로").
 *
 * 콘텐츠 레이더 화면(YoutubeBenchPage)과 같은 재료 · 같은 순서: 받아 둔 유튜브 자료(이 브라우저) + 추가 채널 → 꺼 둔 채널 빼기 →
 * radarPlan(신호 세기 순) → 본업으로 잇기(brandPicks). 인터넷이 없어도 받아 둔 자료로 계산한다(규칙 · AI 0).
 * 받아 둔 자료가 하나도 없으면 한 번 받아 보고, 그래도 없으면 견본 자료(sample: true — 화면에 '견본' 이라고 쓴다).
 */
import type { YtFeed } from './ytBench'
import { prepareFeed, withoutOwnerChannel } from './ytBench'
import { ensureYt, readCache } from './ytFeed'
import { mergeFeeds, readExtraFeed } from './ytExtra'
import { sampleFeed } from './ytSample'
import { radarPlan, type Opportunity } from './ytRadar'
import { brandPicks } from './brandAngle'
import { EMPTY_PREFS, briefOf, loadPrefs, type ChannelBrief, type RadarPrefs } from './radarStore'
import { FIXED_TOPIC_IDS } from './noticeKeywords'
import { interestTopics, wantsAi } from './interests'
import { isMarketingCustomer } from './persona'
import { isBrandEmpty, loadBrand } from '../brandProfile'

/** 꺼 둔 채널은 계산에서 뺀다(내 채널은 끌 수 없다) */
export function withoutDisabled(feed: YtFeed, overrides: Readonly<Record<string, { enabled?: boolean }>>): YtFeed {
  const off = new Set(Object.entries(overrides).filter(([, o]) => o.enabled === false).map(([id]) => id))
  if (off.size === 0) return feed
  const keep = feed.channels.filter((c) => c.mine || !off.has(c.id))
  const ids = new Set(keep.map((c) => c.id))
  return { ...feed, channels: keep, videos: feed.videos.filter((v) => ids.has(v.ch)) }
}

/** D-351 '내 본업으로 잇기' 칩에서 고른 것(후보 키 → 본업 id · '' = 그대로) — 이 브라우저에 */
export const BRAND_CHOICE_KEY = 'axmvp.mkbrand.v1'
export function readBrandChoice(): Map<string, string> {
  try {
    const v = JSON.parse(window.localStorage.getItem(BRAND_CHOICE_KEY) ?? '{}') as Record<string, unknown>
    return new Map(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === 'string').slice(0, 60))
  } catch {
    return new Map()
  }
}
export function writeBrandChoice(m: ReadonlyMap<string, string>): void {
  try {
    window.localStorage.setItem(BRAND_CHOICE_KEY, JSON.stringify(Object.fromEntries([...m.entries()].slice(-60))))
  } catch {
    /* 저장이 막혀도 이번 접속 동안은 그대로 */
  }
}

/** 화면과 같은 순위 계산(받은 자료 · 설정을 넣으면 바로 — 시험이 쓴다) */
export function rankHotPicks(feed: YtFeed, prefs: RadarPrefs, customer: boolean, brandChoice: ReadonlyMap<string, string> = new Map()): { picks: Opportunity[]; brief: ChannelBrief } {
  const base = customer ? withoutOwnerChannel(feed) : feed
  const prepared = prepareFeed(withoutDisabled(base, prefs.overrides))
  const marketOnly = customer && !wantsAi(prefs.interests ?? [])
  const plan = radarPlan(prepared, { overrides: prefs.overrides, mix: prefs.mix, muted: prefs.muted, fixedTopics: FIXED_TOPIC_IDS, interests: interestTopics(prefs.interests ?? []), marketOnly })
  const brief = briefOf(prefs)
  return { picks: brandPicks(plan.picks, brief, brandChoice), brief }
}

export interface HotPicks {
  picks: Opportunity[]
  brief: ChannelBrief
  /** 견본 자료로 계산했나(받아 둔 자료가 없을 때) */
  sample: boolean
  /** 자료를 받은 때(ms · 견본이면 0) */
  fetchedAt: number
  /** D-820 팀장 · 구독 고객이 아직 내 분야 · 관심 분야를 안 알려 줬나(마케팅 첫 화면의 '내 채널부터' 칸과 같은 조건) */
  needsStart: boolean
}

/** 지금 '이번 주 뜨는 주제'(강한 신호부터 최대 10개) */
export async function hotPicksNow(workspaceId: string | null): Promise<HotPicks> {
  const prefs = await loadPrefs(workspaceId).catch(() => null)
  const p: RadarPrefs = prefs ?? EMPTY_PREFS
  let cache = readCache()
  if (!cache) {
    await ensureYt().catch(() => undefined)
    cache = readCache()
  }
  const groups = Object.fromEntries((p.added ?? []).map((a) => [a.id, a.group]))
  const feed = cache ? mergeFeeds(cache.feed, readExtraFeed(), groups) : sampleFeed()
  const customer = isMarketingCustomer()
  const { picks, brief } = rankHotPicks(feed, p, customer, readBrandChoice())
  const needsStart = customer && (p.interests ?? []).length === 0 && isBrandEmpty(await loadBrand(workspaceId).catch(() => null))
  return { picks, brief, sample: !cache, fetchedAt: cache?.fetchedAt ?? 0, needsStart }
}
