/**
 * 계약 완료 확인 시트 (D-122) — 어디서 '계약 완료' 를 누르든 이 한 장.
 *
 * 영업 보드 · 업체 상세(영업 · 계약 단계) · 상품·제안의 '계약 완료로' 가 모두 이 시트를 연다.
 * 이미 아는 것(제안 상품 · 예상 수임료 · 소개한 사람 · 계약 경로 · 월납)으로 채워 두고, 사람이 확인해 누른다.
 * 누르면 계약 정보 · 수금 항목(받을 날 · 영업자) · 보험 · 업무 시작까지 한 번에 저장된다(salesContract).
 */
import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { WonInput } from '../ui/WonInput'
import { formatKrw } from '../../lib/format'
import { forgetDraft, keepDraft, keptDraft } from '../../lib/useSessionDraft'
import { addDaysLocal } from '../../services/clientOpsNextAction'
import { yearNote, fundedFrom, isFundedLine, isGrantLine, isSuccessLine, monthlyPlanOf, dropLostOptions, withOption, type ContractCloseDraft } from '../../services/salesContract'
import { addYm, dayWord, dueIn, monthlyLabel, newMonthlyId, nextFirst } from '../../services/monthlyFee'
import { fundingFactsOf } from '../../services/feeStatus'
import { todayLocalDate } from '../../lib/appClock'
import { EverySelect, MonthDaySelect } from '../ops/MonthlyFees'
import { EVERY, EVERY_WORD, everyOf, everyOfLine, withEvery } from '../../services/feeEvery'
import { contractWorks, halfLines, wholeLines, workNameKey } from '../../services/contractWork'
import { offerFeeText } from '../../services/offerSheet'
import { ensureWorkItems } from '../../services/customServiceService'
import { errorText } from '../../lib/errorText'
import { startableServices } from '../../content/clientOpsCatalog'
import { CONTRACT_KIND_LABEL, CONTRACT_KIND_ORDER, isCustomServiceKey, type ClientOpsRecord } from '../../types/clientOps'
import { useCustomerAudience } from '../../config/customerAudience'
import { LastOrderPick, useLastOrders } from '../ops/LastOrderPick'
import { WorkSpans } from './WorkSpans'

const inputCls = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 text-[1rem] text-slate-900 focus:border-brand-500 focus:outline-none'
const chip = (on: boolean) =>
  `tap t-sub rounded-full border px-3 py-1.5 font-semibold ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-300'}`

/**
 * D-1063 적던 계약 — 뒤로가기 · ✕ 한 번에 고친 금액과 더한 줄이 사라지지 않게 이 탭에 남긴다(저장하면 지운다).
 * 바탕(제안 · 금액 · 시작할 일)이 그 사이 달라졌으면 옛 줄을 되살리지 않는다. 날짜는 여는 날마다 달라지니 견주지 않는다.
 */
interface KeptClose { base: string; d: ContractCloseDraft; rateText: string }
const keptKey = (id: string) => `axmvp.draft.close.${id}`
const baseOf = (d: ContractCloseDraft) => JSON.stringify([d.lines.map((l) => [l.label, l.amount, l.monthly ? everyOf(l.monthly.id) : 0]), d.services, (d.works ?? []).map((w) => [w.name, w.on, w.state]), d.kind, d.agentName, d.agentRatePct, d.more ?? false, (d.options ?? []).map((o) => [o.name, o.fee, everyOfLine(o), o.scope]), d.half ?? false])
/** 견주는 것은 사람이 고칠 수 있는 칸 전부 */
const formOf = (d: ContractCloseDraft, rateText: string) => JSON.stringify([d, rateText])

/** 석 달 · 반년 · 해마다 받는 돈을 처음 받는 달로 고를 수 있는 달 — 계약 뒤 첫 받는 날부터 열여덟 달 */
function firstMonthsOf(d: ContractCloseDraft, l: ContractCloseDraft['lines'][number], today: string): string[] {
  const from = d.dueFrom || d.signedAt
  const auto = nextFirst(from > today ? from : today, l.monthly?.day ?? 31)
  return Array.from({ length: 18 }, (_, i) => addYm(auto, i))
}
const firstPickOf = (d: ContractCloseDraft, l: ContractCloseDraft['lines'][number], today: string): string => {
  const list = firstMonthsOf(d, l, today)
  return l.monthly?.first && list.includes(l.monthly.first) ? l.monthly.first : list[0]
}

/** 매달 줄 아래 한 줄 — 언제부터 몇 번인지(계약 기간을 고르면 그 끝까지) */
function monthlyLineText(d: ContractCloseDraft, l: ContractCloseDraft['lines'][number], today: string): string {
  const p = monthlyPlanOf(d, l, today)
  const every = everyOf(l.monthly?.id)
  if (!p) return l.monthly?.day ? `${every === 1 ? '한 달' : '한 번'} 금액을 적으세요` : '며칠에 받는지 고르세요'
  if (p.count === 0) return '계약이 끝나기 전에 받는 날이 없어요 — 계약 기간을 고르세요'
  const first = dueIn(p.first, p.day)
  return `${Number(first.slice(5, 7))}월 ${Number(first.slice(8, 10))}일${every > 1 ? `(${monthlyLabel('', first, p.prev, every).trim()})` : ''}부터 ${every === 1 ? `매달 ${dayWord(p.day)}` : EVERY_WORD[every]} · ${p.count}번 · 모두 ${formatKrw(p.amount * p.count)}`
}

export function ContractCloseSheet({
  record,
  draft: initial,
  onSubmit,
  onStageOnly,
  onClose,
}: {
  record: ClientOpsRecord
  draft: ContractCloseDraft
  /** 저장 — 됐으면 true(시트를 닫는다) */
  onSubmit: (d: ContractCloseDraft) => Promise<boolean>
  /** 주면 '단계만 옮기기' 단추가 붙는다(수금 · 계약 정보는 나중에) */
  onStageOnly?: () => Promise<boolean>
  onClose: () => void
}) {
  // D-650 고객 계정 — 영업자 · 수수료 칸을 보이지 않고 저장에도 넣지 않는다(영업자 정산 화면이 고객에게 닫혀 있다 · D-562)
  const customer = useCustomerAudience()
  const [first] = useState(() => ({ d: customer ? { ...initial, agentName: '', agentRatePct: null } : initial, rateText: customer || initial.agentRatePct === null ? '' : String(initial.agentRatePct) }))
  const [kept] = useState(() => {
    const k = keptDraft<KeptClose>(keptKey(record.id))
    return k && k.base === baseOf(first.d) ? k : null
  })
  const [d, setD] = useState<ContractCloseDraft>(() => kept?.d ?? first.d)
  const [rateText, setRateText] = useState(() => kept?.rateText ?? first.rateText)
  /** 적던 것을 이어 연 것인가 — [처음 것으로] 를 누르면 내려간다 */
  const [resumed, setResumed] = useState(kept !== null)
  const dirty = formOf(d, rateText) !== formOf(first.d, first.rateText)
  useEffect(() => {
    if (dirty) keepDraft(keptKey(record.id), { base: baseOf(first.d), d, rateText })
    else forgetDraft(keptKey(record.id))
  }, [dirty, d, rateText, first, record.id])
  const [busy, setBusy] = useState(false)
  const today = todayLocalDate()
  // D-1019 매달 받는 돈은 따로 센다 — '합계 500만원 + 매달 30만원'
  const total = d.lines.reduce((s, l) => s + (l.monthly ? 0 : (l.amount ?? 0)), 0)
  const each = EVERY.map((e) => [e, d.lines.reduce((s, l) => s + (l.monthly && everyOf(l.monthly.id) === e ? (l.amount ?? 0) : 0), 0)] as const).filter(([, n]) => n > 0)
  const monthlyAll = d.lines.reduce((s, l) => { const p = monthlyPlanOf(d, l, today); return s + (p ? p.amount * p.count : 0) }, 0)
  const wantsIns = d.kind === 'insurance' || d.kind === 'mixed'
  const agentTotal = d.agentRatePct ? Math.round(((total + monthlyAll) * d.agentRatePct) / 100) : 0
  // D-188: 팀장 화면은 기본 6종 대신 팀장이 상품표에서 고른 업무 항목에서 시작할 것을 고른다
  // D-1013 제안한 일은 works 칩이 맡는다 — 같은 항목을 두 번 보이지 않는다
  const works = d.works
  /** 이번 계약이 시작되는 날 — 추가 계약은 계약일 칸에 처음 계약한 날이 그대로 있어 오늘로 센다 */
  const from = d.dueFrom || fundedFrom(d, record.contract.signedAt, today)
  /** 이 계약일보다 먼저 들어온 정책자금의 마지막 날 — 그 돈은 이 계약의 성공보수로 세지 않는다(없으면 '') */
  const cameBefore = (fundingFactsOf(record.fundingApplications).rows ?? []).map((r) => r.on).filter((on) => on && on < from).sort().at(-1) ?? ''
  const startable = startableServices(record.services).filter((s) => !works?.some((w) => w.key === s.key))
  const [newWork, setNewWork] = useState('')
  const [allWorks, setAllWorks] = useState(false)
  // 계약할 일이 정해져 있으면 다른 업체와 쓰던 항목은 접어 둔다(고른 것은 늘 보임)
  const shownStartable = !works || works.length === 0 || allWorks || startable.length <= 3 ? startable : startable.filter((s) => d.services.includes(s.key))
  const anyWork = d.services.length > 0 || !!works?.some((w) => w.on || w.state === 'running')
  // D-1056 지난번 다른 고객에게 하던 순서 — 켜 둔 업무 가운데 적어 둔 것이 있는 것만
  const orders = useLastOrders(record, [...d.services, ...(works ?? []).flatMap((w) => (w.key && w.on && w.state !== 'running' ? [w.key] : []))])
  const [withOrder, setWithOrder] = useState(true)
  const [err, setErr] = useState('')

  const run = async (fn: () => Promise<boolean>) => {
    if (busy) return
    setBusy(true)
    setErr('')
    let ok = false
    try {
      ok = await fn()
    } catch (cause) {
      setErr(errorText(cause, '저장하지 못했어요. 적은 것은 그대로 있으니 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
    if (ok) {
      forgetDraft(keptKey(record.id))
      onClose()
    }
  }
  /** D-1013 켜 둔 일 가운데 업무 항목에 없는 것은 먼저 만들고(이름만) 그 열쇠로 저장한다 — 못 만들면 저장하지 않고 창에 남는다 */
  const save = async (): Promise<boolean> => {
    // D-1019 매달 받는 돈은 금액 · 받는 날을 골라야 달마다 줄이 생긴다 — 말없이 빠뜨리지 않는다
    const half = d.lines.find((l) => l.monthly && !monthlyPlanOf(d, l, today))
    if (half) {
      setErr(`${EVERY_WORD[everyOf(half.monthly?.id)]} 받는 돈${half.label.trim() ? `(${half.label.trim()})` : ''}의 ${half.amount ? '받는 날' : everyOf(half.monthly?.id) === 1 ? '한 달 금액' : '한 번 금액'}을 정해 주세요.`)
      return false
    }
    const none = d.lines.find((l) => monthlyPlanOf(d, l, today)?.count === 0)
    if (none) {
      setErr(`${EVERY_WORD[everyOf(none.monthly?.id)]} 받는 돈 — 적혀 있는 계약 끝보다 뒤에 첫 받는 날이 와요. 계약 기간을 고르거나 받는 날을 바꿔 주세요.`)
      return false
    }
    let next = customer ? { ...d, agentName: '', agentRatePct: null } : d
    // 적어 두고 [더하기] 를 안 누른 일도 같이 시작한다(말없이 빠지지 않게)
    if (works && newWork.trim()) next = withWork(next)
    // 새 이름은 만들고 · 직접 만든 항목은 그 사이 다른 기기에서 내렸으면 되살린다
    const fresh = (next.works ?? []).filter((w) => w.on && (!w.key || isCustomServiceKey(w.key))).map((w) => w.name)
    if (fresh.length > 0) {
      let keys: Awaited<ReturnType<typeof ensureWorkItems>>
      try {
        keys = await ensureWorkItems(record.workspaceId ?? null, fresh)
      } catch (cause) {
        setErr(errorText(cause, '업무 항목을 만들지 못해 아직 저장하지 않았어요. 다시 누르거나, 시작할 업무를 끄고 저장해 주세요.'))
        return false
      }
      next = { ...next, works: (next.works ?? []).map((w) => ({ ...w, key: keys.get(w.name) ?? w.key })) }
    }
    if (withOrder && orders.length) next = { ...next, orders }
    return onSubmit(next)
  }
  const withWork = (cur: ContractCloseDraft): ContractCloseDraft => {
    const [w] = contractWorks(record, [{ name: newWork.slice(0, 40) }], { again: true })
    if (!w) return cur
    const same = (x: { name: string }) => workNameKey(x.name) === workNameKey(w.name)
    const list = cur.works ?? []
    return { ...cur, works: list.some(same) ? list.map((x) => (same(x) ? { ...x, on: true } : x)) : [...list, w] }
  }
  const addWork = () => {
    setD(withWork)
    setNewWork('')
  }
  const setHalf = (half: boolean) =>
    setD((cur) => (half === !!cur.half ? cur : half ? { ...cur, half: true, whole: cur.lines, lines: halfLines(cur.lines) } : { ...cur, half: false, lines: cur.whole ?? wholeLines(cur.lines), whole: undefined }))
  /** 줄을 고치면 나누기 전 줄은 버린다 — 되돌릴 때 고친 금액 · 더한 줄이 말없이 사라지지 않게 */
  const setLines = (edit: (lines: ContractCloseDraft['lines']) => ContractCloseDraft['lines']) => {
    setErr('')
    setD((cur) => dropLostOptions({ ...cur, whole: undefined, lines: edit(cur.lines) }))
  }
  const setLine = (i: number, patch: Partial<ContractCloseDraft['lines'][number]>) => setLines((lines) => lines.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  return (
    <BottomSheet
      title={`${record.companyName} — 계약 완료`}
      onClose={onClose}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          {/* 저장 단추 바로 위 — 아래까지 내려가 누른 사람에게도 보이게 */}
          {err && (
            <p role="alert" className="t-sub w-full font-semibold break-keep text-danger-700" data-testid="contract-close-error">
              {err}
            </p>
          )}
          <Button onClick={onClose} disabled={busy}>
            취소
          </Button>
          {onStageOnly && (
            <Button variant="secondary" onClick={() => void run(onStageOnly)} disabled={busy} data-testid="contract-close-stage-only">
              단계만 옮기기
            </Button>
          )}
          <Button variant="primary" onClick={() => void run(save)} disabled={busy} data-testid="contract-close-save">
            {busy ? '저장 중…' : '계약 완료로 저장'}
          </Button>
        </div>
      }
    >
      <fieldset disabled={busy} data-testid="contract-close" className="flex min-w-0 flex-col gap-4">
        <p className="t-sub break-keep text-slate-600">
          {resumed ? (
            <span className="mb-1 flex flex-wrap items-center gap-x-2" data-testid="contract-close-resumed">
              <b className="font-semibold text-slate-900">지난번에 적던 것을 이어서 열었어요.</b>
              <button
                type="button"
                onClick={() => {
                  setD(first.d)
                  setRateText(first.rateText)
                  setResumed(false)
                }}
                className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline sm:min-h-0"
                data-testid="contract-close-restart"
              >
                처음 것으로
              </button>
            </span>
          ) : null}
          아는 것으로 채워 두었습니다. 확인하고 저장하면 계약 정보 · 수금 항목{customer ? '' : ' · 영업자 수수료'} · 업무 시작까지 한 번에 들어갑니다.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <label className="t-sub font-medium text-slate-700">
            계약일
            <input type="date" value={d.signedAt} onChange={(e) => setD({ ...d, signedAt: e.target.value })} className={inputCls} />
          </label>
          <label className="t-sub font-medium text-slate-700">
            받을 날
            <input type="date" aria-label="받을 날" value={d.dueDate} onChange={(e) => setD({ ...d, dueDate: e.target.value })} className={inputCls} />
          </label>
        </div>
        <div className="-mt-2 flex flex-wrap gap-1.5">
          {[7, 14, 30].map((n) => (
            <button key={n} type="button" onClick={() => setD({ ...d, dueDate: addDaysLocal(from || d.dueDate, n) })} className={chip(false)}>
              {d.dueFrom || from !== d.signedAt ? '오늘부터' : '계약'} {n}일 뒤
            </button>
          ))}
        </div>

        <fieldset>
          <legend className="t-sub font-medium text-slate-700">계약 방식</legend>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {CONTRACT_KIND_ORDER.map((k) => (
              <button key={k} type="button" aria-pressed={d.kind === k} onClick={() => setD({ ...d, kind: d.kind === k ? '' : k })} className={chip(d.kind === k)}>
                {CONTRACT_KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </fieldset>

        {/* D-684 계약 기간 — 고르면 끝나는 날이 계약 칸에 들어가 끝나기 30일 전 재계약 줄이 뜬다(고르지 않아도 된다) */}
        <fieldset data-testid="contract-close-term">
          <legend className="t-sub font-medium text-slate-700">
            계약 기간 <span className="font-normal text-slate-500">{record.contract.endsAt ? `(지금 ${record.contract.endsAt}까지)` : '(있으면)'}</span>
          </legend>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {[0, 1, 2].map((n) => (
              <button key={n} type="button" aria-pressed={(d.termYears ?? 0) === n} data-years={n} onClick={() => setD({ ...d, termYears: n })} className={chip((d.termYears ?? 0) === n)}>
                {n === 0 ? (record.contract.endsAt ? '그대로' : '정하지 않음') : `${n}년`}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="t-sub font-medium text-slate-700">받을 돈 (수금 항목)</legend>
          {[...(d.notes ?? []), yearNote(d)].filter(Boolean).map((n) => (
            <p key={n} className="t-sub mt-1 break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="contract-close-note">
              {n}
            </p>
          ))}
          {/* D-1119 제안서에 '원하시면' 으로 적은 일 — 하기로 하신 것만 켠다 */}
          {!!d.options?.length && (
            <div className="mt-1.5 flex flex-col gap-1.5" data-testid="contract-close-options">
              <span className="t-sub break-keep text-slate-700">'원하시면' 으로 제안한 일 — 하기로 하셨으면 켜세요</span>
              <div className="flex flex-wrap gap-1.5">
                {d.options.map((o) => (
                  <button
                    key={o.name}
                    type="button"
                    aria-pressed={o.on}
                    onClick={() => {
                      setErr('')
                      setD((cur) => withOption(record, cur, o.name))
                    }}
                    className={`${chip(o.on)} min-h-10 max-w-full text-left break-keep [overflow-wrap:anywhere]`}
                  >
                    {o.on ? '✓ ' : ''}{o.name} · {offerFeeText(o.fee, o)}
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* D-1013 받는 때 — 계약하고 한 번에 · 계약할 때 절반 · 마칠 때 절반(잔금은 그 일을 끝내면 '받을 때가 됐나요?' 를 묻는다) */}
          {works && (total > 0 || d.half) && (
            <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="contract-close-half">
              {[false, true].map((h) => (
                <button key={String(h)} type="button" aria-pressed={!!d.half === h} onClick={() => setHalf(h)} className={chip(!!d.half === h)}>
                  {h ? '절반은 마칠 때' : '계약하고 한 번에'}
                </button>
              ))}
            </div>
          )}
          {d.lines.map((l, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2">
              <label className="t-meta min-w-0 flex-[1_1_10rem] text-slate-500">
                무엇
                <input value={l.label} aria-label={`수금 항목 ${i + 1} 이름`} onChange={(e) => setLine(i, { label: e.target.value })} className={inputCls} />
              </label>
              <label className="t-meta w-36 text-slate-500">
                {!l.monthly ? '금액(원)' : everyOf(l.monthly.id) === 1 ? '한 달 금액(원)' : '한 번 금액(원)'}
                <WonInput
                  value={l.amount}
                  showRead
                  aria-label={`수금 항목 ${i + 1} 금액`}
                  onValue={(amount) => setLine(i, { amount })}
                  className={`${inputCls} text-right tabular-nums`}
                />
              </label>
              {d.lines.length > 1 && (
                <button type="button" onClick={() => setLines((lines) => lines.filter((_, j) => j !== i))} className="tap mb-1 inline-flex items-center gap-1 rounded-(--radius-control) px-2 text-[0.875rem] text-slate-500 hover:bg-slate-100">
                  <X aria-hidden="true" className="size-4" /> 빼기
                </button>
              )}
              {/* D-1064 성공보수를 계약금과 같은 날 받을 돈으로 넣지 않게 — 자금이 들어와야 받을 돈이 된다 */}
              {!l.onDone && !l.monthly && isSuccessLine(l) && (
                <div className="flex w-full flex-wrap items-center gap-2" data-testid="contract-close-funded">
                  <button type="button" aria-pressed={isFundedLine(l)} onClick={() => setLine(i, { funded: !isFundedLine(l) })} className={`${chip(isFundedLine(l))} min-h-10`}>
                    {isGrantLine(l) ? '지원금이 들어온 뒤 받아요' : '자금이 들어온 뒤 받아요'}
                  </button>
                  <span className="t-meta break-keep text-slate-600">
                    {!isFundedLine(l)
                      ? '위에서 고른 받을 날에 받을 돈으로 들어가요'
                      : isGrantLine(l)
                        ? '지원금이 들어오면 수금 탭에서 [조건 충족됨] 을 눌러 주세요 — 그때 받을 돈이 돼요'
                        : cameBefore
                          ? `정책자금 실제 입금액을 적으면 그때 받을 돈이 돼요 — ${Number(cameBefore.slice(5, 7))}/${Number(cameBefore.slice(8, 10))}에 이미 들어온 돈은 빼고 이번 계약부터 세요`
                          : '정책자금 실제 입금액을 적으면 그때 받을 돈이 돼요'}
                  </span>
                </div>
              )}
              {!l.onDone && !isFundedLine(l) && (
                <div className="flex w-full flex-wrap items-center gap-2" data-testid="contract-close-monthly">
                  <button type="button" aria-pressed={!!l.monthly} onClick={() => setLine(i, { monthly: l.monthly ? undefined : { id: newMonthlyId(), day: null } })} className={`${chip(!!l.monthly)} min-h-10`}>
                    {EVERY_WORD[everyOf(l.monthly?.id)]} 받아요
                  </button>
                  {l.monthly && (
                    <>
                      <EverySelect value={everyOf(l.monthly.id)} label={`수금 항목 ${i + 1} 얼마마다`} onChange={(e) => setLine(i, { monthly: { ...l.monthly, id: withEvery(l.monthly?.id ?? newMonthlyId(), e), day: l.monthly?.day ?? null } })} />
                      {everyOf(l.monthly.id) > 1 && (
                        <select aria-label={`수금 항목 ${i + 1} 처음 받는 달`} value={firstPickOf(d, l, today)} onChange={(e) => setLine(i, { monthly: { ...l.monthly, id: l.monthly?.id ?? newMonthlyId(), day: l.monthly?.day ?? null, first: e.target.value } })} className="tap t-body min-h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2" data-testid="contract-close-first">
                          {firstMonthsOf(d, l, today).map((ym) => (
                            <option key={ym} value={ym}>
                              {`${ym.slice(0, 4) === today.slice(0, 4) ? '' : `${ym.slice(0, 4)}년 `}${Number(ym.slice(5, 7))}월`}부터
                            </option>
                          ))}
                        </select>
                      )}
                      <MonthDaySelect label={`수금 항목 ${i + 1} 매달 받는 날`} value={l.monthly.day} onChange={(day) => setLine(i, { monthly: { ...l.monthly, id: l.monthly?.id ?? newMonthlyId(), day } })} />
                      <span className="t-meta break-keep text-slate-600" data-testid="contract-close-monthly-plan">
                        {monthlyLineText(d, l, today)}
                      </span>
                    </>
                  )}
                </div>
              )}
              {l.onDone && (
                <p className="t-meta w-full text-slate-500" data-testid="contract-close-ondone">
                  {l.work && works?.some((w) => workNameKey(w.name) === workNameKey(l.work ?? '') && (w.on || w.state === 'running'))
                    ? `${l.work} 업무를 완료로 바꾸면 받을 때인지 물어요`
                    : anyWork
                      ? '시작한 업무를 모두 마치면 받을 때인지 물어요'
                      : '시작할 업무가 없어 날짜 없는 받을 돈으로 들어가요 — 수금 탭에서 받을 날을 적으세요'}
                </p>
              )}
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button type="button" onClick={() => setLines((lines) => [...lines, { label: '', amount: null }])} className="tap t-sub inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline">
              <Plus aria-hidden="true" className="size-4" /> 항목 더하기
            </button>
            <span className="t-sub font-semibold text-slate-800 tabular-nums">합계 {[total > 0 || each.length === 0 ? formatKrw(total) : '', ...each.map(([e, n]) => `${EVERY_WORD[e]} ${formatKrw(n)}`)].filter(Boolean).join(' + ')}</span>
          </div>
        </fieldset>

        {!customer && <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3" data-testid="contract-close-agent">
          <label className="t-sub font-medium text-slate-700">
            영업자(소개한 사람)
            <input value={d.agentName} onChange={(e) => setD({ ...d, agentName: e.target.value })} placeholder="없으면 비워 두세요" className={inputCls} />
          </label>
          <label className="t-sub font-medium text-slate-700">
            수수료 %
            <input
              value={rateText}
              inputMode="decimal"
              aria-label="영업자 수수료율"
              onChange={(e) => {
                // D-125: 글자는 적은 그대로 둔다 — 숫자로 바꿔 되돌리면 '3.' 의 점이 사라져 3.3% 를 칠 수 없었다
                const t = e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
                setRateText(t)
                const n = parseFloat(t)
                setD({ ...d, agentRatePct: Number.isFinite(n) ? Math.min(100, n) : null })
              }}
              className={`${inputCls} text-right`}
            />
          </label>
        </div>}
        {!customer && agentTotal > 0 && d.agentName.trim() !== '' && (
          <p className="t-meta -mt-2 text-slate-500">
            {d.agentName} 몫 {formatKrw(agentTotal)} — 고객이 입금하면 영업자 정산의 '지금 줄 돈' 으로 갑니다.
          </p>
        )}

        {wantsIns && (
          <label className="t-sub font-medium text-slate-700">
            월납 보험료(원)
            <WonInput
              value={d.monthlyPremium}
              aria-label="월납 보험료"
              onValue={(monthlyPremium) => setD({ ...d, monthlyPremium })}
              className={`${inputCls} text-right tabular-nums`}
            />
          </label>
        )}

        {(startable.length > 0 || works) && (
          <fieldset data-testid="contract-close-works">
            <legend className="t-sub font-medium text-slate-700">시작할 업무</legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(works ?? []).map((w) =>
                w.state === 'running' ? (
                  <span key={w.name} className="t-sub inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-500">
                    {w.name} · 이미 진행 중
                  </span>
                ) : (
                  <button
                    key={w.name}
                    type="button"
                    aria-pressed={w.on}
                    data-work-state={w.state}
                    onClick={() => setD({ ...d, works: (works ?? []).map((x) => (x.name === w.name ? { ...x, on: !x.on } : x)) })}
                    className={`${chip(w.on)} max-w-full text-left break-keep [overflow-wrap:anywhere]`}
                  >
                    {w.name}
                    {w.state === 'done' ? ' · 다시 시작' : ''}
                  </button>
                ),
              )}
              {shownStartable.map((s) => {
                const on = d.services.includes(s.key)
                return (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setD({ ...d, services: on ? d.services.filter((k) => k !== s.key) : [...d.services, s.key] })}
                    className={chip(on)}
                  >
                    {s.shortLabel}
                  </button>
                )
              })}
              {shownStartable.length < startable.length && (
                <button type="button" onClick={() => setAllWorks(true)} className={chip(false)} data-testid="contract-close-moreworks">
                  내 업무 항목 {startable.length - shownStartable.length}개 더 보기
                </button>
              )}
            </div>
            {works && (
              <div className="mt-2 flex items-end gap-2">
                <label className="t-meta min-w-0 flex-1 text-slate-500">
                  다른 일도 시작하면
                  <input
                    value={newWork}
                    maxLength={40}
                    onChange={(e) => setNewWork(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
                      e.preventDefault()
                      addWork()
                    }}
                    placeholder="예: 경영 자문"
                    aria-label="시작할 업무 직접 적기"
                    className={inputCls}
                  />
                </label>
                <Button onClick={addWork} disabled={!newWork.trim()} data-testid="contract-close-addwork">
                  더하기
                </Button>
              </div>
            )}
            <LastOrderPick orders={orders} nameOf={(k) => works?.find((w) => w.key === k)?.name ?? startable.find((s) => s.key === k)?.shortLabel ?? '업무'} on={withOrder} onChange={setWithOrder} />
            <p className="t-meta mt-1 break-keep text-slate-500">
              고른 업무는 {works ? '업무 탭에 ' : ''}'진행 중' 으로 시작합니다.{works?.some((w) => w.on && !w.key) ? ' 처음 쓰는 이름은 내 업무 항목에도 생겨요.' : ''}
            </p>
            <WorkSpans record={record} d={d} today={today} onSpans={(spans) => setD({ ...d, spans })} />
          </fieldset>
        )}
      </fieldset>
    </BottomSheet>
  )
}
