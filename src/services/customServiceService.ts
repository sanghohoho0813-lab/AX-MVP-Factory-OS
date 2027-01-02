/**
 * 컨설팅 항목(업무) 직접 추가.
 *
 * 기본 6종(법인설립·업종추가·특허·벤처인증·AX·정책자금)은 코드에 있고, 업체마다
 * 달라지는 나머지는 대표가 직접 만든다. 만든 항목은 워크스페이스 전체에 적용된다 —
 * 현황표가 업체별로 열이 달라지면 한눈에 비교할 수 없기 때문이다. 특정 업체에
 * 해당하지 않는 항목은 그 업체에서 상태를 '보류' 로 두면 경고에서 빠진다.
 *
 * 저장 위치
 *   local    : localStorage
 *   supabase : public.ops_custom_services (워크스페이스 단위, RLS 로 격리)
 */

import type { ServiceAccent, ServiceMeta } from '../content/clientOpsCatalog'
import { SERVICES, clearBuiltinServiceUse, noteItemsReading, registerCustomServices } from '../content/clientOpsCatalog'
import { isCustomServiceKey, type ServiceKey } from '../types/clientOps'
import { workName, workNameKey } from './contractWork'
import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import { STORAGE_KEYS, notifyStoreChanged, readJson, writeJson } from '../storage/localStore'
import { nowIso } from '../lib/appClock'

export interface CustomService {
  id: string
  workspaceId: string | null
  key: ServiceKey
  label: string
  shortLabel: string
  description: string
  accent: ServiceAccent
  order: number
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface CustomServiceInput {
  label: string
  shortLabel?: string
  description?: string
  accent?: ServiceAccent
}

const isLocal = () => getDataModeConfig().mode === 'local'

/** 기본 6종 뒤에 붙도록 넉넉히 띄운 시작값 */
const CUSTOM_ORDER_BASE = 100

/* ------------------------------------------------------------------ */
/* 키 만들기                                                            */
/* ------------------------------------------------------------------ */

/**
 * 라벨에서 안정적인 키를 만든다. 한글은 그대로 두면 키가 길고 다루기 번거로워
 * 임의 접미사를 붙인다. 키는 한 번 정해지면 바꾸지 않는다 — 업체 데이터가 이 키로
 * 상태를 들고 있기 때문이다.
 */
export function makeCustomServiceKey(): ServiceKey {
  const rand = Math.random().toString(36).slice(2, 8)
  return `custom_${Date.now().toString(36)}${rand}`
}

/** 화면에 쓸 짧은 이름 — 비워 두면 라벨 앞부분을 쓴다 */
function shortOf(label: string, shortLabel?: string): string {
  const t = label.trim()
  const s = (shortLabel ?? '').trim()
  // D-1013 앞 다섯 글자만 자른 이름('경영 컨' · '기업부설연')으로 저장돼 있던 것은 읽을 때 다시 만든다 — 사람이 따로 적은 짧은 이름은 그대로
  if (s && s !== t.slice(0, 5).trim()) return s
  if (t.length <= SHORT_MAX) return t
  // 길면 낱말이 끝나는 곳에서
  const cut = t.slice(0, SHORT_MAX + 1)
  const at = cut.lastIndexOf(' ')
  return (at >= 4 ? cut.slice(0, at) : t.slice(0, SHORT_MAX)).replace(/\s*(?:및|·|\+|&|,|\/|-)\s*$/, '').trim()
}
const SHORT_MAX = 12

/* ------------------------------------------------------------------ */
/* 정규화 · 병합                                                        */
/* ------------------------------------------------------------------ */

export function normalizeCustomService(v: Partial<CustomService>): CustomService {
  const label = (v.label ?? '').trim()
  return {
    id: v.id ?? makeCustomServiceKey(),
    workspaceId: v.workspaceId ?? null,
    key: v.key ?? makeCustomServiceKey(),
    label,
    shortLabel: shortOf(label, v.shortLabel),
    description: v.description ?? '',
    accent: v.accent ?? 'neutral',
    order: typeof v.order === 'number' ? v.order : CUSTOM_ORDER_BASE,
    archived: v.archived ?? false,
    createdAt: v.createdAt ?? nowIso(),
    updatedAt: v.updatedAt ?? nowIso(),
  }
}

/** 커스텀 항목을 화면이 쓰는 ServiceMeta 모양으로 바꾼다 */
export function toServiceMeta(c: CustomService): ServiceMeta {
  return {
    key: c.key,
    label: c.label,
    shortLabel: c.shortLabel,
    description: c.description,
    requiredDocuments: [],   // 직접 만든 항목에는 필수 서류를 강제하지 않는다
    recurring: false,
    order: c.order,
    accent: c.accent,
  }
}

/**
 * 기본 6종 + 직접 만든 항목을 합쳐 화면이 쓸 목록을 만든다.
 * 보관(archived)한 항목은 빠지되, 이미 그 항목에 값이 있는 업체에서는 여전히 보여야
 * 하므로 화면 쪽에서 필요하면 keepKeys 로 되살린다.
 */
export function mergeServices(custom: CustomService[], keepKeys: ServiceKey[] = []): ServiceMeta[] {
  const keep = new Set(keepKeys)
  const extra = custom
    .filter((c) => !c.archived || keep.has(c.key))
    .map(toServiceMeta)
  return [...SERVICES, ...extra].sort((a, b) => a.order - b.order)
}

/* ------------------------------------------------------------------ */
/* 읽기 · 쓰기                                                          */
/* ------------------------------------------------------------------ */

function localAll(): CustomService[] {
  return readJson<Partial<CustomService>[]>(STORAGE_KEYS.customServices, []).map(normalizeCustomService)
}

function localWrite(list: CustomService[]): void {
  writeJson(STORAGE_KEYS.customServices, list)
  notifyStoreChanged()
}

function fromRow(row: Record<string, unknown>): CustomService {
  return normalizeCustomService({
    id: String(row.id),
    workspaceId: (row.workspace_id as string) ?? null,
    key: String(row.key),
    label: String(row.label ?? ''),
    shortLabel: String(row.short_label ?? ''),
    description: String(row.description ?? ''),
    accent: (row.accent as ServiceAccent) ?? 'neutral',
    order: Number(row.sort_order ?? CUSTOM_ORDER_BASE),
    archived: Boolean(row.archived),
    createdAt: String(row.created_at ?? nowIso()),
    updatedAt: String(row.updated_at ?? nowIso()),
  })
}

export async function listCustomServices(workspaceId: string | null): Promise<CustomService[]> {
  if (isLocal()) return localAll().sort((a, b) => a.order - b.order)
  if (!workspaceId) return []
  const { data, error } = await getSupabaseClient()
    .from('ops_custom_services')
    .select('*')
    .eq('workspace_id', workspaceId)
    .order('sort_order', { ascending: true })
  if (error) throw error
  return (data ?? []).map((r: Record<string, unknown>) => fromRow(r))
}

export async function createCustomService(
  workspaceId: string | null,
  input: CustomServiceInput,
): Promise<CustomService> {
  const label = input.label.trim()
  if (!label) throw new Error('항목 이름을 적어 주세요.')

  const existing = await listCustomServices(workspaceId)
  if (existing.some((c) => !c.archived && c.label === label)) {
    throw new Error(`"${label}" 항목이 이미 있습니다.`)
  }
  if (SERVICES.some((s) => s.label === label)) {
    throw new Error(`"${label}" 은 기본 항목에 이미 있습니다.`)
  }

  const next = normalizeCustomService({
    workspaceId,
    key: makeCustomServiceKey(),
    label,
    shortLabel: input.shortLabel,
    description: input.description,
    accent: input.accent ?? 'neutral',
    order: CUSTOM_ORDER_BASE + existing.length,
  })

  if (isLocal()) {
    localWrite([...localAll(), next])
    return next
  }
  const { data, error } = await getSupabaseClient()
    .from('ops_custom_services')
    .insert({
      workspace_id: workspaceId,
      key: next.key,
      label: next.label,
      short_label: next.shortLabel,
      description: next.description,
      accent: next.accent,
      sort_order: next.order,
    })
    .select()
    .single()
  if (error) throw error
  return fromRow(data as Record<string, unknown>)
}

export async function updateCustomService(
  service: CustomService,
  patch: Partial<Pick<CustomService, 'label' | 'shortLabel' | 'description' | 'accent' | 'order' | 'archived'>>,
): Promise<CustomService> {
  const label = (patch.label ?? service.label).trim()
  if (!label) throw new Error('항목 이름을 적어 주세요.')
  const next = normalizeCustomService({
    ...service,
    ...patch,
    label,
    shortLabel: shortOf(label, patch.shortLabel ?? service.shortLabel),
    updatedAt: nowIso(),
  })

  if (isLocal()) {
    localWrite(localAll().map((c) => (c.id === service.id ? next : c)))
    return next
  }
  const { data, error } = await getSupabaseClient()
    .from('ops_custom_services')
    .update({
      label: next.label,
      short_label: next.shortLabel,
      description: next.description,
      accent: next.accent,
      sort_order: next.order,
      archived: next.archived,
    })
    .eq('id', service.id)
    .select()
    .single()
  if (error) throw error
  return fromRow(data as Record<string, unknown>)
}

/**
 * 항목을 목록에서 내린다. 지우지 않고 보관 처리한다 — 이미 이 항목으로 상태·메모를
 * 적어 둔 업체가 있으면 그 기록까지 사라지기 때문이다.
 */
export async function archiveCustomService(service: CustomService): Promise<CustomService> {
  return updateCustomService(service, { archived: true })
}

export async function restoreCustomService(service: CustomService): Promise<CustomService> {
  return updateCustomService(service, { archived: false })
}

/* ------------------------------------------------------------------ */
/* 카탈로그에 반영                                                      */
/* ------------------------------------------------------------------ */

/**
 * 직접 만든 항목을 읽어 화면이 쓰는 업무 목록(SERVICES)에 얹는다.
 * 업체 기록을 불러오기 전에 불러야 한다 — 목록에 없는 항목은 기본값으로 채워지기
 * 때문이다.
 */
export async function loadCustomServicesIntoCatalog(
  workspaceId: string | null,
  /** D-1085 미리 받기 시작한 목록(readItemsSoon) — 업체를 받는 동안 같이 받고, 올리는 것은 업체를 읽은 뒤 그 자리에서 */
  soon?: Promise<CustomService[]>,
): Promise<CustomService[]> {
  let list: CustomService[] = []
  try {
    list = await (soon ?? listCustomServices(workspaceId))
  } catch {
    // D-1013 잠깐 끊겨 못 읽은 것이면 이 작업공간에서 이미 읽어 둔 항목을 비우지 않는다 — 비우면 하던 업무가 화면에서 사라졌다
    if (catalogWorkspace === workspaceId && loadedWorkspace === workspaceId) return list
    // 표가 아직 없는 환경(마이그레이션 미적용)에서도 기본 6종으로 돌아가야 한다
    list = []
  }
  putInCatalog(workspaceId, list)
  return list
}

/** D-1085 업무 항목을 미리 받기 시작한다 — 실패는 loadCustomServicesIntoCatalog 가 받아 처리한다 */
export function readItemsSoon(workspaceId: string | null): Promise<CustomService[]> {
  const soon = listCustomServices(workspaceId)
  soon.catch(() => undefined)
  return soon
}

/**
 * D-171 대표: "내가 만든 업무 항목(세무기장 · 모두의 창업 2차)이 팀장 · 다른 사람 화면에 보이면 안 된다".
 * 저장은 이미 작업공간마다 따로다(RLS). 다만 항목 목록은 화면 메모리에 한 벌만 있어서, 같은 창에서 작업공간이
 * 바뀌면(팀장 화면으로 보기 · 다른 계정) 앞 작업공간 항목이 남을 수 있었다 → 작업공간이 바뀌는 순간 기본 6종으로 비우고 그 작업공간 것만 다시 읽는다.
 */
let catalogWorkspace: string | null | undefined
/** 목록을 한 번이라도 읽어 올린 작업공간 */
let loadedWorkspace: string | null | undefined

function putInCatalog(workspaceId: string | null, list: readonly CustomService[]): void {
  loadedWorkspace = workspaceId
  registerCustomServices(list.filter((c) => !c.archived).map(toServiceMeta), list.filter((c) => c.archived).map(toServiceMeta))
}

/**
 * D-1013 계약한 일 이름 → 내 업무 항목 열쇠 — 있으면 그것(내려 둔 것이면 되살림), 없으면 새로 만든다. 같은 이름을 두 번 만들지 않는다.
 * 만든 뒤 화면 목록에도 올린다. 하나라도 못 만들면 오류 — 다시 누르면 만들어진 것은 그대로 쓰고 이어서 만든다.
 */
export async function ensureWorkItems(workspaceId: string | null, names: readonly string[]): Promise<Map<string, ServiceKey>> {
  const out = new Map<string, ServiceKey>()
  if (names.length === 0) return out
  let list = await listCustomServices(workspaceId)
  const live = (name: string) => list.find((c) => !c.archived && workNameKey(c.label) === workNameKey(name))
  for (const name of names) {
    const shown = SERVICES.find((s) => !isCustomServiceKey(s.key) && workNameKey(s.label) === workNameKey(name))
    const has = live(name)
    if (has || shown) {
      out.set(name, has ? has.key : (shown as { key: ServiceKey }).key)
      continue
    }
    const old = list.find((c) => c.archived && workNameKey(c.label) === workNameKey(name))
    try {
      const made = old ? await restoreCustomService(old) : await createCustomService(workspaceId, { label: workName(name) })
      list = [...list.filter((c) => c.id !== made.id), made]
      out.set(name, made.key)
    } catch (cause) {
      // 다른 기기 · 다른 탭에서 방금 같은 이름을 만들었으면 그것을 쓴다
      list = await listCustomServices(workspaceId)
      const now = live(name)
      if (!now) throw cause
      out.set(name, now.key)
    }
  }
  if (catalogWorkspace === undefined || catalogWorkspace === workspaceId) putInCatalog(workspaceId, list)
  return out
}
export function ensureCustomServiceCatalog(workspaceId: string | null): void {
  if (catalogWorkspace === workspaceId) return
  catalogWorkspace = workspaceId
  loadedWorkspace = undefined
  clearBuiltinServiceUse()
  registerCustomServices([])
  const reading = loadCustomServicesIntoCatalog(workspaceId).then(() => {
    // 읽는 사이 작업공간이 또 바뀌었으면 그 결과는 버린다
    if (catalogWorkspace !== workspaceId) registerCustomServices([])
  })
  noteItemsReading(workspaceId, reading)
}
