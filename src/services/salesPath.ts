/**
 * 계약 경로(현금 · 법인보험 · 종합 · 단계별)와 '미팅에서 받기로 한 자료를 받았나' (D-119 · D-125).
 * D-1055 영업 흐름 계산(salesJourney — 크레탑 엔진까지 딸려 온다)과 갈라 둔다.
 */
import type { ClientOpsRecord, SalesPath } from '../types/clientOps'
import { withActivity } from './clientOpsActivity'
import { allDocumentMetas } from './clientOpsDocuments'

export const SALES_PATH_INFO: Record<SalesPath, { label: string; hint: string; skipClosing: boolean }> = {
  cash: { label: '현금 계약', hint: '1차 미팅 뒤 전화나 2차 미팅에서 계약하는 경우가 많습니다', skipClosing: true },
  insurance: { label: '법인보험', hint: '3차 · 4차 미팅에서 계약하는 경우가 많습니다', skipClosing: false },
  total: { label: '종합 컨설팅', hint: '처음부터 종합으로 — 3차 미팅 전후에 계약합니다', skipClosing: false },
  step: { label: '단계별', hint: '현금 서비스로 먼저 계약하고, 계약 뒤 종합 컨설팅으로 넓힙니다', skipClosing: true },
}

export function withSalesPath(record: ClientOpsRecord, path: SalesPath | null, at: string = new Date().toISOString()): ClientOpsRecord {
  const cur = record.sales?.path ?? null
  if (cur === path || !record.sales) return record
  const sales = { ...record.sales }
  if (path) sales.path = path
  else delete sales.path
  return withActivity({ ...record, sales }, 'sales', `계약 경로 · ${path ? SALES_PATH_INFO[path].label : '정하지 않음'}`, null, at)
}

const docCore = (label: string) => label.replace(/\(.*?\)/g, '').replace(/[\s·]/g, '')

/**
 * 미팅에서 받기로 한 자료를 받았나 (D-125) — 이름으로 서류 칸을 찾아 '받음' 인지 본다(서류함에 칸 만들기와 같은 짝짓기).
 * 칸을 못 찾은 자료는 아직 안 받은 것으로 센다.
 */
export function requestedDocsStatus(record: ClientOpsRecord, names: string[]): { name: string; received: boolean }[] {
  const metas = allDocumentMetas(record)
  return [...new Set(names.map((n) => n.trim()).filter(Boolean))].map((name) => {
    const c = docCore(name)
    const meta = metas.find((m) => {
      const h = docCore(m.label)
      return h !== '' && c !== '' && (h.includes(c) || c.includes(h) || (c.includes('재무제표') && h.includes('재무제표')))
    })
    const state = meta ? (record.documents as Record<string, { received?: boolean } | undefined>)[meta.key] : undefined
    return { name, received: state?.received === true }
  })
}
