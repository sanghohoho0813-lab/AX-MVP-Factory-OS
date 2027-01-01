/**
 * D-1085 업체 · 업무 일기 목록을 화면마다 처음부터 다시 받지 않는다.
 *
 * 1년 쓴 계정(업체 80곳 · 일기 3,600줄)에서 업체 하나를 열면 업체 전체를 세 번, 할 일 하나를 적으면 일기 전체를 1,000줄씩 차례로 네 번 받았다 —
 * 오래 쓸수록 느려졌다. 받은 줄을 이 창에 들고 있다가
 *   ① 그 뒤 고친 줄만 받고(updated_at) ② 지금 몇 줄인지 같이 물어 맞춰 본다.
 * 줄 수가 다르면(다른 기기에서 지움 · 권한이 바뀜) 처음부터 다시 받는다. 들고 있던 것만 보고 답하는 일은 없다 — 부를 때마다 서버에 묻는다.
 *
 * 왜 줄 수로 충분한가: 새 줄 · 고친 줄은 모두 updated_at 이 지금이라(DB 방아쇠) ①에 들어온다. 그래서 '들고 있던 것 + ①' 은 늘 서버 목록을 품고,
 * 수가 같으면 두 목록이 같다. 서버 시계는 저장을 시작한 때라 늦게 끝난 저장이 있을 수 있어 2분 앞부터 다시 받는다.
 *
 * 같은 목록을 한꺼번에 여럿이 부르면 한 번만 받는다 — 그 사이 이 창이 그 표를 고쳤으면 이어 쓰지 않는다(writeMarks).
 */
// './client' 로 줄이지 않는다 — 시험 · 서버 엔진 묶음이 이 주소를 보고 가짜로 바꿔 끼운다
import { getSupabaseClient } from '../../lib/supabase/client'
import { writeMarkOf } from './writeMarks'

export type Row = Record<string, unknown>

/** 한 번에 받는 줄 수 — 서버가 그 뒤를 조용히 자른다 */
const PAGE = 1000
/** 안전 상한 */
const MAX_PAGES = 50
/** 쪽 나누어 받을 때 한꺼번에 */
const LANES = 4
/** 늦게 끝난 저장을 놓치지 않게 이만큼 앞부터 */
const OVERLAP_MS = 120_000
/** 그래도 이만큼 지나면 한 번은 처음부터 */
const FULL_EVERY_MS = 10 * 60_000

interface Shelf {
  key: string
  rows: Map<string, Row>
  /** 받은 줄 가운데 가장 늦게 고친 때 */
  high: number
  fullAt: number
  /** 몇 번째로 떠난 읽기가 놓았나 — 늦게 온 옛 답이 더 새 답을 덮지 않게 */
  turn: number
}

/** 표마다 하나 — 지금 보는 작업공간 · 사람 것만(바뀌면 버린다) */
const shelves = new Map<string, Shelf>()
const flying = new Map<string, { mark: number; run: Promise<Row[]> }>()
let turns = 0

/** 로그아웃 · 시험 — 들고 있던 줄을 버린다 */
export function clearShelves(): void {
  shelves.clear()
  flying.clear()
}

/** 누구로 보고 있나 — 모르면 '' (그때는 들고 있지 않고 늘 처음부터) */
async function viewer(): Promise<string> {
  try {
    const { data } = await getSupabaseClient().auth.getSession()
    return data.session?.user.id ?? ''
  } catch {
    return ''
  }
}

const idOf = (r: Row): string => String(r.id ?? '')
const timeOf = (r: Row): number => Date.parse(String(r.updated_at ?? '')) || 0

export interface ShelfOptions {
  table: string
  workspaceId: string
  /** 이만큼이 안 되면 들고 있어도 처음부터 받는다(요청 하나로 끝나는 편이 빠르다) */
  small: number
}

/** 처음부터 — 첫 쪽에서 모두 몇 줄인지 같이 받아, 나머지 쪽을 나란히 받는다 */
async function readAll({ table, workspaceId }: ShelfOptions): Promise<Map<string, Row>> {
  const db = getSupabaseClient()
  const got = new Map<string, Row>()
  const put = (rows: Row[]) => {
    const before = got.size
    for (const r of rows) got.set(idOf(r), r)
    return got.size - before
  }
  const page = async (from: number, count: boolean) => {
    const res = await db
      .from(table)
      .select('*', count ? { count: 'exact' } : undefined)
      .eq('workspace_id', workspaceId)
      .order('id')
      .range(from, from + PAGE - 1)
    if (res.error) throw res.error
    return { rows: (res.data ?? []) as Row[], total: res.count ?? null }
  }
  const first = await page(0, true)
  put(first.rows)
  if (first.rows.length < PAGE) return got
  if (first.total !== null) {
    const starts: number[] = []
    for (let from = PAGE; from < Math.min(first.total, PAGE * MAX_PAGES); from += PAGE) starts.push(from)
    for (let i = 0; i < starts.length; i += LANES)
      for (const p of await Promise.all(starts.slice(i, i + LANES).map((from) => page(from, false)))) put(p.rows)
    if (got.size === first.total) return got
  }
  // 받는 사이 줄이 늘거나 줄어 쪽이 밀렸다(또는 모두 몇 줄인지 못 들었다) — 번호 차례로 이어 받는다(밀리지 않는다)
  let last = ''
  got.clear()
  for (let n = 0; n < MAX_PAGES; n += 1) {
    const q = db.from(table).select('*').eq('workspace_id', workspaceId)
    const { data, error } = await (last ? q.gt('id', last) : q).order('id').limit(PAGE)
    if (error) throw error
    const rows = (data ?? []) as Row[]
    if (put(rows) === 0 || rows.length < PAGE) break
    last = idOf(rows[rows.length - 1])
  }
  return got
}

/** 그 뒤 고친 줄만 얹는다 — 맞지 않으면 null(처음부터) */
async function catchUp(shelf: Shelf, { table, workspaceId }: ShelfOptions): Promise<Map<string, Row> | null> {
  const db = getSupabaseClient()
  const [changed, all] = await Promise.all([
    db
      .from(table)
      .select('*')
      .eq('workspace_id', workspaceId)
      .gte('updated_at', new Date(shelf.high - OVERLAP_MS).toISOString())
      .order('id')
      .limit(PAGE),
    db.from(table).select('id', { count: 'exact', head: true }).eq('workspace_id', workspaceId),
  ])
  if (changed.error) throw changed.error
  if (all.error) throw all.error
  const rows = (changed.data ?? []) as Row[]
  if (all.count === null || all.count === undefined || rows.length >= PAGE) return null
  const next = new Map(shelf.rows)
  for (const r of rows) next.set(idOf(r), r)
  return next.size === all.count ? next : null
}

async function read(o: ShelfOptions, key: string, mine: boolean): Promise<Row[]> {
  const turn = ++turns
  const had = mine ? shelves.get(o.table) : undefined
  let rows: Map<string, Row> | null = null
  let fullAt = had?.fullAt ?? 0
  if (had && had.key === key && had.high && had.rows.size >= o.small && Date.now() - had.fullAt < FULL_EVERY_MS) rows = await catchUp(had, o)
  if (!rows) {
    rows = await readAll(o)
    fullAt = Date.now()
  }
  const list = [...rows.values()]
  if (mine) {
    const now = shelves.get(o.table)
    if (!now || now.turn < turn) shelves.set(o.table, { key, rows, high: list.reduce((m, r) => Math.max(m, timeOf(r)), 0), fullAt, turn })
  }
  return list
}

/** 이 작업공간의 그 표 전부(차례 없음). 돌려받은 줄은 여럿이 같이 본다 — 고치지 말고 옮겨 적어 쓴다. */
export async function readShelf(o: ShelfOptions): Promise<readonly Row[]> {
  const who = await viewer()
  const key = `${o.table}|${o.workspaceId}|${who}`
  const mark = writeMarkOf(o.table)
  const now = flying.get(key)
  if (who && now && now.mark === mark) return now.run
  const run = read(o, key, who !== '').finally(() => {
    if (flying.get(key)?.run === run) flying.delete(key)
  })
  flying.set(key, { mark, run })
  return run
}
