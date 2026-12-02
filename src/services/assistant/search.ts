/**
 * D-714 찾기(Ctrl K)에 AI 기록 — AI 비서 대화 · 화면에서 한 AI 일 · 기억을 내가 한 다른 일과 같은 창에서 찾는다.
 * 대표(2026-12-02) "궁금한 게 있으면 GPT · 클로드를 먼저 찾는 게 아니라 내 운영 체계를 먼저 찾게 · 쌓인 것을 다시 꺼내 쓰게."
 * 순수 함수(단위 시험) — 낱말이 모두 들어 있으면 맞음(띄어쓰기 무시). 업체 이름으로 찾으면 그 업체에 묶인 것도.
 */
import type { ActivityEntry } from './activity'
import type { Conversation, Memory } from './model'

export interface AiHit {
  kind: 'conv' | 'act' | 'mem'
  id: string
  label: string
  sublabel: string
  path: string
  at: string
}

const norm = (s: string) => String(s ?? '').toLowerCase().replace(/\s+/g, '')
const words = (q: string) => String(q ?? '').toLowerCase().split(/\s+/).map((w) => w.trim()).filter(Boolean)

function hitAll(hay: string, ws: readonly string[]): boolean {
  const h = norm(hay)
  return ws.length > 0 && ws.every((w) => h.includes(norm(w)))
}

/** 찾은 말 둘레 한 조각(목록 아래 줄) */
export function snippet(text: string, q: string, len = 40): string {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  const w = words(q)[0] ?? ''
  const at = w ? t.toLowerCase().indexOf(w) : -1
  if (at < 0) return t.length > len ? `${t.slice(0, len)}…` : t
  const from = Math.max(0, at - 12)
  const part = t.slice(from, from + len)
  return `${from > 0 ? '…' : ''}${part}${from + len < t.length ? '…' : ''}`
}

export function searchAiRecords(
  query: string,
  data: { convs: readonly Conversation[]; acts: readonly ActivityEntry[]; mems: readonly Memory[] },
  clientName: (id: string) => string = () => '',
  max = 8,
): AiHit[] {
  const ws = words(query)
  if (!ws.length || norm(query).length < 2) return []
  const out: AiHit[] = []
  for (const c of data.convs) {
    if (!c.messages.length) continue
    const name = clientName(c.clientId)
    const body = c.messages.map((m) => m.text).join(' ')
    if (!hitAll(`${c.title} ${name} ${body}`, ws)) continue
    const inTitle = hitAll(`${c.title} ${name}`, ws)
    out.push({ kind: 'conv', id: c.id, label: c.title, sublabel: ['AI 비서 대화', name, inTitle ? '' : snippet(body, query)].filter(Boolean).join(' · '), path: `/assistant?c=${encodeURIComponent(c.id)}`, at: c.updatedAt })
  }
  for (const a of data.acts) {
    const name = clientName(a.clientId)
    if (!hitAll(`${a.title} ${a.label} ${name} ${a.body}`, ws)) continue
    out.push({ kind: 'act', id: a.id, label: a.title, sublabel: [a.label || '화면에서 한 일', name].filter(Boolean).join(' · '), path: `/assistant?act=${encodeURIComponent(a.id)}`, at: a.at })
  }
  for (const m of data.mems) {
    const name = clientName(m.clientId)
    if (!hitAll(`${m.text} ${name}`, ws)) continue
    out.push({ kind: 'mem', id: m.id, label: m.text, sublabel: ['기억', name].filter(Boolean).join(' · '), path: `/assistant?mem=${encodeURIComponent(m.text.slice(0, 20))}`, at: m.updatedAt })
  }
  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, max)
}

/**
 * D-718 찾는 말이 물음처럼 보이나 — 그러면 찾기 창 맨 위에 'AI 비서에게 묻기'(Enter 한 번이면 AI 비서가 답).
 * 업체 이름 · 화면 이름 같은 짧은 낱말은 아니다(그때는 맨 아래 한 줄).
 */
export function looksLikeQuestion(q: string): boolean {
  const t = String(q ?? '').trim()
  if (t.length < 4) return false
  return /[?？]$|어떻게|어떤|뭐|무엇|무슨|왜|언제|얼마|몇|알려|정리해|써 ?줘|해 ?줘|만들어|할까|될까|되나|돼\??$|인가|일까|가능|차이|방법|조건|기준|요건/.test(t)
}

/* ------------------------------------------------------------------ */
/* D-731 내가 쓴 글 — 스레드 글 · 릴스/틱톡 대본도 찾기(Ctrl K)에서                     */
/* ------------------------------------------------------------------ */

/** 찾기에 쓰는 글 한 줄(스레드 · 릴스/틱톡 기록표의 줄에서 필요한 칸만) */
export interface PostLite {
  /** D-731 스레드 · 릴스/틱톡 · D-733 긴 영상 기획(내 콘텐츠 줄) */
  kind: 'thread' | 'short' | 'long'
  id: string
  topic: string
  /** 본문(스레드 글 · 대본) + 설명 글 · 태그 */
  text: string
  status: 'draft' | 'posted'
  postedOn: string
  savedAt: string
  /** D-733 긴 영상은 단계 이름(아이디어 · 대본 준비 · 게시 완료 …)을 그대로 */
  stateLabel?: string
}

export interface PostHit {
  id: string
  label: string
  sublabel: string
  path: string
  at: string
}

const md = (ymd: string) => (ymd ? `${Number(ymd.slice(5, 7))}/${Number(ymd.slice(8, 10))}` : '')
const firstLineOf = (s: string) => (String(s ?? '').split('\n').map((l) => l.replace(/^\[[^\]]*\]\s*/, '').trim()).find(Boolean) ?? '').slice(0, 60)

/** 낱말이 모두 들어 있는 글 — 최근 것 먼저 · 누르면 그 글이 글 칸에 열리는 주소(?open=) */
export function searchMyPosts(query: string, posts: readonly PostLite[], max = 5): PostHit[] {
  const ws = words(query)
  if (!ws.length || norm(query).length < 2) return []
  const out: PostHit[] = []
  for (const p of posts) {
    if (!hitAll(`${p.topic} ${p.text}`, ws)) continue
    const kind = p.kind === 'thread' ? '스레드 글' : p.kind === 'short' ? '릴스 · 틱톡 대본' : '긴 영상 기획'
    const state = p.stateLabel || (p.status === 'posted' ? `올림${p.postedOn ? ` ${md(p.postedOn)}` : ''}` : '쓰다 둔 것')
    const label = p.topic.trim() || firstLineOf(p.text) || (p.kind === 'thread' ? '제목 없는 글' : p.kind === 'short' ? '제목 없는 대본' : '제목 없는 영상')
    const inTitle = hitAll(label, ws)
    out.push({
      id: p.id,
      label,
      sublabel: [kind, state, inTitle ? '' : snippet(p.text, query)].filter(Boolean).join(' · '),
      // 긴 영상은 내 콘텐츠의 그 줄(D-355 ?idea=) · 스레드 · 릴스는 글 칸(?open=)
      path: p.kind === 'long' ? `/marketing?view=make&idea=${encodeURIComponent(p.id)}` : `/marketing/${p.kind === 'thread' ? 'threads' : 'shorts'}?open=${encodeURIComponent(p.id)}`,
      at: p.savedAt,
    })
  }
  return out.sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, max)
}
