/**
 * D-1083 잘못 온 서류를 맞는 업체로 옮기기.
 *
 * 고객이 다른 회사 서류를 보냈거나 · 업체를 잘못 고르고 올렸을 때, 예전에는 지우고 다시 받아 다시 올려야 했고
 * 그 서류에서 들어간 매출 · 직원 수는 엉뚱한 업체에 그대로 남았다.
 *
 *  - 파일은 보관함에 그대로 둔다 — 어느 업체 칸에 걸려 있는지만 바꾼다(작업공간 안에서만 · 복사 · 지우기 0)
 *  - 받는 업체에 먼저 넣고, 들어간 것을 확인한 뒤 이 업체에서 뺀다. 중간에 끊겨 다시 눌러도 두 벌이 되지 않는다
 *  - 이 서류가 넣은 값(올리기 기록에 남은 것 · 지금도 그 값인 것만)을 빼고 그 전 값으로 되돌린다 — 사람이 그 뒤 고친 값은 그대로
 *  - 받는 업체에서는 서류를 새로 올린 것과 같은 길(칸 정하기 · 글자 읽기 · 회사 정보)로
 *  - [되돌리기] 는 두 업체 모두 거꾸로 합치기(그 뒤 고친 칸은 남는다)
 * 규칙(AI 아님) · 새 표 0.
 */
import type { ClientOpsRecord, DocUploadLog, DocumentKey } from '../types/clientOps'
import { nowIso, todayLocalDate } from '../lib/appClock'
import { generateId } from '../storage/localStore'
import { withActivity } from './clientOpsActivity'
import { allDocumentMetas, documentMetaOf } from './clientOpsDocuments'
import { mergeClientEdits } from './clientMerge'
import { editClient, readClientNow, withCustomField, withDocument, withoutCustomDocument, withoutCustomField } from './clientOpsService'
import { CUSTOM_FACT_PREFIX, displayFact, factDef, isCustomFactKey, pendingFacts, readFact, sameFactValue, withFactDecisions, withFactValue } from './customerFacts'
import { OTHER_DOC_LABEL } from './docClassify'
import { withoutDocumentFile } from './docPlacementApply'
import { readStoredText } from './docStoredText'
import { withUploadSummary } from './docUploadLog'
import { memoOwner, nameKey, strangerMemo } from './docOwner'

type Entered = DocUploadLog['entered'][number]

export interface TracedFact {
  key: string
  label: string
  display: string
  /** 그 전 값 — 없으면 null(비운다) */
  was: NonNullable<Entered['was']> | null
  /** 그 전 값 — 화면에 보일 글('' 이면 비운다) */
  wasText: string
}

export interface DocTrace {
  /** 이 서류가 넣었고 지금도 그 값인 회사 정보 */
  facts: TracedFact[]
  /** 이 서류로 붙은 도구 결과 */
  tools: { id: string; title: string }[]
  /** 같은 파일의 다른 쪽이 '받음' 으로 적힌 칸 */
  pages: DocumentKey[]
  /** 이 서류 때문에 묻고 있는 '확인할 정보' */
  asks: string[]
}

const bareNum = (v: string) => v.replace(/[,\s원주배명]/g, '')
const CELL = /쪽에 함께/

const NEAR_MS = 5 * 60_000
/** 그 파일 이름이거나 그 파일의 몇 쪽 */
const hitOf = (fileName: string) => (name: string) => name === fileName || (name.startsWith(`${fileName} `) && /쪽/.test(name.slice(fileName.length)))

/** 한 번 올리기(같은 때)에 이 파일이 들어 있던 기록 — 이름이 같은 파일이 다른 칸에도 있으면 이 칸에 넣은 기록만 */
function logsOf(record: ClientOpsRecord, key: DocumentKey): DocUploadLog[] {
  const { fileName, uploadedAt } = record.documents[key]
  const hit = hitOf(fileName)
  const all = (record.docUploads ?? []).filter((l) => l.placed.some((p) => hit(p.fileName)) || l.entered.some((e) => hit(e.fileName)) || l.flagged.some((e) => hit(e.fileName)))
  const mine = all.filter((l) => l.placed.some((p) => hit(p.fileName) && p.key === key))
  if (mine.length) return mine
  const twin = Object.entries(record.documents).some(([k, v]) => k !== key && v?.fileName === fileName)
  return twin ? all.filter((l) => Math.abs(Date.parse(l.at) - Date.parse(uploadedAt ?? '')) < NEAR_MS) : all
}

/** 지금 적혀 있는 값(회사 정보 · 직접 만든 칸 · 절세 현황) */
function nowValue(record: ClientOpsRecord, key: string): { value: string; display: string; updatedAt: string; source: string } {
  const meta = record.factMeta?.[key]
  const at = { updatedAt: meta?.updatedAt ?? '', source: meta?.source ?? '' }
  if (key.startsWith('taxProfile.')) {
    const v = String(record.taxProfile?.[key.slice('taxProfile.'.length)] ?? '').trim()
    return { value: v, display: v, ...at }
  }
  if (key === 'shareholderRegister') {
    const rows = record.shareholderRegister.filter((r) => r.name.trim() && r.shares > 0)
    return { value: registerSig(rows), display: registerSig(rows), ...at }
  }
  if (isCustomFactKey(key)) {
    const v = record.customFields.find((f) => f.label === key.slice(CUSTOM_FACT_PREFIX.length))?.value ?? ''
    return { value: v, display: v, ...at }
  }
  const f = readFact(record, key)
  return { value: f?.value ?? '', display: f?.display ?? '', ...at }
}

/** 주주표가 그때 그대로인지 — 이름과 주식 수 */
export const registerSig = (rows: readonly { name: string; shares: number }[]) => rows.map((r) => `${r.name.trim()}:${r.shares}`).join('|')

function stillFrom(record: ClientOpsRecord, e: { key: string; display: string; value?: string }): boolean {
  const now = nowValue(record, e.key)
  if (!now.value) return false
  if (e.key === 'shareholderRegister') {
    if (e.value?.includes(':')) return now.value.slice(0, 200) === e.value
    // 예전 기록은 '주주 2명 · 10,000주(…)' 글만 — 사람 수와 합이 같으면
    const m = /주주 (\d+)명 · ([\d,]+)주/.exec(e.display)
    const rows = record.shareholderRegister.filter((r) => r.name.trim() && r.shares > 0)
    return !!m && rows.length === Number(m[1]) && rows.reduce((a, r) => a + r.shares, 0) === Number(m[2].replace(/,/g, ''))
  }
  if (e.key.startsWith('taxProfile.')) return [e.value ?? '', e.display].some((v) => v !== '' && bareNum(v) === bareNum(now.value))
  if (isCustomFactKey(e.key)) return now.value === (e.value ?? e.display)
  return e.value ? sameFactValue(factDef(e.key), now.value, e.value) : now.display === e.display
}

/** 서류 종류 → 그 서류가 남기는 출처 이름(올리기 기록이 없는 예전 서류 · 칸 하나에 직접 붙인 파일) */
const SOURCE_OF: Readonly<Record<string, readonly string[]>> = {
  payrollRoster: ['payrollRoster'],
  healthInsurance: ['payrollRoster'],
  financialStatements: ['financialStatements', 'taxReturn'],
  businessRegistration: ['businessRegistration'],
  corporateRegistry: ['corporateRegistry'],
}

/** 칸이 정해져 있지 않은 서류(증명서 · 신고서)가 남기는 출처 */
const OTHER_SOURCES = ['vatCertificate', 'incomeCertificate', 'taxReturn', 'withholding', 'vatReturn', 'siteReport', 'certificate', 'workRules', 'articles', 'creditReport']

/** 이 칸의 서류가 이 업체에 남긴 것 */
export function docTraceOf(record: ClientOpsRecord, key: DocumentKey): DocTrace {
  const state = record.documents[key]
  const none: DocTrace = { facts: [], tools: [], pages: [], asks: [] }
  if (!state?.fileName) return none
  const file = state.fileName
  const logs = logsOf(record, key)
  const hit = hitOf(file)
  const facts: TracedFact[] = []
  const add = (e: { key: string; label: string; display: string; value?: string; was?: Entered['was'] }) => {
    if (facts.some((f) => f.key === e.key) || !stillFrom(record, e)) return
    const def = factDef(e.key)
    facts.push({ key: e.key, label: e.label, display: e.display, was: e.was ?? null, wasText: e.was ? (def ? displayFact(def, e.was.value) : e.was.value) : '' })
  }
  for (const l of logs) {
    for (const e of l.entered) if (hit(e.fileName)) add(e)
    // 물어본 값을 사람이 '맞아요' 한 것도 이 서류의 값이다
    for (const e of l.flagged) if (hit(e.fileName) && e.key !== 'shareholderRegister' && !e.key.startsWith('taxProfile.')) add(e)
  }
  // 올리기 기록이 없으면 — 올린 그때 같은 종류 서류에서 들어온 값만
  const up = Date.parse(state.uploadedAt ?? '')
  const near = (iso: string) => { const d = Date.parse(iso) - up; return Number.isFinite(d) && d > -5_000 && d < NEAR_MS }
  const kind = kindKeyOf(record, key)
  // 같은 종류 서류를 같은 때 여럿 올렸으면 어느 것이 넣은 값인지 모른다 — 지우지 않는다
  const mixed = Object.entries(record.documents).some(([k, v]) => k !== key && !!v?.fileName && near(v.uploadedAt ?? '') && kindKeyOf(record, k as DocumentKey) === kind)
  const sources = mixed ? [] : (SOURCE_OF[kind] ?? OTHER_SOURCES)
  if (!logs.length)
    for (const k of Object.keys(record.factMeta ?? {})) {
      const now = nowValue(record, k)
      if (now.value && sources.includes(now.source) && near(now.updatedAt)) facts.push({ key: k, label: factDef(k)?.label ?? k.replace(CUSTOM_FACT_PREFIX, ''), display: now.display, was: null, wasText: '' })
    }
  // D-1104 해마다의 결산 줄 — 올리기 기록이 밀려났거나(다섯 번까지) 칸 하나에 바로 올린 서류여도 그 줄에 남은 파일 이름으로
  for (const c of record.customFields)
    if (c.auto && c.auto === c.value && c.autoFrom?.some(hit) && !facts.some((f) => f.key === `${CUSTOM_FACT_PREFIX}${c.label}`)) facts.push({ key: `${CUSTOM_FACT_PREFIX}${c.label}`, label: c.label, display: c.value, was: null, wasText: '' })
  const roster = logs.filter((l) => l.roster && hit(l.roster.fileName)).map((l) => l.at)
  const cretop = logs.filter((l) => l.cretop && hit(l.cretop.fileName)).map((l) => l.at)
  const tools = record.toolResults
    .filter((r) => (r.toolKey === 'employment' && (r.data as { from?: string } | null)?.from === 'upload' && (roster.includes(r.createdAt) || (!logs.length && sources.includes('payrollRoster') && near(r.createdAt)))) || (r.toolKey === 'cretop' && cretop.includes(r.createdAt)))
    .map((r) => ({ id: r.id, title: r.title }))
  const pages = (Object.entries(record.documents) as [DocumentKey, ClientOpsRecord['documents'][DocumentKey]][])
    .filter(([k, v]) => k !== key && !v?.fileName && !!v?.received && v.note.startsWith(`${file} `) && CELL.test(v.note))
    .map(([k]) => k)
  const asks = (record.factInbox ?? [])
    .filter((c) => logs.some((l) => l.at === c.foundAt && l.flagged.some((f) => f.key === c.key && hit(f.fileName))) || c.ref?.startsWith(`doc:${key}:`) || (!logs.length && near(c.foundAt) && (c.ref ?? '').startsWith('roster:') && sources.includes('payrollRoster')))
    .map((c) => c.id)
  return { facts, tools, pages, asks }
}

/** '사업자등록증 (2)' → 사업자등록증 칸 */
function kindKeyOf(record: Pick<ClientOpsRecord, 'customDocuments'>, key: DocumentKey): string {
  const metas = allDocumentMetas(record)
  const bare = (s: string) => s.replace(/\s*\(\d+\)\s*$/, '').replace(/[\s·ㆍ]/g, '')
  const label = metas.find((m) => m.key === key)?.label ?? ''
  return metas.find((m) => bare(m.label) === bare(label))?.key ?? key
}

/** 그 전 값으로 — 없었으면 비운다 */
function putBack(record: ClientOpsRecord, f: TracedFact, now: string): ClientOpsRecord {
  if (f.key.startsWith('taxProfile.')) {
    const profile = { ...(record.taxProfile ?? {}) } as Record<string, string>
    const k = f.key.slice('taxProfile.'.length)
    if (f.was?.value) profile[k] = f.was.value
    else delete profile[k]
    return { ...record, taxProfile: profile }
  }
  if (f.key === 'shareholderRegister') {
    // 같이 채워진 '주주 · 임원 구성' 한 줄도(그 글 그대로일 때만)
    const line = record.shareholders.trim()
    return { ...record, shareholderRegister: [], ...(line && f.display.includes(line) ? { shareholders: '' } : {}) }
  }
  if (isCustomFactKey(f.key)) {
    const cur = record.customFields.find((c) => c.label === f.key.slice(CUSTOM_FACT_PREFIX.length))
    if (!cur) return record
    return f.was?.value ? withCustomField(record, { id: cur.id, group: cur.group, label: cur.label, value: f.was.value, ...(cur.auto ? { auto: f.was.value, autoFrom: [] } : {}) }) : withoutCustomField(record, cur.id)
  }
  const was = f.was
  return withFactValue(record, f.key, was?.value ?? '', was ? { source: was.source, status: was.status, asOf: was.asOf, now } : { now })
}

/** 이 업체에서 그 서류와(takeFacts 면) 그 서류가 남긴 것을 뺀다 */
export function withoutDocAndTrace(record: ClientOpsRecord, key: DocumentKey, takeFacts: boolean, now = nowIso()): ClientOpsRecord {
  const trace = docTraceOf(record, key)
  let rec = record
  if (takeFacts) {
    for (const f of trace.facts) rec = putBack(rec, f, now)
    const gone = new Set(trace.tools.map((t) => t.id))
    if (gone.size) rec = { ...rec, toolResults: rec.toolResults.filter((r) => !gone.has(r.id)) }
  }
  if (trace.asks.length) rec = { ...rec, factInbox: (rec.factInbox ?? []).filter((c) => !trace.asks.includes(c.id)) }
  for (const k of trace.pages) {
    const custom = rec.customDocuments.find((d) => d.key === k)
    rec = withDocument(rec, k, { received: false, note: '', issuedAt: '', validUntil: undefined })
    if (custom) rec = withoutCustomDocument(rec, custom.id)
  }
  rec = withoutLog(rec, logsOf(record, key).map((l) => l.id), record.documents[key]?.fileName ?? '')
  return withoutDocumentFile(rec, key, { withDoc: withDocument, withoutCustom: withoutCustomDocument })
}

/** 올리기 기록에서도 그 파일 줄을 뺀다 — '받은 서류 n개' · '확인할 것' 에 남지 않게 */
function withoutLog(record: ClientOpsRecord, ids: readonly string[], fileName: string): ClientOpsRecord {
  if (!ids.length || !fileName) return record
  const hit = hitOf(fileName)
  const name = fileName.replace(/\.[A-Za-z0-9]{1,5}$/, '')
  const docUploads = (record.docUploads ?? []).flatMap((l) => {
    if (!ids.includes(l.id)) return [l]
    const placed = l.placed.filter((p) => !hit(p.fileName))
    if (!placed.length) return []
    return [{
      ...l,
      files: Math.max(1, l.files - 1),
      placed,
      entered: l.entered.filter((e) => !hit(e.fileName)),
      flagged: l.flagged.filter((e) => !hit(e.fileName)),
      warnings: l.warnings.filter((w) => !w.includes(name)),
      ...(l.roster && hit(l.roster.fileName) ? { roster: undefined } : {}),
      ...(l.cretop && hit(l.cretop.fileName) ? { cretop: undefined } : {}),
    }]
  })
  return { ...record, docUploads }
}

/** 받는 업체의 어느 칸이 맞나 — 같은 이름의 칸. 모르는 서류('기타')면 '' (글자로 정한다) */
export function cellAt(from: ClientOpsRecord, key: DocumentKey, to: ClientOpsRecord): DocumentKey | '' {
  const label = documentMetaOf(from, key).label
  if (label.startsWith(OTHER_DOC_LABEL)) return ''
  const kind = kindKeyOf(from, key)
  const metas = allDocumentMetas(to)
  if (metas.some((m) => m.key === kind)) return kind as DocumentKey
  const bare = (s: string) => s.replace(/\s*\(\d+\)\s*$/, '').replace(/[\s·ㆍ]/g, '')
  return metas.find((m) => m.needsFile && bare(m.label) === bare(label))?.key ?? ''
}

/** 이미 받는 업체에 있는가 — 같은 파일(보관함 경로 · 연습 모드는 이름과 크기와 올린 때) */
function alreadyAt(to: ClientOpsRecord, state: { storagePath: string; fileName: string; fileSize: number; uploadedAt?: string }): DocumentKey | null {
  for (const [k, v] of Object.entries(to.documents) as [DocumentKey, ClientOpsRecord['documents'][DocumentKey]][]) {
    if (!v?.fileName) continue
    if (state.storagePath ? v.storagePath === state.storagePath : !v.storagePath && v.fileName === state.fileName && v.fileSize === state.fileSize && v.uploadedAt === state.uploadedAt) return k
  }
  return null
}

export interface Transferred {
  from: ClientOpsRecord
  to: ClientOpsRecord
  /** 받는 업체의 칸 */
  key: DocumentKey
  label: string
  /** 받는 업체 회사 정보에 바로 넣은 수 · 물을 것 수 */
  entered: number
  flagged: number
  /** 이 업체에서 뺀 값 수 */
  cleared: number
  /** 받는 업체와도 이름 · 번호가 다르다 */
  strange: boolean
  undo: () => Promise<{ from: ClientOpsRecord; to: ClientOpsRecord }>
}

/** 그 사이 다른 기기가 이 칸을 바꿨다 */
export class DocMovedError extends Error {}
/** 받는 업체에는 들어갔는데 이 업체에서 못 뺐다 — 다시 누르면 이어서 한다 */
export class DocHalfMovedError extends Error {}

const backTo = (latest: ClientOpsRecord, saved: ClientOpsRecord, before: ClientOpsRecord) => mergeClientEdits(saved, before, latest).merged

export async function transferDoc(input: { workspaceId: string | null; fromId: string; toId: string; key: DocumentKey; storagePath: string; fileName: string; takeFacts: boolean }): Promise<Transferred> {
  const { workspaceId, fromId, toId, key, takeFacts } = input
  if (fromId === toId) throw new Error('같은 업체예요 — 다른 업체를 골라 주세요')
  const seen = await readClientNow(workspaceId, fromId)
  const state = seen?.documents[key]
  const same = (v: { fileName: string; storagePath: string } | undefined) => !!v && v.fileName === input.fileName && v.storagePath === input.storagePath
  if (!seen || !state || !same(state)) throw new DocMovedError('그 사이 이 칸의 서류가 바뀌었어요 — 지금 서류를 보고 다시 눌러 주세요')
  const read = state.storagePath ? await readStoredText(state.storagePath, state.fileName) : { text: '', method: 'none' as const }
  const { placeReadFile } = await import('./uploadLinkAccept')
  const label0 = documentMetaOf(seen, key).label
  // '다른 회사' 표시만 뺀다 — 사람이 적은 메모는 따라간다
  const marked = memoOwner(state.note)
  const note = marked ? (marked.sure ? '' : state.note.replace(strangerMemo(marked.name), '').replace(/^[\s·]+|[\s·]+$/g, '')) : state.note

  let toBefore: ClientOpsRecord | null = null
  let put: { key: DocumentKey; label: string; entered: number; flagged: number; strange: boolean } | null = null
  const toSaved = await editClient(workspaceId, toId, async (fresh) => {
    const has = alreadyAt(fresh, state)
    if (has) {
      put = { key: has, label: documentMetaOf(fresh, has).label, entered: 0, flagged: 0, strange: !!memoOwner(fresh.documents[has].note) }
      return null
    }
    toBefore = fresh
    const pick = cellAt(seen, key, fresh)
    const out = await placeReadFile(fresh, { id: '', docKey: pick, docLabel: label0, fileName: state.fileName, fileSize: state.fileSize, contentType: '', storagePath: state.storagePath, uploadedAt: '' }, read)
    const at = out.record.documents[out.key]
    // '고객이 ○○ 칸에 올렸지만…' 은 링크로 받은 서류의 글이다
    const memo = out.askedAs ? '' : at.note
    // 글자를 못 읽은 서류는 이 업체에 적어 둔 발급일 · 유효기간을 그대로 들고 간다
    let rec = withDocument(out.record, out.key, {
      folderPath: '',
      // 올린 때 — 연습 모드에서 '이미 옮겼나' 를 알아보는 데도 쓴다
      uploadedAt: state.uploadedAt ?? at.uploadedAt,
      issuedAt: at.issuedAt || state.issuedAt,
      ...(at.validUntil || state.validUntil ? { validUntil: at.validUntil || state.validUntil } : {}),
      note: memo || note,
    })
    rec = withActivity(rec, 'document', `다른 업체 서류함에서 옮겨 온 서류 — ${out.label} · ${state.fileName}`.slice(0, 200))
    put = { key: out.key, label: out.label, entered: out.entered, flagged: out.summary.flagged.length, strange: !!memoOwner(memo) }
    return withUploadSummary(rec, { ...out.summary, before: fresh }, `up_${generateId()}`)
  })
  const placed = put as { key: DocumentKey; label: string; entered: number; flagged: number; strange: boolean } | null
  if (!placed) throw new Error('옮기지 못했어요 — 다시 눌러 주세요')

  let fromBefore: ClientOpsRecord | null = null
  let cleared = 0
  let fromSaved: ClientOpsRecord
  try {
    fromSaved = await editClient(workspaceId, fromId, (fresh) => {
      if (!same(fresh.documents[key])) return null
      fromBefore = fresh
      const t = docTraceOf(fresh, key)
      cleared = takeFacts ? t.facts.length + t.tools.length : 0
      const rec = withoutDocAndTrace(fresh, key, takeFacts)
      return withActivity(rec, 'document', `다른 업체 서류라 옮김 — ${label0} · ${state.fileName}`.slice(0, 200))
    })
    if (takeFacts) fromSaved = await rereadOwnRoster(workspaceId, fromSaved, fromBefore)
  } catch {
    throw new DocHalfMovedError('받는 업체에는 넣었는데 이 업체에서 아직 못 뺐어요 — 다시 누르면 이어서 해요')
  }

  return {
    from: fromSaved,
    to: toSaved,
    key: placed.key,
    label: placed.label,
    entered: placed.entered,
    flagged: placed.flagged,
    cleared,
    strange: placed.strange,
    undo: async () => {
      // 원래 업체부터 — 중간에 끊겨도 서류가 어느 쪽에도 없는 때가 없게
      const a = fromBefore ? await editClient(workspaceId, fromId, (latest) => backTo(latest, fromSaved, fromBefore!)) : fromSaved
      // 끊겼다 이어 한 옮기기는 받는 쪽의 그 전 판을 모른다 — 그 서류와 그 서류가 넣은 것만 뺀다
      const b = await editClient(workspaceId, toId, (latest) => {
        if (toBefore) return backTo(latest, toSaved, toBefore)
        const at = alreadyAt(latest, state)
        return at ? withoutDocAndTrace(latest, at, true) : null
      })
      return { from: a, to: b }
    },
  }
}

/** 남의 명부로 낸 결과를 뺐는데 이 업체 명부가 따로 있으면 — 그 명부를 다시 읽어 지원금 후보 · 기한을 되살린다 */
async function rereadOwnRoster(workspaceId: string | null, saved: ClientOpsRecord, before: ClientOpsRecord | null): Promise<ClientOpsRecord> {
  const lost = before?.toolResults.some((r) => r.toolKey === 'employment' && !saved.toolResults.some((x) => x.id === r.id))
  const own = lost ? allDocumentMetas(saved).find((m) => kindKeyOf(saved, m.key) === 'payrollRoster' && saved.documents[m.key]?.storagePath) : undefined
  if (!own) return saved
  const st = saved.documents[own.key]
  const { text, method } = await readStoredText(st.storagePath, st.fileName)
  if (text.replace(/\s/g, '').length < 10) return saved
  const { analyzeUploadedDocs } = await import('./docAutoAnalyze')
  return editClient(workspaceId, saved.id, async (fresh) => (await analyzeUploadedDocs(fresh, [{ key: 'payrollRoster', fileName: st.fileName, text, method, docSure: true }], { now: nowIso(), today: todayLocalDate(), makeId: generateId })).record).catch(() => saved)
}

/**
 * '이 업체 것이 맞아요' — 서류에 적힌 이름을 이 업체의 다른 이름으로 기억하고(다음부터 묻지 않음) 표시를 지운 뒤, 그 서류를 처음 올린 것처럼 다시 읽는다.
 * 파일을 못 읽으면(연습 모드 · 끊김) 묻고 있던 값 가운데 빈 칸만 넣는다 — 이미 적힌 값은 그대로 묻는다.
 */
export async function keepDocHere(workspaceId: string | null, id: string, key: DocumentKey): Promise<{ record: ClientOpsRecord; entered: number }> {
  let entered = 0
  const seen = await readClientNow(workspaceId, id)
  const state = seen?.documents[key]
  const read = state?.storagePath ? await readStoredText(state.storagePath, state.fileName) : { text: '', method: 'none' as const }
  const record = await editClient(workspaceId, id, async (fresh) => {
    const at = fresh.documents[key]
    const owner = at ? memoOwner(at.note) : null
    if (!at?.fileName || !owner || owner.sure) return null
    const asks = docTraceOf(fresh, key).asks
    const documents = { ...fresh.documents }
    for (const [k, v] of Object.entries(documents) as [DocumentKey, typeof at][]) if (v?.note.includes(strangerMemo(owner.name))) documents[k] = { ...v, note: v.note.replace(strangerMemo(owner.name), '').replace(/^[\s·]+|[\s·]+$/g, '') }
    const names = fresh.docNames ?? []
    const named = { ...fresh, documents, docNames: names.some((n) => nameKey(n) === nameKey(owner.name)) ? names : [...names, owner.name].slice(-10) }
    const now = nowIso()
    if (read.text.replace(/\s/g, '').length >= 10 && at.storagePath === state?.storagePath) {
      const clean = { ...named, factInbox: (named.factInbox ?? []).filter((c) => !asks.includes(c.id)) }
      const { analyzeUploadedDocs } = await import('./docAutoAnalyze')
      const out = await analyzeUploadedDocs(clean, [{ key: kindKeyOf(fresh, key) as DocumentKey, fileName: at.fileName, text: read.text, method: read.method, docSure: true }], { now, today: todayLocalDate(), makeId: generateId })
      entered = out.summary.entered.length
      return withUploadSummary(out.record, { ...out.summary, files: 1, before: fresh, placed: [{ fileName: at.fileName, label: documentMetaOf(fresh, key).label, other: false, numbered: false, key }] }, `up_${generateId()}`)
    }
    const take = pendingFacts(named).filter((p) => asks.includes(p.id) && p.current === '')
    entered = take.length
    return take.length ? withFactDecisions(named, take.map((p) => ({ id: p.id, action: 'accept' as const })), now) : named
  })
  return { record, entered }
}
