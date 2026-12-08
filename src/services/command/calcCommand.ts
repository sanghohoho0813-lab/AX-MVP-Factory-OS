/**
 * D-781 말로 세금 계산기 돌리기 — "가지급금 3억이면 손실 얼마야" · "퇴직금 5억 근속 20년이면 세금 얼마야"
 *
 * 말한 숫자가 그 계산기의 칸에 그대로 들어가는 것만(가지급금 손실계산기 07 · 퇴직소득세 02) — 나머지 칸은 계산기 화면의 기본값 그대로.
 * 계산은 세금 계산기 자신의 함수가 한다(calcRun.ts — 식을 따로 쓰지 않는다 · D-341). 이 파일은 말 읽기만(가볍게).
 * 업체 이름이 있는 말 · 숫자가 없는 말('가지급금 어떻게 줄여')은 절세 설계가 받는다(업체 숫자로 설계 — 길잡이 3번).
 */
import { moneyOf } from './spoken'
import { manWon } from './types'

export type CalcCommand =
  | { calc: 'loan'; principal: number; years: number | null; heard: string[]; text: string }
  | { calc: 'retire'; amount: number; years: number | null; heard: string[]; text: string }

const LOAN = /가지급금/
const LOAN_ASK = /(얼마|계산|손실|손해|세금|이자|부담|불이익|위험)/
const RETIRE = /(퇴직금|퇴직\s*급여|퇴직\s*소득세|퇴직\s*소득)/
const RETIRE_ASK = /(세금|소득세|얼마|계산|떼|세후|실수령)/
/** 줄이는 방법 · 한도 · 규정을 묻는 말은 계산이 아니다(절세 설계 · 대화가 답한다) */
const NOT_CALC = /(줄이|줄여|없애|정리|상환|방법|어떻게|한도|얼마까지|규정|정관|받을\s*수|열어|화면)/

export function calcCommand(raw: string): CalcCommand | null {
  const text = String(raw ?? '').replace(/\s+/g, ' ').trim()
  if (text.length < 6 || text.length > 80 || NOT_CALC.test(text)) return null
  const money = moneyOf(text)
  const amount = money[0]?.won ?? 0
  if (LOAN.test(text) && LOAN_ASK.test(text)) {
    if (!(amount >= 1_000_000)) return null
    const y = /(\d{1,2})\s*년/.exec(text)
    const years = y ? Math.min(10, Math.max(1, Number(y[1]))) : null
    return { calc: 'loan', principal: amount, years, heard: [`가지급금 ${manWon(amount)}`, ...(years ? [`${years}년`] : [])], text }
  }
  if (RETIRE.test(text) && RETIRE_ASK.test(text)) {
    if (!(amount >= 1_000_000)) return null
    const y = /(?:근속|재직|근무|일한\s*지)?\s*(\d{1,2})\s*년/.exec(text)
    const years = y && Number(y[1]) >= 1 && Number(y[1]) <= 60 ? Number(y[1]) : null
    return { calc: 'retire', amount, years, heard: [`퇴직금 ${manWon(amount)}`, ...(years ? [`근속 ${years}년`] : [])], text }
  }
  return null
}
