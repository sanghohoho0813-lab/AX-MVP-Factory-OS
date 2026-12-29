/**
 * D-1037 명함으로 등록 — 밖에서 받은 명함을 그날 잠재고객으로, 첫 인사까지.
 *
 *  ① 명함 사진(여러 장) · 연락처 파일(.vcf) · 메일 서명 글 → ② 읽은 칸을 사진과 나란히 보고 고친다 → ③ 등록 → '첫 인사' 문구
 *  - 사진은 이 기기에서만 읽는다(보내지도 · 저장하지도 않는다). 또렷하지 않은 칸은 비우거나 '맞춰 봐 주세요' 로 알린다.
 *  - 이미 있는 업체면 새로 만들지 않고 빈 칸만 채운다 · 앞뒤로 찍은 명함은 한 곳으로 합친다.
 *  - 중간에 끊기면 넣은 곳은 넣은 대로 두고, 다시 누르면 남은 것만.
 */
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { Camera, ImagePlus } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { InlineConfirm } from '../ui/InlineConfirm'
import { OCR_PARALLEL, readCardPhoto } from '../../services/docTextExtract'
import { CARD_FIELDS, CARD_LABEL, EMPTY_CARD, cardTitle, isBlankCard, isContact, mergeCards, readCard, readVcf, sameCard, type CardField, type CardRead } from '../../services/bizCard'
import { clientOfCard, samePhoneClient, type CardMet, type CardRow } from '../../services/cardSave'
import { PLACE_MAX } from '../../services/cardMet'
import { contractStageOf, type ClientOpsRecord } from '../../types/clientOps'
import { errorText } from '../../lib/errorText'
import { useIsPhone } from '../../lib/useIsPhone'

export const CARDS_MAX = 20
/** 연락처를 통째로 내보낸 파일 — 가족 · 친구까지 켜 둔 채 내밀지 않는다 */
const VCF_ON_MAX = 10

interface Row {
  key: string
  files: File[]
  urls: string[]
  status: 'queued' | 'reading' | 'done'
  progress: string
  /** 못 읽은 까닭 */
  note: string
  card: CardRead
  unsure: CardField[]
  many: boolean
  on: boolean
}

const input = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 text-[1rem] text-slate-900 focus:border-brand-500 focus:outline-none'
const isVcf = (f: File) => /vcard/i.test(f.type) || /\.vcf$/i.test(f.name)
const isPhoto = (f: File) => f.type.startsWith('image/') || /\.(?:jpe?g|png|webp|heic|heif|bmp|gif)$/i.test(f.name)
let seq = 0
const rowOf = (over: Partial<Row>): Row => ({ key: `card${(seq += 1)}`, files: [], urls: [], status: 'done', progress: '', note: '', card: EMPTY_CARD, unsure: [], many: false, on: true, ...over })

export function CardSheet({
  clients,
  today,
  first,
  onSave,
  onClose,
}: {
  clients: readonly ClientOpsRecord[]
  today: string
  /** 대화창에 붙여 온 사진 */
  first: readonly File[]
  /** 저장 — 넣은 줄(key)을 돌려준다. 중간에 멈췄으면 까닭도 */
  onSave: (rows: CardRow[], met: CardMet) => Promise<{ saved: string[]; error: string }>
  onClose: () => void
}) {
  const phone = useIsPhone()
  const [rows, setRows] = useState<Row[]>([])
  const rowsRef = useRef<Row[]>([])
  const lanes = useRef(0)
  const gone = useRef(false)
  const [open, setOpen] = useState<string | null>(null)
  /** 크게 보는 사진 */
  const [zoom, setZoom] = useState<string | null>(null)
  const [place, setPlace] = useState('')
  const [metOn, setMetOn] = useState(today)
  const [greet, setGreet] = useState(true)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [leaving, setLeaving] = useState(false)
  const [asText, setAsText] = useState<string | null>(null)
  const camera = useRef<HTMLInputElement>(null)
  const album = useRef<HTMLInputElement>(null)

  const put = (next: Row[]) => {
    rowsRef.current = next
    setRows(next)
  }
  const patch = (key: string, p: Partial<Row>) => put(rowsRef.current.map((r) => (r.key === key ? { ...r, ...p } : r)))

  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
      for (const r of rowsRef.current) r.urls.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  /** 읽은 줄 — 앞서 넣은 명함의 뒷면이면 그 줄에 합친다 */
  const settle = (key: string, p: Partial<Row>) => {
    const me = rowsRef.current.find((r) => r.key === key)
    if (!me) return
    const card = p.card ?? me.card
    const front = rowsRef.current.find((r) => r.key !== key && r.status === 'done' && sameCard(r.card, card))
    if (!front) return patch(key, { ...p, status: 'done', progress: '' })
    const merged = mergeCards(front.card, card)
    put(
      rowsRef.current
        .filter((r) => r.key !== key)
        .map((r) => (r.key === front.key ? { ...r, card: merged, urls: [...r.urls, ...me.urls], files: [...r.files, ...me.files], unsure: r.unsure.filter((f) => merged[f] === r.card[f]) } : r)),
    )
    if (open === key) setOpen(front.key)
  }

  const lane = async () => {
    for (;;) {
      const next = rowsRef.current.find((r) => r.status === 'queued')
      if (!next || gone.current) return
      patch(next.key, { status: 'reading', progress: '읽는 중' })
      try {
        const got = await readCardPhoto(next.files[0], (ratio, label) => {
          if (!gone.current) patch(next.key, { progress: ratio > 0 && ratio < 1 ? `${label} ${Math.round(ratio * 100)}%` : label })
        })
        if (gone.current) return
        const r = readCard(got.text, got.extra)
        settle(next.key, { card: r.card, unsure: r.unsure, many: r.many, note: isBlankCard(r.card) ? '글자를 읽지 못했어요' : '' })
      } catch (cause) {
        if (gone.current) return
        settle(next.key, { note: errorText(cause, '사진을 읽지 못했어요') })
      }
    }
  }
  /** 휴대폰은 한 장씩 · PC 는 두 장씩 함께(서류 올리기와 같다) */
  const drain = () => {
    while (lanes.current < OCR_PARALLEL && rowsRef.current.some((r) => r.status === 'queued')) {
      lanes.current += 1
      void lane().finally(() => {
        lanes.current -= 1
      })
    }
  }

  const addText = (text: string): boolean => {
    const r = readCard(text)
    if (!isContact(r)) return false
    const row = rowOf({ card: r.card, unsure: r.unsure, many: r.many })
    put([...rowsRef.current, row])
    settle(row.key, {})
    setOpen(row.key)
    return true
  }

  const add = async (list: readonly File[]) => {
    if (busy || list.length === 0) return
    setMsg('')
    const room = CARDS_MAX - rowsRef.current.length
    const photos = list.filter(isPhoto)
    const books = list.filter((f) => !isPhoto(f) && isVcf(f))
    const skipped = list.length - photos.length - books.length
    const people = (await Promise.all(books.map(async (f) => readVcf(await f.text()).map((c) => ({ card: c }))))).flat()
    if (gone.current) return
    const fresh = [
      ...photos.map((f) => rowOf({ files: [f], urls: [URL.createObjectURL(f)], status: 'queued' as const })),
      ...people.map((p) => rowOf({ card: p.card, on: people.length <= VCF_ON_MAX })),
    ]
    const kept = fresh.slice(0, Math.max(0, room))
    const notes = [
      fresh.length > kept.length ? `한 번에 ${CARDS_MAX}장까지예요 — 앞의 ${kept.length}장만 넣었어요` : '',
      skipped > 0 ? '사진과 연락처 파일(.vcf)만 읽을 수 있어요' : '',
      people.length > VCF_ON_MAX ? '연락처가 많아 모두 꺼 두었어요 — 등록할 분만 켜 주세요' : '',
      books.length > 0 && people.length === 0 ? '연락처 파일에서 이름을 찾지 못했어요' : '',
    ].filter(Boolean)
    setMsg(notes.join(' · '))
    if (kept.length === 0) return
    put([...rowsRef.current, ...kept])
    if (rowsRef.current.length === 1) setOpen(kept[0].key)
    drain()
  }
  const started = useRef(false)
  useEffect(() => {
    if (started.current || first.length === 0) return
    started.current = true
    void add(first)
    // 처음 한 번 — 대화창에서 들고 온 사진
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first])

  const onPaste = (e: ClipboardEvent) => {
    const files = [...e.clipboardData.files]
    if (files.length) {
      e.preventDefault()
      void add(files)
      return
    }
    const el = e.target as HTMLElement
    if (/^(?:INPUT|TEXTAREA)$/.test(el.tagName)) return
    const text = e.clipboardData.getData('text')
    if (text.trim() && !addText(text)) setMsg('붙여 넣은 글에서 이름 · 전화를 찾지 못했어요')
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    void add([...e.dataTransfer.files])
  }

  const ready = rows.filter((r) => r.status === 'done')
  const reading = rows.length - ready.length
  const picked = ready.filter((r) => r.on && cardTitle(r.card))
  const had = useMemo(() => new Map(rows.map((r) => [r.key, r.status === 'done' ? clientOfCard(r.card, clients) : null])), [rows, clients])
  const near = useMemo(() => new Map(rows.map((r) => [r.key, r.status === 'done' ? samePhoneClient(r.card, clients) : null])), [rows, clients])
  const fresh = picked.filter((r) => !had.get(r.key)).length
  const filling = picked.length - fresh

  const close = () => {
    if (busy) return
    if (rows.length === 0 || leaving) onClose()
    else setLeaving(true)
  }

  const save = async () => {
    if (busy || picked.length === 0) return
    setBusy(true)
    setMsg('')
    const res = await onSave(picked.map(({ key, card }) => ({ key, card })), { on: metOn && metOn <= today ? metOn : today, place, greet })
    if (gone.current) return
    setBusy(false)
    put(rowsRef.current.filter((r) => !res.saved.includes(r.key)))
    if (res.error) setMsg(`${res.saved.length ? `${res.saved.length}장은 넣었어요 · 남은 것은 다시 눌러 주세요 — ` : ''}${res.error}`)
  }

  const pickers = (big: boolean) => (
    <div className={`flex flex-wrap gap-2 ${big ? 'justify-center' : ''}`}>
      {phone && (
        <Button variant={big ? 'primary' : 'secondary'} disabled={busy} onClick={() => camera.current?.click()} data-testid="card-camera">
          <Camera aria-hidden="true" className="size-4" />
          명함 찍기
        </Button>
      )}
      <Button variant={big && !phone ? 'primary' : 'secondary'} disabled={busy} onClick={() => album.current?.click()} data-testid="card-album">
        <ImagePlus aria-hidden="true" className="size-4" />
        {rows.length ? '명함 더 넣기' : phone ? '사진에서 고르기' : '명함 사진 고르기'}
      </Button>
    </div>
  )

  const line = (r: Row) => {
    const client = had.get(r.key)
    const other = near.get(r.key)
    const isOpen = open === r.key
    const name = [r.card.company, [r.card.name, r.card.title].filter(Boolean).join(' ')].filter(Boolean)
    return (
      <li key={r.key} className="flex flex-col gap-3 py-3" data-testid="card-row" data-status={r.status}>
        <div className="flex min-w-0 items-center gap-3">
          {r.status === 'done' && rows.length > 1 && (
            <input type="checkbox" checked={r.on} disabled={busy} onChange={(e) => patch(r.key, { on: e.target.checked })} aria-label={`${cardTitle(r.card) || '이 명함'} 등록하기`} className="size-5 shrink-0" data-testid="card-on" />
          )}
          {r.urls[0] && !isOpen && <img src={r.urls[0]} alt="" className="h-12 w-20 shrink-0 rounded-(--radius-control) border border-slate-200 object-cover" />}
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {r.status !== 'done' ? (
              <p role="status" className="t-sub text-slate-600" data-testid="card-reading">{r.status === 'reading' ? r.progress || '읽는 중' : '차례를 기다리는 중'}</p>
            ) : (
              <>
                <p className="t-body truncate font-bold text-slate-900" data-testid="card-name">{name[0] || r.card.mobile || r.card.email || '적을 칸이 비어 있어요'}</p>
                {!isOpen && (name[1] || r.card.mobile) && <p className="t-sub truncate text-slate-600">{[name[1], r.card.mobile].filter(Boolean).join(' · ')}</p>}
              </>
            )}
          </div>
          {r.status === 'done' && (
            <button type="button" onClick={() => setOpen(isOpen ? null : r.key)} aria-expanded={isOpen} className="tap t-sub min-h-10 shrink-0 px-1 font-semibold text-brand-700 hover:underline" data-testid="card-edit">
              {isOpen ? '접기' : '보고 고치기'}
            </button>
          )}
        </div>
        {r.status === 'done' && client && (
          <p className="t-sub break-keep text-slate-700" data-testid="card-had">
            이미 있는 업체예요 — <strong className="font-semibold">{client.companyName}</strong>({contractStageOf(client.status) === 'pre' ? '잠재고객' : '계약 고객'}) · 비어 있는 칸만 채워요
          </p>
        )}
        {r.status === 'done' && other && <p className="t-sub break-keep text-slate-700" data-testid="card-near">같은 번호가 {other.companyName}에 있어요 — 회사가 달라 새로 등록해요</p>}
        {r.status === 'done' && r.many && <p className="t-sub break-keep text-slate-700">휴대폰 번호가 둘 이상 보여요 — 명함이 여러 장이면 한 장씩 찍어 주세요</p>}
        {isOpen && r.status === 'done' && (
          <div className="flex flex-col gap-3" data-testid="card-fields">
            {r.note && <p className="t-sub break-keep text-slate-700" data-testid="card-note">{r.note}</p>}
            {r.urls.map((u, i) => (
              <div
                key={u}
                ref={(el) => {
                  // 크게 볼 때는 가운데부터 — 책상만 보이지 않게
                  if (!el || !zoom || !r.urls.includes(zoom)) return
                  el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
                  el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
                }}
                className={`rounded-(--radius-control) border border-slate-200 bg-slate-50 ${zoom && r.urls.includes(zoom) ? 'max-h-80 overflow-auto' : 'overflow-hidden'}`}
              >
                <img src={u} alt={i === 0 ? '명함 사진' : '명함 뒷면 사진'} className={zoom && r.urls.includes(zoom) ? 'w-[240%] max-w-none' : 'max-h-64 w-full object-contain'} data-testid="card-photo" />
              </div>
            ))}
            {r.urls.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <p className="t-sub break-keep text-slate-600">{r.note ? '사진을 보고 적어 주세요' : '사진과 나란히 보고 틀린 글자만 고쳐 주세요'}</p>
                <button type="button" onClick={() => setZoom(r.urls.includes(zoom ?? '') ? null : r.urls[0])} className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline" data-testid="card-zoom">
                  {r.urls.includes(zoom ?? '') ? '작게 보기' : '크게 보기'}
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {CARD_FIELDS.filter((f) => f !== 'bizNo' || r.card.bizNo).map((f) => (
                <label key={f} className={`block text-[0.875rem] text-slate-600 ${f === 'address' ? 'sm:col-span-2' : ''}`}>
                  {CARD_LABEL[f]}
                  {r.unsure.includes(f) && <span className="ml-1.5 font-semibold text-warning-700" data-testid={`card-unsure-${f}`}>맞춰 봐 주세요</span>}
                  <input
                    value={r.card[f]}
                    disabled={busy}
                    inputMode={f === 'mobile' || f === 'tel' ? 'tel' : f === 'email' ? 'email' : undefined}
                    onChange={(e) => patch(r.key, { card: { ...r.card, [f]: e.target.value }, unsure: r.unsure.filter((x) => x !== f) })}
                    className={input}
                    data-testid={`card-${f}`}
                  />
                </label>
              ))}
            </div>
            {!r.card.company.trim() && r.card.name.trim() && <p className="t-sub break-keep text-slate-600">회사 이름을 비워 두면 {r.card.name.trim()} 이름으로 등록해요</p>}
            <InlineConfirm
              label="이 명함 빼기"
              question="뺄까요?"
              confirmLabel="네, 뺍니다"
              testId="card-remove"
              className="self-start"
              onConfirm={() => {
                r.urls.forEach((u) => URL.revokeObjectURL(u))
                put(rowsRef.current.filter((x) => x.key !== r.key))
              }}
            />
          </div>
        )}
      </li>
    )
  }

  return (
    <Modal
      open
      title="명함으로 등록"
      size="lg"
      onClose={close}
      footer={
        leaving ? (
          <>
            <span className="t-sub mr-auto self-center break-keep text-slate-700">아직 등록하지 않은 명함이 {rows.length}장 있어요</span>
            <Button variant="secondary" onClick={onClose} data-testid="card-leave">그만두기</Button>
            <Button variant="primary" onClick={() => setLeaving(false)}>계속하기</Button>
          </>
        ) : rows.length > 0 ? (
          <Button variant="primary" disabled={busy || picked.length === 0 || reading > 0} onClick={() => void save()} data-testid="card-save">
            {busy ? '등록하는 중…' : reading > 0 ? `${reading}장 읽는 중…` : picked.length === 0 ? '등록할 명함을 켜 주세요' : [fresh ? `잠재고객 ${fresh}곳 등록` : '', filling ? `${filling}곳 빈 칸 채우기` : ''].filter(Boolean).join(' · ')}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4" onPaste={onPaste} onDragOver={(e) => e.preventDefault()} onDrop={onDrop} data-testid="card-sheet">
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" aria-label="명함 찍기" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
        <input ref={album} type="file" multiple accept="image/*,.vcf,text/vcard,text/x-vcard" className="sr-only" aria-label="명함 사진 고르기" data-testid="card-input" onChange={(e) => { void add([...(e.target.files ?? [])]); e.target.value = '' }} />
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <p className="t-body break-keep text-slate-800">받은 명함을 찍으면 이름 · 전화 · 회사를 읽어 잠재고객으로 등록해요.</p>
            {pickers(true)}
            <p className="t-sub break-keep text-slate-600">여러 장도 한 번에 돼요. 사진은 이 기기에서만 읽고 저장하지 않아요.</p>
            {asText === null ? (
              <button type="button" onClick={() => setAsText('')} className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline" data-testid="card-as-text">메일 서명 · 연락처 글로 붙여 넣기</button>
            ) : (
              <div className="flex w-full flex-col gap-2">
                <textarea value={asText} rows={5} autoFocus onChange={(e) => setAsText(e.target.value)} placeholder="메일 맨 아래 서명이나 이름 · 회사 · 전화가 적힌 글을 붙여 넣어 주세요" className={input} data-testid="card-text" />
                <Button variant="primary" className="self-end" disabled={!asText.trim()} onClick={() => { if (addText(asText)) setAsText(null); else setMsg('이름 · 회사 · 전화를 찾지 못했어요 — 글을 다시 봐 주세요') }} data-testid="card-text-read">읽어 보기</Button>
              </div>
            )}
          </div>
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-slate-200" data-testid="card-list">{rows.map(line)}</ul>
            {pickers(false)}
            <fieldset className="grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-[1fr_11rem]">
              <label className="block text-[0.875rem] text-slate-600">
                어디서 만났나요(안 적어도 돼요)
                <input value={place} maxLength={PLACE_MAX} disabled={busy} onChange={(e) => setPlace(e.target.value)} placeholder="예) 상공회의소 조찬모임" className={input} data-testid="card-place" />
              </label>
              <label className="block text-[0.875rem] text-slate-600">
                만난 날
                <input type="date" value={metOn} max={today} disabled={busy} onChange={(e) => setMetOn(e.target.value)} className={input} data-testid="card-day" />
              </label>
            </fieldset>
            <label className="tap flex min-h-10 items-center gap-2.5">
              <input type="checkbox" checked={greet} disabled={busy} onChange={(e) => setGreet(e.target.checked)} className="size-5" data-testid="card-greet" />
              <span className="t-body break-keep text-slate-800">등록한 뒤 첫 인사 문구도 보기</span>
            </label>
          </>
        )}
        {msg && <p role="status" className="t-sub break-keep text-slate-800" data-testid="card-msg">{msg}</p>}
      </div>
    </Modal>
  )
}
