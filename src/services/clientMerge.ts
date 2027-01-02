/**
 * SYNC-2(D-547) 업체 기록 저장이 부딪혔을 때 — 읽은 판(base) · 내가 고친 것(mine) · 먼저 저장된 것(theirs) 셋을 합친다.
 *
 * 예전: 다른 창 · 다른 기기 · 팀장이 먼저 저장했으면 이쪽 저장이 막히고, 방금 고친 것은 화면이 다시 불러오며 사라졌다(다시 적어야 했다).
 * 지금: 서로 다른 칸을 고쳤으면 둘 다 살린 판으로 다시 저장한다. 같은 칸을 둘 다 다르게 고쳤을 때만 '겹친 칸' 으로 알려 고르게 한다.
 *
 * 합치는 법(규칙 — AI 아님)
 *  - 한쪽만 바꾼 값 → 바꾼 쪽. 둘 다 같게 바꿨으면 그 값.
 *  - 둘 다 다르게 바꿨을 때
 *     · 묶음(객체) → 칸마다 다시 견준다(업무 · 서류 · 사실 · 절세 현황 …).
 *     · id 가 있는 목록(메모 · 수수료 · 활동 기록 · 서류 요청 …) → id 마다. 한쪽이 더한 줄은 살리고, 한쪽이 지운 줄은 다른 쪽이 고치지 않았으면 지운다.
 *       내가 더한 줄은 내가 넣은 자리(맨 앞이면 맨 앞 · 아니면 맨 뒤)에.
 *     · 글자 · 숫자만 든 목록 → 더한 것 · 뺀 것을 각각 반영(합집합에서 뺀 것 빼기).
 *     · 그 밖(글자 칸 · 숫자 칸)은 겹친 칸 — 일단 먼저 저장된 값을 두고, 사람이 [내가 고친 것으로] 를 고르면 내 값.
 *  - updatedAt 은 견주지 않는다(판 표시) — 합친 판은 먼저 저장된 판 위에 얹는다.
 */
import { SALES_STAGE_LABEL, type ClientOpsRecord, type FundingApplication, type FundingDeposit, type SalesStage } from '../types/clientOps'
import { depositPatch, depositsOf } from './grants/deposits'
import { carryMark } from './sentMark'
import { nextStepText } from './workStepsCore'

type Json = unknown
type Obj = Record<string, unknown>

export interface MergeConflict {
  /** 'contactPhone' · 'services.policy.status' · 'notes_list[n_1].text' 처럼 */
  path: string
  mine: Json
  theirs: Json
}

export interface MergeResult {
  merged: ClientOpsRecord
  conflicts: MergeConflict[]
}

const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const hasId = (v: unknown): v is Obj & { id: string } => isObj(v) && typeof v.id === 'string' && v.id !== ''
const isIdList = (v: unknown): v is (Obj & { id: string })[] => Array.isArray(v) && v.every(hasId)
const isPrimList = (v: unknown): v is (string | number | boolean)[] => Array.isArray(v) && v.every((x) => x === null || ['string', 'number', 'boolean'].includes(typeof x))

/** undefined · 없는 칸은 같게 본다 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return a === b
  if (a === null || b === null) return false
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
    return a.every((x, i) => sameValue(x, b[i]))
  }
  if (isObj(a) && isObj(b)) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const k of keys) if (!sameValue(a[k], b[k])) return false
    return true
  }
  return false
}

/** 칸 이름에 . [ ] 가 들어 있으면 길로 잘못 나뉜다 — 다른 글자로 바꿔 싣고 읽을 때 되돌린다 */
const keyStep = (k: string): string => k.replace(/[.[\]]/g, (c) => ({ '.': '\u0001', '[': '\u0002', ']': '\u0003' })[c] as string)
const stepKey = (s: string): string => s.replace(/[\u0001-\u0003]/g, (c) => ({ '\u0001': '.', '\u0002': '[', '\u0003': ']' })[c] as string)

function mergeValue(base: unknown, mine: unknown, theirs: unknown, path: string, out: MergeConflict[]): unknown {
  if (sameValue(mine, base)) return theirs
  if (sameValue(theirs, base)) return mine
  if (sameValue(mine, theirs)) return mine
  // 둘 다 다르게 바꿨다
  // D-1105 재계약 제안은 한 장이다 — 이쪽 기간에 저쪽 금액이 섞이지 않게 통째로 고른다
  if (path === 'contract.renewal') {
    out.push({ path, mine, theirs })
    return theirs
  }
  // D-1113 한쪽은 이 제안으로 계약했고 한쪽은 제안을 새로 적었다 — 계약하지 않은 일이 '계약 완료' 로 섞이지 않게 통째로 고른다
  if (path === 'sales.proposal' && isObj(mine) && isObj(theirs) && (mine.status === '계약 완료') !== (theirs.status === '계약 완료') && !sameValue(mine.lines, theirs.lines)) {
    out.push({ path, mine, theirs })
    return theirs
  }
  // 서류 칸에 서로 다른 파일을 넣었으면 칸째로 한쪽 — 이쪽 파일에 저쪽 발급일이 섞이지 않게
  if (isObj(mine) && isObj(theirs) && mine.storagePath && theirs.storagePath && mine.storagePath !== theirs.storagePath) {
    out.push({ path, mine, theirs })
    return theirs
  }
  if (isObj(mine) && isObj(theirs) && (base === undefined || base === null || isObj(base))) return mergeObject(isObj(base) ? base : {}, mine, theirs, path, out)
  if (isIdList(mine) && isIdList(theirs) && (base === undefined || base === null || isIdList(base))) return mergeIdList(isIdList(base) ? base : [], mine, theirs, path, out)
  // D-1028 두 기기에서 추가 계약을 했을 때 — 계약 첫 안내의 번호 · 날은 사람이 고를 것이 아니다(먼저 저장된 쪽으로 · 넣은 돈 · 업무는 둘 다 산다)
  if (path.startsWith('contract.start.') && !Array.isArray(mine)) return theirs
  if (isPrimList(mine) && isPrimList(theirs) && (base === undefined || base === null || isPrimList(base))) return mergePrimList(isPrimList(base) ? base : [], mine, theirs)
  out.push({ path, mine, theirs })
  return theirs
}

const MONEY_KEYS = ['executedAmount', 'executedAt', 'moreDeposits'] as const

/**
 * D-1065 두 기기에서 같은 신청 건에 입금을 하나씩 더했을 때 — 저장된 칸은 '모두 더한 돈 · 첫 입금일 · 나머지 줄' 이라 칸마다 합치면
 * 나머지 줄은 둘 다 살고 합계는 한쪽 것이 되어 첫 입금이 줄어들었다(1억 → 5천). 입금 줄로 풀어 더한 것 · 뺀 것을 각각 반영하고 다시 센다.
 * 같은 줄을 둘 다 다르게 고쳤거나 한쪽은 빼고 한쪽은 고쳤으면 · 같은 돈을 두 번 적은 것일 수 있으면 null — 세 칸을 한 묶음으로 고르게 한다.
 */
function mergeDeposits(base: Obj, mine: Obj, theirs: Obj): Partial<FundingApplication> | null {
  const key = (d: FundingDeposit) => `${d.on}|${d.amount}`
  const lists = [base, mine, theirs].map((o) => depositsOf(o as Pick<FundingApplication, 'executedAmount' | 'executedAt' | 'moreDeposits'>))
  const [b, m, t] = lists.map((l) => l.reduce((n, d) => n.set(key(d), (n.get(key(d)) ?? 0) + 1), new Map<string, number>()))
  const rows = new Map(lists.flat().map((d) => [key(d), d]))
  const next: FundingDeposit[] = []
  let bothOff = 0
  const mineOn: number[] = []
  const theirsOn: number[] = []
  for (const [k, d] of rows) {
    const was = b.get(k) ?? 0
    const dm = (m.get(k) ?? 0) - was
    const dt = (t.get(k) ?? 0) - was
    if (dm < 0 && dt < 0) bothOff += 1
    if (dm > 0 && dm > dt) mineOn.push(d.amount)
    if (dt > 0 && dt > dm) theirsOn.push(d.amount)
    // 둘 다 같은 줄을 더했거나 뺐으면 한 번만(같은 입금을 두 기기에서 적은 것)
    const count = was + (dm * dt > 0 ? (dm > 0 ? Math.max(dm, dt) : Math.min(dm, dt)) : dm + dt)
    for (let i = 0; i < count; i += 1) next.push(d)
  }
  // 처음 입금을 둘 다 적었거나 같은 금액을 다른 날로 적은 것은 같은 돈일 수 있다 — 저절로 두 번 더하지 않고 묻는다
  const sameMoney = mineOn.length > 0 && theirsOn.length > 0 && (!lists[0].length || mineOn.some((a) => theirsOn.includes(a)))
  if (sameMoney || (bothOff && (mineOn.length || theirsOn.length))) return null
  return depositPatch(next)
}

function mergeObject(base: Obj, mine: Obj, theirs: Obj, path: string, out: MergeConflict[]): Obj {
  const res: Obj = {}
  const keys = new Set([...Object.keys(theirs), ...Object.keys(mine), ...Object.keys(base)])
  for (const k of keys) {
    const v = mergeValue(base[k], mine[k], theirs[k], path ? `${path}.${keyStep(k)}` : keyStep(k), out)
    if (v !== undefined) res[k] = v
  }
  // D-1065 나눠 들어온 돈 — 둘 다 입금을 고쳤으면 줄로 풀어 합친다
  if (/^fundingApplications\[[^\]]+\]$/.test(path)) {
    const moved = (o: Obj): boolean => MONEY_KEYS.some((k) => !sameValue(o[k] ?? null, base[k] ?? null))
    if (moved(mine) && moved(theirs) && MONEY_KEYS.some((k) => !sameValue(mine[k] ?? null, theirs[k] ?? null))) {
      const sum = mergeDeposits(base, mine, theirs)
      for (const k of MONEY_KEYS) {
        for (let i = out.length - 1; i >= 0; i -= 1) if (out[i].path === `${path}.${k}` || out[i].path.startsWith(`${path}.${k}[`)) out.splice(i, 1)
        const v = sum ? sum[k] : theirs[k]
        if (v === undefined) delete res[k]
        else res[k] = v
        if (!sum && !sameValue(mine[k] ?? null, theirs[k] ?? null)) out.push({ path: `${path}.${k}`, mine: mine[k], theirs: theirs[k] })
      }
    }
  }
  // D-1107 두 기기에서 같은 답 · 같은 채용 계획을 적었으면 적은 때만 다르다 — 고르게 하지 않고 나중 것으로
  if (path.startsWith('decided.') || path.startsWith('hirePlans[') || path.startsWith('handed[') || path.startsWith('yearGoals[')) {
    // 전문가에게 넘긴 일 — 둘 다 '끝났어요' 를 다른 날 눌렀으면 먼저 끝낸 날로. 채용 계획의 뽑은 날은 신청 기한을 세는 날이라 고르게 한다(말없이 정하지 않는다)
    const ended = (path.startsWith('handed[') || path.startsWith('yearGoals[')) && mine.status === 'done' && theirs.status === 'done' ? out.findIndex((c) => c.path === `${path}.doneOn`) : -1
    if (ended >= 0) {
      out.splice(ended, 1)
      res.doneOn = [mine.doneOn, theirs.doneOn].map(String).sort()[0]
    }
    for (const k of ['at', 'updatedAt']) {
      const i = out.findIndex((c) => c.path === `${path}.${k}`)
      if (i < 0) continue
      out.splice(i, 1)
      res[k] = [mine[k], theirs[k]].map(String).sort()[1]
    }
    // 같은 계획을 다른 말로 적은 것 — 들은 말은 나중 것으로(고를 일이 아니다)
    const said = out.findIndex((c) => c.path === `${path}.said`)
    if (said >= 0) {
      out.splice(said, 1)
      res.said = String(mine.updatedAt ?? '') >= String(theirs.updatedAt ?? '') ? mine.said : theirs.said
    }
  }
  // D-1052 하는 순서가 있는 업무 — '다음에 할 일' 은 순서에서 나온 글이라 겹쳐도 고르게 하지 않는다(걸음은 하나하나 합친다)
  if (path.startsWith('services.') && Array.isArray(res.steps) && res.steps.length > 0) {
    const at = out.findIndex((c) => c.path === `${path}.nextStep`)
    if (at >= 0) out.splice(at, 1)
    res.nextStep = nextStepText(res.steps as { text: string; doneOn?: string }[])
  }
  return res
}

function mergeIdList(base: (Obj & { id: string })[], mine: (Obj & { id: string })[], theirs: (Obj & { id: string })[], path: string, out: MergeConflict[]): Obj[] {
  const b = new Map(base.map((x) => [x.id, x]))
  const m = new Map(mine.map((x) => [x.id, x]))
  const res: Obj[] = []
  for (const t of theirs) {
    const bx = b.get(t.id)
    const mx = m.get(t.id)
    const p = `${path}[${t.id}]`
    if (!bx) {
      // 먼저 저장된 쪽이 더한 줄 — 나도 같은 id 로 더했으면 견준다
      res.push(mx ? (mergeValue(undefined, mx, t, p, out) as Obj) : t)
      continue
    }
    if (!mx) {
      // 내가 지운 줄 — 먼저 저장된 쪽이 고치지 않았으면 지운다
      if (sameValue(t, bx)) continue
      out.push({ path: p, mine: undefined, theirs: t })
      res.push(t)
      continue
    }
    res.push(mergeValue(bx, mx, t, p, out) as Obj)
  }
  // 먼저 저장된 쪽이 지운 줄 — 내가 고쳤으면 겹침(일단 지운 쪽), 아니면 그대로 지움
  const inTheirs = new Set(theirs.map((x) => x.id))
  for (const bx of base) {
    if (inTheirs.has(bx.id)) continue
    const mx = m.get(bx.id)
    if (mx && !sameValue(mx, bx)) out.push({ path: `${path}[${bx.id}]`, mine: mx, theirs: undefined })
  }
  // 내가 더한 줄 — 내가 넣은 자리(맨 앞 묶음이면 앞 · 아니면 뒤)
  const added = mine.filter((x) => !b.has(x.id) && !inTheirs.has(x.id))
  if (added.length === 0) return res
  const front = mine.length > 0 && !b.has(mine[0].id) && !inTheirs.has(mine[0].id)
  return front ? [...added, ...res] : [...res, ...added]
}

function mergePrimList(base: unknown[], mine: unknown[], theirs: unknown[]): unknown[] {
  const removed = new Set(base.filter((x) => !mine.includes(x)))
  const added = mine.filter((x) => !base.includes(x) && !theirs.includes(x))
  return [...theirs.filter((x) => !removed.has(x)), ...added]
}

/** 손대지 않은 업무 칸인가(시작 전 · 적은 것 0) */
const blankService = (v: unknown): boolean => isObj(v) && v.status === 'not_started' && Object.entries(v).every(([k, x]) => k === 'status' || x === '' || x === null || x === undefined || (Array.isArray(x) && x.length === 0))
/**
 * D-1093 없는 업무 칸과 '시작 전' 칸은 같은 것이다 — 업무 항목은 늦게 불러와지고(읽은 때마다 칸이 있거나 없다) 다른 기기에서 새로 만들기도 한다.
 * 그 차이만으로 '둘 다 고쳤다' 고 막지 않게, 한쪽에만 있는 빈 칸을 다른 쪽에도 놓고 견준다.
 */
function evenServices(sides: readonly [Obj, Obj, Obj]): void {
  if (!sides.every((s) => isObj(s.services))) return
  const all = sides.map((s) => s.services as Obj)
  const add: Obj[] = [{}, {}, {}]
  for (const k of new Set(all.flatMap((s) => Object.keys(s)))) {
    const blank = all.map((s) => s[k]).find(blankService)
    if (blank) all.forEach((s, i) => void (s[k] === undefined && (add[i][k] = blank)))
  }
  sides.forEach((s, i) => void (Object.keys(add[i]).length && (s.services = { ...all[i], ...add[i] })))
}

/** 읽은 판 · 내가 고친 것 · 먼저 저장된 것 → 합친 판 + 겹친 칸(겹친 칸은 먼저 저장된 값) */
export function mergeClientEdits(base: ClientOpsRecord, mine: ClientOpsRecord, theirs: ClientOpsRecord): MergeResult {
  const conflicts: MergeConflict[] = []
  const strip = (r: ClientOpsRecord): Obj => {
    const o = { ...(r as unknown as Obj) }
    delete o.updatedAt
    return o
  }
  const sides = [strip(base), strip(mine), strip(theirs)] as const
  evenServices(sides)
  const merged = mergeObject(...sides, '', conflicts) as unknown as ClientOpsRecord
  return { merged: carryMark(theirs, { ...merged, id: theirs.id, workspaceId: theirs.workspaceId, updatedAt: theirs.updatedAt }), conflicts }
}

/**
 * D-1022 모듈 기록 한 줄도 같은 법으로 — 내가 고친 칸 · 줄만 먼저 저장된 판 위에. 같은 칸을 둘 다 다르게 고쳤으면 내 것으로 하고 clash 로 알린다
 * (부르는 쪽이 그쪽 판을 '덮인 내용' 에 보관한다).
 */
export function mergeRow(before: Obj, mine: Obj, theirs: Obj): { data: Obj; clash: boolean; conflicts: MergeConflict[] } {
  const conflicts: MergeConflict[] = []
  const data = mergeObject(before, mine, theirs, '', conflicts)
  return conflicts.length ? { data: applyMine(data as unknown as ClientOpsRecord, conflicts) as unknown as Obj, clash: true, conflicts } : { data, clash: false, conflicts }
}

/* ------------------------------------------------------------------ */
/* 같은 창에서 늦게 온 저장                                                */
/* ------------------------------------------------------------------ */

/** 두 판이 얼마나 다른가 — 칸 · 줄(id 목록은 줄마다)의 수 */
function apart(a: unknown, b: unknown): number {
  if (sameValue(a, b)) return 0
  if (isObj(a) && isObj(b)) {
    let n = 0
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) n += apart(a[k], b[k])
    return n
  }
  if (isIdList(a) && isIdList(b) && (a.length || b.length)) {
    const bm = new Map(b.map((x) => [x.id, x]))
    let n = 0
    for (const x of a) {
      const y = bm.get(x.id)
      n += y ? apart(x, y) : 1
      bm.delete(x.id)
    }
    return n + bm.size || 1
  }
  return 1
}
/** 줄마다 적히는 기록(언제 무엇을 했나) — 무엇을 해도 한 줄씩 늘어나 '같은 것을 또 넣었다' 는 표시가 못 된다 */
const LOG_KEYS = new Set(['activity'])
/**
 * D-1025 두 고침이 같은 목록에 저마다 새 줄을 더했나 — 앞의 것이 저장됐는지 모르는 채 고쳐서 다시 누르면 두 줄이 되는 꼴.
 * (번호가 있는 줄은 번호로, 없는 줄은 늘어난 수로 본다)
 */
export function bothAdded(saw: unknown, a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) {
    const had = Array.isArray(saw) ? saw : []
    // 낱말뿐인 목록(고른 준비 서류 · 관심 분야)은 겹쳐도 한 벌이다
    if (![...a, ...b].some((x) => x && typeof x === 'object')) return false
    const idOf = (x: unknown) => (x && typeof x === 'object' && 'id' in x ? String((x as { id: unknown }).id) : '')
    const ids = new Set(had.map(idOf))
    const more = (list: unknown[]) => (list.some(idOf) ? list.some((x) => !ids.has(idOf(x))) : list.length > had.length)
    return more(a) && more(b)
  }
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) || Array.isArray(b)) return false
  const from = (saw && typeof saw === 'object' ? saw : {}) as Record<string, unknown>
  return Object.keys(a).some((k) => !LOG_KEYS.has(k) && bothAdded(from[k], (a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
}

/** 만든 때 · 저장한 때를 뺀 두 기록의 차이 */
export const recordGap = (a: ClientOpsRecord, b: ClientOpsRecord): number => apart({ ...a, createdAt: '', updatedAt: '' }, { ...b, createdAt: '', updatedAt: '' })

/** 처음 생긴 칸(요청한 서류 · 답 · 보낸 안내)은 '비어 있던 것' 으로 놓고 견준다 — 없던 칸이라고 두면 그 뒤 더한 줄과 섞여 되돌려지지 않는다 */
const withBlanks = (r: ClientOpsRecord): ClientOpsRecord => ({ ...r, docRequests: r.docRequests ?? [], reviews: r.reviews ?? [], hirePlans: r.hirePlans ?? [], handed: r.handed ?? [], yearGoals: r.yearGoals ?? [], decided: r.decided ?? {}, notices: r.notices ?? {} })
/** 되돌리기 — before → after 로 바뀐 칸만 그 전 값으로 · 그 뒤(now) 다른 데서 고친 칸은 그대로 */
export const undoEdits = (before: ClientOpsRecord, after: ClientOpsRecord, now: ClientOpsRecord): ClientOpsRecord => mergeClientEdits(withBlanks(after), withBlanks(before), withBlanks(now)).merged
/** 오래 걸린 일(파일 읽기)의 결과를 지금 기록 위에 — start 를 보고 만든 made 의 고침만 얹는다(같은 칸이면 그 사이 사람이 고친 것이 먼저) */
export const ontoNow = (start: ClientOpsRecord, made: ClientOpsRecord, now: ClientOpsRecord): ClientOpsRecord => (now === start ? made : mergeClientEdits(start, made, now).merged)

/** 되돌렸는데 그대로 남은 칸 이름 — 그 뒤에 또 고친 칸은 되돌리지 않는다(그렇다고 알린다) */
export const undoLeft = (before: ClientOpsRecord, after: ClientOpsRecord, now: ClientOpsRecord): string[] => conflictLabels(mergeClientEdits(withBlanks(after), withBlanks(before), withBlanks(now)).conflicts)

/** base 를 보고 만든 mine 의 고침만 onto 위에 — 같은 칸이면 나중에 누른 mine 이 이긴다 */
export function editsOnto(base: ClientOpsRecord, mine: ClientOpsRecord, onto: ClientOpsRecord): ClientOpsRecord {
  const { merged, conflicts } = mergeClientEdits(base, mine, onto)
  return conflicts.length ? applyMine(merged, conflicts) : merged
}

const activityIds = (r: ClientOpsRecord): Set<string> => new Set((r.activity ?? []).map((x) => x.id))

/**
 * D-1022 이 창의 저장이 차례로 넘긴 판들(versions — 이 기록이 읽은 판부터 가장 새 판까지) 위에 늦게 온 저장을 얹는다.
 *
 * 예전에는 이 창의 옛 판을 들고 온 저장도 '최신' 으로 쳐서 업체를 통째로 썼다 — 서류를 다시 읽는 몇 초 사이 적은 메모 · 돈이 말없이 사라졌다.
 * 보통은 넘긴 기록의 표시(sentMark)로 무엇을 보고 고친 것인지 안다. 여기는 표시가 끊긴 기록을 어림하는 길이다.
 *  - 한 판을 두 모습으로 견준다 — 저장된 그대로(다른 기기 고침이 합쳐졌을 수 있다) · 내가 넘긴 그대로
 *  - 어느 판이 새로 남긴 활동 기록을 들고 있으면 적어도 그 판을 본 것이다(완료 → 바로 진행 중 — 칸만 보면 그 전 판과 더 닮았다)
 *  - 그 가운데 **가장 덜 다른 판**을 보고 고친 것으로 본다(같으면 새 판). 바뀐 것이 담겼는지 한 걸음씩 보면, 적었다 지운 칸에서 틀린다
 *  - 어느 판과 똑같으면 그 판으로 되돌린 것이다(켰다가 끈 체크) → 마지막에 넘긴 판에서 달라진 것이 곧 그 고침이다
 *  - latest 는 저장된 가장 새 판(다른 기기 고침이 합쳐졌을 수 있다) — 늘 그 위에 고친 칸만 얹는다
 */
export function rebaseOnOwn(record: ClientOpsRecord, versions: readonly ClientOpsRecord[], latest: ClientOpsRecord = versions[versions.length - 1]): ClientOpsRecord {
  if (versions.length < 2) return record
  const mine = activityIds(record)
  let floor = 0
  // '새로 남긴' 은 그 앞의 어느 판에도 없던 것 — 바로 앞 판에만 없던 것은(내가 넘긴 모습에는 없는 휴대폰 기록) 새것이 아니다
  const old = activityIds(versions[0])
  for (let i = 1; i < versions.length; i++) {
    const ids = activityIds(versions[i])
    if ([...ids].some((x) => mine.has(x) && !old.has(x))) floor = i
    for (const x of ids) old.add(x)
  }
  let at = versions.length - 1
  let least = Infinity
  for (let i = 0; i < versions.length; i++) {
    const gap = recordGap(versions[i], record)
    if (gap === 0) {
      at = versions.length - 1
      break
    }
    if (i >= floor && gap <= least) {
      least = gap
      at = i
    }
  }
  return editsOnto(versions[at], record, latest)
}

/* ------------------------------------------------------------------ */
/* 겹친 칸에 내 값 넣기 · 이름 붙이기                                      */
/* ------------------------------------------------------------------ */

type Step = { key: string } | { id: string }

function stepsOf(path: string): Step[] {
  const steps: Step[] = []
  const re = /([^.[\]]+)|\[([^\]]+)\]/g
  let m: RegExpExecArray | null
  while ((m = re.exec(path))) steps.push(m[1] !== undefined ? { key: stepKey(m[1]) } : { id: m[2] })
  return steps
}

/** 합친 판의 겹친 칸들에 내가 고친 값을 넣는다(지운 줄은 지우고, 되살린 줄은 넣는다) */
export function applyMine(merged: ClientOpsRecord, conflicts: readonly MergeConflict[]): ClientOpsRecord {
  const root = structuredClone(merged) as unknown as Obj
  for (const c of conflicts) {
    const steps = stepsOf(c.path)
    let cur: unknown = root
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i]
      const last = i === steps.length - 1
      if ('key' in s) {
        if (!isObj(cur)) break
        if (last) {
          if (c.mine === undefined) delete cur[s.key]
          else cur[s.key] = structuredClone(c.mine)
        } else cur = cur[s.key]
      } else {
        if (!Array.isArray(cur)) break
        const list = cur as Obj[]
        const at = list.findIndex((x) => hasId(x) && x.id === s.id)
        if (last) {
          if (c.mine === undefined) {
            if (at >= 0) list.splice(at, 1)
          } else if (at >= 0) list[at] = structuredClone(c.mine) as Obj
          else list.push(structuredClone(c.mine) as Obj)
        } else cur = at >= 0 ? list[at] : undefined
      }
    }
  }
  return carryMark(merged, root as unknown as ClientOpsRecord)
}

const FIELD_LABEL: Record<string, string> = {
  companyName: '회사 이름',
  contactName: '담당자',
  contactPhone: '담당자 연락처',
  contactEmail: '이메일',
  contactTitle: '담당자 직급',
  businessNumber: '사업자등록번호',
  corporateNumber: '법인등록번호',
  businessAddress: '주소',
  industry: '업종',
  status: '상태',
  nextAction: '다음 할 일',
  nextActionDueDate: '다음 할 일 날짜',
  notes: '메모',
  representativeName: '대표자',
  representativeBirth: '대표자 생년월일',
  representativeGender: '대표자 성별',
  employeeCount: '직원 수',
  shareholders: '주주 · 임원',
  establishedAt: '설립일',
  businessCategory: '업태',
  businessItem: '종목',
  businessItemsExtra: '그 밖의 종목',
  companyPhone: '대표번호',
  homepage: '홈페이지',
  services: '업무',
  documents: '서류',
  contract: '계약',
  customFields: '직접 만든 칸',
  customDocuments: '직접 만든 서류 칸',
  fees: '수수료',
  notes_list: '상담 메모',
  fundingApplications: '신청 건',
  toolResults: '붙인 계산 결과',
  sales: '영업 정보',
  peerCode: '견줄 업종',
  activity: '활동 기록',
  factMeta: '회사 정보 출처',
  factValues: '회사 정보',
  factInbox: '확인할 정보',
  shareholderRegister: '주주명부',
  taxProfile: '절세 현황',
  care: '안부 연락',
  decided: '확인한 것',
  docUploads: '서류 올리기 기록',
  docNames: '서류에 적힌 다른 이름',
  diagnosisGiven: '진단서 인쇄 · 복사 기록',
  docRequests: '서류 요청',
  notices: '보낸 안내',
  uploadHint: '서류 올리기 링크',
  caseConsent: '사례 공개 허락',
  reviews: '받은 후기',
  hirePlans: '채용 계획',
  handed: '전문가에게 넘긴 일',
  yearGoals: '올해 목표',
  portalInvite: '고객 화면 가입 안내',
  archivedAt: '보관',
}

/** 겹친 칸 → 사람이 읽는 이름(같은 이름은 한 번만) — '담당자 연락처' · '업무' · '상담 메모' */
export function conflictLabels(conflicts: readonly MergeConflict[]): string[] {
  const seen: string[] = []
  for (const c of conflicts) {
    const top = c.path.split(/[.[]/)[0]
    const label = FIELD_LABEL[top] ?? top
    if (!seen.includes(label)) seen.push(label)
  }
  return seen
}

/** '2026-11-15T06:55:37Z' 같은 저장 시각 → '11월 15일 15:55'(이 기기 시각) — 화면에 내부 글자를 그대로 보이지 않게 */
function whenText(v: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return null
  const d = new Date(v)
  if (!Number.isFinite(d.getTime())) return null
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${p(d.getHours())}:${p(d.getMinutes())}`
}

/** 겹친 값 한 줄 보기 — 짧은 글 · 숫자는 그대로, 시각은 'n월 n일 hh:mm', 묶음 · 목록 · 지움은 쉬운 말로 */
export function conflictValueText(v: unknown): string {
  if (v === undefined || v === null) return '(지움)'
  if (typeof v === 'string') {
    const when = whenText(v)
    if (when) return when
    return v.trim() ? (v.length > 40 ? `${v.slice(0, 40)}…` : v) : '(비움)'
  }
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (isObj(v)) {
    const t = ['text', 'title', 'label', 'memo', 'status'].map((k) => v[k]).find((x) => typeof x === 'string' && x.trim())
    return typeof t === 'string' ? (t.length > 40 ? `${t.slice(0, 40)}…` : t) : '(여러 칸)'
  }
  return '(여러 줄)'
}

/**
 * UX-STAB 고르기 판 한 줄 — 묶음 안의 한 칸이 겹치면 그 칸 이름으로(영업 정보 → 영업 단계), 값도 쉬운 말로(m1done → 1차 미팅 완료).
 * 다른 칸을 따라 같이 바뀌는 칸(단계를 옮기면 같이 바뀌는 단계 기록 · 옮긴 때)은 주 칸이 겹쳐 있으면 따로 줄을 내지 않는다 —
 * 예전에는 영업 단계 하나를 두 기기에서 옮기면 '영업 정보' 줄이 셋(m1done · (목록) · 2026-11-15T06:55:37Z) 떴다.
 * 고르면 [내가 고친 것으로] 가 딸린 칸까지 같이 가져간다(applyMine 은 겹친 칸 전부 — 화면에 안 보여도 같이).
 */
const PATH_LABEL: Record<string, string> = {
  'contract.renewal': '재계약 제안',
  'sales.stage': '영업 단계',
  'sales.history': '영업 단계 기록',
  'sales.movedAt': '영업 단계 옮긴 때',
  'sales.memo': '영업 메모',
  'sales.concern': '대표의 고민',
  'sales.asked': '신청할 때 고른 것',
  'sales.stopWhy': '안 된 까닭',
  'sales.expectedFee': '예상 수임료',
  'sales.source': '어떻게 알게 됐나',
  'sales.referrer': '소개한 사람',
  'sales.referCode': '소개한 분',
  'sales.proposal': '제안서',
}
const FOLLOWERS: Record<string, readonly string[]> = { 'sales.stage': ['sales.history', 'sales.movedAt'] }

export interface ConflictRow {
  path: string
  label: string
  mine: string
  theirs: string
}

const isPath = (path: string, base: string) => path === base || path.startsWith(`${base}.`) || path.startsWith(`${base}[`)

function rowValue(path: string, v: unknown): string {
  if (path === 'sales.stage' && typeof v === 'string' && v in SALES_STAGE_LABEL) return SALES_STAGE_LABEL[v as SalesStage]
  // D-1107 채용 계획의 한 칸 — 저장된 낱말(planned · 2027-03)이 아니라 사람이 읽는 말로
  const plan = /^hirePlans\[[^\]]+\](?:\.(\w+))?$/.exec(path)
  if (plan) {
    if (plan[1] === 'status') return v === 'done' ? '했어요' : v === 'off' ? '안 하기로 했어요' : '계획 중'
    if (plan[1] === 'when' && typeof v === 'string') return v ? `${v.slice(0, 4)}년 ${Number(v.slice(5, 7))}월${v.length === 10 ? ` ${Number(v.slice(8))}일` : ''}` : '때는 아직'
    if (plan[1] === 'count') return typeof v === 'number' ? `${v}명` : '몇 명인지 아직'
    if (plan[1] === 'kind' && typeof v === 'string') return PLAN_KIND_TEXT[v] ?? '(여러 칸)'
  }
  // D-1120 전문가에게 넘긴 일
  const hand = /^handed\[[^\]]+\]\.(\w+)$/.exec(path)
  if (hand?.[1] === 'status') return v === 'done' ? '끝났어요' : v === 'off' ? '안 하기로 했어요' : '기다리는 중'
  if (hand?.[1] === 'role' && typeof v === 'string') return EXPERT_TEXT[v] ?? '전문가'
  // D-1128 그해 목표
  const goal = /^yearGoals\[[^\]]+\]\.(\w+)$/.exec(path)
  if (goal?.[1] === 'status') return v === 'done' ? '이뤘어요' : v === 'off' ? '접었어요' : '하는 중'
  if (goal?.[1] === 'target' && typeof v === 'number') return v.toLocaleString('ko-KR')
  return conflictValueText(v)
}
const EXPERT_TEXT: Record<string, string> = { tax: '세무사', labor: '노무사', patent: '변리사', law: '법무사', etc: '전문가' }
const PLAN_KIND_TEXT: Record<string, string> = { youth: '청년 채용', senior: '60세 이상 채용', woman: '경력단절 여성 채용', disabled: '장애인 채용', hire: '직원 채용', convert: '정규직 전환', leave: '육아휴직' }

export function conflictRows(conflicts: readonly MergeConflict[]): ConflictRow[] {
  const paths = conflicts.map((c) => c.path)
  const hidden = Object.entries(FOLLOWERS).flatMap(([lead, followers]) => (paths.includes(lead) ? followers : []))
  return conflicts
    .filter((c) => !hidden.some((h) => isPath(c.path, h)))
    .map((c) => {
      const label = Object.entries(PATH_LABEL).find(([p]) => isPath(c.path, p))?.[1] ?? conflictLabels([c])[0]
      return { path: c.path, label, mine: rowValue(c.path, c.mine), theirs: rowValue(c.path, c.theirs) }
    })
}

/**
 * SYNC-6 목록에서 같은 id 를 방금 저장된 판으로 — 없거나 이미 같은 판이면 같은 배열 그대로(다시 그리지 않음).
 * 목록 쪽이 더 새 판이면(그 뒤 다시 읽어 온 다른 곳 고침) 되돌리지 않는다.
 */
export function replaceClientInList(list: readonly ClientOpsRecord[], record: ClientOpsRecord): ClientOpsRecord[] {
  const savedAt = Date.parse(record.updatedAt)
  let changed = false
  const next = list.map((r) => {
    if (r.id !== record.id || r === record) return r
    if (r.updatedAt !== '' && r.updatedAt === record.updatedAt) return r
    const at = Date.parse(r.updatedAt)
    if (Number.isFinite(at) && Number.isFinite(savedAt) && at > savedAt) return r
    changed = true
    return record
  })
  return changed ? next : (list as ClientOpsRecord[])
}
