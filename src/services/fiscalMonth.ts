/**
 * 결산월 — 회사 정보 '결산월' 칸 또는 크레탑 결과의 결산월만(모르면 null · 12월로 짐작하지 않는다). 순수 함수.
 * 성장관리 엔진 · 1년 일정표 · 지난해 서류 부탁이 같이 쓴다.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { customFactValue } from './customerFacts'

const seen = new WeakMap<object, number | null>()
/** 크레탑 결과 속의 결산월 — 결과를 통째로 글로 바꿔 찾는 일이라 같은 기록은 한 번만(고객이 많은 오늘 화면이 날마다 부른다) */
function fromResults(results: readonly unknown[] | undefined): number | null {
  if (!results?.length) return null
  const was = seen.get(results)
  if (was !== undefined) return was
  const m = /"settleMonth"\s*:\s*"?(\d{1,2})/.exec(JSON.stringify(results))
  const n = m ? Number(m[1]) : NaN
  const out = n >= 1 && n <= 12 ? n : null
  seen.set(results, out)
  return out
}

export function settleMonthOf(record: ClientOpsRecord): number | null {
  const v = customFactValue(record, '결산월').trim()
  // '6월 30일 · 매년 12월 31일 · 2026-12 · 12/31 · 12월말' — 숫자만 이으면 630 이 되어 모르는 것으로 읽혔다
  const m = /(\d{1,2})\s*월/.exec(v) ?? /^(?:\d{4}[-./]\s*)?(\d{1,2})(?:[-./]\s*\d{1,2})?$/.exec(v)
  const n = m ? Number(m[1]) : NaN
  if (n >= 1 && n <= 12) return n
  return fromResults(record.toolResults)
}
