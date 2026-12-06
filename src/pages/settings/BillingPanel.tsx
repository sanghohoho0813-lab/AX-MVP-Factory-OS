/**
 * D-749 설정 › 요금제 · 결제 — 구독 고객만(대표 · 내부 팀장 · 0040 전 · 결제 꺼짐이면 그리지 않는다).
 *
 *  - 맨 위 한 줄(지금 상태) + 큰 단추 하나(카드 등록하고 결제 · 지금 결제 · 카드 바꾸기 · 해지 취소). 토스처럼 한 화면 한 가지.
 *  - 해지 예약은 작은 글자 단추 → 한 번 더 묻기(해지해도 지금 기간 끝까지 · 자료는 그대로).
 *  - 결제 내역은 접어 둔 칸(영수증은 토스 화면으로).
 *  - 값 · 글은 services/billing 한 곳(billingSummary) — 화면이 날짜를 세지 않는다.
 *  - 종 · 띠에서 오면(?focus=billing) 이 칸으로 내려온다.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Panel } from '../../components/ui/Panel'
import { Button } from '../../components/ui/Button'
import { ConfirmModal } from '../../components/ui/ConfirmModal'
import { useToast } from '../../components/ui/toastContext'
import { TrialSurveyLine } from '../billing/TrialSurveyLine'
import { useCustomerAudience } from '../../config/customerAudience'
import { koDay } from '../../services/aiAccess'
import {
  BILLING_CHANGED,
  billingSummary,
  loadBillingServer,
  loadBillingState,
  payNow,
  setBillingCancel,
  showBillingPanel,
  startCardRegistration,
  won,
  type BillingServer,
  type BillingState,
} from '../../services/billing'

export function BillingPanel({ focus = false }: { focus?: boolean }) {
  const customer = useCustomerAudience()
  const toast = useToast()
  const [s, setS] = useState<BillingState | null>(null)
  const [server, setServer] = useState<BillingServer | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  /** 확인 중 · 다시 누르기 글은 빨간색이 아니다('안 됐다' 가 확실할 때만 빨강) */
  const [noteCalm, setNoteCalm] = useState(false)
  const [askCancel, setAskCancel] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  const read = useCallback(async () => {
    const st = await loadBillingState(true)
    setS(st)
    if (showBillingPanel(st)) setServer(await loadBillingServer())
  }, [])
  useEffect(() => {
    if (!customer) return
    void read()
    const on = () => void read()
    window.addEventListener(BILLING_CHANGED, on)
    return () => window.removeEventListener(BILLING_CHANGED, on)
  }, [customer, read])
  const visible = customer && showBillingPanel(s)
  useEffect(() => {
    if (focus && visible) ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [focus, visible])
  if (!visible || !s) return null

  const sum = billingSummary(s)
  const ready = !!server?.ready
  const start = async () => {
    if (!server) return
    setBusy(true)
    setNote('')
    try {
      await startCardRegistration(server) // 토스 창으로 넘어간다(돌아오면 /billing/done)
    } catch (e) {
      setNote(e instanceof Error ? e.message : '카드 등록 창을 열지 못했어요 — 잠시 뒤 다시 눌러 주세요.')
      setBusy(false)
    }
  }
  const pay = async () => {
    setBusy(true)
    setNote('')
    const r = await payNow()
    setBusy(false)
    if (r.state === 'done') toast.showToast(`결제됐어요 — ${koDay(r.activeUntil)}까지 쓸 수 있어요.`)
    else if (r.state === 'not_needed') toast.showToast('이미 결제돼 있어요.')
    else {
      setNoteCalm(r.state === 'pending' || r.state === 'unknown' || r.state === 'retry')
      setNote(r.message)
    }
    void read()
  }
  const cancel = async (on: boolean) => {
    setBusy(true)
    try {
      const next = await setBillingCancel(on)
      if (next) setS(next)
      toast.showToast(on ? `해지 예약했어요 — ${koDay(s.activeUntil)}까지 쓸 수 있어요.` : '해지를 취소했어요 — 다음 결제가 그대로 돼요.')
    } catch (e) {
      setNote(e instanceof Error ? e.message : '해지 상태를 바꾸지 못했어요.')
    } finally {
      setBusy(false)
      setAskCancel(false)
    }
  }

  const mainBtn = (() => {
    if (sum.action === null) return null // 결과를 모르는 결제가 정리될 때까지 결제 단추를 내밀지 않는다
    if (sum.action === 'start')
      return (
        <Button variant="primary" onClick={() => void start()} disabled={busy || !ready} data-testid="billing-start">
          카드 등록하고 결제하기
        </Button>
      )
    if (sum.action === 'pay')
      return (
        <Button variant="primary" onClick={() => void pay()} disabled={busy || !ready} data-testid="billing-pay">
          지금 결제하기 · {won(s.price)}
        </Button>
      )
    if (sum.action === 'resume')
      return (
        <Button variant="primary" onClick={() => void cancel(false)} disabled={busy} data-testid="billing-resume">
          해지 취소하고 계속 쓰기
        </Button>
      )
    return (
      <Button variant="secondary" onClick={() => void start()} disabled={busy || !ready} data-testid="billing-card">
        카드 바꾸기
      </Button>
    )
  })()

  return (
    <div ref={ref} id="billing" className="scroll-mt-20" data-testid="billing" data-key={sum.key} data-guide="fn-billing">
      <Panel title="요금제 · 결제">
        <p className={`t-body font-semibold break-keep ${sum.tone === 'danger' ? 'text-danger-700' : 'text-slate-900'}`} data-testid="billing-title">
          {sum.title}
        </p>
        <p className="t-sub mt-0.5 break-keep text-slate-700" data-testid="billing-detail">
          {sum.detail}
        </p>
        {/* D-750 무료 기간 설문(대상일 때만 한 줄) */}
        <TrialSurveyLine inside />
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {mainBtn}
          {sum.action === 'pay' && s.hasCard && (
            <button type="button" className="t-sub font-semibold text-brand-700 underline" onClick={() => void start()} disabled={busy || !ready} data-testid="billing-card-alt">
              다른 카드로 바꾸기
            </button>
          )}
          {server?.mode === 'test' && (
            <span className="t-meta rounded-full border border-slate-200 px-2 py-0.5 text-slate-600" data-testid="billing-test-mode">
              시험 결제 — 돈이 빠져나가지 않아요
            </span>
          )}
        </div>
        {!ready && server !== null && (
          <p className="t-sub mt-2 break-keep text-slate-600" data-testid="billing-not-ready">
            결제를 준비하고 있어요.{' '}
            <Link to="/support?from=/settings" className="font-semibold text-brand-700 underline">
              문의하기 →
            </Link>
          </p>
        )}
        {note && (
          <p className={`t-sub mt-2 break-keep ${noteCalm ? 'text-slate-700' : 'text-danger-700'}`} role="alert" data-testid="billing-note">
            {note}
          </p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
          {(s.status === 'active' || s.status === 'past_due') && !s.cancelAtPeriodEnd && (
            <button type="button" className="t-sub text-slate-600 underline" onClick={() => setAskCancel(true)} disabled={busy} data-testid="billing-cancel">
              해지 예약
            </button>
          )}
          {/* D-751 환불 정책(공개 주소 — 새 창) */}
          <a href="/refund" target="_blank" rel="noopener noreferrer" className="t-sub text-slate-600 underline" data-testid="billing-refund">
            환불 정책
          </a>
        </div>
        {s.payments.length > 0 && (
          <details className="mt-3 border-t border-slate-100 pt-3" data-testid="billing-history">
            <summary className="sum-chev t-sub cursor-pointer font-semibold text-slate-800">결제 내역 {s.payments.length}건</summary>
            <ul className="mt-2 flex flex-col divide-y divide-slate-100">
              {s.payments.map((p, i) => (
                <li key={`${p.at}-${i}`} className="t-sub flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2" data-testid="billing-payment" data-status={p.status}>
                  <span className="text-slate-700">{koDay(p.at)}</span>
                  <span className="font-semibold text-slate-900">{won(p.amount)}</span>
                  <span className={p.status === 'failed' ? 'text-danger-700' : 'text-slate-600'}>{p.status === 'done' ? '결제됨' : p.status === 'failed' ? '안 됨' : '확인 중'}</span>
                  {p.receipt && (
                    <a href={p.receipt} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-700 underline">
                      영수증
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Panel>
      <ConfirmModal
        open={askCancel}
        title="해지를 예약할까요?"
        message={`${koDay(s.activeUntil)}까지는 지금처럼 쓰고, 그 뒤에는 결제되지 않아요. 언제든 [해지 취소] 로 되돌릴 수 있어요.`}
        warning={s.enforce ? '기간이 끝나면 읽기만 돼요 — 자료는 지워지지 않고, 보기 · 내려받기는 그대로예요.' : '자료는 지워지지 않아요.'}
        confirmLabel="해지 예약"
        busy={busy}
        onConfirm={() => void cancel(true)}
        onCancel={() => setAskCancel(false)}
      />
    </div>
  )
}
