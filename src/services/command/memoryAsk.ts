/**
 * D-960 기억 묻기 — '기억해 둔 거 뭐 있어 · 내가 기억해 달라고 한 거 뭐야 · 한솔테크 관련 기억 뭐 있어'.
 *
 * AI 비서 기억 창고('기억해 줘: …' 로 쌓인 것 · AI 비서가 대화에서 찾아 둔 것)를 그대로 한 장으로 — 새로 짓지 않는다(AI 0).
 * 업체를 말하면 그 업체에 묶인 기억 + 글에 그 업체 이름이 든 기억만. 기억 창고가 없는 계정(구독 고객)은 '없어요' 한 줄.
 * '○○ 지난번에 뭐라고 했지' 는 업체 기록(D-793 history) 그대로 — 여기는 '기억' 이라는 말을 한 것만.
 */
import type { Memory } from '../assistant/model'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { negated } from './spoken'
import type { CommandResult, CommandRow } from './types'

export interface MemoryAsk {
  clientId: string | null
  heard: string
}

const MEM_HEAD = /(?:기억해\s*(?:둔|놓은|놨던|뒀던|달라고\s*한|달라던)|기억\s*창고|기억하고\s*있는|기억(?:해)?\s*(?:둔\s*)?(?:거|것|내용|목록)|(?:관련|에\s*대한|에\s*대해)\s*기억)/
const MEM_TAIL = /(?:뭐\s*(?:있어|야|있지|있나|였지)|뭐야|뭔데|있어|보여\s*줘|보여줘|알려\s*줘|알려줘|정리해\s*줘|목록|좀)\s*[?.!~]*$|(?:거|것|기억|창고)\s*[?.!~]*$/
const MEM_ME = /^(?:나|내|제)(?:에\s*대해|에\s*대한|가|를|는)?\s*(?:뭐|뭘|무엇을?)\s*(?:기억하고\s*있어|기억해|알아)\s*[?.!~]*$|^뭐\s*기억하고\s*있어\s*[?.!~]*$/
// 글 속 이름표('[자료 · 내 기억(AI 비서 기억 창고' · '기억했어요 — AI 비서 기억 창고')는 묻는 말이 아니다
const MEM_NOT = /(기억해\s*줘|기억해줘|기억해\s*둬|기억해\s*놔|잊어|지워|빼\s*줘|기억\s*안\s*나|기억이\s*안|기억\s*나|기억날|어떻게|방법|기억했|[[\]()—·])/

export function memoryAsk(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): MemoryAsk | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (t.length < 4 || t.length > 40 || MEM_NOT.test(t) || negated(t)) return null
  if (!(MEM_ME.test(t) || (MEM_HEAD.test(t) && MEM_TAIL.test(t)))) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length > 1) return null
  const id = ids[0] ?? null
  const name = id ? (clients.find((c) => c.id === id)?.companyName ?? '') : ''
  return { clientId: id, heard: name ? `${name} 기억 보기` : '기억해 둔 것 보기' }
}

const md = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')
const bare = (name: string) => name.replace(/\(주\)|㈜|주식회사|\s+/g, '')

/** 기억 한 장 — memories 가 null 이면 기억 창고가 없는 계정(구독 고객) */
export function memoryResult(ask: MemoryAsk, memories: readonly Memory[] | null, records: readonly { id: string; companyName: string }[], canOpen: boolean): CommandResult {
  const name = ask.clientId ? (records.find((r) => r.id === ask.clientId)?.companyName ?? '') : ''
  const heard = [ask.heard]
  const link = canOpen ? [{ label: '기억 창고 열기', path: name ? `/assistant?mem=${encodeURIComponent(bare(name))}` : '/assistant?mem=' }] : []
  if (memories === null) return { kind: 'memory', ok: true, title: '아직 기억해 둔 것이 없어요', heard, rows: [], links: [], aiText: '' }
  const mine = ask.clientId
    ? memories.filter((m) => m.clientId === ask.clientId || (bare(name).length >= 2 && bare(m.text).includes(bare(name))))
    : memories
  const list = [...mine].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
  if (!list.length) {
    return {
      kind: 'memory',
      ok: true,
      title: name ? `${name}에 대해 기억해 둔 것이 없어요` : '아직 기억해 둔 것이 없어요',
      heard,
      rows: [],
      notes: ["'기억해 줘: …' 라고 말하면 여기에 쌓여요 — 다음 물음부터 AI 가 같이 봐요"],
      links: link,
      aiText: '',
    }
  }
  const rows: CommandRow[] = list.slice(0, 8).map((m, i) => ({ label: `${m.pinned ? '📌 ' : ''}${md(m.updatedAt) || '기억'}`, value: m.text.slice(0, 120), strong: i === 0 }))
  return {
    kind: 'memory',
    ok: true,
    title: name ? `${name}에 대해 기억해 둔 것 ${list.length}개` : `기억해 둔 것 ${list.length}개`,
    heard,
    rows,
    notes: [
      ...(list.length > 8 ? [`그 밖에 ${list.length - 8}개 — 기억 창고에서 모두 볼 수 있어요`] : []),
      "더하려면 '기억해 줘: …' · 고치거나 지우는 것은 기억 창고에서",
    ],
    links: link,
    aiText: '',
  }
}
