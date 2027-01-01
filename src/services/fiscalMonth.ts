/**
 * 결산월 — 회사 정보 '결산월' 칸 또는 크레탑 결과의 결산월만(모르면 null · 12월로 짐작하지 않는다). 순수 함수.
 * 성장관리 엔진 · 1년 일정표 · 지난해 서류 부탁이 같이 쓴다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { customFactValue } from './customerFacts'

export function settleMonthOf(record: ClientOpsRecord): number | null {
  const v = Number(customFactValue(record, '결산월').replace(/[^0-9]/g, ''))
  if (v >= 1 && v <= 12) return v
  const m = /"settleMonth"\s*:\s*"?(\d{1,2})/.exec(JSON.stringify(record.toolResults ?? []))
  const n = m ? Number(m[1]) : NaN
  return n >= 1 && n <= 12 ? n : null
}
