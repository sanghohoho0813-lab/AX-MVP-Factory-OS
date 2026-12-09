/**
 * D-761 말로 뽑은 콘텐츠의 재료 · 초안 — 마케팅 모듈 함수를 그대로 부른다(같은 순위 · 같은 틀).
 *   - 뜨는 주제: hotPicksNow(콘텐츠 레이더 화면과 같은 계산)
 *   - 초안: 콘텐츠 묶음 makePack(긴 영상 · 릴스 · 블로그) · 스레드 틀 skeletonDraft(추천 틀부터)
 * 규칙 계산이다 — AI 가 아니다.
 */
import { customSource, makePack, packSourceOf, type ContentPack, type PackSource } from '../marketing/contentPack'
import { hotPicksNow } from '../marketing/hotPicks'
import { STRENGTH_LABEL, type Opportunity } from '../marketing/ytRadar'
import { recommendThread } from '../marketing/quickStart'
import { THREAD_TEMPLATES, skeletonDraft, templateOf } from '../marketing/threads'
import type { ChannelBrief } from '../marketing/radarStore'
import type { ContentDraftDeps, ContentPick, ContentPlatform } from './contentCommand'

const blockText = (p: ContentPack, id: string, nth = 0): string => p.sections.find((x) => x.id === id)?.blocks[nth]?.text ?? ''
const sectionAll = (p: ContentPack, id: string): string =>
  (p.sections.find((x) => x.id === id)?.blocks ?? []).map((b) => `[${b.label}]\n${b.text}`).join('\n\n')

/** 재료 하나 → 형식별 초안(variant: 같은 주제로 여러 개를 달라고 했을 때 몇 번째) */
export function draftFromSource(src: PackSource, brief: ChannelBrief | null, platform: ContentPlatform, variant: number, today?: string): { title: string; body: string } {
  const pack = makePack(src, brief)
  const title = pack.sections.find((x) => x.id === 'titles') ? (src.titles[variant] ?? pack.headline) : pack.headline
  if (platform === 'threads') {
    const rec = recommendThread({ topic: src.topic, today })
    const keys = [rec.template, ...THREAD_TEMPLATES.map((t) => t.key).filter((k) => k !== rec.template)]
    const tpl = templateOf(keys[variant % keys.length]) ?? THREAD_TEMPLATES[0]
    return { title: `${src.topic} — 스레드 '${tpl.name}' 틀`, body: `첫 줄: ${src.hook}\n\n${skeletonDraft(tpl, src.topic)}` }
  }
  if (platform === 'long') return { title, body: sectionAll(pack, 'video') }
  if (platform === 'blog') return { title, body: sectionAll(pack, 'blog') }
  if (platform === 'shorts') return { title, body: blockText(pack, 'shorts', variant % 2) || blockText(pack, 'shorts') }
  // 형식을 말하지 않으면 — 제목 후보 · 첫 문장 · 릴스 대본 하나(가장 많이 쓰는 모양)
  return {
    title,
    body: [`[제목 후보]\n${blockText(pack, 'titles', 0)}`, `[첫 문장]\n${src.hook}`, `[릴스 · 쇼츠 대본]\n${blockText(pack, 'shorts', variant % 2) || blockText(pack, 'shorts')}`].join('\n\n'),
  }
}

/** 실제로 쓰는 재료(작업공간 · 오늘) — contentCommand 의 실행기에 넣는다 */
export function liveContentDeps(workspaceId: string | null, today: string): ContentDraftDeps {
  const byKey = new Map<string, Opportunity>()
  let brief: ChannelBrief | null = null
  return {
    now: Date.now(),
    picks: async () => {
      const got = await hotPicksNow(workspaceId)
      brief = got.brief
      for (const o of got.picks) byKey.set(o.key, o)
      const picks: ContentPick[] = got.picks.map((o) => ({ key: o.key, topic: o.topic, strength: STRENGTH_LABEL[o.strength] ?? '', why: o.summary }))
      return { picks, sample: got.sample, fetchedAt: got.fetchedAt, needsStart: got.needsStart }
    },
    draft: (pick, platform, variant) => {
      const o = byKey.get(pick.key)
      const src = o ? packSourceOf(o) : customSource(pick.topic)
      if (!src) return { title: pick.topic, body: '' }
      return draftFromSource(src, brief, platform, variant, today)
    },
  }
}
