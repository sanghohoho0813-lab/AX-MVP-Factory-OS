/**
 * D-781 말로 세금 계산기 돌리기 — 계산기 자신의 함수(compute)를 그대로 부른다. 식 · 세율 · 기본값은 건드리지 않는다(D-341).
 *   가지급금 손실계산기(07) — 말한 원금(· 분석 기간)만 넣고 나머지 칸은 화면 기본값
 *   퇴직소득세(02 › 퇴직소득세) — 말한 퇴직금 · 근속 연수(오늘 퇴직으로 보고 기산일을 거꾸로)
 * 결과 줄은 계산기 화면의 결과 칸 글 그대로. [계산기에서 보기] 는 같은 값을 실어 연다(D-225 이동 값).
 */
import { calculatorOf, defaultValues, type Block, type Values } from '../taxCalc'
import type { CalcCommand } from './calcCommand'
import { manWon, type CommandResult, type CommandRow } from './types'

const rowsOf = (b: Block | undefined): CommandRow[] => (b?.lines ?? []).filter((l) => l.cls !== 'divider' && l.k).map((l) => ({ label: l.k, value: l.v, ...(l.cls === 'big' || l.cls === 'highlight' ? { strong: true } : {}) }))
const str = (v: Values, k: string) => (typeof v[k] === 'string' ? (v[k] as string) : '')

function minusYears(today: string, years: number): string {
  const y = Number(today.slice(0, 4)) - years
  // 2월 29일에서 거꾸로 가면 28일로
  const md = today.slice(5) === '02-29' ? '02-28' : today.slice(5)
  return `${String(y).padStart(4, '0')}-${md}`
}

export function runCalcCommand(cmd: CalcCommand, today: string): CommandResult {
  if (cmd.calc === 'loan') {
    const calc = calculatorOf('t1')
    const sub = calc?.subs[0]
    if (!calc || !sub) return fail(cmd, '가지급금 손실계산기를 찾지 못했어요', '/tools/tax?m=calc&c=t1')
    const over: Record<string, string> = { g_principal: String(cmd.principal), ...(cmd.years ? { g_years: String(cmd.years) } : {}) }
    const values: Values = { ...defaultValues(calc), ...over }
    const block = sub.compute(values).blocks[0]
    const rows = rowsOf(block)
    const head = rows.find((r) => r.strong) ?? rows[0]
    if (!head) return fail(cmd, '가지급금 손실을 계산하지 못했어요 — 계산기에서 숫자를 확인해 주세요', '/tools/tax?m=calc&c=t1')
    return {
      kind: 'calc-loan',
      ok: true,
      title: `가지급금 ${manWon(cmd.principal)} — ${head.label} ${head.value}`,
      heard: cmd.heard,
      rows,
      notes: [
        `가지급금 손실계산기(07) 기본 가정 그대로 — 인정이자율 ${str(values, 'g_rate')}% · 법인세 ${str(values, 'g_corp')}% · 대표 소득세 ${str(values, 'g_inc')}% · 4대보험 ${str(values, 'g_ins')}% · 회사 차입금 ${str(values, 'g_debt')}`,
        '줄이는 방법은 업체 숫자로 절세 설계에서 볼 수 있어요',
      ],
      links: [
        { label: '가지급금 손실계산기에서 보기', path: '/tools/tax?m=calc&c=t1', state: { calcKey: 't1', calcValues: over } },
        { label: '절세 설계 열기', path: `/tools/tax?m=plan&goal=${encodeURIComponent(cmd.text.slice(0, 120))}` },
      ],
      aiText: [`[가지급금 손실 — 세금 계산기 07 규칙 계산 결과 · 숫자 그대로]`, `원금 ${manWon(cmd.principal)}`, ...rows.map((r) => `${r.label}: ${r.value}`)].join('\n'),
    }
  }
  const calc = calculatorOf('t6')
  const sub = calc?.subs.find((s) => s.key === 'p3')
  const path = '/tools/tax?m=calc&c=t6&s=p3'
  if (!calc || !sub) return fail(cmd, '퇴직소득세 계산을 찾지 못했어요', path)
  if (!cmd.years) {
    return { kind: 'calc-retire', ok: false, title: '근속 연수를 같이 말해 주세요 — "퇴직금 5억 근속 20년이면 세금 얼마야"', heard: cmd.heard, rows: [], links: [{ label: '퇴직소득세 계산 열기', path }], aiText: '' }
  }
  const over = { t_start: minusYears(today, cmd.years), t_end: today, t_amount: String(cmd.amount) }
  const rows = rowsOf(sub.compute({ ...defaultValues(calc), ...over }).blocks[0])
  const head = rows.find((r) => r.strong) ?? rows[rows.length - 1]
  if (!head) return fail(cmd, '퇴직소득세를 계산하지 못했어요 — 계산기에서 숫자를 확인해 주세요', path)
  const rate = rows.find((r) => /실세율/.test(r.label))
  return {
    kind: 'calc-retire',
    ok: true,
    title: `퇴직금 ${manWon(cmd.amount)} · 근속 ${cmd.years}년 — ${head.label} ${head.value}${rate ? `(실세율 ${rate.value})` : ''}`,
    heard: cmd.heard,
    rows,
    notes: ['퇴직급여 계산(02) › 퇴직소득세 식 그대로 — 오늘 퇴직하는 것으로 보고 근속 연수만큼 거꾸로 계산했어요', ...(sub.note ? [sub.note] : [])],
    links: [{ label: '퇴직소득세 계산에서 보기', path, state: { calcKey: 't6', calcValues: over } }],
    aiText: [`[퇴직소득세 — 세금 계산기 02 규칙 계산 결과 · 숫자 그대로]`, `퇴직급여 ${manWon(cmd.amount)} · 근속 ${cmd.years}년`, ...rows.map((r) => `${r.label}: ${r.value}`)].join('\n'),
  }
}

function fail(cmd: CalcCommand, title: string, path: string): CommandResult {
  return { kind: cmd.calc === 'loan' ? 'calc-loan' : 'calc-retire', ok: false, title, heard: cmd.heard, rows: [], links: [{ label: '세금 계산기 열기', path }], aiText: '' }
}
