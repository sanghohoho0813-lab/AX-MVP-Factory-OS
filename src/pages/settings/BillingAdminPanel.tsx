/**
 * D-749 설정 › 작업공간 '요금제 · 결제(구독 고객)' — 대표(운영자)만 보인다. 서버 0040 전이면 칸이 없다.
 *
 *  - 맨 위 한 줄(지금 상태) + 큰 단추 하나([결제 받기 켜기] / [끄기]). 켤 때만 한 번 더 묻는다.
 *  - 서버 준비(토스 키 두 개 · 서버 비밀값 · DB 해시) — 넷 다 '있음' 이어야 고객이 카드를 등록할 수 있다(값은 보이지 않는다).
 *  - '기간이 끝나면 읽기만' 은 따로 켠다 — 켜기 전에 바로 읽기만이 될 고객 수를 알려 준다.
 *  - 요금 · 결제 기간 AI 한도 · 구독 고객 목록(상태 · 기간 · 받은 돈) · [지금 정기 결제 돌리기](예약이 꺼져 있는 동안)는 접어 둔 칸에서.
 *  - 그 고객의 업체 · 서류 · 기록은 여기서도 보이지 않는다(계정 · 결제 상태만).
 *  - D-750 무료 기간 설문 — 답하면 늘려 줄 날 수(0 = 끔) · 답 목록(이메일 · 고른 것 · 바라는 점 · 때). 0041 전이면 판이 없다.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Panel } from '../../components/ui/Panel'
import { Button } from '../../components/ui/Button'
import { ConfirmModal } from '../../components/ui/ConfirmModal'
import { useToast } from '../../components/ui/toastContext'
import {
  adminCustomerLine,
  loadBillingAdmin,
  loadBillingServer,
  runRenewalsNow,
  saveBillingAdmin,
  won,
  wouldLockCount,
  type BillingAdmin,
  type BillingServer,
} from '../../services/billing'
import { koDay } from '../../services/aiAccess'
import { loadSurveyAdmin, saveSurveyDays, surveyAnswerLine, type SurveyAdmin } from '../../services/trialSurvey'

const inputCls = 'mt-1 min-h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 text-[1rem] text-slate-900 focus:border-brand-500 focus:outline-none'

export function BillingAdminPanel({ focus = false }: { focus?: boolean }) {
  const toast = useToast()
  const [a, setA] = useState<BillingAdmin | null>(null)
  const [server, setServer] = useState<BillingServer | null>(null)
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState<'' | 'enable' | 'enforce'>('')
  const [price, setPrice] = useState('')
  const [units, setUnits] = useState('')
  const [renew, setRenew] = useState('')
  const [survey, setSurvey] = useState<SurveyAdmin | null>(null)
  const [surveyDays, setSurveyDays] = useState('')
  const ref = useRef<HTMLDivElement>(null)

  const read = useCallback(async () => {
    const next = await loadBillingAdmin()
    setA(next)
    if (next) {
      setPrice(String(next.config.price))
      setUnits(next.config.monthlyUnits === null ? '' : String(next.config.monthlyUnits))
      setServer(await loadBillingServer())
      // D-750 무료 기간 설문(0041 뒤에만 — 없으면 판을 그리지 않는다)
      const sv = await loadSurveyAdmin()
      setSurvey(sv)
      if (sv) setSurveyDays(String(sv.days))
    }
  }, [])
  useEffect(() => {
    void read()
  }, [read])
  useEffect(() => {
    if (focus && a) ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [focus, a])
  if (!a) return null

  const c = a.config
  const save = async (patch: Partial<{ enabled: boolean; enforce: boolean; price: number; monthlyUnits: number | null }>, done: string) => {
    setBusy(true)
    try {
      const next = await saveBillingAdmin({ enabled: c.enabled, enforce: c.enforce, price: c.price, monthlyUnits: c.monthlyUnits, ...patch })
      setA(next)
      toast.showToast(done)
    } catch (e) {
      toast.showToast(e instanceof Error ? e.message : '저장하지 못했어요.')
    } finally {
      setBusy(false)
      setAsk('')
    }
  }
  const ready = !!server?.ready && c.secretSet
  const lockN = wouldLockCount(a)
  const priceNum = Number(price)
  const unitsNum = units.trim() === '' ? null : Number(units)
  const dirty = priceNum !== c.price || unitsNum !== c.monthlyUnits
  const validPrice = Number.isInteger(priceNum) && priceNum >= 100 && priceNum <= 10_000_000
  const validUnits = unitsNum === null || (Number.isInteger(unitsNum) && unitsNum >= 0 && unitsNum <= 1_000_000)
  const yes = (v: boolean) => (v ? '있음' : '없음')

  return (
    <div ref={ref} id="billing-admin" className="scroll-mt-20" data-testid="billing-admin" data-enabled={c.enabled ? '1' : '0'} data-enforce={c.enforce ? '1' : '0'} data-guide="fn-billing-admin">
      <Panel title="요금제 · 결제(구독 고객)">
        <p className="text-[1rem] break-keep text-slate-800" data-testid="billing-admin-summary">
          결제 받기 {c.enabled ? '켜짐' : '꺼짐'} · 기간이 끝나면 읽기만 {c.enforce ? '켜짐' : '꺼짐'} · {c.planName} 월 {won(c.price)} · 무료 {a.trialDays}일
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {c.enabled ? (
            <Button variant="secondary" onClick={() => void save({ enabled: false, enforce: false }, c.enforce ? '결제 받기 · 읽기만을 껐어요. 이미 결제한 기간은 그대로예요.' : '결제 받기를 껐어요. 이미 결제한 기간은 그대로예요.')} disabled={busy} data-testid="billing-admin-toggle" data-action="off">
              결제 받기 끄기
            </Button>
          ) : (
            <Button variant="primary" onClick={() => setAsk('enable')} disabled={busy || !ready} data-testid="billing-admin-toggle" data-action="on">
              결제 받기 켜기
            </Button>
          )}
          {server?.mode && <span className="t-meta rounded-full border border-slate-200 px-2 py-0.5 text-slate-600">{server.mode === 'test' ? '시험 키' : '실제 키'}</span>}
        </div>
        <p className="mt-2 text-[0.9375rem] break-keep text-slate-600" data-testid="billing-admin-server">
          서버 준비 — 토스 키 {yes(!!server?.ready)} · 서버 비밀값 해시(DB) {yes(c.secretSet)}
          {!ready && ' · 둘 다 있음이어야 켤 수 있어요'}
        </p>

        <details className="mt-4 border-t border-slate-100 pt-3" data-testid="billing-admin-enforce">
          <summary className="sum-chev cursor-pointer text-[0.9375rem] font-semibold text-slate-800">기간이 끝나면 읽기만 — {c.enforce ? '켜짐' : '꺼짐'}</summary>
          <p className="mt-2 text-[0.9375rem] break-keep text-slate-700">
            켜면 무료 · 결제 기간이 끝난 구독 고객은 보기 · 내려받기만 돼요(새로 적기 · 고치기 · 올리기 · AI 는 멈춤). 결제하면 바로 다시 써요. 대표님 · 내부 팀장은 상관없어요.
          </p>
          {c.enforce ? (
            <Button variant="secondary" className="mt-3" onClick={() => void save({ enforce: false }, '읽기만을 껐어요 — 기간이 끝난 고객도 다시 쓸 수 있어요.')} disabled={busy} data-testid="billing-admin-enforce-toggle" data-action="off">
              읽기만 끄기
            </Button>
          ) : (
            <Button variant="secondary" className="mt-3" onClick={() => setAsk('enforce')} disabled={busy || !c.enabled} data-testid="billing-admin-enforce-toggle" data-action="on">
              읽기만 켜기
            </Button>
          )}
          {!c.enabled && !c.enforce && (
            <p className="mt-2 text-[0.9375rem] break-keep text-slate-600" data-testid="billing-admin-enforce-needs">결제 받기를 먼저 켜야 켤 수 있어요(결제할 길 없이 잠그지 않게).</p>
          )}
        </details>

        <details className="mt-3 border-t border-slate-100 pt-3" data-testid="billing-admin-price">
          <summary className="sum-chev cursor-pointer text-[0.9375rem] font-semibold text-slate-800">요금 · 결제 기간 AI 한도 바꾸기</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-[0.9375rem] text-slate-700">
              월 요금(원)
              <input type="number" inputMode="numeric" min={100} value={price} onChange={(e) => setPrice(e.target.value)} className={inputCls} data-testid="billing-admin-price-input" />
            </label>
            <label className="text-[0.9375rem] text-slate-700">
              결제 기간 월 AI 한도(비우면 그대로)
              <input type="number" inputMode="numeric" min={0} value={units} onChange={(e) => setUnits(e.target.value)} className={inputCls} data-testid="billing-admin-units-input" />
            </label>
          </div>
          <p className="mt-2 text-[0.9375rem] break-keep text-slate-600">바꾼 요금은 다음 결제부터예요. 무료 기간(일)은 위 '가입하면 바로 쓰기' 칸에서 바꿔요.</p>
          <Button variant="secondary" className="mt-3" onClick={() => void save({ price: priceNum, monthlyUnits: unitsNum }, '저장했어요.')} disabled={busy || !dirty || !validPrice || !validUnits} data-testid="billing-admin-save">
            저장
          </Button>
        </details>

        <details className="mt-3 border-t border-slate-100 pt-3" data-testid="billing-admin-customers">
          <summary className="sum-chev cursor-pointer text-[0.9375rem] font-semibold text-slate-800">구독 고객 {a.customers.length}명</summary>
          {a.customers.length === 0 ? (
            <p className="mt-2 text-[0.9375rem] text-slate-600">아직 없어요.</p>
          ) : (
            <ul className="mt-2 flex flex-col divide-y divide-slate-100">
              {a.customers.slice(0, 50).map((x) => (
                <li key={x.email} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 text-[0.9375rem]" data-testid="billing-admin-customer" data-status={x.status}>
                  <span className="min-w-0 font-semibold break-all text-slate-900">{x.email}</span>
                  <span className={x.status === 'past_due' || x.pending ? 'text-danger-700' : 'text-slate-600'}>{adminCustomerLine(x)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button
              variant="secondary"
              onClick={async () => {
                setBusy(true)
                const r = await runRenewalsNow()
                setBusy(false)
                setRenew(r.ok ? `차례 ${r.due}명 · 결제 ${r.done} · 안 됨 ${r.failed} · 확인 중 ${r.pending}` : r.message)
                void read()
              }}
              disabled={busy || !ready || !c.enabled}
              data-testid="billing-admin-renew"
            >
              지금 정기 결제 돌리기
            </Button>
            {renew && <span className="text-[0.9375rem] text-slate-700" data-testid="billing-admin-renew-result">{renew}</span>}
          </div>
          <p className="mt-2 text-[0.9375rem] break-keep text-slate-600">정기 결제 예약은 아직 꺼져 있어요 — 켜기 전까지는 이 단추로 하루 한 번 돌려 주세요(기간 끝 3일 전부터 차례 · 앞당겨 결제해도 기간은 끝에서 이어져요 · 확인 중인 결제도 같이 정리).</p>
        </details>
        {survey && (
          <details className="mt-3 border-t border-slate-100 pt-3" data-testid="survey-admin" data-days={survey.days} data-guide="fn-survey">
            <summary className="sum-chev cursor-pointer text-[0.9375rem] font-semibold text-slate-800">
              무료 기간 설문 — {survey.days > 0 ? `답하면 ${survey.days}일 더` : '꺼짐'} · 답 {survey.count}개
            </summary>
            <p className="mt-2 text-[0.9375rem] break-keep text-slate-700">
              무료 기간 고객이 설문 5개에 답하면 이용 기간이 늘어요(한 사람 한 번 · 결제한 사람은 빼고). 고객 업체 자료는 여기서도 안 보여요.
            </p>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <label className="text-[0.9375rem] text-slate-700">
                늘려 줄 날(0 = 끔 · 30일까지)
                <input type="number" inputMode="numeric" min={0} max={30} value={surveyDays} onChange={(e) => setSurveyDays(e.target.value)} className={`${inputCls} max-w-40`} data-testid="survey-admin-days" />
              </label>
              <Button
                variant="secondary"
                disabled={busy || !/^\d{1,2}$/.test(surveyDays) || Number(surveyDays) > 30 || Number(surveyDays) === survey.days}
                onClick={async () => {
                  setBusy(true)
                  try {
                    const next = await saveSurveyDays(Number(surveyDays))
                    setSurvey(next)
                    toast.showToast(next.days > 0 ? `설문에 답하면 ${next.days}일 더 — 저장했어요.` : '설문을 껐어요.')
                  } catch (e) {
                    toast.showToast(e instanceof Error ? e.message : '저장하지 못했어요.')
                  } finally {
                    setBusy(false)
                  }
                }}
                data-testid="survey-admin-save"
              >
                저장
              </Button>
            </div>
            {survey.items.length > 0 && (
              <ul className="mt-3 flex flex-col divide-y divide-slate-100">
                {survey.items.slice(0, 50).map((x, i) => (
                  <li key={`${x.email}-${i}`} className="py-2 text-[0.9375rem]" data-testid="survey-admin-item">
                    <p className="flex flex-wrap items-baseline gap-x-3">
                      <span className="min-w-0 font-semibold break-all text-slate-900">{x.email}</span>
                      <span className="text-slate-600">{koDay(x.at)}</span>
                    </p>
                    <p className="break-keep text-slate-700">{surveyAnswerLine(x.answers)}</p>
                    {x.answers.wish && <p className="break-keep text-slate-800">“{x.answers.wish}”</p>}
                  </li>
                ))}
              </ul>
            )}
          </details>
        )}
      </Panel>
      <ConfirmModal
        open={ask === 'enable'}
        title="결제 받기를 켤까요?"
        message={`구독 고객 설정 화면에 '요금제 · 결제' 칸이 생겨요 — 카드를 등록하면 바로 월 ${won(c.price)} 이 결제되고(남은 무료 기간은 뒤에 붙음), 한 달마다 다시 결제돼요.`}
        warning={server?.mode === 'live' ? '실제 키예요 — 고객 카드에서 실제로 돈이 빠져나가요.' : '시험 키예요 — 돈은 빠져나가지 않아요.'}
        confirmLabel="켜기"
        busy={busy}
        onConfirm={() => void save({ enabled: true }, '결제 받기를 켰어요.')}
        onCancel={() => setAsk('')}
      />
      <ConfirmModal
        open={ask === 'enforce'}
        title="기간이 끝나면 읽기만을 켤까요?"
        message={`지금 바로 읽기만이 될 구독 고객 ${lockN}명(무료 · 결제 기간이 없거나 끝남). 그분들은 보기 · 내려받기만 되고, 결제하면 바로 다시 써요.`}
        warning="자료는 지워지지 않아요. 언제든 [읽기만 끄기] 로 되돌릴 수 있어요."
        confirmLabel="읽기만 켜기"
        busy={busy}
        onConfirm={() => void save({ enforce: true }, '읽기만을 켰어요.')}
        onCancel={() => setAsk('')}
      />
    </div>
  )
}
