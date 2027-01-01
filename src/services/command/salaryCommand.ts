/**
 * D-761 말로 급여 계산 — "대표님 월급 800 인데 세금은 20% 안으로 원하셔" · "직원 월급 300 이면 실수령 얼마야"
 *
 *  - 대표 급여: 절세 설계의 목표 읽기(parseGoalText) + 급여 맞추기(salaryPlan) 그대로 — 01 대표이사 급여 최적화 계산기의 식(D-341 · 식은 안 건드림).
 *    목표가 없으면 '회사 + 대표 부담이 가장 적은 급여'. 지금 월급을 말했으면 지금과 견준다.
 *  - 직원 급여: 고용지원금 모듈의 급여 계산(computePayroll) — 4대보험 · 소득세 · 실수령 · 회사 부담.
 * 규칙 계산이다 — AI 가 아니다.
 */
import { computeSalary } from '../taxCalc'
import { parseGoalText, salaryPlan, viewProfile, type SalaryGoal } from '../taxPlan'
import { minWageOn } from '../../tools/employment/lib/constants'
import { computePayroll, payRatesOn, RATES_2027 } from '../../tools/employment/lib/payroll'
import { moneyOf, normalizeSpoken, percentOf } from './spoken'
import { manWon, pctText, won, type CommandResult } from './types'

export type SalaryCommand =
  | { kind: 'ceo'; goal: SalaryGoal; currentMonthly: number; heard: string[]; text: string; /** '이 월급이면 세후 얼마야' — 지금 월급만 계산 */ onlyCurrent?: boolean }
  | { kind: 'staff'; monthly: number; weeklyHours: number; dependents: number; heard: string[] }

const PAY = /(급여|월급|연봉|보수|실수령|인건비|봉급|페이)/
const DO = /(계산|얼마|맞춰|맞추|최적|적정|세금|실수령|세후|%|퍼센트|프로|부담|떼|공제|줄이|줄여|낮춰|낮추|돌려|뽑아|알려|해\s*줘|해줘|원하|정해|짜\s*줘|구해)/
const STAFF = /(직원|사원|근로자|알바|아르바이트|신입|채용|시급|파트타임|주\s*\d+\s*시간)/
const CEO = /(대표|사장|임원|이사|오너|나\s|내\s*월급|제\s*월급)/
const OPEN_ONLY = /(열어|화면|어디|띄워|보여\s*줘|가\s*줘)/

/** 이 말이 급여 계산을 시키는가 */
export function salaryCommand(raw: string): SalaryCommand | null {
  const text = normalizeSpoken(raw)
  if (!PAY.test(text) || !DO.test(text)) return null
  // '급여 계산기 열어 줘' 는 화면 열기
  if (OPEN_ONLY.test(text) && !/(얼마|계산해|맞춰|%|퍼센트|프로|원하)/.test(text)) return null
  const money = moneyOf(text)
  // 단위 없이 '월급 800' · '연봉 9000' 이라고 말한 것 — 만원으로 읽는다
  const bare = /(월급|월\s*급여|급여|보수|연봉)\s*(?:은|는|이|가|을|를)?\s*(?:월\s*)?(\d{2,5})(?![\d만억천원%]|\s*(?:만|억|천|원|%|퍼센트|프로|시간))/.exec(text)
  const yearly = /연봉|1년|일년|연\s*\d/.test(text)
  const firstWon = money[0]?.won ?? (bare ? Number(bare[2]) * 10000 : 0)
  if (STAFF.test(text) && !CEO.test(text)) {
    const monthly = yearly && firstWon > 0 ? Math.round(firstWon / 12) : firstWon
    if (!(monthly > 0)) return null
    const hours = /주\s*(\d{1,2})\s*시간/.exec(text)
    const deps = /부양\s*가족\s*(\d{1,2})|(\d{1,2})\s*인\s*가구/.exec(text)
    const weeklyHours = hours ? Number(hours[1]) : 40
    const dependents = deps ? Number(deps[1] ?? deps[2]) : 1
    return { kind: 'staff', monthly, weeklyHours, dependents, heard: [`직원 월 급여 ${manWon(monthly)}`, `주 ${weeklyHours}시간`, ...(deps ? [`부양가족 ${dependents}명`] : [])] }
  }
  const parsed = parseGoalText(text)
  const pct = percentOf(text)
  // '세금 20% 안으로' — 절세 설계의 목표 읽기가 '실효' 낱말이 없어도 % 가 있으면 실효부담률로 읽는다
  let goal: SalaryGoal = parsed.salary && parsed.salary.mode !== 'min' ? parsed.salary : pct !== null ? { mode: 'rate', ratePct: pct } : { mode: 'min' }
  // '연봉 1억이면 세후 얼마야' — 지금 월급의 실수령을 묻는 말(목표가 아님)
  const askNet = /(세후|실수령|손에|통장에)/.test(text) && /얼마/.test(text) && !/(받으려면|받고\s*싶|되려면|맞추려면|남게|남으려면|되게)/.test(text)
  if (askNet && goal.mode !== 'rate' && firstWon > 0) {
    const monthly = yearly ? Math.round(firstWon / 12) : firstWon
    return { kind: 'ceo', goal: { mode: 'min' }, currentMonthly: monthly, heard: ['대표 급여', `월 ${manWon(monthly)}${yearly ? `(연봉 ${manWon(firstWon)})` : ''} — 세후 실수령`], text, onlyCurrent: true }
  }
  // 세후 · 실수령 목표 금액('손에 500 받으려면')
  if (goal.mode !== 'rate' && /(세후|실수령|손에|통장에)/.test(text) && firstWon > 0) goal = { mode: 'net', netMonthly: yearly ? firstWon / 12 : firstWon }
  // 지금 월급: 세후 목표로 쓴 금액이 아니면 첫 금액
  const currentMonthly = goal.mode === 'net' ? 0 : yearly && firstWon > 0 ? Math.round(firstWon / 12) : firstWon
  // 기준 금액도 목표(% · 세후)도 없으면 — 한 가지만 되묻는다(실행기가 '얼마를 기준으로' 를 묻는다). '최적 · 적정 급여' 는 가장 적은 부담 급여로
  if (goal.mode === 'min' && currentMonthly <= 0 && !/(최적|적정|가장\s*적|제일\s*적|아끼|줄이)/.test(text)) return null
  const heard = [
    '대표 급여',
    ...(currentMonthly > 0 ? [`지금 월 ${manWon(currentMonthly)}`] : []),
    goal.mode === 'rate' ? `세금(개인 실효부담률) ${goal.ratePct}% 이하` : goal.mode === 'net' ? `세후 월 ${manWon(goal.netMonthly ?? 0)}` : '회사 + 대표 부담이 가장 적은 급여',
  ]
  return { kind: 'ceo', goal, currentMonthly, heard, text }
}

/** 시킨 급여 계산을 돌린다(모듈 식 그대로) */
export function runSalaryCommand(cmd: SalaryCommand, today: string): CommandResult {
  if (cmd.kind === 'staff') {
    const r = computePayroll(cmd.monthly, cmd.weeklyHours, cmd.dependents, today)
    if (!r) return { kind: 'salary-staff', ok: false, title: '급여를 계산하지 못했어요 — 월 급여와 주 근무시간을 다시 말해 주세요', heard: cmd.heard, rows: [], links: [{ label: '고용지원금 · 급여 열기', path: '/tools/employment' }], aiText: '' }
    const wage = minWageOn(today)
    const rows = [
      { label: '세후 실수령(월)', value: won(r.netPay), strong: true },
      { label: '4대보험(직원 몫)', value: won(r.total4_ee) },
      { label: '소득세 + 지방소득세', value: won(r.incomeTax + r.localTax) },
      { label: '회사가 내는 4대보험', value: won(r.total4_er) },
      { label: '회사 총 부담(월)', value: won(r.totalEmployerCost), strong: true },
      { label: '최저임금', value: r.isAboveMin ? `넘어요(${wage.year}년 시급 ${won(wage.hourly)})` : `모자라요 — ${wage.year}년은 월 ${won(r.minMonthly)} 이상(시급 ${won(wage.hourly)})` },
    ]
    return {
      kind: 'salary-staff',
      ok: true,
      title: `월 ${manWon(cmd.monthly)}이면 직원 실수령은 ${manWon(r.netPay)} · 회사 부담은 ${manWon(r.totalEmployerCost)}이에요`,
      heard: cmd.heard,
      rows,
      notes: [`${payRatesOn(today) === RATES_2027 ? 2027 : 2026}년 4대보험 요율 · 소득세는 간이세액표 금액(고용지원금 모듈 급여 계산 그대로)`, ...(today.slice(5, 7) === '01' ? ['지난달(12월)분 급여면 작년 요율로 떼요 — 급여 계산기에서 [12월분] 을 누르면 바로 셉니다'] : []), '비과세 수당 · 상여 · 8~20세 자녀 공제는 넣지 않았어요 · 만 60세가 넘으면 국민연금은 떼지 않아요'],
      links: [{ label: '고용지원금 · 급여 계산 열기', path: '/tools/employment' }],
      aiText: [`[직원 급여 계산 — 규칙 계산 결과 · 숫자 그대로 옮길 것]`, ...cmd.heard, ...rows.map((x) => `${x.label}: ${x.value}`)].join('\n'),
    }
  }
  if (cmd.onlyCurrent && cmd.currentMonthly > 0) {
    const r = computeSalary(cmd.currentMonthly)
    const rows = [
      { label: '세후 실수령(월)', value: won(r.afterTax / 12), strong: true },
      { label: '개인 실효부담률', value: pctText(r.effRate), strong: true },
      { label: '소득세 + 지방소득세(연)', value: won(r.finalTax + r.localTax) },
      { label: '4대보험(연)', value: won(r.insTotal) },
      { label: '법인세 절감(과표 2억 이하 · 연)', value: won(r.corpSaveLow) },
      { label: '회사 + 대표 순유출(연 · 2억 이하)', value: won(r.netOutLow) },
    ]
    return {
      kind: 'salary-ceo',
      ok: true,
      title: `월 ${manWon(cmd.currentMonthly)}이면 세후 실수령 월 ${manWon(r.afterTax / 12)} · 실효부담률 ${pctText(r.effRate)}`,
      heard: cmd.heard,
      rows,
      notes: ['01 대표이사 급여 최적화 계산기의 식 그대로 — 대표이사는 고용 · 산재보험 제외로 가정'],
      links: [{ label: '01 급여 최적화 계산기', path: '/tools/tax?m=calc&c=t2' }, { label: '절세 설계에서 자세히', path: `/tools/tax?m=plan&goal=${encodeURIComponent(cmd.text.slice(0, 120))}` }],
      aiText: ['[대표 급여 계산 — 01 대표이사 급여 최적화 계산기 식 · 규칙 계산 결과 · 숫자 그대로 옮길 것]', ...cmd.heard, ...rows.map((x) => `${x.label}: ${x.value}`)].join('\n'),
    }
  }
  const p = viewProfile({ monthlySalary: cmd.currentMonthly > 0 ? String(cmd.currentMonthly) : '' })
  const plan = salaryPlan(p, cmd.goal)
  const planLink = { label: '절세 설계에서 자세히', path: `/tools/tax?m=plan&goal=${encodeURIComponent(cmd.text.slice(0, 120))}` }
  if (!plan.ok || !plan.r) return { kind: 'salary-ceo', ok: false, title: plan.message, heard: cmd.heard, rows: [], links: [planLink], aiText: `[대표 급여 계산 — 규칙 계산 결과]\n${plan.message}` }
  const r = plan.r
  const cur = cmd.currentMonthly > 0 ? computeSalary(cmd.currentMonthly) : null
  const rows = [
    { label: cmd.goal.mode === 'min' ? '추천 월 급여(부담 가장 적음)' : '추천 월 급여', value: won(plan.monthly), strong: true },
    { label: '개인 실효부담률', value: pctText(r.effRate) },
    { label: '세후 실수령(월)', value: won(r.afterTax / 12), strong: true },
    { label: '세금 + 4대보험(연)', value: won(r.personalTotal) },
    { label: '법인세 절감(과표 2억 이하 · 연)', value: won(r.corpSaveLow) },
    { label: '회사 + 대표 순유출(연 · 2억 이하)', value: won(r.netOutLow) },
    ...(cur
      ? [
          { label: `지금 월 ${manWon(cmd.currentMonthly)} — 실효부담률`, value: pctText(cur.effRate) },
          { label: '지금 — 세후 실수령(월)', value: won(cur.afterTax / 12) },
        ]
      : []),
  ]
  const verdict = cmd.goal.mode === 'rate' && cur ? (cur.effRate <= (cmd.goal.ratePct ?? 0) / 100 ? ` — 지금 월급(${pctText(cur.effRate)})은 이미 ${cmd.goal.ratePct}% 안이에요` : ` — 지금 월급은 ${pctText(cur.effRate)}라 ${manWon(cmd.currentMonthly - plan.monthly)} 줄여야 해요`) : ''
  return {
    kind: 'salary-ceo',
    ok: true,
    title: `${plan.message}: 월 ${manWon(plan.monthly)}${verdict}`,
    heard: cmd.heard,
    rows,
    notes: plan.basis.slice(0, 3),
    links: [planLink, { label: '01 급여 최적화 계산기', path: '/tools/tax?m=calc&c=t2' }],
    aiText: [`[대표 급여 계산 — 01 대표이사 급여 최적화 계산기 식 · 규칙 계산 결과 · 숫자 그대로 옮길 것]`, ...cmd.heard, plan.message, ...rows.map((x) => `${x.label}: ${x.value}`), ...plan.basis.slice(0, 3).map((b) => `근거: ${b}`)].join('\n'),
  }
}
