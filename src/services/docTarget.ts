/**
 * D-884 대화창에 붙인 서류가 어느 회사 것인가 — 오늘 대화창 · AI 비서가 같이 쓴다.
 *
 *  ① 등록 창과 같은 읽기(서류 종류별 칸 — 사업자등록증 · 등기부 · 크레탑 …에서 읽은 이름 · 번호 → 번호가 맞으면 번호 · 아니면 이름)
 *  ② 어느 서류든 — 글 속 사업자등록번호가 등록된 업체의 번호와 같으면 그 업체 · 아니면 업체 이름 전체가 글에 그대로 있을 때(딱 한 곳일 때만)
 *
 * 이름 조각 · 별명으로 짐작하지 않는다(서류 글에는 다른 회사 이름도 섞여 있다). 읽기만 한다(저장 0 · AI 0). 무거운 읽기 부품은 쓸 때 받는다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import type { ReadMethod } from './docAutoFill'
import type { DocCompany } from './homeAsk/homeDocs'

export interface ReadDocLite {
  fileName: string
  text: string
  method?: ReadMethod
}

export interface DocClientLite {
  id: string
  companyName: string
  businessNumber?: string | null
}

const digits = (s: string) => String(s ?? '').replace(/[^0-9]/g, '')
/** 회사 이름 알맹이 — (주) · 주식회사 · 띄어쓰기 · 문장부호를 뗀다 */
const core = (s: string) =>
  String(s ?? '')
    .replace(/\(\s*주\s*\)|㈜|주식회사|\(\s*유\s*\)|유한회사|유한책임회사/g, '')
    .replace(/[\s.,·・()[\]{}'"`~!@#$%^&*_+=|\\/:;<>?-]/g, '')
    .toLowerCase()

/** 글 속 사업자등록번호 — '123-45-67890' 꼴(전화는 3-4-4 · 2-3-4 라 겹치지 않는다) · '사업자…번호' 뒤에 붙여 쓴 10자리 */
export function bizNosInText(text: string): string[] {
  const t = String(text ?? '')
  const out = new Set<string>()
  for (const m of t.matchAll(/(?<![\d-])(\d{3})\s?-\s?(\d{2})\s?-\s?(\d{5})(?![\d-])/g)) out.add(`${m[1]}${m[2]}${m[3]}`)
  for (const m of t.matchAll(/사업자\s*(?:등록)?\s*번호[^0-9\n]{0,12}(\d{10})(?!\d)/g)) out.add(m[1])
  return [...out]
}

/**
 * 서류 글 → 등록된 업체 — ① 사업자등록번호가 같은 업체 ② (번호로 못 찾았을 때) 이름 전체(알맹이 3자 이상)가 글에 그대로 든 업체.
 * 여럿이면 여럿 그대로 돌려준다(부르는 쪽이 묻는다).
 */
export function clientsInDocText(text: string, clients: readonly DocClientLite[]): { ids: string[]; by: 'bizNo' | 'name' | 'none' } {
  const body = String(text ?? '').slice(0, 20000)
  const nos = new Set(bizNosInText(body))
  if (nos.size) {
    const hit = clients.filter((c) => {
      const d = digits(c.businessNumber ?? '')
      return d.length === 10 && nos.has(d)
    })
    if (hit.length) return { ids: [...new Set(hit.map((c) => c.id))], by: 'bizNo' }
  }
  const q = core(body)
  const hits = clients
    .map((c) => ({ id: c.id, n: core(c.companyName) }))
    .filter((c) => c.n.length >= 3)
    .map((c) => ({ ...c, at: q.indexOf(c.n) }))
    .filter((c) => c.at >= 0)
  // 긴 이름에 들어 있는 짧은 이름은 뺀다('A테크' 와 'A테크솔루션')
  const full = hits.filter((h) => !hits.some((o) => o !== h && o.n.length > h.n.length && o.n.includes(h.n)))
  const ids = [...new Set(full.sort((a, b) => a.at - b.at).map((h) => h.id))]
  return ids.length ? { ids: ids.slice(0, 5), by: 'name' } : { ids: [], by: 'none' }
}

export async function docCompanyFrom(docs: readonly ReadDocLite[], clients: readonly ClientOpsRecord[]): Promise<DocCompany | null> {
  const readable = docs.filter((d) => d.text.trim())
  if (readable.length === 0) return null
  const [{ guessNewClientFromDocs }, { findClientForCretop }, { docCompanyOf }] = await Promise.all([import('./newClientFromDocs'), import('./clientMatch'), import('./homeAsk/homeDocs')])
  const { guess } = guessNewClientFromDocs(readable.map((d) => ({ fileName: d.fileName, text: d.text, method: d.method ?? 'text' })))
  const co = docCompanyOf(guess, clients, findClientForCretop)
  if (co?.clientId) return co
  return docCompanyByText(readable.map((d) => `${d.fileName}\n${d.text}`).join('\n'), clients, co)
}

/** ② 만 — 등록 창 읽기가 못 찾았을 때(인증서 · 증명서처럼 회사 칸을 읽는 규칙이 없는 서류) */
export function docCompanyByText(text: string, clients: readonly ClientOpsRecord[], fallback: DocCompany | null = null): DocCompany | null {
  const live = clients.filter((c) => c.archivedAt === null)
  const hit = clientsInDocText(text, live)
  if (hit.ids.length === 1) {
    const c = live.find((x) => x.id === hit.ids[0])
    if (c) return { clientId: c.id, name: c.companyName, bizNo: c.businessNumber ?? '', contact: fallback?.contact ?? '' }
  }
  return fallback
}
