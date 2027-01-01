/**
 * D-1080 정책자금 신청하는 날 — 신청 건에 적힌 날짜로 말한다(공고 기준표를 들여오지 않는다 — 오늘 화면 · 엔진 묶음이 같이 쓴다). 순수 함수.
 *
 *  - 중진공은 첫 신청에 첫날 · 마지막 날이 있고 그 뒤는 매월 초에 다시 받는다(날짜는 그때 누리집에서).
 *  - 소상공인 자금은 자금마다 여는 날만 있다 — 예산이 다 쓰이면 닫힌다(마감일이 없다).
 */
import type { FundingApplication } from '../types/clientOps'
import { sayName } from './sayName'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`

export const FUND_ORG: Readonly<Record<'kosme' | 'semas', { short: string; name: string; site: string; pre: string }>> = {
  kosme: { short: '중진공', name: '중소벤처기업진흥공단(중진공)', site: 'www.kosmes.or.kr', pre: '중진공' },
  semas: { short: '소진공', name: '소상공인시장진흥공단(소진공)', site: 'ols.semas.or.kr', pre: '소상공인' },
}

type FundDates = Pick<FundingApplication, 'applyDueDate' | 'applyOpenDate'>
const openOf = (a: FundDates): string => (DAY.test(a.applyOpenDate ?? '') ? (a.applyOpenDate as string) : '')
const dueOf = (a: FundDates): string => (DAY.test(a.applyDueDate) ? a.applyDueDate : '')

/** 짧게 — '1/4 ~ 1/5' · 열려 있으면 '1/5까지' · 여는 날만 있으면 '1/11부터' · 지났거나 모르면 '' */
export function fundDayShort(a: FundDates, today: string): string {
  const open = openOf(a)
  const due = dueOf(a)
  if (due) {
    if (today > due) return ''
    return open && today < open ? `${md(open)} ~ ${md(due)}` : `${md(due)}까지`
  }
  return open && today < open ? `${md(open)}부터` : ''
}

/** 신청하는 날 안내를 보낼 때 — 여는 날 사흘 전부터 마지막 날까지(마지막 날이 없으면 연 지 사흘까지). 아니면 null */
export function fundDayWindow(a: FundDates, today: string): { open: string; due: string; /** 여는 날까지 남은 날(열렸으면 0 이하) */ toOpen: number } | null {
  const open = openOf(a)
  if (!open) return null
  const due = dueOf(a)
  const gap = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000)
  const toOpen = gap(today, open)
  if (toOpen > 3) return null
  if (due ? today > due : toOpen < -3) return null
  return { open, due, toOpen }
}

/** 고객에게 부르는 이름 — '중진공 창업기업지원융자' */
export const fundSayName = (a: Pick<FundingApplication, 'programName'>): string => sayName(a.programName).replace(/\s*\([^)]*\)\s*$/, '').trim() || '정책자금'
