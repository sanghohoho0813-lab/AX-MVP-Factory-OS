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
  return monthIn(v) ?? fromResults(record.toolResults)
}

/**
 * 적힌 글에서 결산하는 달 — '6월 30일 · 매년 12월 31일 · 2026-12 · 12/31 · 12월말'.
 * 기간('1월 1일 ~ 12월 31일 · 4월~3월')이면 끝나는 달. 달이 둘인데 기간이 아니거나 1일로 끝나면(시작한 날) 모르는 것으로 둔다 —
 * 시작한 달을 결산월로 읽으면 신고일이 통째로 어긋나 고객 글로 나간다.
 */
export function monthIn(text: string): number | null {
  const v = text.trim()
  const ok = (n: number) => (n >= 1 && n <= 12 ? n : null)
  const one = (s: string): number | null => {
    const words = [...s.matchAll(/(\d{1,2})\s*월\s*(?:(\d{1,2})\s*일)?/g)]
    if (words.length > 1) return new Set(words.map((m) => m[1])).size === 1 ? ok(Number(words[0][1])) : null
    if (words.length === 1) return words[0][2] === '1' || words[0][2] === '01' ? null : ok(Number(words[0][1]))
    const m = /^(?:\D*)(?:\d{4}\s*[-./]\s*)?(\d{1,2})(?:\s*[-./]\s*(\d{1,2}))?\D*$/.exec(s.trim())
    return m && !(m[2] && Number(m[2]) === 1) ? ok(Number(m[1])) : null
  }
  const span = /^(.*?\d.*?)\s*(?:~|\u223c|\u301c|부터|에서|\s[-–—]\s|(?:월|일)\s*[-–—]\s*)\s*(.*\d.*)$/.exec(v)
  return span ? one(span[2].replace(/까지.*$/, '')) : one(v)
}
