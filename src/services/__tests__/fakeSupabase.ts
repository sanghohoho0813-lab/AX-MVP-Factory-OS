/**
 * 시험용 — 표를 메모리에 둔 아주 작은 클라우드(쓸 때마다 updated_at 이 바뀐다 · 같은 번호 넣기는 거절 · '답만 못 받음' 흉내).
 * vite.savesafedb.config.mjs 가 `lib/supabase/client` · `data/dataMode` 자리에 이 파일을 끼운다. 화면 번들에는 들어가지 않는다.
 */
type Row = Record<string, unknown> & { id: string; updated_at?: string; created_at?: string }
type Res = { data: Row | Row[] | null; error: { code: string; message: string } | null }
let n = 0
export const tables = new Map<string, Map<string, Row>>()
export const tableOf = (t: string): Map<string, Row> => {
  const got = tables.get(t) ?? new Map<string, Row>()
  tables.set(t, got)
  return got
}
/** loseNext — 다음 몇 번의 요청은 서버에는 닿고 답만 못 받는다 · failNext — 서버에 닿지도 못한다 · delay — 요청마다 걸리는 시간(ms) */
/** loseNext = 답만 못 받는 요청 수 · skip = 그 앞에 답을 받는 요청 수 */
/** cap = 한 번에 돌려주는 줄 수의 상한(진짜 서버의 1,000줄) */
export const ctl = { loseNext: 0, skip: 0, failNext: 0, delay: 0, cap: 1000 }
const stamp = () => new Date(Date.UTC(2026, 11, 29, 0, 0, 0) + ++n * 1000).toISOString()

class Query {
  private op = 'select'
  private body: Row = { id: '' }
  private where: ((r: Row) => boolean)[] = []
  private one = false
  private cut: [number, number] | null = null
  private by: string | null = null
  private t: string
  constructor(t: string) {
    this.t = t
  }
  select() { return this }
  insert(b: Row) { this.op = 'insert'; this.body = b; return this }
  update(b: Row) { this.op = 'update'; this.body = b; return this }
  upsert(b: Row) { this.op = 'upsert'; this.body = b; return this }
  delete() { this.op = 'delete'; return this }
  eq(k: string, v: unknown) { this.where.push((r) => r[k] === v); return this }
  in(k: string, v: unknown[]) { this.where.push((r) => v.includes(r[k])); return this }
  gt(k: string, v: unknown) { this.where.push((r) => String(r[k]) > String(v)); return this }
  order(k: string) { this.by ??= k; return this }
  limit() { return this }
  range(a: number, b: number) { this.cut = [a, b]; return this }
  single() { this.one = true; return this }
  maybeSingle() { this.one = true; return this }
  private async run(): Promise<Res> {
    if (ctl.delay) await new Promise((r) => setTimeout(r, ctl.delay))
    if (ctl.failNext > 0) {
      ctl.failNext -= 1
      return { data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }
    }
    const table = tableOf(this.t)
    let rows: Row[] = []
    const now = stamp()
    if (this.op === 'insert') {
      if (table.has(this.body.id)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
      const r = { created_at: now, ...structuredClone(this.body), updated_at: now }
      table.set(r.id, r)
      rows = [r]
    } else if (this.op === 'upsert') {
      const old = table.get(this.body.id)
      const r = { created_at: now, ...old, ...structuredClone(this.body), updated_at: now }
      table.set(r.id, r)
      rows = [r]
    } else {
      rows = [...table.values()].filter((r) => this.where.every((f) => f(r)))
      if (this.op === 'update')
        rows = rows.map((r) => {
          const x = { ...r, ...structuredClone(this.body), updated_at: stamp() }
          table.set(r.id, x)
          return x
        })
      if (this.op === 'delete') for (const r of rows) table.delete(r.id)
    }
    if (ctl.loseNext > 0 && ctl.skip > 0) ctl.skip -= 1
    else if (ctl.loseNext > 0) {
      ctl.loseNext -= 1
      return { data: null, error: { code: '', message: 'TypeError: Failed to fetch' } }
    }
    rows = structuredClone(rows).sort((a, b) => (this.by === 'id' ? (a.id < b.id ? -1 : 1) : String(b.updated_at).localeCompare(String(a.updated_at))))
    if (this.cut) rows = rows.slice(this.cut[0], this.cut[1] + 1)
    rows = rows.slice(0, ctl.cap)
    return { data: this.one ? (rows[0] ?? null) : rows, error: null }
  }
  then<A, B>(ok: (r: Res) => A, no?: (e: unknown) => B) {
    return this.run().then(ok, no)
  }
}
export const getSupabaseClient = () => ({ from: (t: string) => new Query(t) })
export const getAnonSupabaseClient = getSupabaseClient
export const getDataModeConfig = () => ({ mode: 'supabase' as const, supabaseUrl: 'x', supabaseAnonKey: 'y', configError: null })
