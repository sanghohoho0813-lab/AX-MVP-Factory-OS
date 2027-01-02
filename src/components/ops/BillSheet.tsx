/**
 * D-1124 견적서 · 청구서 한 장 — 고르기(무엇을 · 얼마 · 부가세) → 종이(인쇄 · 그림으로 · 글 복사).
 *
 *  - 견적서는 제안한 일, 청구서는 아직 안 받은 돈이 미리 들어 있다. 내 정보에 빈 칸이 있으면 그 자리에서 한 번만 적는다.
 *  - 부가세는 사람이 고른다(지난번에 고른 것을 먼저 켜 둔다) — 고르기 전에는 종이로 넘어가지 않는다.
 *  - 보내는 것은 사람이다. 견적서를 뽑거나 복사하면 3일 뒤 '영업 제안 반응 확인' 한 줄(제안서와 같은 길), 청구서는 [보냈어요] 를 눌렀을 때만 입금 안내를 보낸 것으로 적는다.
 */
import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Copy, ImageDown, Plus, Printer } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useViewingPilot } from '../../auth/osAccess'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { errorText } from '../../lib/errorText'
import { josa } from '../../lib/josa'
import { canShareFile, saveFile, shareFile } from '../../lib/saveFile'
import { svgSrc, svgToPng } from '../../lib/svgPng'
import { useIsPhone } from '../../lib/useIsPhone'
import { useNotoSvg } from '../../lib/useNotoSvg'
import { BILL_H, BILL_LINES_MAX, BILL_NAME_MAX, BILL_NOTE_MAX, BILL_TERMS_MAX, BILL_W, BILL_WORD, billSvg, billText, buildBill, feeLines, freshLines, quoteLines, readVatTerms, wonKorean, type BillKind, type BillLine, type BillVat } from '../../services/billPaper'
import { billNotices, withBillMade } from '../../services/billSent'
import { emptyBrand, loadBrand, saveBrand, useBrandProfile, type BrandKey } from '../../services/brandProfile'
import { addDaysLocal } from '../../services/clientOpsNextAction'
import { editClient, readClientNow } from '../../services/clientOpsService'
import { EVERY_WORD } from '../../services/feeEvery'
import { markEachSent } from '../../services/noticeSend'
import { ensureQuoteFollow, followNote } from '../../services/pitchFollow'
import { savedRenew } from '../../services/renewOffer'
import { generateId } from '../../storage/localStore'
import { useSenderLine } from '../layout/useCurrentUser'
import { useInvoiceSettings } from '../money/useInvoiceSettings'
import { Button } from '../ui/Button'
import { DayInput } from '../ui/DayInput'
import { Modal } from '../ui/Modal'
import { WonInput } from '../ui/WonInput'
import { useToast } from '../ui/toastContext'
import { SmsButton } from './SmsButton'

const field = 't-body min-h-11 w-full min-w-0 rounded-(--radius-control) border border-slate-300 bg-white px-3 text-slate-800 focus:border-brand-500 focus:outline-none'
const VAT_KEY = 'axmvp.bill.vat'
/** 돈에 적어 둔 부가세 — 줄에 보이는 말 */
const VAT_SAID: Record<BillVat, string> = { excl: '부가세 별도', incl: '부가세 포함', none: '부가세 안 나눔' }
const NO_ME = emptyBrand()
const VATS: readonly [BillVat, string, string][] = [
  ['excl', '따로 받아요', '적은 금액에 10%를 더해요'],
  ['incl', '금액에 들어 있어요', '적은 금액을 공급가액과 부가세로 나눠요'],
  ['none', '안 나눠요', '부가세 칸 없이 금액만 적어요'],
]
const lastVat = (): BillVat | null => {
  try {
    const v = localStorage.getItem(VAT_KEY)
    return v === 'excl' || v === 'incl' || v === 'none' ? v : null
  } catch {
    return null
  }
}
/** 가져올 것이 없으면 적을 줄 하나를 펴 둔다 */
const orBlank = (list: BillLine[]): BillLine[] => (list.length ? list : [{ id: generateId(), name: '', note: '', won: null, every: 0, on: true }])
/** 사람이 직접 적는 줄(제안 · 받을 돈에서 온 것이 아님) */
const byHand = (l: BillLine): boolean => !l.feeId && !/^q\d/.test(l.id)
const blankId = (list: readonly BillLine[]): string => (list.length === 1 && !list[0].name ? list[0].id : '')
const termsOf = (r: ClientOpsRecord): string => {
  const p = r.sales?.proposal
  return (p && p.status !== '계약 완료' ? p.terms : savedRenew(r)?.terms) ?? ''
}
/** 종이에 들어가는 내 정보 — 비어 있으면 그 자리에서 적는다 */
const MINE: readonly { key: BrandKey; label: string; hint: string; bill?: true }[] = [
  { key: 'company', label: '회사 이름', hint: '예: ○○경영컨설팅' },
  { key: 'bizNo', label: '사업자등록번호', hint: '예: 123-45-67890' },
  { key: 'ceo', label: '대표 이름', hint: '예: 홍길동' },
  { key: 'address', label: '주소', hint: '사업자등록증의 주소' },
  { key: 'phone', label: '연락처', hint: '예: 010-0000-0000' },
  { key: 'bank', label: '받을 계좌', hint: '예: ○○은행 000-00-000000 홍길동' },
]

export function BillSheet({
  record,
  today,
  workspaceId,
  userId,
  kind: first,
  onSaved,
  onClose,
}: {
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  userId: string | null
  /** 먼저 열 종이 — 없으면 받을 돈이 있으면 청구서, 아니면 견적서 */
  kind?: BillKind
  onSaved: (record: ClientOpsRecord) => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const viewing = useViewingPilot() !== null
  const phone = useIsPhone()
  const sender = useSenderLine()
  const brand = useBrandProfile()
  const [settings] = useInvoiceSettings(workspaceId, true)
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState<'pick' | 'paper'>('pick')
  const [lines, setLines] = useState<Record<BillKind, BillLine[]>>(() => ({ quote: orBlank(quoteLines(record)), bill: orBlank(feeLines(record, today)) }))
  const [kind, setKind] = useState<BillKind>(first ?? (lines.bill.some((l) => l.on && l.name) ? 'bill' : 'quote'))
  const [editing, setEditing] = useState(() => blankId(lines[first ?? (lines.bill.some((l) => l.on && l.name) ? 'bill' : 'quote')]))
  const [offerWas, setOfferWas] = useState(() => JSON.stringify(quoteLines(record)))
  const [terms, setTerms] = useState<Record<BillKind, string>>(() => ({ quote: termsOf(record), bill: '' }))
  const [untils, setUntil] = useState<Partial<Record<BillKind, string>>>({})
  /** 사람이 고르기 전에는 켠 돈의 받을 날 가운데 가장 이른 앞날 — 줄을 끄고 켜면 같이 바뀐다 */
  const until: Record<BillKind, string> = { quote: untils.quote ?? addDaysLocal(today, 30), bill: untils.bill ?? lines.bill.flatMap((l) => (l.on && l.due && l.due >= today ? [l.due] : [])).sort()[0] ?? '' }
  const [vat, setVat] = useState<Partial<Record<BillKind, BillVat>>>({})
  const [at] = useState(() => nowIso())
  const [more, setMore] = useState(false)
  const [done, setDone] = useState(false)
  const [zoom, setZoom] = useState(false)
  /** 창을 연 뒤에 바뀐 돈 — 그 사이 입금됐거나 금액이 바뀐 것 */
  const [note, setNote] = useState('')
  const [seen, setSeen] = useState(record)
  const refresh = (now: ClientOpsRecord): boolean => {
    const f = freshLines(lines.bill, now, today)
    const moved = f.gone.length > 0 || f.changed.length > 0
    if (JSON.stringify(f.lines) !== JSON.stringify(lines.bill)) setLines((c) => ({ ...c, bill: orBlank(f.lines) }))
    // 견적서 — 그 사이 제안을 고쳤으면 새 제안으로(직접 적은 줄은 그대로)
    const offer = quoteLines(now)
    const reoffer = JSON.stringify(offer) !== offerWas
    if (reoffer) {
      setOfferWas(JSON.stringify(offer))
      setLines((c) => ({ ...c, quote: orBlank([...offer, ...c.quote.filter((l) => byHand(l) && l.name.trim())]) }))
      setTerms((c) => ({ ...c, quote: termsOf(now) }))
      if (kind === 'quote') {
        setNote('제안 내용이 그 사이 바뀌어 새로 불러왔어요.')
        setStep('pick')
        return true
      }
    }
    if (moved) {
      setNote([f.gone.length ? `${josa(f.gone.join(' · '), '은/는')} 그 사이 입금되어 뺐어요.` : '', f.changed.length ? `${josa(f.changed.join(' · '), '은/는')} 그 사이 고쳐졌어요.` : ''].filter(Boolean).join(' '))
      if (kind === 'bill') setStep('pick')
    }
    return moved && kind === 'bill'
  }
  if (seen !== record) {
    setSeen(record)
    refresh(record)
  }

  const list = lines[kind]
  const on = list.filter((l) => l.on && l.name.trim())
  /** 돈마다 적어 둔 부가세가 있는 줄 · 없는 줄 — 위에서 고르는 것은 없는 줄에만 */
  const own = on.filter((l) => l.vat)
  const need = on.length === 0 || own.length < on.length
  const same = own.length > 0 && new Set(own.map((l) => l.vat)).size === 1 ? own[0].vat! : null
  const said = readVatTerms(terms[kind])
  /** 이 종이의 부가세 — 고른 것 → 돈에 적어 둔 것 → 제안 조건(또렷할 때만 · 이야기는 있는데 모르겠으면 비워 두고 묻는다) → 세금계산서 설정 → 지난번 */
  const guess: BillVat | null = !need ? same : said.vat ? said.vat : said.talk ? null : (settings?.vat ?? lastVat())
  const picked = vat[kind] ?? guess
  // 부가세를 따로 받기로 한 돈이 섞였으면 '안 나눠요' 로는 종이가 맞지 않는다
  const noneOff = own.some((l) => l.vat === 'excl')
  const vatNow: BillVat | null = picked === 'none' && noneOff ? null : picked
  const noPrice = kind === 'bill' && on.some((l) => !l.won)
  const set = (id: string, patch: Partial<BillLine>) => setLines((c) => ({ ...c, [kind]: c[kind].map((l) => (l.id === id ? { ...l, ...patch } : l)) }))
  const add = () => {
    const id = generateId()
    setLines((c) => ({ ...c, [kind]: [...c[kind], { id, name: '', note: '', won: null, every: 0, on: true }] }))
    setEditing(id)
  }
  const pickVat = (v: BillVat) => {
    setVat((c) => ({ ...c, [kind]: v }))
    try {
      localStorage.setItem(VAT_KEY, v)
    } catch {
      // 기억만 못 한다
    }
  }

  // 다른 작업공간의 내 정보가 종이에 찍히지 않게 — 이 작업공간의 것을 읽은 뒤에만 쓴다
  const mineReady = brand.loaded && brand.workspaceId === workspaceId
  const p = mineReady ? brand.profile : NO_ME
  const [mine, setMine] = useState<Partial<Record<BrandKey, string>>>({})
  const missing = mineReady ? MINE.filter((m) => !p[m.key]?.trim() && !(m.key === 'bank' && kind === 'quote')) : []
  const me = { company: p.company || p.name, ceo: p.ceo, bizNo: p.bizNo, address: p.address, kind: p.bizKind, phone: p.phone, bank: p.bank.replace(/\D/g, '').length >= 6 ? p.bank : '' }
  const no = `${today.replace(/-/g, '')}-${new Date(at).toTimeString().slice(0, 5).replace(':', '')}`
  const doc = useMemo(
    () => buildBill(record, { kind, no, on: today, until: until[kind], lines: list, vat: vatNow ?? (need ? 'none' : 'incl'), terms: terms[kind] }, me),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- me 는 아래 값들로만 바뀐다
    [record, kind, no, today, until, list, vatNow, need, terms, p],
  )
  const svg = useMemo(() => billSvg(doc), [doc])
  const shown = useNotoSvg(svg)
  const text = billText(doc, record, sender)
  const word = BILL_WORD[kind]
  const total = doc.sums.map((s) => `${s.every ? `${EVERY_WORD[s.every]} ` : ''}${s.total.toLocaleString('ko-KR')}원`).join(' · ')

  const run = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
    } catch (cause) {
      showToast(errorText(cause, '하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(false)
    }
  }
  /** 뽑았다 — 활동 기록 한 줄(같은 종이는 한 번) · 견적서면 반응 확인 할 일 */
  const made = async (did: string) => {
    setDone(true)
    if (viewing) return showToast(did)
    const saved = await editClient(workspaceId, record.id, (fresh) => withBillMade(fresh, doc, nowIso())).catch(() => null)
    if (saved) onSaved(saved)
    const tail = kind === 'quote' ? followNote(await ensureQuoteFollow({ workspaceId, userId, clientId: record.id, today, names: on.flatMap((l) => (l.id === 'q0' && !record.sales?.proposal?.lines?.length && record.sales?.proposal?.packages?.length && record.sales.proposal.status !== '계약 완료' ? record.sales.proposal.packages : [l.name])) }), '영업 제안 반응 확인') : kind === 'bill' ? ' — 보낸 뒤 [보냈어요] 를 눌러 주세요' : ''
    showToast(`${did}${tail}`)
  }
  /** 종이로 넘어가기 전에 — 다른 기기에서 그 사이 입금 확인한 돈이 청구서에 남지 않게 */
  const look = () =>
    run(async () => {
      setNote('')
      if (on.some((l) => !byHand(l))) {
        const now = await readClientNow(workspaceId, record.id).catch(() => null)
        if (!now) showToast('그 사이 바뀐 것이 있는지 확인하지 못했어요 — 보내기 전에 한 번 더 봐 주세요')
        else if (refresh(now)) {
          setSeen(now)
          onSaved(now)
          return
        }
      }
      setStep('paper')
    })
  const print = () =>
    run(async () => {
      window.print()
      await made('인쇄 창을 열었어요')
    })
  const image = () =>
    run(async () => {
      const file = await svgToPng(svg, BILL_W, BILL_H, `${kind === 'quote' ? 'quote' : 'bill'}-${no}.png`)
      if (phone && canShareFile(file)) {
        if (await shareFile(file, '')) await made(`${word} 그림을 넘겼어요`)
        return
      }
      saveFile(file)
      await made(`${word} 그림을 저장했어요 — 카톡에 붙여 보내세요`)
    })
  const copy = () =>
    run(async () => {
      if (!(await copyText(text))) return showToast('복사하지 못했어요 — 다시 눌러 주세요')
      await made('글을 복사했어요')
    })
  const sent = () =>
    run(async () => {
      const notices = billNotices(record, on.flatMap((l) => (l.feeId ? [l.feeId] : [])), today, sender, me.bank)
      const r = notices.length ? await markEachSent(notices, { workspaceId, logOwner: userId ?? 'local', today, known: [record], logAs: { title: '청구서', text } }) : null
      const saved = r?.saved.at(-1) ?? (await editClient(workspaceId, record.id, (fresh) => withBillMade(fresh, doc, nowIso(), true)))
      onSaved(saved)
      showToast('청구서를 보낸 것으로 적었어요', r ? { label: '되돌리기', onClick: () => void r.undo().then((back) => (back.at(-1) && onSaved(back.at(-1)!), showToast('되돌렸어요')), () => showToast('되돌리지 못했어요 — 다시 눌러 주세요')) } : undefined)
      onClose()
    })
  const saveMine = () =>
    run(async () => {
      const next = { ...p }
      for (const m of missing) if (mine[m.key]?.trim()) next[m.key] = mine[m.key]!.trim()
      await saveBrand(workspaceId, next, p)
      setMine({})
      showToast('내 정보에 적었어요 — 다음부터는 저절로 들어가요')
    })

  const chip = (active: boolean) => `tap t-sub inline-flex min-h-10 items-center rounded-full border px-3.5 font-semibold break-keep ${active ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-700 hover:border-slate-400'}`
  const visible = more || list.length <= 5 ? list : list.filter((l, i) => l.on || i < 5)
  const row = (l: BillLine) => (
    <li key={l.id} className="border-b border-slate-100 py-1.5 last:border-b-0" data-testid="bill-line" data-on={l.on ? '1' : '0'}>
      {/* 직접 적는 줄은 적는 동안 적는 칸만 */}
      <div className={!byHand(l) || editing !== l.id ? 'flex min-w-0 items-center gap-2.5' : 'hidden'}>
        <label className="tap flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2.5">
          <input type="checkbox" checked={l.on} disabled={!l.on && on.length >= BILL_LINES_MAX} onChange={() => set(l.id, { on: !l.on })} className="size-5 shrink-0 accent-brand-600" aria-label={`${l.name || '적는 중'} 넣기`} />
          <span className="min-w-0">
            <span className={`t-body block break-keep [overflow-wrap:anywhere] ${l.on ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{l.name || '직접 적기'}</span>
            <span className="t-meta block break-keep text-slate-500">{[l.won ? `${l.every ? `${EVERY_WORD[l.every]} ` : ''}${l.won.toLocaleString('ko-KR')}원` : kind === 'quote' ? '금액 협의' : '금액을 적어 주세요', l.vat && VAT_SAID[l.vat], l.hint].filter(Boolean).join(' · ')}</span>
          </span>
        </label>
        <button type="button" aria-expanded={editing === l.id} onClick={() => setEditing(editing === l.id ? '' : l.id)} className="tap t-sub min-h-10 shrink-0 px-1 font-semibold text-slate-600 hover:underline" data-testid="bill-edit">
          {editing === l.id ? '접기' : '고치기'}
        </button>
      </div>
      {editing === l.id && (
        <div className={`mt-1 mb-2 grid gap-2 sm:grid-cols-[1fr_12rem] ${byHand(l) ? '' : 'pl-7.5'}`}>
          <input value={l.name} maxLength={BILL_NAME_MAX} onChange={(e) => set(l.id, { name: e.target.value })} placeholder="예: 벤처기업 확인 지원" aria-label="내용" className={field} data-testid="bill-name" />
          <WonInput value={l.won} onValue={(won) => set(l.id, { won })} placeholder="금액" aria-label="금액" className={`${field} text-right`} data-testid="bill-won" />
          <input value={l.note} maxLength={BILL_NOTE_MAX} onChange={(e) => set(l.id, { note: e.target.value })} placeholder="설명 한 줄 (안 적어도 돼요)" aria-label="설명" className={`${field} sm:col-span-2`} data-testid="bill-note" />
          {byHand(l) && list.length > 1 && (
            <button type="button" onClick={() => setLines((c) => ({ ...c, [kind]: c[kind].filter((x) => x.id !== l.id) }))} className="tap t-sub min-h-10 justify-self-start font-semibold text-slate-600 hover:underline" data-testid="bill-drop">
              이 줄 지우기
            </button>
          )}
        </div>
      )}
    </li>
  )

  const ready = on.length > 0 && !noPrice && !doc.dropped && !doc.vatClash && (vatNow !== null || !need)
  /** 지금 받을 돈인데 한 장에 못 켠 것 */
  const over = kind === 'bill' && list.length > BILL_LINES_MAX && on.length >= BILL_LINES_MAX
  const footer =
    step === 'pick' ? (
      <div className="flex justify-end">
        <Button variant="primary" disabled={!ready || busy} onClick={() => void look()} data-testid="bill-next">
          {on.length === 0 ? '넣을 것을 고르세요' : noPrice ? '금액을 적어 주세요' : doc.dropped ? `${BILL_LINES_MAX}줄까지만 골라 주세요` : vatNow === null && need ? '부가세를 골라 주세요' : doc.vatClash ? '부가세 말을 맞춰 주세요' : `${word} 보기`}
        </Button>
      </div>
    ) : (
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={busy} onClick={() => setStep('pick')} data-testid="bill-back">
          고치기
        </Button>
        <Button variant="secondary" disabled={busy || !mineReady} onClick={() => void copy()} data-testid="bill-copy">
          <Copy aria-hidden="true" className="size-4" /> 글 복사
        </Button>
        {!phone && (
          <Button variant="secondary" disabled={busy || !mineReady} onClick={() => void image()} data-testid="bill-image">
            <ImageDown aria-hidden="true" className="size-4" /> 그림 저장
          </Button>
        )}
        {phone ? (
          <Button variant={done && kind === 'bill' ? 'secondary' : 'primary'} disabled={busy || !mineReady} onClick={() => void image()} data-testid="bill-image">
            <ImageDown aria-hidden="true" className="size-4" /> 그림으로 보내기
          </Button>
        ) : (
          <Button variant={done && kind === 'bill' ? 'secondary' : 'primary'} disabled={busy || !mineReady} onClick={() => void print()} data-testid="bill-print">
            <Printer aria-hidden="true" className="size-4" /> 인쇄 · PDF
          </Button>
        )}
        {kind === 'bill' && !viewing && (
          <Button variant={done ? 'primary' : 'secondary'} disabled={busy} onClick={() => void sent()} data-testid="bill-sent">
            보냈어요
          </Button>
        )}
      </div>
    )

  return (
    <>
      <Modal
        open
        size="lg"
        title={step === 'pick' ? '견적서 · 청구서' : `${record.companyName} ${word}`}
        onClose={() => {
          if (!busy) onClose()
        }}
        footer={footer}
      >
        {step === 'pick' ? (
          <div className="flex flex-col gap-4" data-testid="bill-pick" data-kind={kind}>
            <div role="group" aria-label="어떤 종이" className="grid grid-cols-2 rounded-(--radius-control) bg-slate-100 p-1">
              {(['quote', 'bill'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={kind === k}
                  onClick={() => {
                    setKind(k)
                    setEditing(blankId(lines[k]))
                    setDone(false)
                  }}
                  className={`tap t-body min-h-10 rounded-[8px] font-semibold ${kind === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
                  data-testid={`bill-kind-${k}`}
                >
                  {BILL_WORD[k]}
                </button>
              ))}
            </div>
            {note && (
              <p role="status" className="t-sub rounded-(--radius-control) border border-slate-200 bg-slate-50 px-3 py-2 break-keep text-slate-800" data-testid="bill-note-change">
                {note} 다시 봐 주세요.
              </p>
            )}
            <div>
              {list.length === 1 && !list[0].name && <p className="t-sub break-keep text-slate-600">{kind === 'quote' ? '적어 둔 제안이 없어요 — 직접 적어 주세요.' : '안 받은 돈이 없어요 — 직접 적어도 돼요.'}</p>}
              <ul data-testid="bill-lines">{visible.map(row)}</ul>
              <div className="flex flex-wrap items-center gap-x-4">
                <button type="button" onClick={add} disabled={on.length >= BILL_LINES_MAX || list.some((l) => !l.name)} className="tap t-sub inline-flex min-h-10 items-center gap-1 font-semibold text-brand-700 hover:underline disabled:text-slate-400" data-testid="bill-add">
                  <Plus aria-hidden="true" className="size-4" /> 직접 적기
                </button>
                {over && <span className="t-sub break-keep text-slate-700" data-testid="bill-over">한 장에 {BILL_LINES_MAX}줄까지예요 — 나머지는 다음 장에 만들어 주세요.</span>}
                {visible.length < list.length && (
                  <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-10 font-semibold text-slate-700 hover:underline" data-testid="bill-more">
                    {list.length - visible.length}개 더 보기
                  </button>
                )}
              </div>
            </div>
            <div>
              <h3 className="t-card font-semibold text-slate-900">부가세</h3>
              {need && (
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {VATS.filter(([v]) => v !== 'none' || !noneOff).map(([v, name]) => (
                    <button key={v} type="button" aria-pressed={vatNow === v} onClick={() => pickVat(v)} className={chip(vatNow === v)} data-testid={`bill-vat-${v}`}>
                      {vatNow === v && <span aria-hidden="true">✓&nbsp;</span>}
                      {name}
                    </button>
                  ))}
                </div>
              )}
              {own.length > 0 && (
                <p className="t-sub mt-1.5 flex flex-wrap items-center gap-x-2 break-keep text-slate-600" data-testid="bill-vat-own">
                  {need ? '부가세를 적어 둔 돈은 그대로 따라요.' : same ? `돈에 적어 둔 대로 — ${VAT_SAID[same]}` : '돈마다 적어 둔 대로 나눠 적어요.'}
                  <button type="button" onClick={() => setLines((c) => ({ ...c, [kind]: c[kind].map(({ vat: _own, ...l }) => l) }))} className="tap min-h-10 font-semibold text-slate-700 hover:underline" data-testid="bill-vat-clear">
                    모두 다시 고르기
                  </button>
                </p>
              )}
              <p className="t-sub mt-1.5 break-keep text-slate-600" data-testid="bill-sum">
                {vatNow === null && need ? (said.talk ? '비용 조건에 부가세 이야기가 있어요 — 맞는 것을 골라 주세요.' : '하나를 골라 주세요.') : doc.sums.length ? `합계 ${total}` : VATS.find(([v]) => v === vatNow)?.[2]}
              </p>
              {doc.vatClash && (
                <p role="alert" className="t-sub mt-1 flex flex-wrap items-center gap-x-2 break-keep text-rose-700" data-testid="bill-vat-clash">
                  비용 조건에는 '{VAT_SAID[doc.vatClash]}' 라고 적혀 있어요 — 고른 것과 달라요.
                  <button
                    type="button"
                    onClick={() => {
                      const v = doc.vatClash!
                      setLines((c) => ({ ...c, [kind]: c[kind].map(({ vat: _own, ...l }) => l) }))
                      pickVat(v)
                    }}
                    className="tap min-h-10 font-semibold text-slate-800 hover:underline"
                    data-testid="bill-vat-follow"
                  >
                    적힌 대로 고르기
                  </button>
                </p>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="t-sub font-medium text-slate-700">{kind === 'quote' ? '언제까지 유효한가요' : '언제까지 내시면 되나요'}</span>
                <DayInput value={until[kind]} clearable onDay={(d) => setUntil((c) => ({ ...c, [kind]: d }))} className={`${field} mt-1`} data-testid="bill-until" />
              </label>
              <label className="block">
                <span className="t-sub font-medium text-slate-700">비용 조건 (안 적어도 돼요)</span>
                <input value={terms[kind]} maxLength={BILL_TERMS_MAX} onChange={(e) => setTerms((c) => ({ ...c, [kind]: e.target.value }))} placeholder={kind === 'quote' ? '예: 계약할 때 절반 · 마칠 때 절반' : '예: 세금계산서는 입금 뒤 발행'} className={`${field} mt-1`} data-testid="bill-terms" />
              </label>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3" data-testid="bill-paper">
            {!mineReady && (
              <p role="status" className="t-sub flex flex-wrap items-center gap-x-2 break-keep text-slate-700" data-testid="bill-me-wait">
                내 회사 정보를 읽는 중이에요 — 읽은 뒤에 뽑을 수 있어요.
                <button type="button" onClick={() => void loadBrand(workspaceId).catch(() => showToast('아직 읽지 못했어요 — 인터넷을 확인하고 다시 눌러 주세요'))} className="tap min-h-10 font-semibold text-slate-800 hover:underline">
                  다시 읽기
                </button>
              </p>
            )}
            {doc.vatTalk && <p className="t-sub break-keep text-rose-700">비용 조건에 부가세 이야기가 남아 있어요 — 종이의 금액과 맞는지 봐 주세요.</p>}
            {missing.length > 0 && !viewing && (
              <details className="rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2" open={missing.some((m) => m.key === 'bank' || m.key === 'company')}>
                <summary className="sum-chev t-sub flex min-h-10 cursor-pointer items-center font-semibold break-keep text-slate-800" data-testid="bill-mine">
                  내 정보 {missing.length}칸이 비어 있어요 — 한 번만 적어 두세요
                </summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {missing.map((m) => (
                    <label key={m.key} className="block">
                      <span className="t-sub text-slate-700">{m.label}</span>
                      <input value={mine[m.key] ?? ''} onChange={(e) => setMine((c) => ({ ...c, [m.key]: e.target.value }))} placeholder={m.hint} className={`${field} mt-0.5`} data-testid={`bill-mine-${m.key}`} />
                    </label>
                  ))}
                </div>
                <div className="mt-2 flex justify-end">
                  <Button variant="secondary" size="sm" disabled={busy || !missing.some((m) => mine[m.key]?.trim())} onClick={() => void saveMine()} data-testid="bill-mine-save">
                    내 정보에 적기
                  </Button>
                </div>
              </details>
            )}
            <p className="t-body font-semibold break-keep text-slate-900" data-testid="bill-total">
              {doc.sums.length ? `합계 ${total}` : '금액 협의'}
              {doc.sums.length === 1 && <span className="t-sub ml-1.5 font-normal text-slate-600">일금 {wonKorean(doc.sums[0].total)}원정</span>}
            </p>
            <div className={`rounded-(--radius-control) border border-slate-200 bg-white ${zoom ? 'overflow-x-auto' : 'overflow-hidden'}`}>
              <img src={svgSrc(shown)} alt={`${word} — ${doc.to} · ${total || '금액 협의'}`} className={zoom ? 'max-w-none' : 'w-full'} style={zoom ? { width: BILL_W } : undefined} data-testid="bill-preview" />
            </div>
            <div className="flex flex-wrap items-center gap-x-4">
              {phone && (
                <button type="button" aria-pressed={zoom} onClick={() => setZoom((v) => !v)} className="tap t-sub min-h-10 font-semibold text-slate-700 hover:underline" data-testid="bill-zoom">
                  {zoom ? '한눈에 보기' : '크게 보기'}
                </button>
              )}
              {phone && (
                <button type="button" disabled={busy || !mineReady} onClick={() => void print()} className="tap t-sub min-h-10 font-semibold text-slate-700 hover:underline" data-testid="bill-print">
                  인쇄 · PDF
                </button>
              )}
              <SmsButton phone={record.contactPhone} text={text} name={record.companyName} look="link" onOpen={() => void made('문자 앱에 글을 담았어요')} testId="bill-sms" />
            </div>
            <p className="t-sub break-keep text-slate-600">{kind === 'bill' ? '세금계산서는 아니에요 — 세금계산서는 홈택스에서 따로 발행해 주세요.' : '계약하면 이 금액이 계약 완료 창에 적힌 것과 같은지 봐 주세요.'}</p>
          </div>
        )}
      </Modal>
      {step === 'paper' &&
        createPortal(
          <div className="print-document print-solo hidden bg-white print:block" aria-hidden="true">
            <img src={svgSrc(shown)} alt="" className="mx-auto block" style={{ width: '100%', maxHeight: '100vh', objectFit: 'contain' }} data-testid="bill-print-paper" />
          </div>,
          document.body,
        )}
    </>
  )
}
