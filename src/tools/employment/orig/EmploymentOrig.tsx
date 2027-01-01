/**
 * 원본 고용지원금 매니저 Pro 화면(SubsidyApp.jsx)을 이 OS 안에 세운다 (D-93).
 *
 * 원본의 데이터 층(Supabase 표 + useData 훅)이 하던 일을 여기서 한다:
 *   - 읽기: 고객 운영 업체 + 모듈 기록(employment/companies · employees · orig · calendar · programs)
 *   - 쓰기: 원본이 부르는 콜백(onSaveCompany · onPatchEmployee …) → 화면에 바로 반영하고 모듈 기록에 저장
 * 모양 바꾸기 규칙은 store.ts.
 *
 * 화면·업체는 OS 주소가 정한다 — 원본이 화면을 옮기면(onNav) 주소를 바꾼다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { presetAssumptions, scenarioPreset } from '../../../services/scenarioPresets'
import { PresetNote } from '../../shared/PresetNote'
import { clientFacts } from '../../shared/clientPrefill'
import { deleteRow, listRows, saveRowChecked } from '../../../services/moduleData'
import { sameValue } from '../../../services/clientMerge'
import { canUploadFiles, documentFileUrl, uploadModuleFile } from '../../../services/clientOpsService'
import { useToast } from '../../../components/ui/toastContext'
import type { ClientOpsRecord } from '../../../types/clientOps'
import { LoadFailed } from '../../../components/ui/LoadFailed'
import { useToolClient } from '../../shared/toolClientContext'
import SubsidyApp, { COMPANY_DEFAULT_DOCS, DEFAULT_PROGRAMS, PROGRAM_ENABLED_DEFAULTS } from './SubsidyApp.jsx'
import {
  MODULE,
  companyMetaOf,
  employeeRowData,
  matchOsClient,
  memosFromRow,
  osCompanyDefaults,
  osPickList,
  programsFromD91,
  toOrigCompany,
  toOrigEmployee,
  type Rec,
} from './store'
import { scrubRrnDeep } from '../lib/privacy'
import { youthRegionOf } from '../lib/youthRegion'
import { mergeImportedCompany } from '../lib/excelImport'
import './hr-orig.css'

/** 저장된 것 가운데 내가 보낸 것과 다른 칸 — 다른 기기가 고쳐 합쳐진 것 */
const othersOf = (mine: Rec, saved: Rec): Rec => Object.fromEntries(Object.entries(saved).filter(([k, v]) => !sameValue(v, mine[k])))
/** 그 가운데 저장하는 사이 이 화면에서 또 고친 칸은 뺀다 */
const unlessTouched = (news: Rec, mine: Rec, now: Rec): Rec => Object.fromEntries(Object.entries(news).filter(([k]) => sameValue(now[k], mine[k])))

interface Loaded {
  clients: ClientOpsRecord[]
  /** 업체 id → 모듈 기록(업체 한 줄) */
  metaRows: Map<string, { id: string; data: Rec }>
  companies: Rec[]
  employees: Rec[]
  programs: Record<string, Rec> | undefined
  programsRowId?: string
  profile: Rec
  profileRowId?: string
  memos: Record<string, unknown[]>
  memoRowId?: string
}

async function loadAll(workspaceId: string | null, clients: ClientOpsRecord[]): Promise<Loaded> {
  const [metaList, empList, origList, calList, progList] = await Promise.all([
    listRows(workspaceId, MODULE, 'companies'),
    listRows(workspaceId, MODULE, 'employees'),
    listRows(workspaceId, MODULE, 'orig'),
    listRows(workspaceId, MODULE, 'calendar'),
    listRows(workspaceId, MODULE, 'programs'),
  ])
  const byId = new Map(clients.map((c) => [c.id, c]))
  const metaRows = new Map<string, { id: string; data: Rec }>()
  // D-1022 한 업체에 줄이 둘이면(예전 첫 저장 두 번) 나중에 고친 줄 — 목록은 새것부터 온다
  for (const r of metaList) if (r.clientId && !metaRows.has(r.clientId)) metaRows.set(r.clientId, { id: r.id, data: r.data })
  const employeesAll = empList.filter((r) => byId.has(r.clientId)).map((r) => toOrigEmployee(r))

  // 업체 = 고용지원금 기록이 있는 고객 운영 업체 (업체 줄이 있거나 · 직원이 있거나). 지운 업체(removedAt)는 뺀다
  const ids = new Set<string>()
  for (const [cid, row] of metaRows) if (byId.has(cid) && !row.data.removedAt) ids.add(cid)
  for (const e of employeesAll) {
    const cid = String(e.companyId)
    if (!metaRows.get(cid)?.data.removedAt) ids.add(cid)
  }
  const companies = [...ids]
    .map((cid) => byId.get(cid))
    .filter((c): c is ClientOpsRecord => !!c && c.archivedAt === null)
    .map((c) => toOrigCompany(c, metaRows.get(c.id)?.data))
  const visible = new Set(companies.map((c) => String(c.id)))

  const progRow = origList.find((r) => r.data.key === 'programs')
  const profRow = origList.find((r) => r.data.key === 'profile')
  const calRow = calList[0]
  return {
    clients,
    metaRows,
    companies,
    employees: employeesAll.filter((e) => visible.has(String(e.companyId))),
    programs:
      progRow && progRow.data.value && typeof progRow.data.value === 'object'
        ? (progRow.data.value as Record<string, Rec>)
        : programsFromD91(progList, DEFAULT_PROGRAMS as Record<string, Rec>, PROGRAM_ENABLED_DEFAULTS as Record<string, boolean>),
    programsRowId: progRow?.id,
    profile: (profRow?.data.value as Rec | undefined) ?? { display_name: '', title: '', settings: { ddayAlert: 7 } },
    profileRowId: profRow?.id,
    memos: memosFromRow(calRow?.data),
    memoRowId: calRow?.id,
  }
}

/** D-618 업체마다 기록을 쌓는 화면 — 업체로 열었는데 아직 고용지원금 업체가 아니면 등록 창 없이 조용히 올린다 */
const AUTO_REGISTER_VIEWS = new Set(['dashboard', 'company', 'kanban'])

export function EmploymentOrig({
  view,
  companyId,
  onNav,
  focusClient,
}: {
  view: string
  companyId: string | null
  onNav: (next: { view?: string; company?: string | null }) => void
  /** 업체 상세에서 연 도구(?client=) — 등록된 업체면 그 업체 화면으로, 아니면 추가 창에 골라 둔다 (D-94) */
  focusClient?: string | null
}) {
  const { readClients, retryClients, workspaceId, clientRecord } = useToolClient()
  // D-199 상황 예시(?preset=) — 채용 진단을 그 상황 · 이 업체 직원 수 · 권역으로 채워 바로 진단한다(처음 연 한 번만)
  const [params] = useSearchParams()
  const [presetOf, setPresetOf] = useState(() => {
    const p = scenarioPreset(params.get('preset'))
    return p && p.module === 'employment' && p.hiring ? p : null
  })
  // D-211 [가정 빼기] — 채용 상황(대상 · 나이 · 형태) 가정만 빼고 업체 숫자(직원 수 · 권역)는 남긴다. 진단은 다시 누를 때
  const [presetCleared, setPresetCleared] = useState('')
  const hiringPreset = presetOf?.hiring ?? null
  // MOD-1 상황 예시 없이 열어도 고른 업체의 직원 수 · 권역은 채워 둔다(진단은 누를 때) — 예전엔 업체를 골라 놓고도 다시 적어야 했다
  const hiringWithCompany = useMemo(() => {
    if (!hiringPreset && !presetCleared && !clientRecord) return null
    const f = clientRecord ? clientFacts(clientRecord, new Date()) : null
    const sido = f?.address.match(/^(서울|경기|인천|부산|대구|광주|대전|울산|세종|강원|충북|충남|전북|전남|경북|경남|제주)/)?.[1] ?? ''
    const company = { companySize: f?.employeeCount ?? null, region: !sido || ['서울', '경기', '인천'].includes(sido) ? '수도권' : '비수도권', youthRegion: youthRegionOf(f?.address) }
    return hiringPreset ? { ...hiringPreset, ...company } : { ...company, noRun: true }
  }, [hiringPreset, presetCleared, clientRecord])
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [data, setData] = useState<Loaded | null>(null)
  /** D-1069 못 읽었으면 '읽는 중' 에서 멈추지 않고 [다시 불러오기] */
  const [missed, setMissed] = useState(false)
  const ref = useRef<Loaded | null>(null)
  /** 엑셀로 들여온 업체의 임시 id → 고객 운영 업체 id */
  const remap = useRef(new Map<string, string>())

  useEffect(() => {
    let alive = true
    setMissed(false)
    void readClients()
      .then((list) => loadAll(workspaceId, list))
      .then((d) => {
        if (!alive) return
        ref.current = d
        setData(d)
      })
      .catch(() => {
        if (alive) setMissed(true)
      })
    return () => {
      alive = false
    }
  }, [readClients, workspaceId])

  const commit = useCallback((next: Loaded) => {
    ref.current = next
    setData(next)
  }, [])
  // NX-2 적은 값은 화면에 그대로 두되(다시 적지 않게) 아직 저장 전이라는 것을 분명히 — 지우기 실패는 아래에서 화면도 되돌린다
  const fail = useCallback((e: unknown) => showToast(`저장하지 못했습니다(${e instanceof Error ? e.message : '오류'}) — 화면의 값은 아직 저장 전이에요. 인터넷 연결을 확인하고 다시 해 주세요.`), [showToast])

  /* ---------------- 업체 ---------------- */
  const persistCompany = useCallback(
    async (company: Rec) => {
      const cur = ref.current
      if (!cur) return
      const cid = String(company.id)
      const os = cur.clients.find((c) => c.id === cid)
      const row = cur.metaRows.get(cid)
      const mine = companyMetaOf(company, os)
      const saved = await saveRowChecked(workspaceId, MODULE, 'companies', { id: row?.id ?? `emp_co:${cid}`, clientId: cid, data: mine, before: row?.data })
      const now = ref.current
      if (!now) return
      now.metaRows.set(cid, { id: saved.id, data: saved.data })
      // 다른 기기가 고친 칸이 합쳐졌으면 화면에도(그 뒤 이 화면에서 또 고친 칸은 그대로)
      const news = othersOf(mine, saved.data)
      if (os && Object.keys(news).length) commit({ ...now, companies: now.companies.map((c) => (String(c.id) === cid ? toOrigCompany(os, { ...c, ...unlessTouched(news, mine, c) }) : c)) })
    },
    [workspaceId, commit],
  )

  const saveCompany = useCallback(
    async (comp: Rec) => {
      const cur = ref.current
      if (!cur) return
      const os = cur.clients.find((c) => c.id === comp.id)
      if (!os) throw new Error('고객 관리에 없는 업체입니다. 고객 관리에서 먼저 등록해 주세요.')
      const prev = cur.metaRows.get(os.id)?.data
      const merged = toOrigCompany(os, { ...(prev ?? {}), ...comp, removedAt: undefined })
      const companies = cur.companies.some((c) => c.id === os.id) ? cur.companies.map((c) => (c.id === os.id ? merged : c)) : [...cur.companies, merged]
      commit({ ...cur, companies })
      await persistCompany(merged)
    },
    [commit, persistCompany],
  )

  const patchCompany = useCallback(
    (id: string, patch: Rec) => {
      const cur = ref.current
      if (!cur) return
      let next: Rec | undefined
      const companies = cur.companies.map((c) => {
        if (c.id !== id) return c
        next = { ...c, ...patch, id: c.id, name: c.name }
        return next
      })
      commit({ ...cur, companies })
      if (next) void persistCompany(next).catch(fail)
    },
    [commit, persistCompany, fail],
  )

  /** 업체 지우기 = 고용지원금 목록에서만 뺀다(기록은 남는다 · 다시 고르면 돌아온다). 고객 운영 업체는 그대로 */
  const removeCompanies = useCallback(
    async (ids: string[]) => {
      const cur = ref.current
      if (!cur) return
      const gone = new Set(ids)
      commit({ ...cur, companies: cur.companies.filter((c) => !gone.has(String(c.id))), employees: cur.employees.filter((e) => !gone.has(String(e.companyId))) })
      const done = new Set<string>()
      try {
        for (const id of ids) {
          const row = cur.metaRows.get(id)
          const saved = await saveRowChecked(workspaceId, MODULE, 'companies', { id: row?.id ?? `emp_co:${id}`, clientId: id, data: { ...(row?.data ?? {}), removedAt: new Date().toISOString() }, before: row?.data })
          ref.current?.metaRows.set(id, { id: saved.id, data: saved.data })
          done.add(id)
        }
      } catch (e) {
        // NX-2 못 뺀 업체는 화면에 되돌린다 — 예전엔 화면에서만 사라지고 새로 열면 다시 나타났다
        const now = ref.current
        if (now) {
          const back = (id: string) => gone.has(id) && !done.has(id)
          commit({ ...now, companies: [...now.companies, ...cur.companies.filter((c) => back(String(c.id)))], employees: [...now.employees, ...cur.employees.filter((x) => back(String(x.companyId)))] })
        }
        throw e
      }
    },
    [commit, workspaceId],
  )

  /* ---------------- 직원 ---------------- */
  // D-1022 고친 칸만 — 그새 다른 기기에서 받은 돈 · 회차를 적었으면 합쳐 저장하고 화면에도 넣는다(예전에는 이 화면이 읽은 옛 내용으로 통째로 덮었다)
  /** D-1025 저장이 안 된 직원 → 저장된 마지막 내용. 다음 저장이 '고치기 전' 을 이것으로 견줘야 못 들어간 칸(회차 입금 확인 등)이 같이 들어간다 */
  const unsaved = useRef(new Map<string, Rec>())
  const lines = useRef(new Map<string, Promise<unknown>>())
  const putEmployee = useCallback(
    async (e: Rec, was?: Rec) => {
      const id = String(e.id)
      const mine = employeeRowData(e)
      // 같은 직원은 차례대로 — 앞 저장이 실패했는지 알고 나서 견준다
      const run = (lines.current.get(id) ?? Promise.resolve()).then(async () => {
        const from = unsaved.current.get(id) ?? was
        try {
          const row = await saveRowChecked(workspaceId, MODULE, 'employees', { id, clientId: String(e.companyId), data: mine, ...(from ? { before: employeeRowData(from) } : {}) })
          unsaved.current.delete(id)
          return row
        } catch (cause) {
          if (from) unsaved.current.set(id, from)
          throw cause
        }
      })
      const tail = run.catch(() => undefined)
      lines.current.set(id, tail)
      const saved = await run
      if (lines.current.get(id) === tail) lines.current.delete(id)
      const news = othersOf(mine, saved.data)
      const now = ref.current
      if (now && Object.keys(news).length) commit({ ...now, employees: now.employees.map((x) => (x.id === e.id ? { ...x, ...unlessTouched(news, mine, x) } : x)) })
    },
    [workspaceId, commit],
  )

  const saveEmployee = useCallback(
    async (emp: Rec) => {
      const cur = ref.current
      if (!cur) return
      const e: Rec = { ...emp, companyId: remap.current.get(String(emp.companyId)) ?? emp.companyId }
      const was = cur.employees.find((x) => x.id === e.id)
      commit({ ...cur, employees: was ? cur.employees.map((x) => (x.id === e.id ? e : x)) : [...cur.employees, e] })
      await putEmployee(e, was)
    },
    [commit, putEmployee],
  )

  const patchEmployee = useCallback(
    /** 저장이 끝나면 true · 안 됐으면 알리고 false(D-1025 — '저장되었습니다' 는 이 답을 듣고) */
    async (id: string, patch: Rec): Promise<boolean> => {
      const cur = ref.current
      if (!cur) return false
      const was = cur.employees.find((e) => e.id === id)
      if (!was) return false
      const next: Rec = { ...was, ...patch }
      commit({ ...cur, employees: cur.employees.map((e) => (e.id === id ? next : e)) })
      try {
        await putEmployee(next, was)
        return true
      } catch (e) {
        fail(e)
        return false
      }
    },
    [commit, putEmployee, fail],
  )

  const deleteEmployees = useCallback(
    async (ids: string[]) => {
      const cur = ref.current
      if (!cur) return
      const gone = new Set(ids)
      commit({ ...cur, employees: cur.employees.filter((e) => !gone.has(String(e.id))) })
      const done = new Set<string>()
      try {
        for (const id of ids) {
          await deleteRow(workspaceId, MODULE, 'employees', id)
          done.add(id)
        }
      } catch (e) {
        // NX-2 못 지운 직원은 화면에 되돌린다
        const now = ref.current
        if (now) commit({ ...now, employees: [...now.employees, ...cur.employees.filter((x) => gone.has(String(x.id)) && !done.has(String(x.id)))] })
        throw e
      }
    },
    [commit, workspaceId],
  )

  /* ---------------- 엑셀로 한꺼번에 ---------------- */
  const bulkCompanies = useCallback(
    async (comps: Rec[]) => {
      const cur = ref.current
      if (!cur) return
      const live = cur.clients.filter((c) => c.archivedAt === null)
      const missing: string[] = []
      const pairs: Array<[Rec, ClientOpsRecord]> = []
      for (const comp of comps) {
        const os = matchOsClient(comp, live)
        if (os) pairs.push([comp, os])
        else missing.push(String(comp.name || '(이름 없음)'))
      }
      if (missing.length) {
        throw new Error(`고객 관리에 없는 업체 ${missing.length}곳(${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ' 외' : ''}) — 고객 관리에 먼저 등록한 뒤 다시 올려 주세요`)
      }
      for (const [comp, os] of pairs) {
        remap.current.set(String(comp.id), os.id)
        const prev = cur.metaRows.get(os.id)?.data
        // D-224 이미 있는 업체면 빈 칸으로 덮지 않고 값 있는 칸만 더한다(업무 일지 · 업체 서류 · 대표 · 법인/개인이 지워지던 것)
        await saveCompany(prev ? mergeImportedCompany({ ...comp, id: os.id }) : { ...comp, id: os.id })
      }
    },
    [saveCompany],
  )

  const bulkEmployees = useCallback(
    async (emps: Rec[]) => {
      for (const e of emps) await saveEmployee(e)
    },
    [saveEmployee],
  )

  /* ---------------- 지원금 표 · 프로필 · 달력 ---------------- */
  const saveOrigKey = useCallback(
    async (key: 'programs' | 'profile', value: Rec) => {
      const cur = ref.current
      if (!cur) return
      const rowId = key === 'programs' ? cur.programsRowId : cur.profileRowId
      // D-1022 첫 저장이 돌아오기 전에 또 저장해도 한 줄 — 번호를 먼저 정한다
      const saved = await saveRowChecked(workspaceId, MODULE, 'orig', { id: rowId ?? `emp_${key}:${workspaceId ?? 'local'}`, clientId: '', data: scrubRrnDeep({ key, value }) })
      if (ref.current) {
        if (key === 'programs') ref.current.programsRowId = saved.id
        else ref.current.profileRowId = saved.id
      }
    },
    [workspaceId],
  )

  const savePrograms = useCallback(
    (map: Record<string, Rec>) => {
      const cur = ref.current
      if (!cur) return
      commit({ ...cur, programs: map })
      void saveOrigKey('programs', map).catch(fail)
    },
    [commit, saveOrigKey, fail],
  )

  const updateProfile = useCallback(
    (p: Rec) => {
      const cur = ref.current
      if (!cur) return
      const profile = { ...cur.profile, ...p }
      commit({ ...cur, profile })
      void saveOrigKey('profile', profile).catch(fail)
    },
    [commit, saveOrigKey, fail],
  )

  const saveMemo = useCallback(
    (dateKey: string, list: unknown[]) => {
      const cur = ref.current
      if (!cur) return
      const memos = { ...cur.memos, [dateKey]: list }
      if (!list.length) delete memos[dateKey]
      commit({ ...cur, memos })
      void saveRowChecked(workspaceId, MODULE, 'calendar', { id: cur.memoRowId ?? `emp_memo:${workspaceId ?? 'local'}`, clientId: '', data: scrubRrnDeep({ memos }) })
        .then((saved) => {
          if (ref.current) ref.current.memoRowId = saved.id
        })
        .catch(fail)
    },
    [commit, workspaceId, fail],
  )

  /* ---------------- 파일 ---------------- */
  // 클라우드면 고객 운영 서류와 같은 보관함에. 이 브라우저에만 저장하는 모드면 원본처럼 파일을 기록 안에 담는다
  const uploadFn = useMemo(
    () =>
      canUploadFiles()
        ? async (cid: string, empId: string | null, file: File) => {
            const ext = (file.name.split('.').pop() || 'dat').toLowerCase()
            const { storagePath } = await uploadModuleFile(workspaceId, cid, `employment/${empId || 'company'}`, file)
            return { id: storagePath.split('/').pop() || ext, name: file.name, storagePath, type: file.type }
          }
        : undefined,
    [workspaceId],
  )
  const getUrlFn = useCallback((path: string) => documentFileUrl(path), [])

  // D-94: 업체 상세에서 열었으면 그 업체로 바로 — 한 번만(그 뒤에는 사용자가 옮긴 화면을 존중한다)
  const focused = useRef<string | null>(null)
  const [openAddFor, setOpenAddFor] = useState<string | null>(null)
  useEffect(() => {
    if (!data || !focusClient || focused.current === focusClient) return
    focused.current = focusClient
    // 주소가 다른 업체를 가리키면 그쪽이 우선. ‘업체 관리’ 는 업체 id 를 그대로 넘기므로 같은 업체면 계속 간다
    if (companyId && companyId !== focusClient) return
    if (data.companies.some((c) => c.id === focusClient)) {
      if (view === 'dashboard' || view === 'company') onNav({ view: 'company', company: focusClient })
    } else if (!presetOf && AUTO_REGISTER_VIEWS.has(view)) {
      // D-618: 등록 창('업체 정보')을 띄우지 않는다 — 고객 관리 기록 그대로 그 자리에서 고용지원금 업체로 올린다.
      // (예전에는 맞춤 추천에서 넘어오면 판정 위로 등록 창이 떠서, 이미 아는 것을 다시 확인하고 저장해야 했다)
      // 업체마다 기록을 쌓는 화면(한눈에 보기 · 업체 목록 · 업체 화면 · 진행 보드 · 회차 일정)에서만 올린다.
      // 채용 진단 · 명부 진단 · 계산기는 등록 없이 되므로 그 화면에서는 올리지 않는다(D-199 그대로).
      const os = data.clients.find((c) => c.id === focusClient && !c.archivedAt)
      if (!os) return
      const companyDocs = COMPANY_DEFAULT_DOCS.flatMap((cat) => cat.docs.map((label) => ({ id: crypto.randomUUID(), label, done: false, files: [] })))
      void saveCompany({ ...osCompanyDefaults(os), id: os.id, osId: os.id, createdAt: new Date().toISOString(), companyDocs })
        // 처음 올린 때는 화면을 옮기지 않는다 — 한눈에 보기의 '이 업체' 한 장(판정 한 줄) · 상황 예시가 먼저 보여야 한다(D-354 · D-197).
        // 다음에 열 때는 예전처럼 그 업체 화면으로 간다(D-94).
        .then(() => showToast(`${os.companyName} — 고용지원금 업체로 올렸어요(고객 관리 기록 그대로). 직원을 넣으면 회차 · 서류가 이어져요.`))
        .catch(fail)
    }
  }, [data, focusClient, companyId, view, onNav, presetOf, saveCompany, showToast, fail])

  const call = useCallback(
    <A extends unknown[]>(fn: (...a: A) => Promise<void>) =>
      /** 저장이 끝나면 true · 안 됐으면 알리고 false(D-1025) */
      (...a: A): Promise<boolean> =>
        fn(...a).then(
          () => true,
          (e) => {
            fail(e)
            return false
          },
        ),
    [fail],
  )

  if (!data && missed) return <LoadFailed onRetry={retryClients} />
  if (!data) return <p className="t-sub text-slate-400">고용지원금 기록을 읽는 중…</p>

  const registered = new Set(data.companies.map((c) => String(c.id)))

  return (
    <div className="hr-orig">
      {(presetOf || presetCleared) && view === 'diagnosis' && (
        <div className="mb-3">
          <PresetNote
            testId="emp-preset-note"
            title={presetOf?.title ?? presetCleared}
            done="이 업체 직원 수 · 권역으로 바로 진단했어요(아래 칸을 바꾸고 다시 진단할 수 있어요)"
            chips={presetOf ? presetAssumptions(presetOf).map((c) => c.text) : []}
            cleared={!presetOf}
            clearedText="직원 수 · 권역만 남겼어요 — 채용 대상을 고르고 [진단 결과 보기] 를 누르세요."
            onClear={() => {
              if (!presetOf) return
              setPresetCleared(presetOf.title)
              setPresetOf(null)
            }}
          />
        </div>
      )}
      <SubsidyApp
        key={hiringWithCompany ? `preset-${presetOf ? 'on' : 'off'}-${hiringWithCompany.companySize ?? 'x'}` : 'app'}
        hiringPreset={hiringWithCompany}
        view={view}
        companyId={companyId && registered.has(companyId) ? companyId : null}
        onNav={onNav}
        onBack={() => void navigate(-1)}
        openAddFor={openAddFor}
        onOpenAddDone={() => setOpenAddFor(null)}
        osClients={osPickList(data.clients, registered)}
        companies={data.companies}
        employees={data.employees}
        programs={data.programs}
        calendarMemos={data.memos}
        profile={data.profile}
        orgName=""
        subStatus="active"
        plan="agency"
        uploadFn={uploadFn}
        getUrlFn={getUrlFn}
        onSaveCompany={call(saveCompany)}
        onPatchCompany={patchCompany}
        onDeleteCompany={(id: string) => void removeCompanies([id]).catch(fail)}
        onSaveEmployee={call(saveEmployee)}
        onPatchEmployee={patchEmployee}
        onDeleteEmployee={(id: string) => void deleteEmployees([id]).catch(fail)}
        onBulkSaveCompanies={bulkCompanies}
        onBulkSaveEmployees={bulkEmployees}
        onDeleteSampleRows={async (empIds: string[], compIds: string[]) => {
          if (empIds.length) await deleteEmployees(empIds)
          if (compIds.length) await removeCompanies(compIds.map((id) => remap.current.get(id) ?? id))
        }}
        onSavePrograms={savePrograms}
        onSaveMemo={saveMemo}
        onUpdateProfile={updateProfile}
      />
    </div>
  )
}
