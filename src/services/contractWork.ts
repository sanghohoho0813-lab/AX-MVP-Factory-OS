/**
 * D-1013 계약하면 업무가 실제로 시작된다 — 제안서 항목 → 업무 탭 항목 · '절반은 마칠 때' → 그 업무가 끝나면 묻는 잔금. 순수 함수.
 *
 * 계약 완료 창은 '업무 시작까지 한 번에 들어갑니다' 라고 하는데, 기본 업무 여섯 가지를 쓰지 않는 계정(구독 고객 · 팀장)은
 * 제안한 일이 업무 항목에 없으면 업무 탭이 빈 채였다. 그러면 진행 보고 · 성과 보고 · 완료 안내 · '받을 때가 됐나요?' 가 모두 읽을 것이 없다.
 *
 *  - 새 표 · 새 상태 칸은 없다 — 있던 '내 업무 항목'(ops_custom_services)에 이름만 더하고, 받는 조건은 있던 '마치면'(project_done)을 쓴다.
 *  - 창에서 사람이 켠 것만 만들고 시작한다(저장을 눌러야 생긴다).
 */
import type { ClientOpsRecord, ServiceKey } from '../types/clientOps'
import { SERVICES } from '../content/clientOpsCatalog'
import type { ContractCloseLine } from './salesContract'

/** 이름 견주기 — 띄어쓰기 · 끝의 '패키지' 는 같은 것으로 */
export const workNameKey = (v: string): string => v.replace(/\s*패키지$/, '').replace(/\s+/g, '').toLowerCase()
export const workName = (v: string): string => v.replace(/\s*패키지$/, '').replace(/\s+/g, ' ').trim()

export interface ContractWork {
  name: string
  /** 제안서에 적은 '하는 일' — 업무 메모(비어 있을 때만)로 옮긴다 */
  scope: string
  /** 이미 있는 업무 항목이면 그 열쇠, 새로 만들 것이면 null */
  key: ServiceKey | null
  /** new 새 항목 · ready 시작 전 · hold 보류 중 · done 지난번에 끝냄 · running 이미 하는 중 */
  state: 'new' | 'ready' | 'hold' | 'done' | 'running'
  on: boolean
  /** D-1119 '원하시면' 을 켜서 들어온 일 — 끄면 같이 빠진다 */
  opt?: string
}

/** 계약할 일 이름들 → 업무 항목마다 지금 상태. 같은 이름은 한 번만 */
export function contractWorks(
  record: Pick<ClientOpsRecord, 'services'>,
  items: readonly { name: string; scope?: string }[],
  opts: { again?: boolean; services?: readonly { key: ServiceKey; label: string }[] } = {},
): ContractWork[] {
  const services = opts.services ?? SERVICES
  const out: ContractWork[] = []
  for (const it of items) {
    const name = workName(it.name)
    if (!name || out.some((w) => workNameKey(w.name) === workNameKey(name))) continue
    const meta = services.find((s) => workNameKey(s.label) === workNameKey(name))
    const status = meta ? (record.services[meta.key]?.status ?? 'not_started') : null
    const state: ContractWork['state'] =
      status === null ? 'new' : status === 'done' ? 'done' : status === 'on_hold' ? 'hold' : status === 'in_progress' || status === 'waiting_client' ? 'running' : 'ready'
    // 지난번에 끝낸 일은 이번에 새로 계약한 것일 때만 켜 둔다(끝낸 때가 새로 바뀐다)
    out.push({ name, scope: (it.scope ?? '').trim(), key: meta?.key ?? null, state, on: state === 'done' ? !!opts.again : true })
  }
  return out
}

/**
 * 비용 조건이 '계약할 때 절반 · 마칠 때 절반' 인가 — 두 마디가 다 절반이라고 적힌 것만.
 * 세 번에 나누는 것 · 비율이 다른 것 · '지원금의 50%' 같은 성공보수 · 할인은 나누지 않는다(잘못 나누느니 사람이 줄을 나눈다).
 */
export function isHalfTerm(terms: string): boolean {
  const half = '(?:절반|반반|50\\s*(?:%|퍼센트|프로))'
  const at = '(?:계약|착수|시작|선금)'
  const end = '(?:마치|마칠|마친|끝나|끝낸|완료|잔금)'
  const rates = terms.match(/\d+(?:\.\d+)?\s*(?:%|퍼센트|프로)/g) ?? []
  if (rates.some((r) => !/^50\s*\D/.test(r))) return false
  if (/중간|중도|할인|지원금|실행|조달|성공|만\s*원|없음|없이/.test(terms)) return false
  const parts = terms.split(/[·,/+\n]|\s그리고\s|하고\s/).map((p) => p.trim()).filter(Boolean)
  const has = (a: string, b: string) => parts.some((p) => new RegExp(`${a}.*${b}`).test(p))
  // '계약할 때 50%, 나머지는 마칠 때' 도 절반씩이다
  return has(at, half) && (has(end, half) || has('(?:나머지|잔금|잔액)', '(?:마치|마칠|마친|끝나|끝낸|완료)'))
}

/**
 * 계약할 때 절반 · 마칠 때 절반 — 계약금 한 줄 + 하는 일마다 잔금(그 업무를 끝내면 '받을 때가 됐나요?' 를 묻는다).
 * 합계는 그대로다 · 계약금은 만원 단위로 올림 · 금액이 없는 줄은 그대로 둔다.
 */
export function halfLines(list: readonly ContractCloseLine[]): ContractCloseLine[] {
  return eachOption(list, halfOf)
}
/**
 * D-1119 '원하시면' 을 켜서 생긴 줄(opt)은 따로 나누고 합친다 — 그 일의 돈이 다른 일의 계약금에 섞이면, 켠 뒤 줄을 고치고 껐을 때 얼마를 빼야 하는지 알 수 없다
 * (잔금을 고치면 합계가 틀린 채 남았다).
 */
function eachOption(list: readonly ContractCloseLine[], fn: (l: readonly ContractCloseLine[]) => ContractCloseLine[]): ContractCloseLine[] {
  const names = [...new Set(list.flatMap((l) => (l.opt ? [l.opt] : [])))]
  return [...fn(list.filter((l) => !l.opt)), ...names.flatMap((n) => fn(list.filter((l) => l.opt === n)).map((l) => ({ ...l, opt: n })))]
}
function halfOf(all: readonly ContractCloseLine[]): ContractCloseLine[] {
  // D-1019 매달 받는 돈은 나누지 않는다
  const each = all.filter((l) => l.monthly)
  const lines = all.filter((l) => !l.monthly)
  const priced = lines.filter((l) => (l.amount ?? 0) > 0)
  if (priced.length === 0) return all.map((l) => ({ ...l }))
  const first = (n: number) => Math.min(n, Math.ceil(n / 2 / 10_000) * 10_000)
  const name = (l: ContractCloseLine) => l.label.trim()
  const one = priced.length === 1
  const of = (l: ContractCloseLine, word: string) => (name(l) && name(l) !== '계약금' ? `${name(l)} ${word}` : word)
  const deposit: ContractCloseLine = { label: one ? of(priced[0], '계약금') : '계약금(절반)', amount: priced.reduce((s, l) => s + first(l.amount as number), 0) }
  const rest = priced.map((l) => ({ label: of(l, '잔금'), amount: (l.amount as number) - first(l.amount as number), onDone: true, work: name(l) })).filter((l) => l.amount > 0)
  return [deposit, ...rest, ...lines.filter((l) => !((l.amount ?? 0) > 0) && name(l)).map((l) => ({ ...l })), ...each.map((l) => ({ ...l }))]
}

/** 나눠 둔 뒤 줄을 고쳤으면 고친 그대로 합친다 — 하는 일이 하나면 계약금 + 잔금을 한 줄로, 여럿이면 '마치면' 조건만 떼어 낸다. 합계는 그대로 */
export function wholeLines(list: readonly ContractCloseLine[]): ContractCloseLine[] {
  return eachOption(list, wholeOf)
}
function wholeOf(lines: readonly ContractCloseLine[]): ContractCloseLine[] {
  const rest = lines.filter((l) => l.onDone)
  const work = rest.length === 1 ? (rest[0].work ?? '').trim() : ''
  const first = lines.find((l) => !l.onDone && (l.label.trim() === `${work} 계약금` || l.label.trim() === '계약금'))
  if (rest.length === 1 && first) return lines.filter((l) => l !== rest[0]).map((l) => (l === first ? { label: work || '계약금', amount: (first.amount ?? 0) + (rest[0].amount ?? 0) } : { ...l }))
  return lines.map((l) => ({ label: l.label, amount: l.amount, ...(l.monthly ? { monthly: l.monthly } : {}) }))
}
