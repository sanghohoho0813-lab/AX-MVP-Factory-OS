/**
 * D-749 구독 결제(토스페이먼츠 카드 자동결제) — 화면 쪽.
 *
 * 대표(2026-12-05): "결제시스템부터 붙여 보자 · 무료로 쓸 수 있는 기간도" → 무료 7일 · 카드 자동결제 · 끝나면 읽기만 · 월 39,000원
 *  - 상태는 서버 한 곳(DB billing_state — 이용 기간 = ai_entitlements.active_until · 0022)에서 읽는다. 화면이 날짜를 세지 않는다.
 *  - 카드 등록: 손님 번호(DB billing_prepare) → 토스 카드 등록 창(토스 스크립트 · 공개 키는 서버가 준다) → /billing/done 으로 돌아오면
 *    서버(api/billing)가 결제 키를 받아 저장하고 결제한다. 카드 번호는 우리 화면 · 서버 · DB 어디에도 오지 않는다.
 *  - 결제 · 읽기만은 구독 고객(audience = customer)만. 대표 · 내부 팀장은 아무것도 그리지 않는다.
 *  - 0040 전 · 결제 꺼짐 · 키 전에는 예전 그대로(칸 없음).
 */
import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import { daysLeft, koDay } from './aiAccess'

export const BILLING_ENDPOINT = '/api/billing'
export const BILLING_CHANGED = 'axmvp:billing-changed'
/** 토스 창이 돌아오는 주소(앱 안 화면) */
export const BILLING_DONE_PATH = '/billing/done'
export const BILLING_FAIL_PATH = '/billing/fail'

export type BillingStatus = 'none' | 'active' | 'canceled' | 'past_due'

export interface BillingPayment {
  at: string
  amount: number
  status: 'pending' | 'done' | 'failed'
  kind: 'first' | 'renew'
  periodEnd: string | null
  receipt: string | null
}

export interface BillingState {
  required: boolean
  enabled: boolean
  enforce: boolean
  price: number
  planName: string
  trialDays: number
  plan: string
  activeUntil: string | null
  active: boolean
  locked: boolean
  status: BillingStatus
  hasCard: boolean
  card: string
  cancelAtPeriodEnd: boolean
  lastError: string
  /** 결과를 모르는 결제가 있음(토스에 주문 번호로 다시 묻는 중) */
  pending: boolean
  payments: BillingPayment[]
}

export interface BillingServer {
  installed: boolean
  ready: boolean
  mode: 'test' | 'live' | null
  clientKey: string | null
  sdk: string
}

export interface BillingResult {
  ok: boolean
  /** unknown = 응답이 끊김 · 서버 시간 넘김 — 결제가 됐는지 모른다('안 됐어요' 라고 하지 않는다) · retry = 지난 결제가 없었음을 확인 — 다시 누르면 된다 */
  state: 'done' | 'not_needed' | 'card_changed' | 'pending' | 'failed' | 'retry' | 'unknown' | 'error'
  activeUntil: string | null
  card: string
  message: string
}

// ---------------------------------------------------------------- 규칙(순수)

/** '39,000원' */
export function won(n: number): string {
  return `${Math.max(0, Math.round(Number(n) || 0)).toLocaleString('ko-KR')}원`
}

const STATUSES: BillingStatus[] = ['none', 'active', 'canceled', 'past_due']
const iso = (v: unknown): string | null => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? v : null)

/** 서버 모양 → 화면 모양. 결제 대상이 아니거나 모르는 모양이면 required = false */
export function parseBillingState(raw: unknown): BillingState | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  const base: BillingState = {
    required: d.required === true,
    enabled: d.enabled === true,
    enforce: d.enforce === true,
    price: Number(d.price) || 0,
    planName: typeof d.planName === 'string' && d.planName.trim() ? d.planName.trim() : '기본',
    trialDays: Number(d.trialDays) || 7,
    plan: typeof d.plan === 'string' ? d.plan : 'none',
    activeUntil: iso(d.activeUntil),
    active: d.active === true,
    locked: d.locked === true,
    status: STATUSES.includes(d.status as BillingStatus) ? (d.status as BillingStatus) : 'none',
    hasCard: d.hasCard === true,
    card: typeof d.card === 'string' ? d.card.slice(0, 60) : '',
    cancelAtPeriodEnd: d.cancelAtPeriodEnd === true,
    lastError: typeof d.lastError === 'string' ? d.lastError.slice(0, 80) : '',
    pending: d.pending === true,
    payments: [],
  }
  if (Array.isArray(d.payments)) {
    base.payments = d.payments
      .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
      .map((p): BillingPayment => ({
        at: iso(p.at) ?? '',
        amount: Number(p.amount) || 0,
        status: p.status === 'done' || p.status === 'failed' ? p.status : 'pending',
        kind: p.kind === 'renew' ? 'renew' : 'first',
        periodEnd: iso(p.periodEnd),
        receipt: typeof p.receipt === 'string' && /^https:\/\//.test(p.receipt) ? p.receipt : null,
      }))
      .slice(0, 12)
  }
  return base
}

export type BillingKey = 'trial' | 'paid' | 'canceled' | 'past_due' | 'ended' | 'waiting' | 'checking'
export type BillingAction = 'start' | 'pay' | 'card' | 'resume' | null

export interface BillingSummary {
  key: BillingKey
  title: string
  detail: string
  tone: 'ok' | 'warn' | 'danger'
  action: BillingAction
}

/** 지금 상태 한 줄 + 해야 할 일 하나 */
export function billingSummary(s: BillingState, now = Date.now()): BillingSummary {
  const left = daysLeft(s.activeUntil, now)
  const until = koDay(s.activeUntil)
  const price = won(s.price)
  const ended = !s.active || left === null || left < 0
  // 결과를 모르는 결제가 있으면 그것부터 — '결제하기' 를 또 내밀지 않는다(두 번 결제 걱정 없게)
  if (s.pending) {
    return {
      key: 'checking',
      title: '결제를 확인하고 있어요',
      detail: '카드사 응답을 기다리는 중이에요 — 1~2분 뒤 다시 열어 보세요. 두 번 빠져나가지 않아요.',
      tone: 'warn',
      action: null,
    }
  }
  if (ended) {
    const again = s.status === 'canceled' || s.cancelAtPeriodEnd ? ' 결제하면 매달 자동 결제도 다시 켜져요.' : ''
    return {
      key: s.activeUntil ? 'ended' : 'waiting',
      title: s.activeUntil ? `이용 기간이 ${until}에 끝났어요` : '아직 이용 기간이 없어요',
      detail: (s.enforce ? '지금은 읽기만 돼요 — 자료 보기 · 내려받기는 그대로예요. 결제하면 바로 다시 써요.' : `월 ${price} · 결제하면 바로 한 달 쓸 수 있어요.`) + again,
      tone: 'danger',
      action: s.hasCard ? 'pay' : 'start',
    }
  }
  if (s.status === 'past_due') {
    return {
      key: 'past_due',
      title: '지난 결제가 되지 않았어요',
      detail: `${until}까지는 그대로 써요 — 카드를 바꾸거나 다시 결제해 주세요.`,
      tone: 'danger',
      action: 'pay',
    }
  }
  if (s.status === 'canceled' || (s.cancelAtPeriodEnd && s.status !== 'none')) {
    return {
      key: 'canceled',
      title: '해지 예약됨',
      detail: `${until}까지 쓰고, 그 뒤에는 결제되지 않아요${s.enforce ? '(읽기만 · 자료는 그대로)' : ''}.`,
      tone: 'warn',
      action: 'resume',
    }
  }
  if (s.status === 'active') {
    return {
      key: 'paid',
      title: `${s.planName} 요금제 · 월 ${price}`,
      detail: `다음 결제 ${until}${s.card ? ` · ${s.card}` : ''}`,
      tone: 'ok',
      action: 'card',
    }
  }
  // 무료 기간에 카드를 등록했는데 첫 결제가 안 된 사람 — 그 사실을 먼저(카드는 있으니 '지금 결제하기')
  if (s.hasCard && s.lastError) {
    return {
      key: 'trial',
      title: `무료 기간 · ${until}까지(${left === 0 ? '오늘까지' : `${left}일 남음`})`,
      detail: '지난 결제가 되지 않았어요 — 카드 한도 · 유효기간을 확인하거나 다른 카드로 바꿔 주세요.',
      tone: 'danger',
      action: 'pay',
    }
  }
  return {
    key: 'trial',
    title: `무료 기간 · ${until}까지(${left === 0 ? '오늘까지' : `${left}일 남음`})`,
    detail: `월 ${price} · 지금 결제해도 남은 무료 기간은 뒤에 그대로 붙어요.`,
    tone: left !== null && left <= 2 ? 'warn' : 'ok',
    action: 'start',
  }
}

/** 이 계정에 결제 칸을 그리나 — 구독 고객 · (결제가 켜졌거나 이미 읽기만) */
export function showBillingPanel(s: BillingState | null): boolean {
  return !!s && s.required && (s.enabled || s.locked)
}

/** 토스 카드 등록 창이 실패로 돌려보낸 코드 → 화면 글 */
export function failReturnText(code: string | null): string {
  if (code === 'PAY_PROCESS_CANCELED' || code === 'USER_CANCEL') return '카드 등록을 그만두셨어요. 언제든 다시 할 수 있어요.'
  if (code && /REJECT|CARD|INVALID/i.test(code)) return '카드사에서 등록을 받지 않았어요 — 다른 카드로 다시 해 주세요.'
  return '카드를 등록하지 못했어요 — 다시 해 주세요. 계속 안 되면 문의하기로 알려 주세요.'
}

/** 서버 응답 → 화면 결과(한국어 글은 서버가 정한 것 그대로 · 없으면 여기서) */
export function parseBillingResult(status: number, body: unknown): BillingResult {
  const b = body && typeof body === 'object' ? (body as Record<string, unknown>) : {}
  const st = String(b.state ?? '')
  // 우리 서버가 답을 못 했다(시간 넘김 · 꺼짐 · JSON 아님) — 서버 안에서 결제가 진행됐을 수 있다 → '모름'
  const noAnswer = status >= 500 && typeof b.error !== 'string'
  const state: BillingResult['state'] =
    st === 'done' || st === 'not_needed' || st === 'card_changed' || st === 'pending' || st === 'failed' || st === 'retry'
      ? st
      : status === 202
        ? 'pending'
        : noAnswer
          ? 'unknown'
          : 'error'
  const msg = typeof b.message === 'string' && /[가-힣]/.test(b.message) ? b.message : ''
  return {
    ok: b.ok === true,
    state,
    activeUntil: iso(b.activeUntil),
    card: typeof b.card === 'string' ? b.card : '',
    message:
      state === 'unknown'
        ? UNKNOWN_TEXT
        : msg || (state === 'error' ? '처리하지 못했어요 — 잠시 뒤 다시 눌러 주세요.' : ''),
  }
}

/** 결제가 됐는지 모를 때 — '안 됐어요' 라고 하지 않는다 */
export const UNKNOWN_TEXT = '결제가 됐는지 확인하고 있어요 — 1~2분 뒤 설정 › 요금제 · 결제에서 확인해 주세요. 두 번 빠져나가지 않아요.'

// ---------------------------------------------------------------- 서버

const cloud = () => getDataModeConfig().mode === 'supabase'

async function authHeader(): Promise<Record<string, string>> {
  if (!cloud()) return {}
  try {
    const { data } = await getSupabaseClient().auth.getSession()
    const t = data.session?.access_token
    return t ? { Authorization: `Bearer ${t}` } : {}
  } catch {
    return {}
  }
}

let cache: { at: number; value: BillingState | null } | null = null
const CACHE_MS = 60 * 1000

/** 내 결제 상태 — 로컬 모드 · 0040 전 · 못 읽으면 null(칸 없음) */
export async function loadBillingState(force = false): Promise<BillingState | null> {
  if (!cloud()) return null
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.value
  try {
    const { data, error } = await getSupabaseClient().rpc('billing_state')
    const value = error ? null : parseBillingState(data)
    cache = { at: Date.now(), value }
    return value
  } catch {
    return null
  }
}

export function noteBillingChanged() {
  cache = null
  try {
    window.dispatchEvent(new CustomEvent(BILLING_CHANGED))
  } catch {
    // 듣는 쪽이 없어도 된다
  }
}

export function resetBillingCache() {
  cache = null
}

/** 서버 준비(토스 키 · 서버 비밀값) — 준비됐으면 공개 키 */
export async function loadBillingServer(): Promise<BillingServer | null> {
  if (!cloud()) return null
  try {
    const res = await fetch(`${BILLING_ENDPOINT}?status=1`, { headers: await authHeader() })
    if (!/json/i.test(res.headers.get('content-type') ?? '')) return null
    const b = (await res.json()) as Record<string, unknown>
    return {
      installed: b.installed !== false,
      ready: b.ready === true,
      mode: b.mode === 'test' || b.mode === 'live' ? b.mode : null,
      clientKey: typeof b.clientKey === 'string' ? b.clientKey : null,
      sdk: typeof b.sdk === 'string' && /^https:\/\/js\.tosspayments\.com\//.test(b.sdk) ? b.sdk : 'https://js.tosspayments.com/v2/standard',
    }
  } catch {
    return null
  }
}

async function post(body: Record<string, unknown>): Promise<BillingResult> {
  try {
    const res = await fetch(BILLING_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await authHeader()) }, body: JSON.stringify(body) })
    let j: unknown = null
    try {
      j = await res.json()
    } catch {
      j = null
    }
    return parseBillingResult(res.status, j)
  } catch {
    // 보낸 뒤 끊겼을 수 있다(서버는 결제를 계속했을 수 있음) — '모름'
    return { ok: false, state: 'unknown', activeUntil: null, card: '', message: UNKNOWN_TEXT }
  } finally {
    noteBillingChanged()
  }
}

/** /billing/done 에서 — 토스가 돌려준 인증으로 결제 키 발급 · 저장 · (필요하면) 결제 */
export function finishCardRegistration(authKey: string, customerKey: string): Promise<BillingResult> {
  return post({ action: 'issue', authKey, customerKey })
}

/** 저장된 카드로 지금 결제 */
export function payNow(): Promise<BillingResult> {
  return post({ action: 'pay' })
}

/** 해지 예약 · 해지 취소 */
export async function setBillingCancel(cancel: boolean): Promise<BillingState | null> {
  try {
    const { data, error } = await getSupabaseClient().rpc('billing_set_cancel', { p_cancel: cancel })
    if (error) throw new Error('해지 상태를 바꾸지 못했어요 — 잠시 뒤 다시 눌러 주세요.')
    noteBillingChanged()
    return parseBillingState(data)
  } catch (e) {
    noteBillingChanged()
    throw e instanceof Error && /[가-힣]/.test(e.message) ? e : new Error('해지 상태를 바꾸지 못했어요 — 잠시 뒤 다시 눌러 주세요.')
  }
}

type TossPaymentsFactory = (clientKey: string) => {
  payment: (o: { customerKey: string }) => { requestBillingAuth: (o: Record<string, unknown>) => Promise<void> }
}

function loadSdk(src: string): Promise<TossPaymentsFactory> {
  const w = window as unknown as { TossPayments?: TossPaymentsFactory }
  if (w.TossPayments) return Promise.resolve(w.TossPayments)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = src
    s.async = true
    s.onload = () => (w.TossPayments ? resolve(w.TossPayments) : reject(new Error('결제 창을 불러오지 못했어요 — 잠시 뒤 다시 눌러 주세요.')))
    s.onerror = () => reject(new Error('결제 창을 불러오지 못했어요 — 인터넷 연결을 확인한 뒤 다시 눌러 주세요.'))
    document.head.appendChild(s)
  })
}

/**
 * 카드 등록 창 열기 — 손님 번호(DB) → 공개 키(서버) → 토스 창. 창이 끝나면 토스가 /billing/done 또는 /billing/fail 로 보낸다.
 * 실패하면 한국어 글로 던진다.
 */
export async function startCardRegistration(server: BillingServer): Promise<void> {
  if (!server.ready || !server.clientKey) throw new Error('결제를 준비하고 있어요 — 조금 뒤 다시 열어 주세요.')
  const { data, error } = await getSupabaseClient().rpc('billing_prepare')
  if (error || !data || typeof data !== 'object') throw new Error('지금은 카드를 등록할 수 없어요 — 문의하기로 알려 주세요.')
  const p = data as Record<string, unknown>
  const customerKey = String(p.customerKey ?? '')
  if (!customerKey) throw new Error('지금은 카드를 등록할 수 없어요 — 문의하기로 알려 주세요.')
  const factory = await loadSdk(server.sdk)
  const origin = window.location.origin
  await factory(server.clientKey)
    .payment({ customerKey })
    .requestBillingAuth({
      method: 'CARD',
      successUrl: `${origin}${BILLING_DONE_PATH}`,
      failUrl: `${origin}${BILLING_FAIL_PATH}`,
      ...(typeof p.email === 'string' && p.email ? { customerEmail: p.email } : {}),
      ...(typeof p.name === 'string' && p.name ? { customerName: p.name } : {}),
    })
}

// ---------------------------------------------------------------- 대표(설정 › 작업공간)

export interface BillingAdminCustomer {
  email: string
  name: string
  status: BillingStatus
  plan: string
  activeUntil: string | null
  card: string
  cancelAtPeriodEnd: boolean
  failCount: number
  lastError: string
  pending: boolean
  lastPaidAt: string | null
  paidTotal: number
}

export interface BillingAdmin {
  config: { enabled: boolean; enforce: boolean; price: number; planName: string; monthlyUnits: number | null; secretSet: boolean }
  trialDays: number
  customers: BillingAdminCustomer[]
}

export function parseBillingAdmin(raw: unknown): BillingAdmin | null {
  if (!raw || typeof raw !== 'object') return null
  const d = raw as Record<string, unknown>
  if (d.role !== 'owner' || !d.config || typeof d.config !== 'object') return null
  const c = d.config as Record<string, unknown>
  const mu = c.monthlyUnits === null || c.monthlyUnits === undefined ? null : Number(c.monthlyUnits)
  return {
    config: { enabled: c.enabled === true, enforce: c.enforce === true, price: Number(c.price) || 0, planName: String(c.planName ?? '기본'), monthlyUnits: mu === null || !Number.isFinite(mu) ? null : mu, secretSet: c.secretSet === true },
    trialDays: Number(d.trialDays) || 7,
    customers: (Array.isArray(d.customers) ? d.customers : [])
      .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
      .map((x) => ({
        email: String(x.email ?? ''),
        name: String(x.name ?? ''),
        status: STATUSES.includes(x.status as BillingStatus) ? (x.status as BillingStatus) : 'none',
        plan: String(x.plan ?? 'none'),
        activeUntil: iso(x.activeUntil),
        card: String(x.card ?? ''),
        cancelAtPeriodEnd: x.cancelAtPeriodEnd === true,
        failCount: Number(x.failCount) || 0,
        lastError: String(x.lastError ?? ''),
        pending: x.pending === true,
        lastPaidAt: iso(x.lastPaidAt),
        paidTotal: Number(x.paidTotal) || 0,
      })),
  }
}

/** 대표 목록 한 줄의 상태 글 */
export function adminCustomerLine(c: BillingAdminCustomer, now = Date.now()): string {
  const left = daysLeft(c.activeUntil, now)
  const period = c.activeUntil ? (left !== null && left >= 0 ? `${koDay(c.activeUntil)}까지` : `${koDay(c.activeUntil)}에 끝남`) : '기간 없음'
  const st =
    c.pending ? '결제 확인 중' : c.status === 'active' ? '자동결제' : c.status === 'canceled' ? '해지 예약' : c.status === 'past_due' ? `결제 실패 ${c.failCount}번` : c.plan === 'trial' ? '무료 기간' : '결제 전'
  return `${st} · ${period}${c.paidTotal > 0 ? ` · 받은 돈 ${won(c.paidTotal)}` : ''}`
}

/** 읽기만을 켜면 바로 읽기만이 될 고객 수(기간 없음 · 끝남) */
export function wouldLockCount(a: BillingAdmin, now = Date.now()): number {
  return a.customers.filter((c) => {
    const left = daysLeft(c.activeUntil, now)
    return left === null || left < 0
  }).length
}

export async function loadBillingAdmin(): Promise<BillingAdmin | null> {
  if (!cloud()) return null
  try {
    const { data, error } = await getSupabaseClient().rpc('billing_admin')
    return error ? null : parseBillingAdmin(data)
  } catch {
    return null
  }
}

export async function saveBillingAdmin(p: { enabled: boolean; enforce: boolean; price: number; monthlyUnits: number | null }): Promise<BillingAdmin> {
  const { data, error } = await getSupabaseClient().rpc('billing_admin_save', { p_enabled: p.enabled, p_enforce: p.enforce, p_price: p.price, p_monthly_units: p.monthlyUnits })
  const a = error ? null : parseBillingAdmin(data)
  if (!a) throw new Error('저장하지 못했어요 — 값을 확인한 뒤 다시 눌러 주세요.')
  noteBillingChanged()
  return a
}

/** 대표 단추 — 정기 결제 차례를 지금 돌리기(예약이 꺼져 있는 동안) */
export async function runRenewalsNow(): Promise<{ ok: boolean; due: number; done: number; failed: number; pending: number; message: string }> {
  try {
    const res = await fetch(BILLING_ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(await authHeader()) }, body: JSON.stringify({ action: 'renew' }) })
    const b = ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    if (!res.ok || b.ok !== true) return { ok: false, due: 0, done: 0, failed: 0, pending: 0, message: typeof b.message === 'string' && /[가-힣]/.test(b.message) ? b.message : '정기 결제를 돌리지 못했어요 — 서버 준비를 확인해 주세요.' }
    return { ok: true, due: Number(b.due) || 0, done: Number(b.done) || 0, failed: Number(b.failed) || 0, pending: Number(b.pending) || 0, message: '' }
  } catch {
    return { ok: false, due: 0, done: 0, failed: 0, pending: 0, message: '인터넷 연결이 끊긴 것 같아요 — 연결을 확인한 뒤 다시 눌러 주세요.' }
  }
}
