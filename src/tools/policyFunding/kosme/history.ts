/**
 * 이 업체가 중진공에 냈던 기록 → 올해 다시 낼 수 있나(공고 ⑫ · ⑮).
 *  - 평가에서 떨어지거나 결정 뒤 포기하면 6개월 동안 못 내지만, **신청한 해가 다르면** 바로 다시 낼 수 있다 — 해가 바뀐 1월에 먼저 연락할 곳이다.
 *  - 최근 5년 안에 3번 이상 받았으면 네 번째부터 막힌다(예외가 있어 '확인') — 긴급경영안정 · 재도약 · 이차보전 · 대환처럼 공고가 세지 않는 것은 뺀다(11쪽).
 * 손으로 적은 신청 건 가운데 이름 · 기관에 중진공이 있는 것만 본다. 신청한 해를 모르면 결과 날의 해로(둘 다 모르면 말하지 않는다). 순수 함수.
 */
import type { ClientOpsRecord } from '../../../types/clientOps'
import { depositsOf } from '../../../services/grants/deposits'

const KOSME = /중진공|중소벤처기업진흥|중소기업진흥공단/
const day10 = (v: string | null | undefined): string => (/^\d{4}-\d{2}-\d{2}/.test(String(v ?? '')) ? String(v).slice(0, 10) : '')
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

/** 공고가 '지원 횟수' 에 넣지 않는 자금(11쪽) */
const NOT_COUNTED = /긴급\s*경영|공급망|재도약|사업\s*전환|구조\s*개선|재\s*창업|회사채|대환|이차\s*보전|뷰티론|통상\s*리스크|마일스톤/

/** 결과가 나온 날부터 여섯 달이 **지난** 첫날 — 나온 날은 세지 않으므로 여섯 달 뒤 같은 날(그 달에 없으면 말일)의 다음 날 */
export function afterHalfYear(d: string): string {
  const y = Number(d.slice(0, 4))
  const m = Number(d.slice(5, 7)) - 1 + 6
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate()
  return new Date(Date.UTC(y, m, Math.min(Number(d.slice(8, 10)), last) + 1)).toISOString().slice(0, 10)
}

export interface KosmeHistory {
  /** 지난해에 떨어졌지만 해가 바뀌어 다시 낼 수 있다 — 한 줄 */
  again: string
  /** 아직 6개월이 안 됐다 · 세 번 이상 받았다 — 확인할 것 */
  check: string
}

export function kosmeHistory(record: Pick<ClientOpsRecord, 'fundingApplications'> | null | undefined, today: string): KosmeHistory {
  const apps = (record?.fundingApplications ?? []).filter((a) => !a.noticeId && KOSME.test(`${a.programName} ${a.institution ?? ''}`))
  const out: KosmeHistory = { again: '', check: '' }
  const failed = apps
    .filter((a) => a.status === 'rejected' || (a.status === 'given_up' && !!day10(a.resultAt)))
    .map((a) => ({ a, on: day10(a.resultAt) || day10(a.submittedAt), year: (day10(a.submittedAt) || day10(a.resultAt)).slice(0, 4) }))
    .filter((x) => x.on && x.on <= today)
    .sort((x, y) => y.on.localeCompare(x.on))[0]
  // 그 뒤에 새로 낸 건이 있으면 지난 탈락은 지금 이야기가 아니다
  const later = failed && apps.some((a) => a.id !== failed.a.id && (day10(a.submittedAt) > failed.on || (a.status === 'preparing' && day10(a.updatedAt) > failed.on)))
  if (failed && !later) {
    const gave = failed.a.status === 'given_up'
    const free = afterHalfYear(failed.on)
    if (failed.year < today.slice(0, 4)) {
      if (Number(today.slice(0, 4)) - Number(failed.year) === 1) out.again = `지난해 ${md(failed.on)} 중진공 ${gave ? '포기한' : '떨어진'} 건 — 해가 바뀌어 다시 낼 수 있어요`
    } else if (free > today) out.check = `올해 ${md(failed.on)} 중진공 ${gave ? '결정 뒤 포기' : '탈락'} — ${free.slice(0, 4) === today.slice(0, 4) ? md(free) : '내년'}부터 다시 낼 수 있어요(긴급경영안정 · 사업전환 · 구조개선은 바로)`
  }
  const from = `${Number(today.slice(0, 4)) - 5}${today.slice(4)}`
  const paid = apps.filter((a) => !NOT_COUNTED.test(a.programName) && depositsOf(a).some((d) => d.on >= from && d.on <= today)).length
  if (!out.check && paid >= 3) out.check = `최근 5년 안에 중진공 자금을 ${paid}번 받았어요 — 3번 이상이면 시설자금 · 성과 · 받은 운전자금 5억 원 이하 같은 예외에 들어야 해요`
  return out
}
