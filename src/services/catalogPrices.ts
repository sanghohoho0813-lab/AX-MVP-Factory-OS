/**
 * 상품표에 직접 고친 가격 · 금액 종류(D-122 · D-167) 읽기 · 저장 — D-1022 에 한 곳으로.
 *
 * 예전에는 화면이 못 읽은 것을 '고친 가격 없음' 으로 보고, 그때 하나를 고치면 가격 줄을 새로 하나 더 만들었다 —
 * 그 뒤로는 새 줄만 읽혀 전에 고친 가격이 모두 원본 값으로 보였다.
 *  - 못 읽었으면 못 읽었다고 한다(던진다).
 *  - 저장하기 직전에 다시 읽어 **고친 상품 하나만** 얹는다(다른 기기에서 고친 것도 지키게).
 *  - 줄이 둘로 갈라져 있던 곳은 합쳐 읽고, 저장하면 한 줄이 모두를 담는다(whole).
 */
import { listRows, saveRow, type ModuleRow } from './moduleData'

const MODULE = 'sales-os'
const BUCKET = 'catalog'
export type CatalogKey = 'prices' | 'kinds'

type Row = Pick<ModuleRow, 'id' | 'data'>

/** 새것부터 온 줄들 → 그 열쇠의 값 · 저장할 줄 번호 */
export function pickCatalog(rows: readonly Row[], key: CatalogKey): { id?: string; value: Record<string, unknown> } {
  const mine = rows.filter((r) => r.data.key === key)
  if (!mine.length) return { value: {} }
  const at = mine.findIndex((r) => r.data.whole === true)
  const used = at >= 0 ? mine.slice(0, at + 1) : mine
  const value = Object.assign({}, ...[...used].reverse().map((r) => (r.data.value && typeof r.data.value === 'object' ? r.data.value : {}))) as Record<string, unknown>
  return { id: mine[0].id, value }
}

export async function loadCatalog(workspaceId: string | null): Promise<{ prices: Record<string, unknown>; kinds: Record<string, unknown> }> {
  const rows = await listRows(workspaceId, MODULE, BUCKET)
  return { prices: pickCatalog(rows, 'prices').value, kinds: pickCatalog(rows, 'kinds').value }
}

/** 읽고 → 얹고 → 쓰기가 섞이지 않게 한 줄로(가격 둘을 잇달아 고치면 나중 것이 앞의 것을 지웠다) */
let lane: Promise<unknown> = Promise.resolve()

/** 상품 하나만 고친다(value null = 원본으로) → 저장된 전체 값 */
export function saveCatalogItem(workspaceId: string | null, key: CatalogKey, itemId: string, value: unknown, clean: (v: Record<string, unknown>) => Record<string, unknown>): Promise<Record<string, unknown>> {
  const run = lane.catch(() => undefined).then(() => putItem(workspaceId, key, itemId, value, clean))
  lane = run.catch(() => undefined)
  return run
}

async function putItem(workspaceId: string | null, key: CatalogKey, itemId: string, value: unknown, clean: (v: Record<string, unknown>) => Record<string, unknown>): Promise<Record<string, unknown>> {
  const cur = pickCatalog(await listRows(workspaceId, MODULE, BUCKET), key)
  const next = { ...cur.value }
  if (value === null) delete next[itemId]
  else next[itemId] = value
  const all = clean(next)
  await saveRow(workspaceId, MODULE, BUCKET, { id: cur.id ?? `catalog_${key}:${workspaceId ?? 'local'}`, clientId: '', data: { key, value: all, whole: true } })
  return all
}
