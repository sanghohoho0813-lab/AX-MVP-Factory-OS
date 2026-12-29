/**
 * D-1037 명함 → 새 잠재고객(이미 있는 업체면 빈 칸만).
 *
 * 저장은 있던 길 그대로 — 새 업체는 createClient(처음부터 한 번에), 있던 업체는 editClient 로 그 순간 저장된 판의 빈 칸만.
 * 누를 때마다 업체 목록을 새로 읽는다 — 중간에 끊겨 다시 눌러도 넣은 곳은 또 만들지 않는다. 되돌리기는 엑셀 목록 옮겨 오기와 같은 undoImport.
 */
import { contractStageOf, type ClientOpsRecord } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { createClient, editClient, listClients, withNewNote } from './clientOpsService'
import type { ImportResult } from './clientBulkImport'
import { cardTitle, isBossCard, type CardRead } from './bizCard'
import { cardTodo, metWord, sourceOfPlace } from './cardMet'
import { companyKey, findClientForCretop } from './clientMatch'
import { phoneDigits } from './clientTwin'
import { withFactValue } from './customerFacts'
import { withNewProspect } from './salesPipeline'

export interface CardMet {
  /** 만난 날 */
  on: string
  /** 만난 곳(안 적었으면 '') */
  place: string
  /** 첫 인사를 오늘 보낼 안내에 올릴까 */
  greet: boolean
}

const live = (r: ClientOpsRecord) => !r.archivedAt
const digits = phoneDigits

/** 이 명함의 업체가 이미 있나 — 회사 이름 · 사업자등록번호가 같거나(보관한 곳은 빼고), 회사 이름 없는 명함이 그분 번호와 같을 때 */
export function clientOfCard(card: CardRead, clients: readonly ClientOpsRecord[]): ClientOpsRecord | null {
  const list = clients.filter(live)
  const same = card.company.trim() || card.bizNo ? findClientForCretop(list, { name: card.company, bizNo: card.bizNo }) : null
  if (same) return same
  const byPhone = card.mobile ? list.filter((r) => digits(r.contactPhone) === digits(card.mobile)) : []
  if (byPhone.length !== 1) return null
  const [hit] = byPhone
  // 회사 이름이 다르면 다른 회사일 수 있다(한 분이 회사 둘) — 사람 이름으로 등록해 둔 곳만 같은 업체로 본다
  const byPerson = [hit.contactName, hit.representativeName].some((n) => n.trim() && companyKey(n) === companyKey(hit.companyName))
  return !card.company.trim() || byPerson ? hit : null
}

/** 같은 휴대폰인데 회사 이름이 다른 업체 — 알리기만 한다 */
export function samePhoneClient(card: CardRead, clients: readonly ClientOpsRecord[]): ClientOpsRecord | null {
  if (!card.mobile || clientOfCard(card, clients)) return null
  return clients.find((r) => live(r) && digits(r.contactPhone) === digits(card.mobile)) ?? null
}

const flat = (v: string) => v.replace(/[\s()·,-]/g, '').toLowerCase()

/** 명함 → 업체 기록. 이미 적힌 칸은 덮지 않고, 다른 분의 명함이면 메모에 한 줄로 남긴다 */
export function withCard(record: ClientOpsRecord, card: CardRead, met: CardMet, at: string, today: string, created: boolean): { record: ClientOpsRecord; filled: string[] } {
  let next = record
  const filled: string[] = []
  const memo: string[] = []
  const blank = (key: 'contactName' | 'contactTitle' | 'contactPhone' | 'contactEmail' | 'companyPhone', value: string, label: string) => {
    const v = value.trim()
    if (!v || String(next[key] ?? '').trim()) return false
    next = { ...next, [key]: v }
    filled.push(label)
    return true
  }
  const fact = (key: 'representativeName' | 'businessNumber' | 'businessAddress', value: string, label: string) => {
    const v = value.trim()
    if (!v || String(next[key] ?? '').trim()) return
    next = withFactValue(next, key, v, { source: 'manual', now: at })
    filled.push(label)
  }
  const name = card.name.trim()
  const phone = digits(card.mobile)
  const owner = next.contactName.trim()
  const samePerson = !owner || (!!name && flat(owner).includes(flat(name))) || (!!phone && phone === digits(next.contactPhone))
  const boss = isBossCard(card)
  if (samePerson) {
    blank('contactName', name, '이름')
    if (!owner || flat(owner).includes(flat(name))) blank('contactTitle', card.title, '직함')
    if (card.mobile && next.contactPhone.trim() && digits(next.contactPhone) !== phone) memo.push(`휴대폰 ${card.mobile}`)
    else blank('contactPhone', card.mobile, '휴대폰')
    if (card.email && next.contactEmail.trim() && flat(next.contactEmail) !== flat(card.email)) memo.push(card.email)
    else blank('contactEmail', card.email, '이메일')
  } else memo.push([[name, card.title.trim()].filter(Boolean).join(' '), card.mobile, card.email].filter(Boolean).join(' · '))
  if (boss) fact('representativeName', name, '대표 이름')
  fact('businessNumber', card.bizNo, '사업자등록번호')
  fact('businessAddress', card.address, '주소')
  if (digits(card.tel) !== digits(next.contactPhone)) blank('companyPhone', card.tel, '회사 전화')
  const line = memo.filter(Boolean).join(' · ')
  if (line && !next.notes_list.some((n) => n.text.includes(line))) {
    next = withNewNote(next, `명함(${metWord(met.on, met.place)}) — ${line}`)
    filled.push('메모')
  }
  const greetable = contractStageOf(next.status) === 'pre' && !next.nextAction.trim()
  if (met.greet && greetable && (created || filled.length > 0)) next = { ...next, nextAction: cardTodo(met.on, met.place), nextActionDueDate: today }
  if (created) next = withNewProspect(next, sourceOfPlace(met.place), at)
  else if (filled.length === 0) return { record, filled }
  return { record: withActivity(next, created ? 'sales' : 'profile', created ? `명함으로 등록 — ${metWord(met.on, met.place)}` : `명함으로 빈 칸 채움 — ${filled.join(' · ')}`, null, at), filled }
}

export interface CardRow {
  key: string
  card: CardRead
}
export interface CardDone {
  /** 줄(key) → 저장된 업체 */
  at: Map<string, { client: ClientOpsRecord; how: 'added' | 'filled' | 'same' }>
  /** 되돌리기에 쓰는 것 */
  result: ImportResult
}
export class CardsStopped extends Error {
  readonly done: CardDone
  constructor(done: CardDone, cause: unknown) {
    super(cause instanceof Error ? cause.message : '저장하지 못했습니다', { cause })
    this.done = done
  }
}

export async function saveCards(workspaceId: string | null, rows: readonly CardRow[], met: CardMet, today: string): Promise<CardDone> {
  const done: CardDone = { at: new Map(), result: { added: [], filled: [], works: [] } }
  try {
    const known = [...(await listClients(workspaceId))]
    for (const { key, card } of rows) {
      const at = new Date().toISOString()
      const hit = clientOfCard(card, known)
      if (hit) {
        let before: ClientOpsRecord | null = null
        const after = await editClient(workspaceId, hit.id, (now) => {
          const r = withCard(now, card, met, at, today, false)
          before = r.filled.length ? now : null
          return r.filled.length ? r.record : null
        })
        const at0 = known.findIndex((r) => r.id === hit.id)
        if (at0 >= 0) known[at0] = after
        if (before) done.result.filled.push({ before, after })
        done.at.set(key, { client: after, how: before ? 'filled' : 'same' })
      } else {
        const made = await createClient(workspaceId, { companyName: cardTitle(card), status: 'waiting' }, (m) => withCard(m, card, met, at, today, true).record)
        known.push(made)
        done.result.added.push(made)
        done.at.set(key, { client: made, how: 'added' })
      }
    }
    return done
  } catch (cause) {
    throw new CardsStopped(done, cause)
  }
}
