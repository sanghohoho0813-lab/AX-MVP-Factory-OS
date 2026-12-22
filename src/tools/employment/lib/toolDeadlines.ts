/**
 * 회차 일정 → 업체 달력에 심을 기한 (D-89).
 *
 * 고용지원금은 "언제 신청하느냐" 가 돈이다. 회차를 한 번 놓치면 그 회차는 사라진다.
 * 그래서 결과를 업체에 붙일 때 아직 받지 않은 회차의 신청 가능일을 함께 심는다.
 * 이미 받은 회차는 심지 않는다 — 달력이 지난 일로 덮이지 않게.
 */

import type { ToolDeadline } from '../../../types/clientOps'
import type { ScheduleRow } from './schedule'
import { fMan } from './format'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function roundDeadlines(programName: string, rows: readonly ScheduleRow[], opts?: { mergeSameDue?: boolean }): ToolDeadline[] {
  const out: ToolDeadline[] = []
  // 같은 날 같은 마감이 여러 회차에 걸리면(육아휴직 중 몫은 모두 '끝난 날부터 12개월' — D-982) 한 줄로 — 달력에 같은 마감 네 줄이 서지 않게.
  // 끝날로 센 육아 회차만(opts.mergeSameDue) — 다른 지원금의 기한 줄 · '놓치면 끝나는 기한' 수는 예전 그대로
  const hardAt = new Map<string, { at: number; labels: string[]; final: boolean }>()
  for (const r of rows) {
    if (r.isPaid) continue
    if (!DATE_RE.test(r.date)) continue
    // 최종 기한까지 지난 회차는 달력에 심지 않는다 — 새로 신청할 수 없는 일이 '할 일' 로 뜨지 않게(화면에서는 '기한 만료' 로 보인다)
    if (r.kind === '기한 만료') continue
    // 회차 마감이 이미 지났고 최종 기한이 남았으면 그 최종 기한을 심는다 — 지난 날을 '놓치면 끝나는 기한' 으로 심지 않는다
    const final = !!r.claimBy && r.claimDday !== null && r.claimDday < 0
    const due = final ? r.expiresOn : r.claimBy
    out.push({
      date: r.date,
      title: `${programName} ${r.label} 신청`,
      note: [r.amount > 0 ? `예상 ${fMan(r.amount)}` : '', due ? `신청기한 ${due}` : ''].filter(Boolean).join(' · '),
    })
    // 신청기한을 아는 회차는 그 마감일도 — 지나면 신청할 수 없는 기한(7일 안이면 오늘 '놓치면 끝나는 기한')
    if (DATE_RE.test(due) && due !== r.date) {
      const key = `${due}|${final ? 'final' : ''}`
      const same = opts?.mergeSameDue ? hardAt.get(key) : undefined
      if (same) {
        same.labels.push(r.label)
        out[same.at] = { ...out[same.at], title: `${programName} ${same.labels[0]} 외 ${same.labels.length - 1}개 회차 ${same.final ? '최종 신청 마감' : '신청 마감'}` }
        continue
      }
      hardAt.set(key, { at: out.length, labels: [r.label], final })
      out.push({ date: due, title: `${programName} ${r.label} ${final ? '최종 신청 마감' : '신청 마감'}`, note: '이날까지 신청해야 받습니다', hard: true })
    }
  }
  return out
}

/**
 * D-1001 육아휴직 · 단축이 끝나는 다음 날(복직 · 단축 끝) 한 줄 — 나머지 절반은 그 뒤 6개월 계속 고용해야 받는다(회차 표 그대로 · 알리기만).
 * 끝날을 넣어 센 회차(회차가 있을 때)만 · 이미 지난 날은 심지 않는다. 제목에 사람 이름 없음(프로그램 이름 그대로).
 */
export function leaveReturnDeadline(programName: string, programId: string, end: string, today: Date): ToolDeadline[] {
  const back = leaveBackDay(end)
  if (!back) return []
  const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  if (back < t) return []
  const word = programId === 'parental_reduce' ? '단축 끝' : '복직'
  return [{ date: back, title: `${programName} ${word} — 6개월 계속 고용 확인`, note: `나머지 절반은 ${word} 뒤 6개월 계속 고용해야 받아요` }]
}

/** 끝난 날(YYYY-MM-DD)의 다음 날 — 복직 · 단축 끝(꼴이 아니면 '') */
export function leaveBackDay(end: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(end ?? '')
  if (!m) return ''
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + 1))
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}
