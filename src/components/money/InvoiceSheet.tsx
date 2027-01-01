/** D-1029 세금계산서 챙기기 — 처음 한 번만 묻고, 받은 돈마다 언제까지 발행할지 · 옮겨 적을 정보 · [발행했어요]. 규칙은 services/taxInvoice(발행은 홈택스에서 사람이) */
import { SmsButton } from '../ops/SmsButton'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown, ExternalLink } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { InvoiceSettings } from '../../services/finance/financeCore'
import { josa } from '../../lib/josa'
import { HOMETAX_URL, INVOICE_LAW, REFUND_INVOICE_SOURCE, invoiceAskText, invoiceBuyer, invoiceCopyText, invoiceDateLabel, invoiceFrom, invoiceMd as md, invoiceRows, invoiceSplit, invoiceWhenText, invoiceWhyText, markInvoiced, saveFeeVat, undoInvoiced, type InvoiceRow } from '../../services/taxInvoice'
import { patchSettings } from '../../services/finance/financeStore'
import { customerWho } from '../../services/customerWho'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { formatKrw } from '../../lib/format'
import { useSenderLine } from '../layout/useCurrentUser'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'

const PAGE = 20
const VAT_LABEL = { excl: '따로예요', incl: '들어 있어요' } as const
const SMALL = 'tap t-sub inline-flex min-h-10 items-center rounded-(--radius-control) border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50'

export function InvoiceSheet({
  records,
  settings,
  today,
  workspaceId,
  onSettings,
  onSaved,
  onClose,
}: {
  records: readonly ClientOpsRecord[]
  settings: InvoiceSettings | undefined
  today: string
  workspaceId: string | null
  onSettings: (s: InvoiceSettings) => void
  onSaved: (records: ClientOpsRecord[]) => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const rows = invoiceRows(records, settings, today)
  // 처음에는 아무것도 고르지 않는다 — 발행하지 않은 것이 발행한 것으로 적히지 않게
  const [picked, setPicked] = useState<string[]>([])
  const [open, setOpen] = useState('')
  /** 발행한 날 — 며칠 뒤에 적는 일이 많아 고를 수 있게(처음엔 오늘) */
  const [day, setDay] = useState(today)
  const dayOk = /^20\d{2}-\d{2}-\d{2}$/.test(day) && day <= today
  const [shown, setShown] = useState(PAGE)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const on = rows.filter((r) => picked.includes(r.key))
  const toggle = (key: string) => setPicked((l) => (l.includes(key) ? l.filter((k) => k !== key) : [...l, key]))

  /** 바꿀 칸만 — 열어 둔 창이 다른 기기에서 고친 설정(끄기 · 환율)을 되살리지 않게 그 순간 저장된 설정 위에 */
  const keep = async (fix: Partial<InvoiceSettings>, close = false): Promise<InvoiceSettings | null> => {
    if (busy) return null
    setBusy(true)
    setError('')
    try {
      const saved = await patchSettings(workspaceId, (now) => ({ ...now, invoice: { ...(now.invoice ?? { on: false, from: invoiceFrom(today) }), ...fix } }))
      if (saved.invoice) onSettings(saved.invoice)
      if (close) onClose()
      return saved.invoice ?? null
    } catch (cause) {
      setError(errorText(cause, '저장하지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
      return null
    } finally {
      setBusy(false)
    }
  }

  const stop = async () => {
    const from = settings?.from
    const saved = await keep({ on: false }, true)
    if (saved)
      showToast('이제 세금계산서를 챙기지 않아요', {
        label: '되돌리기',
        onClick: () =>
          void patchSettings(workspaceId, (now) => ({ ...now, invoice: { ...(now.invoice ?? saved), on: true, from: from ?? saved.from } }))
            .then((s) => {
              if (s.invoice) onSettings(s.invoice)
              showToast('다시 챙겨요')
            })
            .catch((cause) => showToast(errorText(cause, '되돌리지 못했어요 — [적기] 에서 다시 켜 주세요'))),
      })
  }

  /** 부가세 — 그 돈에만 적는다. 처음 고른 것은 다른 돈의 첫 값으로도 쓴다 */
  const setVat = async (row: InvoiceRow, vat: 'excl' | 'incl') => {
    if (busy || row.vat === vat) return
    setBusy(true)
    setError('')
    try {
      onSaved([await saveFeeVat(workspaceId, row, vat)])
      if (!settings?.vat) {
        const saved = await patchSettings(workspaceId, (now) => (now.invoice && !now.invoice.vat ? { ...now, invoice: { ...now.invoice, vat } } : now))
        if (saved.invoice) onSettings(saved.invoice)
      }
    } catch (cause) {
      setError(errorText(cause, '저장하지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }

  const mark = async (list: readonly InvoiceRow[], at: string) => {
    if (busy || !list.length) return
    setBusy(true)
    setError('')
    const done = await markInvoiced(workspaceId, list, at)
    setBusy(false)
    onSaved(done.records)
    setPicked((l) => l.filter((k) => !list.some((r) => r.key === k)))
    if (done.wrote.length)
      showToast(at === 'none' ? '발행하지 않는 돈으로 적었어요' : `세금계산서 ${done.wrote.length}건 — 발행한 것으로 적었어요`, {
        label: '되돌리기',
        onClick: () =>
          void undoInvoiced(workspaceId, done)
            .then((back) => {
              onSaved(back.records)
              showToast(back.failed ? `${back.failed}곳은 되돌리지 못했어요 — 그 업체 수금 탭에서 고쳐 주세요` : '되돌렸어요')
            }),
      })
    else if (done.already && !done.failed.length) showToast('그 사이 이미 적혀 있었어요')
    if (done.failed.length) setError(`${done.failed.slice(0, 3).join(' · ')}${done.failed.length > 3 ? ` 등 ${done.failed.length}곳` : ''} — 저장하지 못했어요. 다시 골라 눌러 주세요.`)
  }

  const copy = async (text: string, said: string) => showToast((await copyText(text)) ? said : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')

  const errorLine = error && (
    <p role="alert" className="t-sub break-keep text-danger-700" data-testid="invoice-error">
      {error}
    </p>
  )

  if (!settings?.on)
    return (
      <BottomSheet
        title="세금계산서 챙기기"
        onClose={onClose}
        footer={
          <div className="flex flex-col gap-2">
            {errorLine}
            <Button variant="primary" className="w-full" disabled={busy} onClick={() => void keep({ on: true, from: invoiceFrom(today) })} data-testid="invoice-on">
              네, 챙겨 주세요
            </Button>
            <Button className="w-full" disabled={busy} onClick={() => void keep({ on: false }, true)} data-testid="invoice-off">
              발행하지 않아요
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-2" data-testid="invoice-ask">
          <p className="t-body font-semibold break-keep text-slate-900">세금계산서를 직접 발행하시나요?</p>
          <p className="t-sub break-keep text-slate-600">돈을 받으면 언제까지 발행할지(다음 달 10일) 알려 드리고, 옮겨 적을 정보를 모아 드려요. 발행은 홈택스에서 직접 하세요.</p>
        </div>
      </BottomSheet>
    )

  return (
    <BottomSheet
      title="세금계산서 발행할 것"
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          {errorLine}
          {on.length > 0 && (
            <label className="t-sub flex items-center justify-between gap-3 font-semibold text-slate-700">
              발행한 날
              <input type="date" value={day} max={today} onChange={(e) => setDay(e.target.value)} className="t-body h-11 rounded-(--radius-control) border border-slate-300 bg-white px-3 tabular-nums" data-testid="invoice-day" />
            </label>
          )}
          {rows.length > 0 && (
            <Button variant="primary" className="w-full" onClick={() => void mark(on, day)} disabled={busy || on.length === 0 || !dayOk} data-testid="invoice-save">
              {busy ? '적는 중' : on.length === 0 ? '발행한 것을 고르세요' : !dayOk ? '발행한 날을 고르세요' : `${on.length}건 발행했어요`}
            </Button>
          )}
        </div>
      }
    >
      <fieldset disabled={busy} className="flex min-w-0 flex-col gap-3" data-testid="invoice-sheet">
        {rows.length === 0 ? (
          <p className="t-body break-keep text-slate-600">지금 발행할 것이 없어요. 돈을 받으면 여기에 모여요.</p>
        ) : (
          <>
            <p className="t-sub break-keep text-slate-600">홈택스에서 발행한 뒤 고르세요.</p>
            <ul className="-mx-1 flex flex-col divide-y divide-slate-100" data-testid="invoice-list">
              {rows.slice(0, shown).map((r) => {
                const record = records.find((x) => x.id === r.clientId)
                const opened = open === r.key
                return (
                  <li key={r.key} className="flex flex-col" data-testid="invoice-row" data-client={r.clientId} data-fee={r.feeId}>
                    <div className="flex items-center">
                      <label className="tap flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-(--radius-control) px-1 py-2 hover:bg-slate-50">
                        <input type="checkbox" checked={picked.includes(r.key)} onChange={() => toggle(r.key)} className="size-5 shrink-0 accent-brand-600" aria-label={`${r.clientName} ${r.label} 세금계산서 발행`} />
                        <span className="min-w-0 flex-1">
                          <span className="t-body block font-semibold break-keep text-slate-900 [overflow-wrap:anywhere]">{r.clientName}</span>
                          <span className="t-sub block break-keep text-slate-600">
                            {r.label} · {invoiceWhyText(r)}
                          </span>
                          <span className={`t-sub block font-semibold break-keep ${r.late ? 'text-danger-700' : 'text-slate-700'}`}>{invoiceWhenText(r)}</span>
                        </span>
                        <span className="t-body shrink-0 font-bold text-slate-900 tabular-nums">{formatKrw(r.amount)}</span>
                      </label>
                      <button type="button" aria-expanded={opened} aria-label={`${r.clientName} ${r.label} 발행 정보`} title="발행 정보" onClick={() => setOpen(opened ? '' : r.key)} className="tap inline-flex size-11 shrink-0 items-center justify-center rounded-(--radius-control) text-slate-500 hover:bg-slate-50" data-testid="invoice-more">
                        <ChevronDown aria-hidden="true" className={`size-5 transition-transform ${opened ? 'rotate-180' : ''}`} />
                      </button>
                    </div>
                    {opened && record && <InvoiceInfo record={record} row={r} sender={sender} onVat={(vat) => void setVat(r, vat)} onNone={() => void mark([r], 'none')} onCopy={copy} onLeave={onClose} />}
                  </li>
                )
              })}
            </ul>
            {rows.length > shown && (
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className="tap t-sub min-h-11 self-center px-4 font-semibold text-brand-700">
                {rows.length - shown}건 더 보기
              </button>
            )}
            {rows.some((r) => r.late > 0) && <p className="t-sub break-keep text-slate-600">기한이 지난 것은 세무사와 확인하고 발행하세요.</p>}
          </>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <a href={HOMETAX_URL} target="_blank" rel="noreferrer" className={`${SMALL} gap-1.5`} data-testid="invoice-hometax">
            홈택스 열기 <ExternalLink aria-hidden="true" className="size-4" />
          </a>
          <button type="button" onClick={() => void stop()} className="tap t-sub ml-auto min-h-10 px-2 font-semibold text-slate-500 underline underline-offset-2" data-testid="invoice-stop">
            그만 챙기기
          </button>
        </div>
        <p className="t-meta break-keep text-slate-500" title={INVOICE_LAW}>
          받은 달(또는 일을 마친 달)의 다음 달 10일까지 · 쉬는 날이면 다음 영업일. 정확한 발행 시기는 세무사와 확인하세요.
        </p>
      </fieldset>
    </BottomSheet>
  )
}

/** 옮겨 적을 정보 — 상대 회사 · 공급가액 · 세액. 비어 있는 것은 부탁 글로 */
function InvoiceInfo({
  record,
  row,
  sender,
  onVat,
  onNone,
  onCopy,
  onLeave,
}: {
  record: ClientOpsRecord
  row: InvoiceRow
  sender: string
  onVat: (v: 'excl' | 'incl') => void
  onNone: () => void
  onCopy: (text: string, said: string) => Promise<void>
  onLeave: () => void
}) {
  const buyer = invoiceBuyer(record)
  const vat = row.vat
  const split = invoiceSplit(row.amount, vat)
  return (
    <div className="mb-3 flex flex-col gap-3 rounded-(--radius-control) border border-slate-200 bg-white p-3" data-testid="invoice-info">
      <dl className="flex flex-col gap-1">
        {[{ label: invoiceDateLabel(row.base), value: row.base }, ...buyer.rows, ...(split ? [{ label: '공급가액', value: formatKrw(split.supply) }, { label: '세액', value: formatKrw(split.tax) }, { label: '합계', value: formatKrw(split.total) }] : [])].map((x) => (
          <div key={x.label} className="t-sub flex gap-3">
            <dt className="w-28 shrink-0 whitespace-nowrap text-slate-500">{x.label}</dt>
            <dd className="min-w-0 flex-1 font-medium break-keep text-slate-900 [overflow-wrap:anywhere]">{x.value}</dd>
          </div>
        ))}
      </dl>
      {row.refundId ? (
        <p className="t-sub break-keep text-slate-600" title={REFUND_INVOICE_SOURCE} data-testid="invoice-refund-note">
          홈택스의 [수정발급]에서 금액을 빼는(-) 계산서로 발행해요. {josa(invoiceDateLabel(row.base), '은/는')} 계약을 없앤 날(금액만 줄였으면 줄인 날)이에요 — 돌려준 날({md(row.base)})과 다르면 그날로 적으세요.
        </p>
      ) : (
        <p className="t-sub break-keep text-slate-600">홈택스의 {josa(invoiceDateLabel(row.base), '은/는')} 오늘이 아니라 {md(row.base)}로 적으세요.</p>
      )}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="이 돈의 부가세">
        <span className="t-sub w-full break-keep text-slate-600">이 돈에 적은 금액에 부가세가</span>
        {(['excl', 'incl'] as const).map((v) => (
          <button key={v} type="button" aria-pressed={vat === v} onClick={() => onVat(v)} className={`tap t-sub inline-flex min-h-10 items-center rounded-full border px-3 font-semibold ${vat === v ? 'border-brand-500 text-brand-700' : 'border-slate-200 text-slate-600'} bg-white hover:bg-slate-50`} data-testid={`invoice-vat-${v}`}>
            {VAT_LABEL[v]}
          </button>
        ))}
      </div>
      {buyer.missing.length > 0 && (
        <p className="t-sub break-keep text-warning-800" data-testid="invoice-missing">
          {buyer.missing.join(' · ')} — 아직 비어 있어요
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void onCopy(invoiceCopyText(record, row, vat), '복사했어요 — 홈택스에 옮겨 적으세요')} className={SMALL} data-testid="invoice-copy">
          정보 복사
        </button>
        {buyer.missing.length > 0 && (
          <>
          <button type="button" onClick={() => void onCopy(invoiceAskText(customerWho(record), sender, buyer.missing), '부탁 글을 복사했어요 — 고객에게 보내세요')} className={SMALL} data-testid="invoice-ask-copy">
            고객에게 부탁할 글 복사
          </button>
          <SmsButton look="link" phone={record.contactPhone} text={invoiceAskText(customerWho(record), sender, buyer.missing)} name={record.companyName} label="부탁 글 문자로" testId="invoice-ask-sms" />
          </>
        )}
        <Link to={`/ops/clients/${record.id}?tab=fees`} onClick={onLeave} className="tap t-sub inline-flex min-h-10 items-center px-1 font-semibold text-slate-600 hover:text-brand-700 hover:underline">
          업체 수금 보기
        </Link>
        <button type="button" onClick={onNone} className="tap t-sub ml-auto min-h-10 px-1 font-semibold text-slate-500 underline underline-offset-2" data-testid="invoice-none">
          발행 안 하는 돈
        </button>
      </div>
    </div>
  )
}
