/**
 * D-1104 서류함에 이미 있는 재무제표를 다시 읽어 해마다의 결산 줄만 채운다 — 이 기능이 생기기 전에 올린 서류 · 지난해 줄이 빠진 업체.
 * 다른 회사 정보(매출 · 이익 …)는 건드리지 않는다. 파일이 클라우드에 있을 때만 읽을 수 있다(이 브라우저에만 저장 중이면 파일 내용이 없다).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { usableFactValue } from './customerFacts'
import { allDocumentMetas } from './clientOpsDocuments'
import { readStoredText } from './docStoredText'
import { otherNameOf } from './foreignDoc'
import { settleMonthOf } from './fiscalMonth'
import { finRowsOfDoc, withFinRows, type FinDocLike } from './finYears'

const FIN_DOC = /재무\s*제표|재무\s*상태\s*표|손익\s*계산서|결산\s*(?:서|보고)|세무\s*조정|소득\s*금액\s*증명/

export interface FinStoredDoc {
  key: string
  label: string
  storagePath: string
  fileName: string
}

/** 다시 읽어 볼 결산 서류 — 새로 받은 것부터 여섯 개까지 */
export function finDocsOf(record: ClientOpsRecord): FinStoredDoc[] {
  return allDocumentMetas(record)
    .filter((m) => FIN_DOC.test(m.label) || FIN_DOC.test(record.documents[m.key]?.fileName ?? ''))
    .flatMap((m) => {
      const d = record.documents[m.key]
      return d?.storagePath ? [{ key: m.key, label: m.label, storagePath: d.storagePath, fileName: d.fileName, at: d.uploadedAt ?? '' }] : []
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 6)
    .map(({ at: _at, ...d }) => {
      void _at
      return d
    })
}

export interface FinReread {
  /** 지금 저장된 기록 위에 얹을 고침(editClient 가 부른다) */
  apply: (record: ClientOpsRecord) => ClientOpsRecord
  /** 새로 채운 해 */
  years: number[]
  /** 글을 읽은 서류 수 · 못 읽은 서류 이름 */
  read: number
  failed: string[]
}

export async function rereadFinDocs(record: ClientOpsRecord, docs: readonly FinStoredDoc[] = finDocsOf(record)): Promise<FinReread> {
  const founded = usableFactValue(record, 'establishedAt')
  const settle = settleMonthOf(record)
  const rows: ReturnType<typeof finRowsOfDoc> = []
  const failed: string[] = []
  let read = 0
  for (const d of docs) {
    const { text, method } = await readStoredText(d.storagePath, d.fileName)
    if (text.replace(/\s/g, '').length < 30) {
      failed.push(d.fileName || d.label)
      continue
    }
    read += 1
    const doc = { key: d.key, fileName: d.fileName, text, method } as FinDocLike
    // 다른 회사 서류의 숫자를 이 회사 결산으로 넣지 않는다
    if (otherNameOf(doc, record)) continue
    rows.push(...finRowsOfDoc(doc, { founded, settle }))
  }
  // 같은 해가 둘이면 나중에 받은 서류(고친 재무제표)가 이긴다 — 새것부터 읽었으니 거꾸로
  rows.reverse()
  const before = withFinRows(record, rows)
  return { apply: (r) => withFinRows(r, rows).record, years: before.put.map((p) => p.year), read, failed }
}
