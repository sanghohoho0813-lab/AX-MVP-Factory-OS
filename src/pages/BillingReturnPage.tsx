/**
 * D-749 토스 카드 등록 창에서 돌아오는 화면 — /billing/done(성공) · /billing/fail(그만둠 · 실패).
 *
 *  - done: 주소의 authKey · customerKey 를 서버(api/billing)에 한 번만 보낸다 → 결제 키 저장 · (필요하면) 결제 → 결과 한 줄 + 단추 하나.
 *  - 새로 고쳐도 두 번 결제하지 않는다(토스 인증은 한 번만 쓰이고 · DB 가 주문 번호로 한 번만 받는다). 보낸 뒤에는 주소에서 값을 지운다.
 *  - fail: 토스가 준 코드를 한국어 한 줄로(원문 0) + [다시 해 보기].
 */
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PageHeader } from '../components/ui/PageHeader'
import { koDay } from '../services/aiAccess'
import { failReturnText, finishCardRegistration, type BillingResult } from '../services/billing'

type View = { state: 'working' } | { state: 'result'; r: BillingResult } | { state: 'fail'; text: string }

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
      setView({ state: 'fail', text: '카드 등록 결과를 받지 못했어요 — 다시 해 주세요.' })
      return
    }
    void finishCardRegistration(authKey, customerKey).then((r) => setView({ state: 'result', r }))
  }, [done, loc.pathname, loc.search, nav])

  const title =
    view.state === 'working'
      ? '결제하고 있어요…'
      : view.state === 'fail'
        ? '카드를 등록하지 않았어요'
        : view.r.state === 'done'
          ? '결제됐어요'
          : view.r.state === 'card_changed'
            ? '카드를 바꿨어요'
            : view.r.state === 'not_needed'
              ? '이미 결제돼 있어요'
              : view.r.state === 'pending'
                ? '결제를 확인하고 있어요'
                : '결제가 되지 않았어요'
  const detail =
    view.state === 'working'
      ? '창을 닫지 말고 잠시만 기다려 주세요.'
      : view.state === 'fail'
        ? view.text
        : view.r.state === 'done'
          ? `${koDay(view.r.activeUntil)}까지 쓸 수 있어요${view.r.card ? ` · ${view.r.card}` : ''}. 다음 결제는 그날 저절로 돼요.`
          : view.r.state === 'card_changed'
            ? `다음 결제부터 ${view.r.card || '새 카드'}로 돼요.`
            : view.r.message || '설정 › 요금제 · 결제에서 다시 확인해 주세요.'
  const ok = view.state === 'result' && (view.r.state === 'done' || view.r.state === 'card_changed' || view.r.state === 'not_needed')

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-5" data-testid="billing-return" data-state={view.state === 'result' ? view.r.state : view.state}>
      <PageHeader title="요금제 · 결제" />
      <section className="rounded-(--radius-panel) border border-slate-200 bg-white p-5">
        <p className={`t-section break-keep ${view.state === 'fail' || (view.state === 'result' && !ok && view.r.state !== 'pending') ? 'text-danger-700' : 'text-slate-900'}`} data-testid="billing-return-title">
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
              {ok ? '오늘 화면으로' : '다시 해 보기'}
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
