/**
 * 서류 올리기 한 번의 요약(D-146 · D-183) — 업체 기록에 남기고 다시 보이는 모양.
 * D-1055 서류를 읽는 규칙(docAutoAnalyze — 계산기 · 명부 · 재무제표까지 딸려 온다)과 갈라 둔다: 업체 화면은 이 모양만 쓴다.
 */
import type { ClientOpsRecord, DocUploadLog } from '../types/clientOps'
import { withDocUploadLog } from './clientOpsService'
import { readFact } from './customerFacts'
import type { FilledFact, FlaggedFact } from './docAutoFill'

export interface DocBatchSummary {
  files: number
  entered: FilledFact[]
  flagged: FlaggedFact[]
  cretop: { fileName: string; company: string; filled: string[] } | null
  roster: { fileName: string; employees: number; active: number; candidates: number; youthDeadlines: number } | null
  /** 붙이지 못한 까닭(다른 회사 보고서 등) */
  warnings: string[]
  at: string
  /** D-146: 파일마다 서류함 어느 칸에 넣었나(올리는 쪽이 채운다) — '다 어디 갔는지 모르겠다' 를 없앤다 */
  placed?: { fileName: string; label: string; other: boolean; numbered: boolean; same?: boolean; /** D-895 넣은 칸 — '서류함 열기' 가 그 칸으로 */ key?: string }[]
  /** D-212: 못 올린 파일 — 올리는 쪽이 채운다 */
  failed?: { fileName: string; reason: string }[]
  /** D-345 올리기 전 업체 기록 — 방금 올린 서류로 새로 판정된 모듈을 보여 주려고(화면에서만 · 업체 기록에는 남기지 않는다) */
  before?: ClientOpsRecord
}

const taxKey = (key: string) => (key.startsWith('taxProfile.') ? key.slice('taxProfile.'.length) : '')

/** 저장된 값 그대로(절세 현황 · 주주표도) — 나중에 '이 서류가 넣은 값 그대로인가' 를 견준다 */
function enteredValue(record: ClientOpsRecord, e: FilledFact): string {
  if (taxKey(e.key)) return String(record.taxProfile?.[taxKey(e.key)] ?? '') || e.display
  if (e.key === 'shareholderRegister') return record.shareholderRegister.filter((r) => r.name.trim() && r.shares > 0).map((r) => `${r.name.trim()}:${r.shares}`).join('|').slice(0, 200) || e.display
  if (e.key.startsWith('cf:')) return record.customFields.find((f) => f.label === e.key.slice(3))?.value || e.display
  return readFact(record, e.key)?.value || e.display
}

/** D-1083 이 서류가 바꾸기 전 값 — 잘못 온 서류를 옮길 때 되돌린다 */
function wasOf(before: ClientOpsRecord | undefined, key: string): { was?: NonNullable<DocUploadLog['entered'][number]['was']> } {
  if (!before) return {}
  const meta = before.factMeta?.[key]
  const value = taxKey(key) ? String(before.taxProfile?.[taxKey(key)] ?? '') : key.startsWith('cf:') ? (before.customFields.find((f) => f.label === key.slice(3))?.value ?? '') : (readFact(before, key)?.value ?? '')
  return value ? { was: { value, ...(meta ? { source: meta.source, status: meta.status, asOf: meta.asOf } : {}) } } : {}
}

/**
 * D-183: 올리기 한 번 → 업체 기록에 남길 모양. 바로 넣은 값은 저장된 값 그대로도 남긴다 —
 * '확인할 것' 에서 [아니요] 를 누르면 지금 값이 이 값일 때만 다시 확인으로 돌린다(그 사이 고친 값은 그대로).
 * 파일 글자는 남기지 않는다.
 */
export function docUploadLogOf(record: ClientOpsRecord, summary: DocBatchSummary, id: string): DocUploadLog {
  return {
    id,
    at: summary.at,
    files: summary.files,
    placed: (summary.placed ?? []).slice(0, 60),
    entered: summary.entered.slice(0, 40).map((e) => ({ ...e, value: enteredValue(record, e), ...wasOf(summary.before, e.key) })),
    flagged: summary.flagged.slice(0, 40),
    ...(summary.cretop ? { cretop: { fileName: summary.cretop.fileName, filled: summary.cretop.filled.slice(0, 20) } } : {}),
    ...(summary.roster ? { roster: summary.roster } : {}),
    warnings: summary.warnings.slice(0, 5),
    ...(summary.failed?.length ? { failed: summary.failed.slice(0, 30).map((f) => ({ fileName: f.fileName.slice(0, 200), reason: f.reason.slice(0, 120) })) } : {}),
  }
}

/** D-183: 업체 기록에 남긴 올리기 → 화면에 보일 모양(맞춤 추천 '올린 서류') */
export function batchOfLog(log: DocUploadLog): DocBatchSummary {
  return {
    files: log.files,
    entered: log.entered.map(({ key, label, display, fileName }) => ({ key, label, display, fileName })),
    flagged: log.flagged,
    cretop: log.cretop ? { fileName: log.cretop.fileName, company: '', filled: log.cretop.filled } : null,
    roster: log.roster ?? null,
    warnings: log.warnings,
    at: log.at,
    placed: log.placed,
    ...(log.failed?.length ? { failed: log.failed } : {}),
  }
}

/** 올리기 한 번을 업체 기록에 남긴다(최근 5번) */
export function withUploadSummary(record: ClientOpsRecord, summary: DocBatchSummary, id: string): ClientOpsRecord {
  return withDocUploadLog(record, docUploadLogOf(record, summary, id))
}
