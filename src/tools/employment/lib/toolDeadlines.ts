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
import { restAfterLeaving } from './claimRules'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export function roundDeadlines(programName: string, rows: readonly ScheduleRow[], opts?: { mergeSameDue?: boolean }): ToolDeadline[] {
  const out: ToolDeadline[] = []
  // 같은 날 같은 마감이 여러 회차에 걸리면(육아휴직 중 몫은 모두 '끝난 날부터 12개월' — D-982) 한 줄로 — 달력에 같은 마감 네 줄이 서지 않게.
  // 끝날로 센 회차만(opts.mergeSameDue — 육아휴직 · 단축 D-982 · 대체인력 · 업무분담 D-1005) — 다른 지원금의 기한 줄 · '놓치면 끝나는 기한' 수는 예전 그대로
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
  const r = leaveReturnOf(programId, end)
  if (!r) return []
  const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  if (r.day < t) return []
  return [{ date: r.day, title: `${programName} ${r.word} — 6개월 계속 고용 확인`, note: `나머지 절반은 ${r.word} 뒤 6개월 계속 고용해야 받아요(직원이 스스로 그만둔 경우는 받음)` }]
}

/**
 * D-1001 알릴 날과 말 — 육아휴직은 끝난 다음 날 '복직' · 단축은 '단축 끝나는 날' 칸 그대로(그날이 단축 끝 · 6개월은 다음 날부터).
 * 날짜가 아니면 null.
 */
export function leaveReturnOf(programId: string, end: string | null | undefined): { day: string; word: '복직' | '단축 끝' } | null {
  const back = leaveBackDay(end)
  if (!back) return null
  return programId === 'parental_reduce' ? { day: String(end), word: '단축 끝' } : { day: back, word: '복직' }
}

/**
 * D-1091 그만둔 직원의 육아휴직 · 단축 '나머지 절반' — 끝난 뒤에 그만뒀고 아직 안 받았으면 한 줄(모듈 화면 · 원본 화면 같은 셈).
 * 스스로 그만둔 경우만 받는다(회사가 내보냈으면 아니다) — 까닭은 모르니 '스스로 그만뒀으면' 이라고 쓴다. 기한이 지났으면 없음.
 */
export function leftRestOf(
  emp: { programId?: string; stage?: string; status?: string; leaveHold?: unknown; leaveEndDate?: string | null; resignDate?: string | null; rounds?: readonly { isPaid?: boolean }[] },
  today: string,
): { until: string; text: string } | null {
  if ((emp.stage ?? emp.status) !== 'resigned' || emp.leaveHold) return null
  if (emp.programId !== 'parental_leave' && emp.programId !== 'parental_reduce') return null
  const rounds = emp.rounds ?? []
  if (!rounds.length || rounds[rounds.length - 1].isPaid) return null
  const rest = restAfterLeaving(emp.programId, emp.leaveEndDate, emp.resignDate)
  if (!rest || !rest.until || today > rest.until) return null
  return {
    until: rest.until,
    text: rest.early ? `${emp.resignDate} 퇴사 — 스스로 그만뒀으면 나머지 절반도 받아요 · ${rest.until}까지 신청` : `6개월을 채우고 퇴사 — 나머지 절반을 아직 안 받았어요 · ${rest.until}까지 신청`,
  }
}

/** 끝난 날(YYYY-MM-DD)의 다음 날 — 복직 · 단축 끝(꼴이 아니면 '') */
export function leaveBackDay(end: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(end ?? '')
  if (!m) return ''
  // 없는 날('2026-02-30')은 받지 않는다 — 넘어간 날로 세지 않게
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== `${m[1]}-${m[2]}-${m[3]}`) return ''
  return new Date(day.getTime() + 86_400_000).toISOString().slice(0, 10)
}
