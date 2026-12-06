/**
 * D-750 무료 기간 설문 — 설문 5개에 답하면 무료 7일 더(대표 2026-12-06 "무료 기간 7일로 하고 설문조사 해 주면 7일 무료 연장").
 *
 *  - 대상 · 날 수 · 한 번만 · 결제한 사람 막기는 모두 DB 한 곳(0041 trial_survey_state · trial_survey_submit) — 화면은 그 답을 그린다.
 *  - 질문 5개 · 한 화면 한 질문(토스식). 고르는 답은 정해진 값만(DB 가 다시 검사) · 마지막 자유 글은 비워도 된다(500자).
 *  - 0041 전 · 로컬 모드 · 대상이 아니면 아무것도 그리지 않는다(state null 또는 available false).
 *  - 대표는 설정 › 작업공간 '요금제 · 결제(구독 고객)' 칸에서 날 수(0 = 끔)를 바꾸고 답을 본다 — 그 고객 업체 자료는 보이지 않는다.
 */
import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import { koDay } from './aiAccess'
import { noteBillingChanged, won } from './billing'

export const SURVEY_PATH = '/billing/survey'
export const SURVEY_WISH_MAX = 500

export type SurveyKey = 'work' | 'clients' | 'helpful' | 'price'
export type SurveyReason = 'ok' | 'not_customer' | 'off' | 'no_trial' | 'paid' | 'done'

export interface SurveyChoice {
  value: string
  label: string
}
export interface SurveyQuestion {
  key: SurveyKey | 'wish'
  title: (price: number) => string
  choices: SurveyChoice[]
}

/** 질문 5개 — 값(value)은 DB 가 아는 이름 그대로 · 글(label)은 화면에만 */
export const SURVEY_QUESTIONS: SurveyQuestion[] = [
  {
    key: 'work',
    title: () => '어떤 일을 하세요?',
    choices: [
      { value: 'consulting', label: '경영 컨설팅' },
      { value: 'tax', label: '세무' },
      { value: 'accounting', label: '회계' },
      { value: 'insurance', label: '보험' },
      { value: 'finance', label: '금융' },
      { value: 'other', label: '그 밖에' },
    ],
  },
  {
    key: 'clients',
    title: () => '관리하는 고객사는 몇 곳쯤이세요?',
    choices: [
      { value: 'lt5', label: '5곳 아래' },
      { value: '5to20', label: '5~20곳' },
      { value: '20to50', label: '20~50곳' },
      { value: 'gt50', label: '50곳 넘게' },
    ],
  },
  {
    key: 'helpful',
    title: () => '가장 도움이 된 것은요?',
    choices: [
      { value: 'clients', label: '고객사 · 서류 정리' },
      { value: 'schedule', label: '일정 · 할 일' },
      { value: 'marketing', label: '마케팅 글' },
      { value: 'assistant', label: 'AI 비서' },
      { value: 'unsure', label: '아직 잘 모르겠어요' },
    ],
  },
  {
    key: 'price',
    title: (price) => `월 ${won(price)}이면 어떠세요?`,
    choices: [
      { value: 'ok', label: '쓸 만해요' },
      { value: 'pricey', label: '조금 비싸요' },
      { value: 'more', label: '기능이 더 있으면' },
      { value: 'unsure', label: '잘 모르겠어요' },
    ],
  },
  {
    key: 'wish',
    title: () => '더 있었으면 하는 것 · 불편했던 점',
    choices: [],
  },
]

export type SurveyAnswers = Partial<Record<SurveyKey, string>> & { wish?: string }

export interface SurveyState {
  available: boolean
  reason: SurveyReason
  days: number
  price: number
  activeUntil: string | null
  doneAt: string | null
  untilAfter: string | null
}

export interface SurveyResult {
  ok: boolean
  state: 'done' | 'already' | 'error'
  activeUntil: string | null
  days: number
  message: string
}

const REASONS: SurveyReason[] = ['ok', 'not_customer', 'off', 'no_trial', 'paid', 'done']
const iso = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null)

// ---------------------------------------------------------------- 규칙(순수)

/** 서버 모양 → 화면 모양(모르는 모양이면 null — 그리지 않는다) */
export function parseSurveyState(raw: unknown): SurveyState | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  const reason = REASONS.includes(d.reason as SurveyReason) ? (d.reason as SurveyReason) : null
  if (!reason) return null
  return {
    available: d.available === true && reason === 'ok',
    reason,
    days: Math.max(0, Math.min(30, Math.round(Number(d.days) || 0))),
    price: Number(d.price) || 0,
    activeUntil: iso(d.activeUntil),
    doneAt: iso(d.doneAt),
    untilAfter: iso(d.untilAfter),
  }
}

/** 줄바꿈 · 탭 → 한 칸 · 보이지 않는 글자 빼기 · 앞뒤 공백 · 500자(DB 와 같은 정리) */
export function cleanWish(text: string): string {
  return String(text ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\r\n\t]+/g, ' ')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, SURVEY_WISH_MAX)
}

/** 고르는 질문 넷에 정해진 값이 다 있나 */
export function surveyComplete(a: SurveyAnswers): boolean {
  return SURVEY_QUESTIONS.filter((q) => q.choices.length > 0).every((q) => q.choices.some((c) => c.value === a[q.key as SurveyKey]))
}

/** 보낼 모양(정해진 칸만) — 덜 답했으면 null */
export function buildSurveyPayload(a: SurveyAnswers): Record<string, string> | null {
  if (!surveyComplete(a)) return null
  return { work: a.work!, clients: a.clients!, helpful: a.helpful!, price: a.price!, wish: cleanWish(a.wish ?? '') }
}

/** 고른 값 → 화면 글(대표 판) */
export function surveyLabel(key: SurveyKey, value: string): string {
  const q = SURVEY_QUESTIONS.find((x) => x.key === key)
  return q?.choices.find((c) => c.value === value)?.label ?? value
}

/** 설문 줄 글 — '설문 5개에 답하면 무료 7일 더' */
export function surveyOfferText(s: SurveyState): string {
  return `설문 5개에 답하면 무료 ${s.days}일 더`
}

/** 끝난 뒤 글 — '무료 기간이 1월 3일까지로 늘었어요' */
export function surveyDoneText(activeUntil: string | null): string {
  return activeUntil ? `무료 기간이 ${koDay(activeUntil)}까지로 늘었어요` : '무료 기간이 늘었어요'
}

/** DB 가 막은 까닭 → 화면 글(원문 0) */
export function surveyErrorText(message: string): string {
  const m = String(message ?? '')
  if (/survey_off/.test(m)) return '지금은 설문을 받지 않고 있어요.'
  if (/paid/.test(m)) return '이미 결제하셔서 설문 없이 쓰고 계세요.'
  if (/no_trial/.test(m)) return '무료 기간 계정에서만 설문을 받을 수 있어요.'
  if (/bad_answers/.test(m)) return '답을 다시 골라 주세요.'
  if (/not_allowed|42501|JWT|jwt/.test(m)) return '로그인이 끝났을 수 있어요 — 다시 로그인한 뒤 눌러 주세요.'
  return '보내지 못했어요 — 잠시 뒤 다시 눌러 주세요. 답은 그대로 남아 있어요.'
}

// ---------------------------------------------------------------- 서버

const cloud = () => getDataModeConfig().mode === 'supabase'

let cache: { at: number; value: SurveyState | null } | null = null
const CACHE_MS = 60 * 1000

/** 내 설문 상태 — 로컬 모드 · 0041 전 · 못 읽으면 null */
export async function loadSurveyState(force = false): Promise<SurveyState | null> {
  if (!cloud()) return null
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.value
  try {
    const { data, error } = await getSupabaseClient().rpc('trial_survey_state')
    const value = error ? null : parseSurveyState(data)
    cache = { at: Date.now(), value }
    return value
  } catch {
    return null
  }
}

export function resetSurveyCache() {
  cache = null
}

/** 설문 보내기 — 끝나면 결제 · 읽기만 상태도 다시 읽게 알린다 */
export async function submitSurvey(a: SurveyAnswers): Promise<SurveyResult> {
  const payload = buildSurveyPayload(a)
  if (!payload) return { ok: false, state: 'error', activeUntil: null, days: 0, message: '답하지 않은 질문이 있어요.' }
  try {
    const { data, error } = await getSupabaseClient().rpc('trial_survey_submit', { p_answers: payload })
    if (error) return { ok: false, state: 'error', activeUntil: null, days: 0, message: surveyErrorText(error.message) }
    const d = data && typeof data === 'object' ? (data as Record<string, unknown>) : {}
    const state = d.state === 'done' || d.state === 'already' ? d.state : 'error'
    return {
      ok: state !== 'error',
      state,
      activeUntil: iso(d.activeUntil),
      days: Number(d.days) || 0,
      message: state === 'error' ? surveyErrorText('') : surveyDoneText(iso(d.activeUntil)),
    }
  } catch {
    return { ok: false, state: 'error', activeUntil: null, days: 0, message: surveyErrorText('') }
  } finally {
    cache = null
    noteBillingChanged()
  }
}

// ---------------------------------------------------------------- 대표

export interface SurveyAdminItem {
  email: string
  answers: SurveyAnswers
  days: number
  at: string | null
  untilAfter: string | null
}
export interface SurveyAdmin {
  days: number
  count: number
  items: SurveyAdminItem[]
}

export function parseSurveyAdmin(raw: unknown): SurveyAdmin | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  if (d.role !== 'owner') return null
  return {
    days: Math.max(0, Math.min(30, Math.round(Number(d.days) || 0))),
    count: Number(d.count) || 0,
    items: (Array.isArray(d.items) ? d.items : [])
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .map((x) => {
        const ans = x.answers && typeof x.answers === 'object' ? (x.answers as Record<string, unknown>) : {}
        const pick = (k: string) => (typeof ans[k] === 'string' ? (ans[k] as string) : undefined)
        return {
          email: String(x.email ?? ''),
          answers: { work: pick('work'), clients: pick('clients'), helpful: pick('helpful'), price: pick('price'), wish: pick('wish') ?? '' },
          days: Number(x.days) || 0,
          at: iso(x.at),
          untilAfter: iso(x.untilAfter),
        }
      }),
  }
}

/** 대표 판 한 줄 — '경영 컨설팅 · 5~20곳 · AI 비서 · 조금 비싸요' */
export function surveyAnswerLine(a: SurveyAnswers): string {
  return (['work', 'clients', 'helpful', 'price'] as SurveyKey[])
    .map((k) => (a[k] ? surveyLabel(k, a[k]!) : ''))
    .filter(Boolean)
    .join(' · ')
}

export async function loadSurveyAdmin(): Promise<SurveyAdmin | null> {
  if (!cloud()) return null
  try {
    const { data, error } = await getSupabaseClient().rpc('trial_survey_admin')
    return error ? null : parseSurveyAdmin(data)
  } catch {
    return null
  }
}

export async function saveSurveyDays(days: number): Promise<SurveyAdmin> {
  const { data, error } = await getSupabaseClient().rpc('trial_survey_set_days', { p_days: days })
  const a = error ? null : parseSurveyAdmin(data)
  if (!a) throw new Error('저장하지 못했어요 — 0 ~ 30 사이 숫자인지 확인해 주세요.')
  cache = null
  return a
}
