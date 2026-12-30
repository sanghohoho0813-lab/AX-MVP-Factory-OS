/**
 * D-1071 영수증으로 비용 적기 — 찍거나 고른 사진(여러 장)에서 낸 돈 · 날짜 · 가게를 읽어 한 번에 적는다.
 *
 *  - 이 기기에서만 읽는다(사진을 보내지도 저장하지도 않는다 — 창을 닫으면 사라진다). 금액이나 날짜를 못 읽은 장은 비워 둔 채 펼쳐 사람이 적는다.
 *  - 이미 적은 돈일 수 있으면(정기 결제 · 손으로 적은 비용 · 통장 · 카드 내역) 끄고 까닭을 말한다 — 통장 내역과 같은 규칙(`bankStatement matchOuts`).
 *  - 저장 · 한 벌만 · 되돌리기도 통장 내역과 같은 길(`bankSave saveOuts · undoBank`).
 */
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { Camera, ImagePlus } from 'lucide-react'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { InlineConfirm } from '../ui/InlineConfirm'
import { WonInput } from '../ui/WonInput'
import { ClientPickerOptions } from '../ops/ClientPickerOptions'
import { useToast } from '../ui/toastContext'
import { useIsPhone } from '../../lib/useIsPhone'
import { errorText } from '../../lib/errorText'
import { formatKrw } from '../../lib/format'
import { josa } from '../../lib/josa'
import { OCR_PARALLEL, readCardPhoto } from '../../services/docTextExtract'
import { takeReceipts } from '../../services/cardHand'
import { matchOuts, type BankOut, type BankRow } from '../../services/bankStatement'
import { saveOuts, undoBank, type BankDone } from '../../services/bankSave'
import { EMPTY_RECEIPT, isBlankReceipt, readReceipt, receiptReady, type ReceiptField, type ReceiptRead } from '../../services/finance/receiptRead'
import { spentOn } from '../../services/finance/moneyWords'
import { COST_CATEGORY_LABEL, COST_CATEGORY_ORDER, type CostCategory, type Expense, type FinanceSettings, type Subscription } from '../../services/finance/financeCore'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { BankSaved } from './BankSheet'

export const RECEIPTS_MAX = 20
const isPhoto = (f: File) => f.type.startsWith('image/') || /\.(?:jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(f.name)
const md = (d: string) => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` : '날짜 없음')
const input = 'mt-1 min-h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 t-body text-slate-900 focus:border-brand-500 focus:outline-none'

interface Row {
  key: string
  file: File
  url: string
  status: 'queued' | 'reading' | 'done'
  progress: string
  note: string
  read: ReceiptRead
  clientId: string
  /** 사람이 켜고 끈 것 — 없으면 규칙대로 */
  on?: boolean
  /** 분류를 사람이 골랐다 — 그 뒤로는 가게 이름을 고쳐도 그대로 */
  sorted?: boolean
}
let seq = 0
/** 같은 영수증을 또 넣어도 같은 줄 — 승인번호(없으면 시각)까지 넣어 같은 날 같은 가게의 두 번째 영수증과 가른다 */
const bankRow = (r: Row): BankRow => {
  const { shop, amount, date, mark } = r.read
  const who = shop.trim() || COST_CATEGORY_LABEL[r.read.category]
  return { key: `receipt|${date}|${amount}|${who.replace(/\s/g, '')}|${mark}`, date, dir: 'out', amount, who, note: '', byCard: true }
}

export default function ReceiptSheet({
  records,
  subscriptions,
  expenses,
  settings,
  today,
  workspaceId,
  onSaved,
  onClose,
}: {
  records: readonly ClientOpsRecord[]
  subscriptions: readonly Subscription[]
  expenses: readonly Expense[]
  settings: FinanceSettings
  today: string
  workspaceId: string | null
  onSaved: (s: BankSaved) => void
  onClose: () => void
}) {
  const phone = useIsPhone()
  const { showToast } = useToast()
  const [rows, setRows] = useState<Row[]>([])
  const rowsRef = useRef<Row[]>([])
  const lanes = useRef(0)
  const gone = useRef(false)
  const [open, setOpen] = useState<string | null>(null)
  const [zoom, setZoom] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const camera = useRef<HTMLInputElement>(null)
  const album = useRef<HTMLInputElement>(null)

  const put = (next: Row[]) => {
    rowsRef.current = next
    setRows(next)
  }
  const patch = (key: string, p: Partial<Row>) => put(rowsRef.current.map((r) => (r.key === key ? { ...r, ...p } : r)))
  const fix = (r: Row, p: Partial<ReceiptRead>, field?: ReceiptField) => patch(r.key, { read: { ...r.read, ...p, unsure: field ? r.read.unsure.filter((f) => f !== field) : r.read.unsure } })

  /** 가게 이름을 적으면 분류도 따라간다(비용 적기 창과 같은 읽기) */
  const reshop = (r: Row, shop: string) => {
    const byName = r.sorted ? 'etc' : spentOn(shop)
    fix(r, { shop, category: byName === 'etc' ? r.read.category : byName }, 'shop')
  }

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      // 정말 닫혔을 때만 — 화면이 바로 다시 붙으면(개발 모드) 사진이 깨지지 않게 한 박자 뒤에
      setTimeout(() => {
        if (gone.current) for (const r of rowsRef.current) URL.revokeObjectURL(r.url)
      }, 0)
    }
  }, [])

  const lane = async () => {
    for (;;) {
      const next = rowsRef.current.find((r) => r.status === 'queued')
      if (!next || gone.current) return
      patch(next.key, { status: 'reading', progress: '읽는 중' })
      let read = { ...EMPTY_RECEIPT }
      let note = ''
      try {
        const got = await readCardPhoto(next.file, (ratio, label) => !gone.current && patch(next.key, { progress: ratio > 0 && ratio < 1 ? `${label} ${Math.round(ratio * 100)}%` : label }), '영수증')
        read = readReceipt(got.extra, got.text, today)
        note = isBlankReceipt(read)
          ? '글자를 읽지 못했어요 — 사진을 보고 적어 주세요'
          : read.dollar
            ? '달러 영수증이에요 — 카드 내역의 원 금액으로 적어 주세요'
            : !read.amount
              ? '낸 금액이 안 보여요 — 사진을 보고 적어 주세요'
              : !read.date
                ? '날짜가 안 보여요 — 골라 주세요'
                : ''
      } catch (cause) {
        note = errorText(cause, '사진을 읽지 못했어요 — 보고 적어 주세요')
      }
      if (gone.current) return
      patch(next.key, { status: 'done', progress: '', read, note })
      // 한 장이면 그대로 펼쳐 보인다 · 여러 장이면 손볼 것이 있는 첫 장
      if (rowsRef.current.length === 1 || (note && !rowsRef.current.some((r) => r.key === open))) setOpen((cur) => (cur && rowsRef.current.some((r) => r.key === cur) ? cur : next.key))
    }
  }
  const drain = () => {
    while (lanes.current < OCR_PARALLEL && rowsRef.current.some((r) => r.status === 'queued')) {
      lanes.current += 1
      void lane().finally(() => {
        lanes.current -= 1
      })
    }
  }
  const add = (list: readonly File[]) => {
    if (busy || list.length === 0) return
    const have = new Set(rowsRef.current.map((r) => `${r.file.name}|${r.file.size}|${r.file.lastModified}`))
    const photos = list.filter(isPhoto)
    const fresh = photos.filter((f) => !have.has(`${f.name}|${f.size}|${f.lastModified}`))
    const kept = fresh.slice(0, Math.max(0, RECEIPTS_MAX - rowsRef.current.length))
    setMsg(
      [
        fresh.length > kept.length ? `한 번에 ${RECEIPTS_MAX}장까지예요 — 앞의 ${kept.length}장만 넣었어요` : '',
        list.length > photos.length ? '사진만 읽을 수 있어요' : '',
        photos.length > fresh.length ? '이미 넣은 사진은 빼 두었어요' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    )
    if (kept.length === 0) return
    put([...rowsRef.current, ...kept.map((file): Row => ({ key: `r${(seq += 1)}`, file, url: URL.createObjectURL(file), status: 'queued', progress: '', note: '', read: { ...EMPTY_RECEIPT }, clientId: '' }))])
    drain()
  }
  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    add(takeReceipts())
    // 처음 한 번 — 대화창에서 들고 온 사진
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 이미 적은 돈인가 — 통장 내역과 같은 규칙. 같은 영수증을 두 번 찍은 것도 여기서 가른다
  const seen = useMemo(() => {
    const ready = rows.filter((r) => r.status === 'done' && receiptReady(r.read))
    const first = new Map<string, string>()
    for (const r of ready) if (!first.has(bankRow(r).key)) first.set(bankRow(r).key, r.key)
    const outs = new Map(matchOuts(ready.filter((r) => first.get(bankRow(r).key) === r.key).map(bankRow), { records, subscriptions, expenses, incomes: [], settings, own: [], workspaceId }).map((o) => [o.row.key, o]))
    return new Map(ready.map((r): [string, { twin: boolean; out: BankOut | null }] => [r.key, { twin: first.get(bankRow(r).key) !== r.key, out: outs.get(bankRow(r).key) ?? null }]))
  }, [rows, records, subscriptions, expenses, settings, workspaceId])
  const whyOf = (r: Row): string => {
    const s = seen.get(r.key)
    if (s?.twin) return '위의 영수증과 같아 보여요 — 다른 돈이면 켜 주세요'
    if (r.read.canceled) return '취소한 전표 같아요 — 실제로 쓴 돈이면 켜 주세요'
    if (s?.out?.kind === 'done') return `${s.out.why} — 다른 돈이면 켜 주세요`
    return s?.out?.doubt ? s.out.why : ''
  }
  const isOn = (r: Row) => r.status === 'done' && receiptReady(r.read) && (r.on ?? !whyOf(r))
  const picks = rows.filter(isOn)
  const waiting = rows.filter((r) => r.status !== 'done').length
  const sum = picks.reduce((n, r) => n + r.read.amount, 0)

  const undo = async (d: BankDone) => {
    const back = await undoBank(workspaceId, d)
    onSaved({ records: [], incomes: [], expenses: [], removed: back.removed })
    showToast(back.failed > 0 ? `${back.failed}건은 되돌리지 못했어요 — 비용에서 봐 주세요` : '되돌렸어요')
  }
  const save = async () => {
    if (busy || picks.length === 0) return
    setBusy(true)
    setMsg('')
    try {
      // 같은 영수증을 '다른 돈' 이라고 켠 것은 따로 적히게 — 줄 이름을 가른다
      const twins = new Map<string, number>()
      const list = picks.map((r) => {
        const base = bankRow(r)
        const n = (twins.get(base.key) ?? 0) + 1
        twins.set(base.key, n)
        const again = n > 1 || (seen.get(r.key)?.out?.kind === 'done' && r.on === true)
        return { key: r.key, pick: { row: again ? { ...base, key: `${base.key}|${n}|${r.file.lastModified}|${r.file.size}` } : base, category: r.read.category, as: { memo: '영수증', payMethod: r.read.cash ? ('cash' as const) : ('' as const), clientId: r.clientId } } }
      })
      const d = await saveOuts(workspaceId, list.map((x) => x.pick), false)
      if (d.expenses.length) onSaved({ records: [], incomes: [], expenses: d.expenses, removed: { incomes: [], expenses: [] } })
      const total = d.expenses.reduce((n, x) => n + x.amount, 0)
      if (d.expenses.length) showToast(`비용 ${d.expenses.length}건 ${formatKrw(total)} 적었어요`, { label: '되돌리기', onClick: () => void undo(d).catch((cause) => showToast(errorText(cause, '모두 되돌리지는 못했어요 — 비용에서 봐 주세요'))) })
      if (gone.current) return
      const wrote = new Set(list.filter((x) => d.keys.includes(x.pick.row.key)).map((x) => x.key))
      for (const r of rowsRef.current) if (wrote.has(r.key)) URL.revokeObjectURL(r.url)
      const left = rowsRef.current.filter((r) => !wrote.has(r.key))
      put(left)
      const notes = [
        d.failed.length ? `${d.failed.slice(0, 2).join(' · ')}${d.failed.length > 2 ? ` 등 ${d.failed.length}건` : ''} — 적지 못했어요. 다시 눌러 주세요` : '',
        d.kept ? `${d.kept}건은 이미 적혀 있어 그대로 뒀어요` : '',
      ].filter(Boolean)
      if (left.length === 0 && notes.length === 0) onClose()
      else if (left.length === 0) {
        if (!d.expenses.length) showToast(notes.join(' · '))
        onClose()
      } else setMsg(notes.join(' · '))
    } catch (cause) {
      if (!gone.current) setMsg(errorText(cause, '적지 못했어요 — 다시 눌러 주세요'))
    } finally {
      if (!gone.current) setBusy(false)
    }
  }

  const close = () => {
    if (busy) return
    if (rows.length === 0 || leaving) onClose()
    else setLeaving(true)
  }
  const onPaste = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files]
    if (!files.length) return
    e.preventDefault()
    add(files)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    add([...e.dataTransfer.files])
  }

  const pickers = (big: boolean) => (
    <div className={`flex flex-wrap gap-2 ${big ? 'justify-center' : ''}`}>
      {phone && (
        <Button variant={big ? 'primary' : 'secondary'} disabled={busy} onClick={() => camera.current?.click()} data-testid="receipt-camera">
          <Camera aria-hidden="true" className="size-4" />
          영수증 찍기
        </Button>
      )}
      <Button variant={big && !phone ? 'primary' : 'secondary'} disabled={busy} onClick={() => album.current?.click()} data-testid="receipt-album">
        <ImagePlus aria-hidden="true" className="size-4" />
        {rows.length ? '더 넣기' : phone ? '사진에서 고르기' : '영수증 사진 고르기'}
      </Button>
    </div>
  )

  const line = (r: Row) => {
    const isOpen = open === r.key && r.status === 'done'
    const why = r.status === 'done' ? whyOf(r) : ''
    const ready = receiptReady(r.read)
    const name = r.read.shop.trim() || COST_CATEGORY_LABEL[r.read.category]
    const say = r.status !== 'done' ? '' : why || (!ready ? r.note || (r.read.amount ? '날짜를 골라 주세요' : '금액을 적어 주세요') : r.read.unsure.length ? `${josa({ shop: '가게 이름', amount: '금액', date: '날짜' }[r.read.unsure[0]], '을/를')} 맞춰 봐 주세요` : '')
    const mark = (f: ReceiptField) => r.read.unsure.includes(f) && <span className="ml-1.5 font-semibold text-warning-700" data-testid={`receipt-unsure-${f}`}>맞춰 봐 주세요</span>
    return (
      <li key={r.key} className="flex flex-col gap-2 py-3" data-testid="receipt-row" data-status={r.status} data-on={isOn(r) ? '1' : '0'}>
        <div className="flex min-w-0 items-center gap-3">
          {r.status === 'done' && (
            <label className="tap flex size-10 shrink-0 cursor-pointer items-center justify-center">
              <input type="checkbox" checked={isOn(r)} disabled={busy || !ready} onChange={(e) => patch(r.key, { on: e.target.checked })} aria-label={`${name} 적기`} className="size-5 accent-brand-600" data-testid="receipt-check" />
            </label>
          )}
          {!isOpen && <img src={r.url} alt="" className="h-14 w-11 shrink-0 rounded-(--radius-control) border border-slate-200 object-cover" />}
          <div className="min-w-0 flex-1">
            {r.status !== 'done' ? (
              <p role="status" className="t-sub text-slate-600" data-testid="receipt-reading">{r.status === 'reading' ? r.progress || '읽는 중' : '차례를 기다리는 중'}</p>
            ) : (
              <>
                <p className="t-body truncate font-semibold text-slate-900" data-testid="receipt-name">{name}</p>
                <p className="t-sub truncate text-slate-600" data-testid="receipt-sub">
                  {[md(r.read.date), COST_CATEGORY_LABEL[r.read.category]].join(' · ')}
                </p>
              </>
            )}
          </div>
          {r.status === 'done' && (
            <div className="flex shrink-0 flex-col items-end">
              <span className="t-body font-bold text-slate-900 tabular-nums" data-testid="receipt-won">{r.read.amount ? formatKrw(r.read.amount) : '금액 없음'}</span>
              <button type="button" onClick={() => { setZoom(false); setOpen(isOpen ? null : r.key) }} aria-expanded={isOpen} className="tap t-sub min-h-10 pl-3 font-semibold text-brand-700 hover:underline" data-testid="receipt-edit">
                {isOpen ? '접기' : '보고 고치기'}
              </button>
            </div>
          )}
        </div>
        {say && (
          <p className={`t-sub break-keep ${why || !ready ? 'text-slate-700' : 'text-slate-600'}`} data-testid="receipt-why">
            {say}
          </p>
        )}
        {isOpen && (
          <div className="flex flex-col gap-3" data-testid="receipt-fields">
            <div className={`rounded-(--radius-control) border border-slate-200 bg-slate-50 ${zoom ? 'max-h-96 overflow-auto' : 'overflow-hidden'}`}>
              <img src={r.url} alt="영수증 사진" className={zoom ? 'w-[220%] max-w-none' : 'max-h-72 w-full object-contain'} data-testid="receipt-photo" />
            </div>
            <button type="button" onClick={() => setZoom((v) => !v)} className="tap t-sub min-h-10 self-end font-semibold text-brand-700 hover:underline" data-testid="receipt-zoom">
              {zoom ? '작게 보기' : '크게 보기'}
            </button>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="t-sub block text-slate-600">
                낸 금액{mark('amount')}
                <WonInput value={r.read.amount || null} onValue={(v) => fix(r, { amount: v ?? 0 }, 'amount')} disabled={busy} placeholder="28,000 · 2.8만" className={input} data-testid="receipt-amount" />
              </label>
              <label className="t-sub block text-slate-600">
                쓴 날{mark('date')}
                <input type="date" value={r.read.date} max={today} disabled={busy} onChange={(e) => fix(r, { date: e.target.value }, 'date')} className={input} data-testid="receipt-date" />
              </label>
              <label className="t-sub block text-slate-600">
                어디에 썼나요{mark('shop')}
                <input value={r.read.shop} disabled={busy} onChange={(e) => reshop(r, e.target.value)} className={input} data-testid="receipt-shop" />
              </label>
              <label className="t-sub block text-slate-600">
                분류
                <select value={r.read.category} disabled={busy} onChange={(e) => patch(r.key, { sorted: true, read: { ...r.read, category: e.target.value as CostCategory } })} className={input} data-testid="receipt-category">
                  {COST_CATEGORY_ORDER.map((c) => (
                    <option key={c} value={c}>
                      {COST_CATEGORY_LABEL[c]}
                    </option>
                  ))}
                </select>
              </label>
              {records.some((x) => !x.archivedAt) && (
                <label className="t-sub block text-slate-600 sm:col-span-2">
                  어느 업체 일인가요(선택)
                  <select value={r.clientId} disabled={busy} onChange={(e) => patch(r.key, { clientId: e.target.value })} className={input} data-testid="receipt-client">
                    <option value="">업체와 상관없음</option>
                    <ClientPickerOptions clients={records.filter((x) => !x.archivedAt).map((x) => ({ id: x.id, companyName: x.companyName }))} />
                  </select>
                </label>
              )}
            </div>
            <InlineConfirm
              label="이 영수증 빼기"
              question="뺄까요?"
              confirmLabel="네, 뺍니다"
              testId="receipt-remove"
              className="self-start"
              onConfirm={() => {
                URL.revokeObjectURL(r.url)
                put(rowsRef.current.filter((x) => x.key !== r.key))
              }}
            />
          </div>
        )}
      </li>
    )
  }

  // 못 적었다는 말은 목록 아래가 아니라 단추 바로 위에(여러 장이면 아래로 밀려 안 보인다)
  const note = msg && (
    <p role="alert" className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 break-keep text-slate-800" data-testid="receipt-msg">
      {msg}
    </p>
  )

  return (
    <BottomSheet
      title="영수증으로 적기"
      onClose={close}
      footer={
        rows.length === 0 ? undefined : leaving ? (
          <div className="flex w-full flex-wrap items-center gap-2" data-testid="receipt-leave">
            <span className="t-sub flex-1 break-keep text-slate-700">아직 적지 않은 영수증 {rows.length}장이 있어요 — 닫으면 사라져요</span>
            <Button variant="secondary" onClick={() => setLeaving(false)}>
              계속하기
            </Button>
            <Button variant="danger" onClick={onClose} data-testid="receipt-leave-yes">
              닫기
            </Button>
          </div>
        ) : (
          <div className="flex w-full flex-col gap-2">
            {note}
            <Button variant="primary" className="w-full" onClick={() => void save()} disabled={busy || picks.length === 0} data-testid="receipt-save">
              {busy ? '적는 중…' : picks.length ? `${picks.length}건 ${formatKrw(sum)} 비용으로 적기` : waiting ? '읽는 중…' : '적을 영수증을 켜 주세요'}
            </Button>
          </div>
        )
      }
    >
      <div className="flex flex-col gap-3" onPaste={onPaste} onDrop={onDrop} onDragOver={(e) => e.preventDefault()} data-testid="receipt-sheet">
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="영수증 찍기" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = '' }} data-testid="receipt-camera-file" />
        <input ref={album} type="file" accept="image/*,.heic,.heif" multiple className="hidden" aria-label="영수증 사진 고르기" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = '' }} data-testid="receipt-file" />
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-4 text-center" data-testid="receipt-start">
            <p className="t-body max-w-sm break-keep text-slate-700">영수증이나 카드 결제 문자 사진을 넣으면 금액 · 날짜 · 가게를 읽어 드려요. 여러 장도 한 번에 돼요.</p>
            {pickers(true)}
            <p className="t-sub max-w-sm break-keep text-slate-600">사진은 이 기기에서만 읽고 저장하지 않아요 — 원본은 따로 보관해 주세요.</p>
          </div>
        ) : (
          <>
            <ul className="-my-1 flex flex-col divide-y divide-slate-100">{rows.map(line)}</ul>
            {pickers(false)}
          </>
        )}
        {rows.length === 0 && note}
      </div>
    </BottomSheet>
  )
}
