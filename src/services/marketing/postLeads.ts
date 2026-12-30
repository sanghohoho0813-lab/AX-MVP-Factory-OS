/**
 * D-1047 어느 글이 고객을 데려왔나 — 글마다 다른 상담 신청 주소(lib/postTag)로 들어온 신청을 그 글과 잇는다.
 *
 * 예전에는 '스레드를 보고 온 분' 까지만 알았다. 글을 스무 편 올려도 어느 글이 상담을 만들었는지 몰라, 다음에 무엇을 쓸지 감으로 골랐고
 * 통화할 때도 이분이 무슨 글을 읽고 왔는지 몰랐다.
 *  - 새 저장 0 — 업체 기록의 표시(sales.postCode) + 글 보관함 · 내 콘텐츠를 볼 때 맞춰 본다. 못 찾으면 말하지 않는다(글을 지웠거나 다른 기기의 새 글).
 *  - 세는 것은 그 주소로 신청한 업체뿐이다. 댓글 · 전화로 온 문의는 손으로 적은 '문의' 숫자 그대로 둔다(둘 가운데 큰 쪽을 보인다).
 *  - 계약은 신청한 뒤에 계약한 업체만.
 * 규칙 계산이다(AI 아님).
 */
import { postCode, postCodesIn } from '../../lib/postTag'
import { packPostId } from './packPost'
import { firstLineOf } from './firstLine'
import type { ThreadPost } from './threads'
import type { ContentIdea } from './radarStore'
import { contractStageOf, type ClientOpsRecord } from '../../types/clientOps'

export interface PostRef {
  id: string
  where: '스레드' | '블로그' | '유튜브'
  /** 글 첫 줄(스레드) · 주제(긴 글 · 영상) */
  title: string
  /** 비슷한 글을 또 쓸 때 들고 갈 주제 — 없으면 '' */
  topic: string
  /** 올린 날 — 아직이면 '' */
  postedOn: string
  href: string
}

/** 1주일치 글의 주제는 '11/2(월) · 무엇 — 주제' 꼴 — 주제만 */
export const plainTopic = (t: string): string => (/^\d{1,2}\/\d{1,2}\([월화수목금토일]\)/.test(t) ? t.slice(t.lastIndexOf(' — ') + (t.includes(' — ') ? 3 : 0)) : t).trim()

export type PostIndex = ReadonlyMap<string, PostRef>

export function postIndex(threads: readonly ThreadPost[], ideas: readonly Pick<ContentIdea, 'id' | 'topic' | 'publishDate' | 'savedAt'>[]): PostIndex {
  const out = new Map<string, PostRef>()
  // 같은 표시가 두 글에 있으면(글을 베껴 새로 만든 것) 먼저 올린 글 — 올리지 않은 글은 뒤로
  const order = [...threads].sort((a, b) => (a.postedOn || '9999').localeCompare(b.postedOn || '9999') || a.savedAt.localeCompare(b.savedAt))
  for (const p of order) {
    const ref: PostRef = { id: p.id, where: '스레드', title: firstLineOf(p.body), topic: plainTopic(p.topic), postedOn: p.status === 'posted' ? p.postedOn : '', href: `/marketing/threads?open=${encodeURIComponent(p.id)}` }
    for (const c of new Set([...postCodesIn(p.selfComment), ...postCodesIn(p.body), postCode(p.id)])) if (!out.has(c)) out.set(c, ref)
  }
  for (const i of [...ideas].sort((a, b) => a.savedAt.localeCompare(b.savedAt))) {
    for (const [kind, where] of [['blog', '블로그'], ['youtube', '유튜브']] as const) {
      const c = postCode(packPostId(kind, i.topic))
      if (!out.has(c)) out.set(c, { id: i.id, where, title: i.topic, topic: i.topic, postedOn: i.publishDate, href: `/marketing/youtube?view=make&idea=${encodeURIComponent(i.id)}` })
    }
  }
  return out
}

const cut = (t: string, n: number) => (t.length <= n ? t : `${t.slice(0, n).replace(/[\s,.·]+$/, '')}…`)
const md = (d: string) => (d ? ` ${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '')

export const postTitle = (p: Pick<PostRef, 'title'>, max = 34): string => cut(p.title, max)
/** '스레드 12/20 ‘퇴직금, 미리 준비하면…’' — 화면에만(고객에게 보내는 글에는 넣지 않는다) */
export const postLine = (p: PostRef, max = 34): string => `${p.where}${md(p.postedOn)} ‘${postTitle(p, max)}’`

export interface PostLeads {
  code: string
  leads: number
  signed: number
}

type Rec = Pick<ClientOpsRecord, 'status' | 'sales' | 'contract' | 'createdAt' | 'archivedAt'>

/** 표시마다 — 신청한 업체 수 · 그 뒤 계약한 수(많은 순) */
export function leadsByPost(records: readonly Rec[]): Map<string, PostLeads> {
  const out = new Map<string, PostLeads>()
  for (const r of records) {
    const code = r.sales?.postCode
    if (!code) continue
    const v = out.get(code) ?? { code, leads: 0, signed: 0 }
    v.leads += 1
    const at = r.contract?.signedAt ?? ''
    if (contractStageOf(r.status) !== 'pre' && (!at || at >= r.createdAt.slice(0, 10))) v.signed += 1
    out.set(code, v)
  }
  return out
}

/** 글 하나에 온 신청 — 글 안의 표시와 글 id 로 셈한 표시를 같이 본다 */
export function leadsOfPost(p: Pick<ThreadPost, 'id' | 'body' | 'selfComment'>, by: ReadonlyMap<string, PostLeads>): { leads: number; signed: number } {
  let leads = 0
  let signed = 0
  for (const c of new Set([...postCodesIn(p.selfComment), ...postCodesIn(p.body), postCode(p.id)])) {
    leads += by.get(c)?.leads ?? 0
    signed += by.get(c)?.signed ?? 0
  }
  return { leads, signed }
}

/** 고객을 가장 많이 데려온 글 — 계약이 먼저, 그다음 신청 수, 그다음 최근 글. 없으면 [] */
export function bestPosts(records: readonly Rec[], index: PostIndex): Array<PostRef & { leads: number; signed: number }> {
  const by = new Map<string, PostRef & { leads: number; signed: number }>()
  for (const v of leadsByPost(records).values()) {
    const ref = index.get(v.code)
    if (!ref) continue
    const cur = by.get(ref.id + ref.where) ?? { ...ref, leads: 0, signed: 0 }
    by.set(ref.id + ref.where, { ...cur, leads: cur.leads + v.leads, signed: cur.signed + v.signed })
  }
  return [...by.values()].sort((a, b) => b.signed - a.signed || b.leads - a.leads || b.postedOn.localeCompare(a.postedOn))
}

/** 화면 숫자용 — 손으로 적은 '문의' 와 주소로 센 신청 가운데 큰 쪽(적은 값은 바꾸지 않는다) */
export const withAutoInquiries = (posts: readonly ThreadPost[], by: ReadonlyMap<string, PostLeads>): ThreadPost[] =>
  posts.map((p) => {
    const n = leadsOfPost(p, by).leads
    return n > (p.stats.inquiries ?? 0) ? { ...p, stats: { ...p.stats, inquiries: n } } : p
  })
