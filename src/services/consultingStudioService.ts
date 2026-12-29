/**
 * 컨설팅 작업실 저장소 — 프로젝트 · 산출물 · 프롬프트 꾸러미 · 결정 · 증빙.
 *
 * local    : localStorage (STORAGE_KEYS.consulting*)
 * supabase : consulting_* 5표 (workspace RLS). 마이그레이션 0012 가 아직 적용되지 않은
 *            환경에서는 ConsultingTablesMissingError 를 던지고, 화면은 "READY" 안내를 보인다.
 *
 * 외부 AI API 호출은 없다. 프롬프트 꾸러미는 사람이 복사해 나가고 결과를 붙여 넣는다.
 */

import { mergeRow, sameValue } from './clientMerge'
import { sureSave } from './insertOnce'
import { carryMark, sentMemory } from './sentMark'
import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import { nowIso, todayLocalDate } from '../lib/appClock'
import { generateId, notifyStoreChanged, readJson, STORAGE_KEYS, writeJson } from '../storage/localStore'
import type {
  ArtifactSource,
  ArtifactStatus,
  ArtifactType,
  ClaimStatus,
  ConsultingArtifact,
  ConsultingDecision,
  ConsultingEvidence,
  ConsultingProject,
  ConsultingPromptPackage,
  CreateConsultingProjectInput,
  DecisionKind,
  EvidenceSlot,
  PrivacyReport,
  PromptPackageType,
  PromptTarget,
  StageKey,
} from '../types/consulting'
import type { ClientOpsRecord } from '../types/clientOps'
import { normalizeProject, projectPayload } from '../domain/consulting/projectModel'
import { seedFactsFromClient } from '../domain/consulting/factsheetSchema'
import { isStageKey } from '../domain/consulting/workflowDefinition'
import { emptyPrivacyReport } from '../domain/consulting/privacyFilter'
import { isLegacyVentureArtifactType, isLegacyVentureStage, keepLegacyVenture, LEGACY_VENTURE_LOCKED, LEGACY_VENTURE_MESSAGE } from '../domain/consulting/legacyVenture'
import { createJournalEntry } from './journalService'
import { setProjectCache } from '../domain/consulting/projectCache'

/* ------------------------------------------------------------------ */
/* 공통                                                                 */
/* ------------------------------------------------------------------ */

const isLocal = () => getDataModeConfig().mode === 'local'

/** 마이그레이션 0012 미적용 — 화면은 이 오류를 잡아 READY 안내를 보인다 */
export class ConsultingTablesMissingError extends Error {
  constructor() {
    super('특허·MVP 작업실 표가 아직 없습니다. supabase/migrations/20260908000012_consulting_studio.sql 을 적용한 뒤 사용할 수 있습니다.')
    this.name = 'ConsultingTablesMissingError'
  }
}

export function isTablesMissing(err: unknown): boolean {
  if (err instanceof ConsultingTablesMissingError) return true
  const msg = err instanceof Error ? err.message : String(err ?? '')
  const code = (err as { code?: string } | null)?.code ?? ''
  return code === '42P01' || code === 'PGRST205' || /relation .*consulting_.* does not exist|consulting_\w+.*schema cache/i.test(msg)
}

function wrap(err: unknown): never {
  if (isTablesMissing(err)) throw new ConsultingTablesMissingError()
  throw err
}

function needWs(workspaceId: string | null): string {
  if (!workspaceId) throw new Error('선택된 작업공간이 없습니다.')
  return workspaceId
}

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : fallback
}

/* ------------------------------------------------------------------ */
/* 프로젝트                                                              */
/* ------------------------------------------------------------------ */

function projectsLocal(): ConsultingProject[] {
  return readJson<Partial<ConsultingProject>[]>(STORAGE_KEYS.consultingProjects, [])
    .filter((p): p is Partial<ConsultingProject> & { id: string; clientId: string } => typeof p.id === 'string' && typeof p.clientId === 'string')
    .map((p) => normalizeProject({ createdAt: nowIso(), updatedAt: nowIso(), ...p }))
}

function writeProjectsLocal(list: ConsultingProject[]): void {
  writeJson(STORAGE_KEYS.consultingProjects, list)
  notifyStoreChanged()
}

function projectFromRow(row: Record<string, unknown>): ConsultingProject {
  const payload = (row.payload && typeof row.payload === 'object' ? row.payload : {}) as Partial<ConsultingProject>
  return normalizeProject({
    ...payload,
    id: String(row.id),
    workspaceId: row.workspace_id ? String(row.workspace_id) : null,
    clientId: String(row.client_id),
    title: str(row.title),
    status: (row.status as ConsultingProject['status']) ?? 'active',
    currentStage: isStageKey(row.current_stage) ? row.current_stage : 'S0',
    createdAt: str(row.created_at, nowIso()),
    updatedAt: str(row.updated_at, nowIso()),
  })
}

function projectToRow(p: ConsultingProject, workspaceId: string) {
  return {
    id: p.id,
    workspace_id: workspaceId,
    client_id: p.clientId,
    module_key: p.moduleKey,
    title: p.title,
    status: p.status,
    current_stage: p.currentStage,
    payload: projectPayload(p),
  }
}

export async function listProjects(workspaceId: string | null): Promise<ConsultingProject[]> {
  if (isLocal()) {
    const list = projectsLocal().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    setProjectCache(list)
    return list
  }
  const ws = needWs(workspaceId)
  const { data, error } = await getSupabaseClient().from('consulting_projects').select('*').eq('workspace_id', ws).order('updated_at', { ascending: false })
  if (error) wrap(error)
  const list = (data ?? []).map((r) => projectFromRow(r as Record<string, unknown>))
  setProjectCache(list)
  return list
}

export async function listProjectsForClient(workspaceId: string | null, clientId: string): Promise<ConsultingProject[]> {
  return (await listProjects(workspaceId)).filter((p) => p.clientId === clientId)
}

export async function getProject(workspaceId: string | null, id: string): Promise<ConsultingProject | null> {
  if (isLocal()) return projectsLocal().find((p) => p.id === id) ?? null
  const ws = needWs(workspaceId)
  const { data, error } = await getSupabaseClient().from('consulting_projects').select('*').eq('workspace_id', ws).eq('id', id).maybeSingle()
  if (error) wrap(error)
  const got = data ? projectFromRow(data as Record<string, unknown>) : null
  if (got) rememberLoaded(got)
  return got
}

/**
 * 새 프로젝트. 고객 기록을 주면 회사 기본 8항목을 사실표에 '미확인 · 출처: 고객 운영 기록' 으로 채운다.
 */
export async function createProject(
  workspaceId: string | null,
  input: CreateConsultingProjectInput,
  client?: ClientOpsRecord | null,
): Promise<ConsultingProject> {
  const now = nowIso()
  let project = normalizeProject({
    id: generateId(),
    workspaceId,
    clientId: input.clientId,
    clientName: input.clientName,
    title: (input.title ?? '').trim() || '특허 · MVP',
    createdAt: now,
    updatedAt: now,
  })
  if (client) project = { ...project, factsheet: seedFactsFromClient(project.factsheet, client, now) }
  project.stages.S0 = { ...project.stages.S0, status: 'in_progress', startedAt: now, updatedAt: now }

  if (isLocal()) {
    writeProjectsLocal([project, ...projectsLocal()])
    return project
  }
  const ws = needWs(workspaceId)
  const { data, error } = await getSupabaseClient().from('consulting_projects').insert(projectToRow(project, ws)).select().single()
  if (error) wrap(error)
  return projectFromRow(data as Record<string, unknown>)
}

/** D-1022 이 창이 읽은 · 저장한 판들(최근 몇 개) — 화면이 들고 있는 판을 찾아 '내가 무엇을 고쳤나' 를 견준다(다른 화면이 새로 읽어도 헷갈리지 않게) */
const loadedAs = new Map<string, ConsultingProject[]>()
const rememberLoaded = (p: ConsultingProject): void => {
  loadedAs.set(p.id, [p, ...(loadedAs.get(p.id) ?? []).filter((x) => x.updatedAt !== p.updatedAt)].slice(0, 6))
}
/** 이 창이 저장한 판 — 여기서 덮인 글은 다른 기기 것이 아니다 */
const ownSaved = new Map<string, Set<string>>()
const sentProjects = sentMemory<ConsultingProject>()
/** 답을 못 받은 저장이 쓴 내용 — 서버에 이미 들어가 있으면 다른 기기 글이 아니라 내 글이다 */
const unanswered = new Map<string, { sent: ConsultingProject; wrote: ConsultingProject }[]>()
const plain = (p: ConsultingProject): unknown => JSON.parse(JSON.stringify({ ...p, updatedAt: '' }))
const saveLanes = new Map<string, Promise<unknown>>()
const rowOf = (p: ConsultingProject) => p as unknown as Record<string, unknown>

/** 덮인 그쪽 값을 사람이 읽을 글로(칸이 여럿인 목록 · 묶음도 — 번호 · 저장한 때는 뺀다) */
function wordsOf(v: unknown, key = ''): string[] {
  if (/^(id|key|updatedAt|createdAt|startedAt|completedAt)$/.test(key)) return []
  if (typeof v === 'string') return v.trim() ? [v.trim()] : []
  if (Array.isArray(v)) return v.flatMap((x) => { const w = wordsOf(x).join(' · '); return w ? [w] : [] })
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => wordsOf(x, k))
  return []
}
/** 다른 기기가 먼저 고친 판 위에 내가 고친 칸만(예전에는 프로젝트를 통째로 덮어 다른 기기에서 적은 단계 글이 사라졌다) */
const onStored = (base: ConsultingProject, mine: ConsultingProject, stored: ConsultingProject): { project: ConsultingProject; theirs: string[] } => {
  const { data, conflicts } = mergeRow(rowOf(base), rowOf(mine), rowOf(stored))
  return {
    project: carryMark(stored, normalizeProject({ ...(data as unknown as ConsultingProject), id: stored.id, workspaceId: stored.workspaceId, updatedAt: stored.updatedAt })),
    // 내 글로 덮인 그쪽 글 — 부르는 쪽이 남겨 둔다(저장한 때만 다른 칸은 글이 아니다)
    theirs: conflicts.flatMap((c) => { const w = wordsOf(c.theirs, c.path.split('.').at(-1)).join('\n'); return w ? [w] : [] }),
  }
}
/** 저장하는 사이 또 적은 글을 저장된 판 위에 — theirs = 그 사이 합쳐졌는데 내 글로 덮인 다른 기기 글 */
export const overStored = onStored

/**
 * 프로젝트 저장. D-180: 어떤 화면·코드에서 불러도 예전 벤처 기록(S10~S16 · 벤처 탭 · 현장실사 · 벤처 핵심문장 ·
 * 벤처 신청 최신 기준)은 지금 저장된 값 그대로 둔다 — 저장된 것을 한 번 읽고 → 잠긴 칸만 되돌리고 → 쓴다.
 * D-1022 같은 프로젝트의 저장은 부른 순서대로 한 줄로 — 늦게 온 앞 저장이 뒤에 적은 글을 덮지 않게.
 */
export async function saveProject(
  project: ConsultingProject,
  /** 같은 칸을 다른 기기에서 먼저 고쳤을 때 — 이 저장으로 덮인 그쪽 글 */
  onOverwrote?: (theirs: string[]) => void | Promise<void>,
): Promise<ConsultingProject> {
  const incoming = normalizeProject({ ...project, updatedAt: nowIso() })
  if (isLocal()) {
    const list = projectsLocal()
    const stored = list.find((p) => p.id === incoming.id)
    const next = stored ? keepLegacyVenture(stored, incoming) : incoming
    writeProjectsLocal(list.map((p) => (p.id === next.id ? next : p)))
    return next
  }
  const ws = needWs(incoming.workspaceId)
  const from = sentProjects.markOf(project)
  const mark = sentProjects.mark(project, incoming)
  const run = (saveLanes.get(project.id) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => sureSave(() => saveProjectNow(ws, incoming, sentProjects.sentBy(from), project.updatedAt)))
  const tail = run.catch(() => sentProjects.forget(mark))
  saveLanes.set(project.id, tail)
  void tail.then(() => {
    if (saveLanes.get(project.id) === tail) saveLanes.delete(project.id)
  })
  const { saved, theirs } = await run
  if (theirs.length) await onOverwrote?.(theirs)
  return saved
}

async function saveProjectNow(ws: string, incoming: ConsultingProject, from: ConsultingProject | undefined, version: string): Promise<{ saved: ConsultingProject; theirs: string[] }> {
  const db = getSupabaseClient()
  for (let attempt = 0; ; attempt += 1) {
    const cur = await db.from('consulting_projects').select('*').eq('id', incoming.id).eq('workspace_id', ws).maybeSingle()
    if (cur.error) wrap(cur.error)
    const stored = cur.data ? projectFromRow(cur.data as Record<string, unknown>) : null
    const seen = loadedAs.get(incoming.id) ?? []
    // 이 창이 앞에 넘긴 것에서 이어 고쳤으면 그것과 · 아니면 화면이 읽은 판과 견준다
    const lost = stored ? unanswered.get(incoming.id)?.find((x) => sameValue(plain(x.wrote), plain(stored)))?.sent : undefined
    const base = lost ?? from ?? seen.find((p) => p.updatedAt === version) ?? seen[0]
    const both = stored && base && (lost || from || stored.updatedAt !== base.updatedAt) ? onStored(base, incoming, stored) : { project: incoming, theirs: [] }
    const theirs = stored && ownSaved.get(incoming.id)?.has(stored.updatedAt) ? [] : both.theirs
    const next = stored ? keepLegacyVenture(stored, both.project) : both.project
    let write = db.from('consulting_projects').update(projectToRow(next, ws)).eq('id', next.id).eq('workspace_id', ws)
    // 읽고 쓰는 사이 또 바뀌었으면 다시 읽어 얹는다
    if (stored && attempt < 3) write = write.eq('updated_at', stored.updatedAt)
    unanswered.set(incoming.id, [...(unanswered.get(incoming.id) ?? []), { sent: incoming, wrote: next }].slice(-6))
    const { data, error } = await write.select().maybeSingle()
    if (error) wrap(error)
    unanswered.delete(incoming.id)
    if (!data) {
      if (stored && attempt < 3) continue
      throw new Error('프로젝트를 찾지 못했습니다 — 지워졌거나 볼 수 없는 프로젝트입니다.')
    }
    const saved = projectFromRow(data as Record<string, unknown>)
    rememberLoaded(saved)
    const own = ownSaved.get(saved.id) ?? new Set<string>()
    own.add(saved.updatedAt)
    ownSaved.set(saved.id, own)
    return { saved, theirs }
  }
}

/** 프로젝트 삭제 — 산출물·프롬프트·결정·증빙도 함께 지운다 (supabase 는 cascade) */
export async function deleteProject(project: ConsultingProject): Promise<void> {
  if (isLocal()) {
    writeProjectsLocal(projectsLocal().filter((p) => p.id !== project.id))
    writeJson(STORAGE_KEYS.consultingArtifacts, artifactsLocal().filter((a) => a.projectId !== project.id))
    writeJson(STORAGE_KEYS.consultingPromptPackages, promptsLocal().filter((a) => a.projectId !== project.id))
    writeJson(STORAGE_KEYS.consultingDecisions, decisionsLocal().filter((a) => a.projectId !== project.id))
    writeJson(STORAGE_KEYS.consultingEvidence, evidenceLocal().filter((a) => a.projectId !== project.id))
    notifyStoreChanged()
    return
  }
  const ws = needWs(project.workspaceId)
  const { error } = await getSupabaseClient().from('consulting_projects').delete().eq('id', project.id).eq('workspace_id', ws)
  if (error) wrap(error)
}

/* ------------------------------------------------------------------ */
/* 산출물                                                                */
/* ------------------------------------------------------------------ */

function normalizeArtifact(v: Partial<ConsultingArtifact> & { projectId: string }): ConsultingArtifact {
  const now = nowIso()
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    projectId: v.projectId,
    type: (v.type as ArtifactType) ?? 'NOTE',
    title: str(v.title),
    stageKey: isStageKey(v.stageKey) ? v.stageKey : 'S0',
    version: typeof v.version === 'number' && v.version >= 1 ? v.version : 1,
    status: (v.status as ArtifactStatus) ?? 'draft',
    content: str(v.content),
    source: (v.source as ArtifactSource) ?? 'manual',
    promptPackageId: v.promptPackageId ?? null,
    fileName: str(v.fileName),
    createdAt: v.createdAt ?? now,
    updatedAt: v.updatedAt ?? now,
  }
}

function artifactsLocal(): ConsultingArtifact[] {
  return readJson<Partial<ConsultingArtifact>[]>(STORAGE_KEYS.consultingArtifacts, [])
    .filter((a): a is Partial<ConsultingArtifact> & { projectId: string } => typeof a.projectId === 'string')
    .map(normalizeArtifact)
}

function artifactFromRow(r: Record<string, unknown>): ConsultingArtifact {
  return normalizeArtifact({
    id: String(r.id), workspaceId: r.workspace_id ? String(r.workspace_id) : null, projectId: String(r.project_id),
    type: r.type as ArtifactType, title: str(r.title), stageKey: r.stage_key as StageKey, version: Number(r.version ?? 1),
    status: r.status as ArtifactStatus, content: str(r.content), source: r.source as ArtifactSource,
    promptPackageId: (r.prompt_package_id as string) ?? null, fileName: str(r.file_name),
    createdAt: str(r.created_at), updatedAt: str(r.updated_at),
  })
}

export async function listArtifacts(workspaceId: string | null, projectId?: string): Promise<ConsultingArtifact[]> {
  if (isLocal()) {
    return artifactsLocal().filter((a) => !projectId || a.projectId === projectId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  }
  const ws = needWs(workspaceId)
  let q = getSupabaseClient().from('consulting_artifacts').select('*').eq('workspace_id', ws).order('updated_at', { ascending: false })
  if (projectId) q = q.eq('project_id', projectId)
  const { data, error } = await q
  if (error) wrap(error)
  return (data ?? []).map((r) => artifactFromRow(r as Record<string, unknown>))
}

export interface CreateArtifactInput {
  projectId: string
  type: ArtifactType
  title: string
  stageKey: StageKey
  content: string
  source: ArtifactSource
  promptPackageId?: string | null
  fileName?: string
  /** true 면 같은 type 의 이전 버전을 superseded 로 표시 */
  supersedePrevious?: boolean
}

/** 같은 type 의 다음 버전 번호 */
export function nextVersion(existing: ConsultingArtifact[], projectId: string, type: ArtifactType): number {
  const vs = existing.filter((a) => a.projectId === projectId && a.type === type).map((a) => a.version)
  return vs.length === 0 ? 1 : Math.max(...vs) + 1
}

/** 벤처 단계(S10~S16) 산출물 — 종류나 단계 어느 쪽이든 벤처면 예전 기록이다 */
function isLegacyArtifact(a: { type: ArtifactType; stageKey: StageKey }): boolean {
  return isLegacyVentureArtifactType(a.type) || isLegacyVentureStage(a.stageKey)
}

/** D-180: 고치거나 지우기 전에 저장된 산출물을 본다 — 넘겨받은 값이 아니라 저장된 종류·단계로 판단한다 */
async function assertArtifactWritable(art: ConsultingArtifact): Promise<void> {
  if (isLegacyArtifact(art)) throw new Error(LEGACY_VENTURE_MESSAGE)
  if (isLocal()) {
    const stored = artifactsLocal().find((a) => a.id === art.id)
    if (stored && isLegacyArtifact(stored)) throw new Error(LEGACY_VENTURE_MESSAGE)
    return
  }
  const ws = needWs(art.workspaceId)
  const { data, error } = await getSupabaseClient().from('consulting_artifacts').select('type, stage_key').eq('id', art.id).eq('workspace_id', ws).maybeSingle()
  if (error) wrap(error)
  if (data && isLegacyArtifact({ type: data.type as ArtifactType, stageKey: data.stage_key as StageKey })) throw new Error(LEGACY_VENTURE_MESSAGE)
}

export async function createArtifact(workspaceId: string | null, input: CreateArtifactInput): Promise<ConsultingArtifact> {
  // D-179 · D-180: 벤처 단계(S10~S16) 산출물은 새로 만들지 않는다 — 기업인증에서 진행
  if (isLegacyArtifact({ type: input.type, stageKey: input.stageKey })) throw new Error(LEGACY_VENTURE_MESSAGE)
  const existing = await listArtifacts(workspaceId, input.projectId)
  const version = nextVersion(existing, input.projectId, input.type)
  const art = normalizeArtifact({
    workspaceId,
    projectId: input.projectId,
    type: input.type,
    title: input.title.trim() || `${input.type} v${version}`,
    stageKey: input.stageKey,
    version,
    status: 'draft',
    content: input.content,
    source: input.source,
    promptPackageId: input.promptPackageId ?? null,
    fileName: input.fileName ?? '',
  })
  const toSupersede = input.supersedePrevious ? existing.filter((a) => a.type === input.type && a.status !== 'superseded') : []

  if (isLocal()) {
    const list = artifactsLocal().map((a) => (toSupersede.some((s) => s.id === a.id) ? { ...a, status: 'superseded' as const, updatedAt: nowIso() } : a))
    writeJson(STORAGE_KEYS.consultingArtifacts, [art, ...list])
    notifyStoreChanged()
    return art
  }
  const ws = needWs(workspaceId)
  const client = getSupabaseClient()
  if (toSupersede.length > 0) {
    const { error } = await client.from('consulting_artifacts').update({ status: 'superseded' }).in('id', toSupersede.map((a) => a.id)).eq('workspace_id', ws)
    if (error) wrap(error)
  }
  const { data, error } = await client.from('consulting_artifacts').insert({
    id: art.id, workspace_id: ws, project_id: art.projectId, type: art.type, title: art.title, stage_key: art.stageKey,
    version: art.version, status: art.status, content: art.content, source: art.source, prompt_package_id: art.promptPackageId, file_name: art.fileName,
  }).select().single()
  if (error) wrap(error)
  return artifactFromRow(data as Record<string, unknown>)
}

export async function updateArtifact(art: ConsultingArtifact, patch: Partial<Pick<ConsultingArtifact, 'title' | 'status' | 'content'>>): Promise<ConsultingArtifact> {
  await assertArtifactWritable(art)
  const next = normalizeArtifact({ ...art, ...patch, updatedAt: nowIso() })
  if (isLocal()) {
    writeJson(STORAGE_KEYS.consultingArtifacts, artifactsLocal().map((a) => (a.id === art.id ? next : a)))
    notifyStoreChanged()
    return next
  }
  const ws = needWs(art.workspaceId)
  const { data, error } = await getSupabaseClient().from('consulting_artifacts').update({ title: next.title, status: next.status, content: next.content }).eq('id', art.id).eq('workspace_id', ws).select().single()
  if (error) wrap(error)
  return artifactFromRow(data as Record<string, unknown>)
}

export async function deleteArtifact(art: ConsultingArtifact): Promise<void> {
  await assertArtifactWritable(art)
  if (isLocal()) {
    writeJson(STORAGE_KEYS.consultingArtifacts, artifactsLocal().filter((a) => a.id !== art.id))
    notifyStoreChanged()
    return
  }
  const ws = needWs(art.workspaceId)
  const { error } = await getSupabaseClient().from('consulting_artifacts').delete().eq('id', art.id).eq('workspace_id', ws)
  if (error) wrap(error)
}

/* ------------------------------------------------------------------ */
/* 프롬프트 꾸러미                                                       */
/* ------------------------------------------------------------------ */

function normalizePrompt(v: Partial<ConsultingPromptPackage> & { projectId: string }): ConsultingPromptPackage {
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    projectId: v.projectId,
    type: (v.type as PromptPackageType) ?? 'GENERAL_PROJECT_REVIEW',
    target: (v.target as PromptTarget) ?? 'general',
    stageKey: isStageKey(v.stageKey) ? v.stageKey : 'S0',
    title: str(v.title),
    prompt: str(v.prompt),
    context: str(v.context),
    privacy: { ...emptyPrivacyReport(), ...(v.privacy ?? {}) },
    section: typeof v.section === 'number' ? v.section : null,
    createdAt: v.createdAt ?? nowIso(),
  }
}

function promptsLocal(): ConsultingPromptPackage[] {
  return readJson<Partial<ConsultingPromptPackage>[]>(STORAGE_KEYS.consultingPromptPackages, [])
    .filter((a): a is Partial<ConsultingPromptPackage> & { projectId: string } => typeof a.projectId === 'string')
    .map(normalizePrompt)
}

function promptFromRow(r: Record<string, unknown>): ConsultingPromptPackage {
  return normalizePrompt({
    id: String(r.id), workspaceId: r.workspace_id ? String(r.workspace_id) : null, projectId: String(r.project_id),
    type: r.type as PromptPackageType, target: r.target as PromptTarget, stageKey: r.stage_key as StageKey, title: str(r.title),
    prompt: str(r.prompt), context: str(r.context), privacy: (r.privacy as PrivacyReport) ?? emptyPrivacyReport(),
    section: typeof r.section === 'number' ? r.section : null, createdAt: str(r.created_at),
  })
}

export async function listPromptPackages(workspaceId: string | null, projectId?: string): Promise<ConsultingPromptPackage[]> {
  if (isLocal()) return promptsLocal().filter((a) => !projectId || a.projectId === projectId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const ws = needWs(workspaceId)
  let q = getSupabaseClient().from('consulting_prompt_packages').select('*').eq('workspace_id', ws).order('created_at', { ascending: false })
  if (projectId) q = q.eq('project_id', projectId)
  const { data, error } = await q
  if (error) wrap(error)
  return (data ?? []).map((r) => promptFromRow(r as Record<string, unknown>))
}

export async function savePromptPackage(
  workspaceId: string | null,
  input: Omit<ConsultingPromptPackage, 'id' | 'workspaceId' | 'createdAt'>,
): Promise<ConsultingPromptPackage> {
  // D-179: 벤처 단계 프롬프트 꾸러미는 새로 기록하지 않는다
  if (isLegacyVentureStage(input.stageKey)) throw new Error(LEGACY_VENTURE_MESSAGE)
  const pkg = normalizePrompt({ ...input, workspaceId })
  if (isLocal()) {
    writeJson(STORAGE_KEYS.consultingPromptPackages, [pkg, ...promptsLocal()])
    notifyStoreChanged()
    return pkg
  }
  const ws = needWs(workspaceId)
  const { data, error } = await getSupabaseClient().from('consulting_prompt_packages').insert({
    id: pkg.id, workspace_id: ws, project_id: pkg.projectId, type: pkg.type, target: pkg.target, stage_key: pkg.stageKey,
    title: pkg.title, prompt: pkg.prompt, context: pkg.context, privacy: pkg.privacy, section: pkg.section,
  }).select().single()
  if (error) wrap(error)
  return promptFromRow(data as Record<string, unknown>)
}

/* ------------------------------------------------------------------ */
/* 결정                                                                  */
/* ------------------------------------------------------------------ */

function normalizeDecision(v: Partial<ConsultingDecision> & { projectId: string }): ConsultingDecision {
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    projectId: v.projectId,
    stageKey: isStageKey(v.stageKey) ? v.stageKey : 'S0',
    kind: (v.kind as DecisionKind) ?? 'other',
    summary: str(v.summary),
    reason: str(v.reason),
    createdAt: v.createdAt ?? nowIso(),
  }
}

function decisionsLocal(): ConsultingDecision[] {
  return readJson<Partial<ConsultingDecision>[]>(STORAGE_KEYS.consultingDecisions, [])
    .filter((a): a is Partial<ConsultingDecision> & { projectId: string } => typeof a.projectId === 'string')
    .map(normalizeDecision)
}

function decisionFromRow(r: Record<string, unknown>): ConsultingDecision {
  return normalizeDecision({
    id: String(r.id), workspaceId: r.workspace_id ? String(r.workspace_id) : null, projectId: String(r.project_id),
    stageKey: r.stage_key as StageKey, kind: r.kind as DecisionKind, summary: str(r.summary), reason: str(r.reason), createdAt: str(r.created_at),
  })
}

export async function listDecisions(workspaceId: string | null, projectId?: string): Promise<ConsultingDecision[]> {
  if (isLocal()) return decisionsLocal().filter((a) => !projectId || a.projectId === projectId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const ws = needWs(workspaceId)
  let q = getSupabaseClient().from('consulting_decisions').select('*').eq('workspace_id', ws).order('created_at', { ascending: false })
  if (projectId) q = q.eq('project_id', projectId)
  const { data, error } = await q
  if (error) wrap(error)
  return (data ?? []).map((r) => decisionFromRow(r as Record<string, unknown>))
}

/**
 * 결정 기록. 업무 일기에도 '결정' 항목으로 남긴다(고객 id 연결) — 오늘·일기 화면에서 함께 보이게.
 * 일기 쓰기가 실패해도 결정 자체는 저장된다.
 */
export async function recordDecision(
  scope: { workspaceId: string | null; userId: string | null },
  project: ConsultingProject,
  input: { stageKey: StageKey; kind: DecisionKind; summary: string; reason?: string },
): Promise<ConsultingDecision> {
  const summary = input.summary.trim()
  if (!summary) throw new Error('결정 내용을 적어 주세요.')
  const d = normalizeDecision({ workspaceId: scope.workspaceId, projectId: project.id, stageKey: input.stageKey, kind: input.kind, summary, reason: input.reason ?? '' })

  if (isLocal()) {
    writeJson(STORAGE_KEYS.consultingDecisions, [d, ...decisionsLocal()])
    notifyStoreChanged()
  } else {
    const ws = needWs(scope.workspaceId)
    const { error } = await getSupabaseClient().from('consulting_decisions').insert({
      id: d.id, workspace_id: ws, project_id: d.projectId, stage_key: d.stageKey, kind: d.kind, summary: d.summary, reason: d.reason,
    })
    if (error) wrap(error)
  }

  try {
    await createJournalEntry(scope.workspaceId, scope.userId, {
      content: `[${project.clientName} · ${input.stageKey}] ${summary}${d.reason ? ` — ${d.reason}` : ''}`,
      entryType: 'decision',
      entryDate: todayLocalDate(),
      clientId: project.clientId,
    })
  } catch {
    // 일기는 부가 기록이다 — 실패해도 결정은 이미 저장됐다
  }
  return d
}

/* ------------------------------------------------------------------ */
/* 증빙                                                                  */
/* ------------------------------------------------------------------ */

function normalizeEvidence(v: Partial<ConsultingEvidence> & { projectId: string }): ConsultingEvidence {
  const now = nowIso()
  const slot = typeof v.slot === 'number' && v.slot >= 1 && v.slot <= 10 ? (v.slot as EvidenceSlot) : 1
  return {
    id: v.id ?? generateId(),
    workspaceId: v.workspaceId ?? null,
    projectId: v.projectId,
    slot,
    claim: str(v.claim),
    claimStatus: (v.claimStatus as ClaimStatus) ?? 'live',
    title: str(v.title),
    source: str(v.source),
    linksPatent: v.linksPatent === true,
    linksMvp: v.linksMvp === true,
    ready: v.ready === true,
    note: str(v.note),
    createdAt: v.createdAt ?? now,
    updatedAt: v.updatedAt ?? now,
  }
}

function evidenceLocal(): ConsultingEvidence[] {
  return readJson<Partial<ConsultingEvidence>[]>(STORAGE_KEYS.consultingEvidence, [])
    .filter((a): a is Partial<ConsultingEvidence> & { projectId: string } => typeof a.projectId === 'string')
    .map(normalizeEvidence)
}

function evidenceFromRow(r: Record<string, unknown>): ConsultingEvidence {
  return normalizeEvidence({
    id: String(r.id), workspaceId: r.workspace_id ? String(r.workspace_id) : null, projectId: String(r.project_id),
    slot: Number(r.slot) as EvidenceSlot, claim: str(r.claim), claimStatus: r.claim_status as ClaimStatus, title: str(r.title), source: str(r.source),
    linksPatent: r.links_patent === true, linksMvp: r.links_mvp === true, ready: r.ready === true, note: str(r.note),
    createdAt: str(r.created_at), updatedAt: str(r.updated_at),
  })
}

function evidenceToRow(e: ConsultingEvidence, ws: string) {
  return {
    id: e.id, workspace_id: ws, project_id: e.projectId, slot: e.slot, claim: e.claim, claim_status: e.claimStatus, title: e.title,
    source: e.source, links_patent: e.linksPatent, links_mvp: e.linksMvp, ready: e.ready, note: e.note,
  }
}

export async function listEvidence(workspaceId: string | null, projectId?: string): Promise<ConsultingEvidence[]> {
  if (isLocal()) return evidenceLocal().filter((a) => !projectId || a.projectId === projectId).sort((a, b) => a.slot - b.slot || a.createdAt.localeCompare(b.createdAt))
  const ws = needWs(workspaceId)
  let q = getSupabaseClient().from('consulting_evidence').select('*').eq('workspace_id', ws).order('slot', { ascending: true })
  if (projectId) q = q.eq('project_id', projectId)
  const { data, error } = await q
  if (error) wrap(error)
  return (data ?? []).map((r) => evidenceFromRow(r as Record<string, unknown>))
}

export async function upsertEvidence(workspaceId: string | null, item: Partial<ConsultingEvidence> & { projectId: string }): Promise<ConsultingEvidence> {
  // D-179: 증빙 10슬롯은 벤처 신청 첨부 — 이전 기록은 읽기만(코드는 남기고 잠금)
  if (LEGACY_VENTURE_LOCKED) throw new Error(LEGACY_VENTURE_MESSAGE)
  const next = normalizeEvidence({ ...item, workspaceId, updatedAt: nowIso() })
  if (isLocal()) {
    const list = evidenceLocal()
    const exists = list.some((e) => e.id === next.id)
    writeJson(STORAGE_KEYS.consultingEvidence, exists ? list.map((e) => (e.id === next.id ? next : e)) : [...list, next])
    notifyStoreChanged()
    return next
  }
  const ws = needWs(workspaceId)
  const { data, error } = await getSupabaseClient().from('consulting_evidence').upsert(evidenceToRow(next, ws)).select().single()
  if (error) wrap(error)
  return evidenceFromRow(data as Record<string, unknown>)
}

export async function deleteEvidence(item: ConsultingEvidence): Promise<void> {
  // D-179: 이전 벤처 증빙은 지우지 않는다
  if (LEGACY_VENTURE_LOCKED) throw new Error(LEGACY_VENTURE_MESSAGE)
  if (isLocal()) {
    writeJson(STORAGE_KEYS.consultingEvidence, evidenceLocal().filter((e) => e.id !== item.id))
    notifyStoreChanged()
    return
  }
  const ws = needWs(item.workspaceId)
  const { error } = await getSupabaseClient().from('consulting_evidence').delete().eq('id', item.id).eq('workspace_id', ws)
  if (error) wrap(error)
}

/* ------------------------------------------------------------------ */
/* 한 번에 읽기 — 상세 화면용                                              */
/* ------------------------------------------------------------------ */

export interface ProjectBundle {
  project: ConsultingProject
  artifacts: ConsultingArtifact[]
  prompts: ConsultingPromptPackage[]
  decisions: ConsultingDecision[]
  evidence: ConsultingEvidence[]
}

export async function loadProjectBundle(workspaceId: string | null, id: string): Promise<ProjectBundle | null> {
  const project = await getProject(workspaceId, id)
  if (!project) return null
  const [artifacts, prompts, decisions, evidence] = await Promise.all([
    listArtifacts(workspaceId, id),
    listPromptPackages(workspaceId, id),
    listDecisions(workspaceId, id),
    listEvidence(workspaceId, id),
  ])
  return { project, artifacts, prompts, decisions, evidence }
}
