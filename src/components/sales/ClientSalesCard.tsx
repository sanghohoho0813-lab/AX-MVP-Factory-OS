/**
 * 업체 상세 › 영업 (D-114) — 이 업체가 영업 어디쯤 왔는지, 어디서 왔고 무엇에 관심 있는지.
 *
 * 기업컨설팅 OS 의 고객 카드 '기본정보 · 영업 단계' 를 운영 OS 모양으로 옮겼다.
 * 계약 전 업체(잠재고객)는 펼친 채로, 계약 고객은 접어 둔다 — 계약 뒤에는 영업보다 업무 · 수금이 먼저다.
 * 단계는 고르는 순간 저장, 나머지 칸은 '저장' 으로 한 번에.
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { FileText, KanbanSquare, Presentation } from 'lucide-react'
import { Disclosure } from '../ui/primitives'
import { Button } from '../ui/Button'
import { daysInStage, isProspect, salesMoveBlocked, salesStageOf, stageReached, withSalesInfo, withSalesStage } from '../../services/salesPipeline'
import { StopWhyLine } from './StopWhyLine'
import { SALES_INTERESTS, SALES_SOURCES } from '../../content/salesCatalog'
import { formatKrwCompact } from '../../lib/format'
import { SALES_STAGE_LABEL, SALES_STAGE_ORDER, type ClientOpsRecord, type SalesStage } from '../../types/clientOps'

const inputClass = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-800 focus:border-brand-500 focus:outline-none'

interface Draft {
  source: string
  referrer: string
  concern: string
  feeManwon: string
  interests: string[]
}

function draftOf(r: ClientOpsRecord): Draft {
  const s = r.sales
  return {
    source: s?.source ?? '',
    referrer: s?.referrer ?? '',
    concern: s?.concern ?? '',
    feeManwon: s?.expectedFee ? String(Math.round(s.expectedFee / 10_000)) : '',
    interests: s?.interests ?? [],
  }
}

export function ClientSalesCard({
  record,
  onSave,
  onContract,
  onOffer,
  onWhy,
  introducer = '',
}: {
  record: ClientOpsRecord
  /** 저장이 안 됐으면 false — 적던 칸을 그대로 둔다 */
  onSave: (next: ClientOpsRecord) => Promise<boolean>
  /** D-122: '계약 완료' 를 고르면 — 주면 확인 시트(수금 · 계약 정보 한 번에)를 연다 */
  onContract?: () => void
  /** D-1012 구독 계정 — 제안서 한 장 */
  onOffer?: () => void
  /** D-1118 안 된 까닭 적기 · 고치기(이탈 · 보류일 때만) */
  onWhy?: () => void
  /** D-1023 소개해 주신 우리 고객 — '정가람 대표님 (가람정밀)' */
  introducer?: string
}) {
  const stage = salesStageOf(record)
  const prospect = isProspect(record)
  const [draft, setDraft] = useState<Draft>(() => draftOf(record))
  const base = useMemo(() => draftOf(record), [record])
  // 저장되어 영업 칸 값이 바뀌면 칸도 새 값으로 (렌더 중에 맞춘다 — 효과로 한 번 더 그리지 않게).
  // D-120: 기록 객체가 아니라 '값' 으로 비교한다 — 회사 정보 등 다른 칸을 저장해도 적던 영업 칸이 지워지지 않게
  const baseKey = JSON.stringify(base)
  const [seen, setSeen] = useState(baseKey)
  // D-1025 저장하는 동안은 칸을 건드리지 않는다 — 저장이 안 되면 화면이 저장 전으로 돌아가는데, 그때 적던 것 · 그 사이 더 고친 것이 지워졌다
  const [saving, setSaving] = useState(false)
  if (seen !== baseKey && !saving) {
    setSeen(baseKey)
    setDraft(base)
  }
  /** 막 끝난 저장이 보낸 값('*' = 저장 안 됨) — 화면이 새 기록으로 바뀐 뒤 한 번 맞춘다 */
  const [after, setAfter] = useState('')
  if (after && !saving) {
    setAfter('')
    setSeen(baseKey)
    if (after !== '*' && JSON.stringify(draft) === after) setDraft(base)
  }
  const dirty = JSON.stringify(draft) !== JSON.stringify(base)
  const days = daysInStage(record)
  const s = record.sales

  const hint = [
    SALES_STAGE_LABEL[stage],
    s?.source,
    s?.expectedFee ? `예상 ${formatKrwCompact(s.expectedFee)}` : '',
  ].filter(Boolean).join(' · ')

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const save = async () => {
    const fee = parseInt(draft.feeManwon, 10)
    const typed = JSON.stringify(draft)
    // 저장하는 동안의 값 바뀜은 여기 몫이다(끝난 뒤에 맞춘다)
    setSaving(true)
    const ok = await onSave(
      withSalesInfo(record, {
        source: draft.source,
        referrer: draft.referrer,
        concern: draft.concern,
        interests: draft.interests,
        expectedFee: Number.isFinite(fee) && fee > 0 ? fee * 10_000 : null,
      }),
    )
    // 됐으면 — 그 사이 더 고친 것이 없을 때만 저장된 값으로 · 안 됐거나 더 고쳤으면 칸은 그대로(지금 값이 본 것이 된다)
    setAfter(ok ? typed : '*')
    setSaving(false)
  }

  return (
    <div data-testid="client-sales-card">
      <Disclosure title="영업" hint={hint} defaultOpen={prospect}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
            <label className="block min-w-44 flex-1 text-[0.875rem] text-slate-500 sm:max-w-xs">
              영업 단계
              <select
                value={stage}
                aria-label="영업 단계"
                onChange={(e) => {
                  const next = e.target.value as SalesStage
                  if (next === 'contracted' && stage !== 'contracted' && onContract) onContract()
                  else onSave(withSalesStage(record, next))
                }}
                className={`${inputClass} font-semibold`}
              >
                {SALES_STAGE_ORDER.map((st) => (
                  // D-210: 계약한 업체는 계약 전 단계로 고를 수 없다(되돌리기는 '계약 상태' 에서 — 두 상태가 되지 않게)
                  <option key={st} value={st} disabled={salesMoveBlocked(record, st) !== null}>
                    {SALES_STAGE_LABEL[st]}
                  </option>
                ))}
              </select>
            </label>
            <p className="t-sub pb-2 text-slate-500">
              {days !== null ? (days === 0 ? '오늘 옮김' : `이 단계 ${days}일째`) : '단계를 옮긴 기록 없음'}
              {prospect && stage !== 'contracted' ? ' · 계약 완료로 옮기면 계약 고객이 됩니다' : ''}
              {salesMoveBlocked(record, 'closing') ? " · 계약 전으로 되돌리려면 위 '계약 상태' 에서" : ''}
            </p>
            <span className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1 pb-2">
              {onOffer && (
                <button type="button" onClick={onOffer} data-testid="sales-offer" data-guide="fn-offer-sheet" className="tap t-sub inline-flex min-h-10 items-center gap-1 font-medium text-brand-700 hover:underline sm:min-h-0">
                  <FileText aria-hidden="true" className="size-4" />
                  제안서
                </button>
              )}
              <Link to={`/sales/meeting?client=${record.id}`} className="t-sub inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                <Presentation aria-hidden="true" className="size-4" />
                미팅 준비
              </Link>
              <Link to="/sales/board" className="t-sub inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
                <KanbanSquare aria-hidden="true" className="size-4" />
                영업 보드
              </Link>
            </span>
          </div>

          <StopWhyLine record={record} onWhy={onWhy} onOffer={onOffer} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block text-[0.875rem] text-slate-500">
              유입 경로
              <select value={draft.source} onChange={(e) => set('source', e.target.value)} className={inputClass}>
                <option value="">선택</option>
                {[...new Set([...SALES_SOURCES, ...(draft.source ? [draft.source] : [])])].map((x) => (
                  <option key={x} value={x}>{x}</option>
                ))}
              </select>
            </label>
            {(draft.source === '소개' || draft.referrer !== '') && (
              <label className="block text-[0.875rem] text-slate-500">
                소개한 사람
                <input value={draft.referrer} onChange={(e) => set('referrer', e.target.value)} placeholder={introducer} className={inputClass} />
              </label>
            )}
            <label className="block text-[0.875rem] text-slate-500">
              예상 수임료 (만원)
              <input value={draft.feeManwon} inputMode="numeric" onChange={(e) => set('feeManwon', e.target.value.replace(/[^0-9]/g, ''))} className={inputClass} />
            </label>
            <label className="block text-[0.875rem] text-slate-500 sm:col-span-3">
              대표 고민 한 줄
              <input value={draft.concern} onChange={(e) => set('concern', e.target.value)} className={inputClass} />
            </label>
          </div>

          {/* D-124: 관심사는 1차 미팅을 마친 뒤에 — 그 전에는 모르는 것을 짐작해 적지 않게 */}
          {!stageReached(record, 'm1done') ? (
            <p data-testid="interests-later" className="t-meta break-keep rounded-(--radius-control) bg-slate-50 px-3 py-2 text-slate-500">
              관심사는 1차 미팅을 마친 뒤 미팅 기록에서 확인합니다.
            </p>
          ) : (
          <fieldset>
            <legend className="text-[0.875rem] text-slate-500">관심사</legend>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {[...new Set([...SALES_INTERESTS, ...draft.interests])].map((x) => {
                const on = draft.interests.includes(x)
                return (
                  <button
                    key={x}
                    type="button"
                    aria-pressed={on}
                    onClick={() => set('interests', on ? draft.interests.filter((v) => v !== x) : [...draft.interests, x])}
                    className={`tap t-meta rounded-full border px-2.5 py-1 font-medium ${on ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                  >
                    {x}
                  </button>
                )
              })}
            </div>
          </fieldset>
          )}

          <div className="flex justify-end gap-2">
            {dirty && (
              <Button variant="ghost" size="sm" onClick={() => setDraft(base)}>
                되돌리기
              </Button>
            )}
            <Button variant="primary" size="sm" disabled={!dirty} onClick={save}>
              영업 정보 저장
            </Button>
          </div>
        </div>
      </Disclosure>
    </div>
  )
}
