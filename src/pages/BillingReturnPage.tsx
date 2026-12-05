/**
 * D-749 토스 카드 등록 창에서 돌아오는 화면 — /billing/done(성공) · /billing/fail(그만둠 · 실패).
 *
 *  - done: 주소의 authKey · customerKey 를 서버(api/billing)에 한 번만 보낸다 → 결제 키 저장 · (필요하면) 결제 → 결과 한 줄 + 단추 하나.
 *  - 새로 고쳐도 두 번 결제하지 않는다(토스 인증은 한 번만 쓰이고 · DB 가 주문 번호로 한 번만 받는다). 보낸 뒤에는 주소에서 값을 지운다.
 *  - 주소에 값이 없으면(보낸 뒤 새로 고침) 빨간 '등록 안 됨' 대신 서버의 지금 상태를 읽어 보여 준다(확인 중 · 결제됨 · 설정에서 보기).
 *  - 응답이 끊기면 '결제가 되지 않았어요' 라고 하지 않는다 — '확인하고 있어요'(서버는 결제를 계속했을 수 있다).
 *  - fail: 토스가 준 코드를 한국어 한 줄로(원문 0) + [다시 해 보기].
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { koDay } from '../services/aiAccess'
import { failReturnText, finishCardRegistration, loadBillingState, type BillingResult, type BillingState } from '../services/billing'

type View = { state: 'working' } | { state: 'result'; r: BillingResult } | { state: 'fail'; text: string } | { state: 'check'; s: BillingState | null }

/** 새로 고침 뒤 — 서버 상태로 한 줄(15분 안에 결제가 됐으면 '결제됐어요') */
function checkLine(s: BillingState | null): { title: string; detail: string; ok: boolean } {
  if (s?.pending) return { title: '결제를 확인하고 있어요', detail: '카드사 응답을 기다리는 중이에요 — 1~2분 뒤 설정에서 확인해 주세요. 두 번 빠져나가지 않아요.', ok: false }
  const last = s?.payments[0]
  if (last && last.status === 'done' && Date.now() - Date.parse(last.at) < 15 * 60 * 1000) {
    return { title: '결제됐어요', detail: `${koDay(s?.activeUntil ?? null)}까지 쓸 수 있어요${s?.card ? ` · ${s.card}` : ''}.`, ok: true }
  }
  return { title: '결제 상태는 설정에서 볼 수 있어요', detail: '설정 › 요금제 · 결제에서 카드 · 결제 내역을 확인해 주세요.', ok: false }
}

export function BillingReturnPage() {
  const loc = useLocation()
  const nav = useNavigate()
  const done = loc.pathname.endsWith('/done')
  const [view, setView] = useState<View>(() => (done ? { state: 'working' } : { state: 'fail', text: failReturnText(new URLSearchParams(loc.search).get('code')) }))
  const sent = useRef(false)

  useEffect(() => {
    if (!done || sent.current) return
    sent.current = true
    const q = new URLSearchParams(loc.search)
    const authKey = q.get('authKey') ?? ''
    const customerKey = q.get('customerKey') ?? ''
    // 주소에서 인증 값을 지운다(뒤로 가기 · 새로 고침에 다시 보내지 않게)
    nav(loc.pathname, { replace: true })
    if (!authKey || !customerKey) {
      // 이미 보낸 뒤 새로 고친 것일 수 있다 — 서버의 지금 상태로
      void loadBillingState(true).then((st) => setView({ state: 'check', s: st }))
      return
    }
    void finishCardRegistration(authKey, customerKey).then((r) => setView({ state: 'result', r }))
  }, [done, loc.pathname, loc.search, nav])

  const checking = view.state === 'check' ? checkLine(view.s) : null
  const waiting = view.state === 'result' && (view.r.state === 'pending' || view.r.state === 'unknown')
  const title =
    view.state === 'working'
      ? '결제하고 있어요…'
      : view.state === 'fail'
        ? '카드를 등록하지 않았어요'
        : view.state === 'check'
          ? checking!.title
          : view.r.state === 'done'
            ? '결제됐어요'
            : view.r.state === 'card_changed'
              ? '카드를 바꿨어요'
              : view.r.state === 'not_needed'
                ? '이미 결제돼 있어요'
                : waiting
                  ? '결제를 확인하고 있어요'
                  : view.r.state === 'retry'
                    ? '한 번 더 눌러 주세요'
                    : '결제가 되지 않았어요'
  const detail =
    view.state === 'working'
      ? '창을 닫지 말고 잠시만 기다려 주세요.'
      : view.state === 'fail'
        ? view.text
        : view.state === 'check'
          ? checking!.detail
          : view.r.state === 'done'
            ? `${koDay(view.r.activeUntil)}까지 쓸 수 있어요${view.r.card ? ` · ${view.r.card}` : ''}. 다음 결제는 기간이 끝나기 전에 저절로 돼요.`
            : view.r.state === 'card_changed'
              ? `다음 결제부터 ${view.r.card || '새 카드'}로 돼요.`
              : view.r.message || '설정 › 요금제 · 결제에서 다시 확인해 주세요.'
  const ok = (view.state === 'result' && (view.r.state === 'done' || view.r.state === 'card_changed' || view.r.state === 'not_needed')) || !!checking?.ok
  // 빨간 글은 '안 됐다' 가 확실할 때만(확인 중 · 새로 고침 뒤 · 다시 누르기는 검은 글)
  const red = view.state === 'fail' || (view.state === 'result' && !ok && !waiting && view.r.state !== 'retry')
  const nextLabel = ok ? '오늘 화면으로' : waiting || view.state === 'check' ? '설정에서 확인하기' : '다시 해 보기'

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5" data-testid="billing-return" data-state={view.state === 'result' ? view.r.state : view.state === 'check' ? `check-${checking?.ok ? 'done' : view.s?.pending ? 'pending' : 'none'}` : view.state}>
      <PageHeader title="요금제 · 결제" />
      <section className="rounded-(--radius-panel) border border-slate-200 bg-white p-5">
        <p className={`t-section break-keep ${red ? 'text-danger-700' : 'text-slate-900'}`} data-testid="billing-return-title">
          {title}
        </p>
        <p className="t-body mt-1 break-keep text-slate-700" data-testid="billing-return-detail">
          {detail}
        </p>
        {view.state !== 'working' && (
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to={ok ? '/' : '/settings?focus=billing'}
              className="tap inline-flex min-h-11 items-center rounded-(--radius-control) bg-brand-600 px-4 font-semibold text-white hover:bg-brand-700"
              data-testid="billing-return-next"
            >
              {nextLabel}
            </Link>
            {ok && (
              <Link to="/settings?focus=billing" className="tap inline-flex min-h-11 items-center font-semibold text-brand-700 underline" data-testid="billing-return-settings">
                결제 내역 보기
              </Link>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
