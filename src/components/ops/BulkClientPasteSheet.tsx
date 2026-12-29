/**
 * D-582 여러 업체 한 번에 등록 — 엑셀에서 복사해 붙여넣기 → 미리 보기 → [n곳 등록].
 *
 * 📐 한 화면에 한 가지: 처음에는 붙여넣는 칸 하나만. 붙여넣으면 그 아래에 '이렇게 읽었어요' 가 펼쳐진다.
 *  - 칸은 알아서 찾고(clientBulkPaste), 틀리면 칸마다 고르개로 바꾼다.
 *  - 목록 안에서 같은 업체인 줄은 한 업체로 합친다 · 이름만 같고 대표 · 전화가 다른 곳은 사람에게 묻는다 · 이미 있는 업체는 빈 칸만 채운다(D-1017 — 적힌 값은 그대로).
 *  - D-1017 계약일 · 끝나는 날 · 받을 돈 · 업무 · 메모까지 옮기고, 마치면 '지금 챙길 것' 을 바로 보여 준다. 말없이 버리는 칸은 없다.
 *  - 저장은 clientBulkImport(있던 저장 길) 한 곳씩 — 중간에 끊기면 넣은 곳까지 남고, 다시 누르면 남은 곳만. [되돌리기] 는 방금 넣은 것만.
 *  - D-585 복사가 어려우면 [엑셀 파일 고르기] — 파일을 브라우저 안에서 읽어 같은 칸에 넣는다(올리지 않는다).
 * 규칙으로 읽는다 — AI 가 아니다.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ClipboardPaste, FileSpreadsheet } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'
import type { ClientOpsRecord } from '../../types/clientOps'
import { todayLocalDate } from '../../lib/appClock'
import { ROW_KIND_LABEL, WON_UNITS, firstLook, tableWon, type RowKind, type WonUnit } from '../../services/clientBulkMore'
import { isSecretHead } from '../../services/clientBulkSecrets'
import { ImportStopped, importClients, joinImports, kindLine, undoImport, type ImportResult, type PendingSave } from '../../services/clientBulkImport'
import { BULK_FILE_ACCEPT, readBulkFile } from '../../services/clientBulkFile'
import {
  PASTE_FIELDS, PASTE_FIELD_LABEL, bulkExtrasLine, bulkSummaryLine, guessColumns, isSharedField, isWonField, planBulk, planWorks, readTable, rowGist, rowsFromTable, skippedHeads, unitAt, wonSample,
  type PasteField,
  monthlyIn,
} from '../../services/clientBulkPaste'

const KINDS: Array<{ key: RowKind; label: string; hint: string }> = [
  { key: 'contract', label: '계약 고객', hint: '이미 일하고 있는 곳' },
  { key: 'prospect', label: '잠재고객', hint: '아직 계약 전 — 영업 보드로' },
]
/** 업무 이름이 이보다 많으면 문장이 섞인 칸이다 — 고르게 하지 않고 메모로 */
const WORKS_MAX = 10

const EXAMPLE = '회사명\t대표\t연락처\t계약일\t잔금\t비고\n한솔테크(주)\t김한솔\t010-1234-5678\t2026.3.2\t1,000,000\t격주 방문\n다움에너지\t이다움\t02-123-4567\t\t\t'

/** 두 글이 몇 글자나 다른가(앞뒤로 같은 데를 뺀 길이) — 글자를 고친 것인지 목록이 통째로 바뀐 것인지 */
function changedSpan(a: string, b: string): number {
  const max = Math.min(a.length, b.length)
  let head = 0
  while (head < max && a[head] === b[head]) head++
  let tail = 0
  while (tail < max - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  return Math.max(a.length, b.length) - head - tail
}

/** 고른 단위로 읽으면 얼마인지 — '330 → 3,300,000원' */
function sampleText(sample: string, unit: WonUnit, kind: 'fee' | 'revenue'): string {
  if (!sample) return ''
  const won = tableWon(sample, unit, kind)
  return won === null ? `${sample} → 금액으로 보기 어려워 메모에 둬요` : `${sample} → ${won.toLocaleString('ko-KR')}원`
}

export function BulkClientPasteSheet({
  open,
  records,
  workspaceId,
  onClose,
  onPartial,
  onDone,
}: {
  open: boolean
  records: ClientOpsRecord[]
  workspaceId: string | null
  onClose: () => void
  /** 중간에 멈췄을 때 — 등록된 곳까지 목록을 다시 읽는다 */
  onPartial: () => void
  /** 옮기기 · 되돌리기를 마쳤을 때 — 목록을 다시 읽는다(창은 결과를 보여 주느라 열려 있다) */
  onDone: () => void
}) {
  const [text, setText] = useState('')
  // 사람이 바꾼 칸 항목 · 제목 줄 여부 — 붙여넣은 표의 칸 수가 달라지면 버린다
  const [override, setOverride] = useState<{ width: number; columns: PasteField[] } | null>(null)
  const [headerPick, setHeaderPick] = useState<boolean | null>(null)
  const [kind, setKind] = useState<RowKind | null>(null)
  // D-1017 칸 번호 → 사람이 고른 단위 · 빈 칸 채우기 · 끈 업무 · 옮긴 결과
  const [units, setUnits] = useState<Record<number, WonUnit>>({})
  const [fillOn, setFillOn] = useState(true)
  const [worksOff, setWorksOff] = useState<string[]>([])
  /** D-1019 매달 받는 돈을 달마다 받을 돈으로 */
  const [monthlyOn, setMonthlyOn] = useState(true)
  const [done, setDone] = useState<ImportResult | null>(null)
  const [finished, setFinished] = useState(false)
  const [askUndo, setAskUndo] = useState(false)
  /** 이어서 넣을 곳 수 — 한 번에 넣는 수를 넘은 목록 */
  const [later, setLater] = useState(0)
  // 이름만 같은 곳을 다른 회사로 등록할지 · 앞서 멈춘 자리(답을 못 받은 업체가 들어가 있는지 다음에 다시 본다)
  const [asNew, setAsNew] = useState(false)
  const [stop, setStop] = useState<PendingSave | null>(null)
  const navigate = useNavigate()
  const { showToast } = useToast()
  const today = todayLocalDate()
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  // D-585 고른 파일 — 읽은 결과 한 줄 · 못 읽은 까닭
  const fileRef = useRef<HTMLInputElement>(null)
  // 멈춘 까닭은 창 맨 아래에 뜬다 — 등록 단추 옆에서는 안 보이니 그 줄로 내려 준다
  const errorRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' })
  }, [error])
  const [fileBusy, setFileBusy] = useState(false)
  const [fileNote, setFileNote] = useState('')
  const [fileError, setFileError] = useState('')

  const { cells, dropped: titles, unit: tableUnit, other } = useMemo(() => readTable(text), [text])
  // 제목 줄인지를 사람이 바꾸면 칸도 다시 찾는다
  const auto = useMemo(() => guessColumns(cells, headerPick), [cells, headerPick])
  const width = cells[0]?.length ?? 0
  const guess = useMemo(
    () => ({ header: auto.header, columns: override && override.width === width ? override.columns : auto.columns, units: Array.from({ length: width }, (_, i) => units[i]), tableUnit }),
    [auto, override, width, units, tableUnit],
  )
  const read = useMemo(() => rowsFromTable(cells, guess, today), [cells, guess, today])
  // 방금 넣은 곳은 목록을 다시 읽기 전에도 '이미 있음' 으로 — 멈춘 뒤 단추 숫자가 잠깐 예전 그대로 보이지 않게
  const known = useMemo(() => [...records, ...(done?.added ?? []).filter((a) => !records.some((r) => r.id === a.id))], [records, done])
  const plan = useMemo(() => planBulk(read.rows, known, today, { asNew }), [read, known, today, asNew])
  const fillsOf = new Map(plan.fills.map((f) => [f.row.line, f.filled]))
  const skips = [
    ...plan.dupes.map((d) => {
      const filled = fillOn ? fillsOf.get(d.row.line) : undefined
      return `${d.row.companyName} — 이미 있음${d.existing !== d.row.companyName ? `(${d.existing})` : ''}${filled ? ` · 빈 칸만 채움: ${filled.join(' · ')}` : ''}`
    }),
    ...plan.repeats.map((r) => `${r.companyName} — 목록 안의 같은 업체에 합쳐 넣음${r.more.unpaid ? ` · ${r.more.unpaidLabel} ${r.more.unpaid.toLocaleString('ko-KR')}원${[...plan.joins.values()].some((l) => l.some((j) => j.row === r && j.again === 'add')) ? ' 더함' : '은 이미 적혀 있어 더하지 않음'}` : ''}`),
  ]
  const fills = fillOn ? plan.fills : []
  const going = [...plan.add, ...fills.map((f) => f.row)]
  const heads = guess.header ? (cells[0] ?? []) : []
  /** 그 칸에 무엇이 적혀 있는지 보기 하나 — 구역 이름 · 합계 줄이 아니라 업체 줄에서 */
  const nameAt = guess.columns.indexOf('companyName')
  const sampleOf = (i: number) => cells.slice(guess.header ? 1 : 0).find((r) => r[i] && (nameAt < 0 || r[nameAt]))?.[i] || '(빈 칸)'
  /** 단위를 물어야 하는 돈 칸 — 고르기 전에는 적힌 글 그대로 메모로 */
  const wonCols = guess.columns.flatMap((f, i) => (isWonField(f) && (units[i] !== undefined || unitAt(cells, { header: guess.header, columns: guess.columns, tableUnit }, i) === 0) ? [{ i, field: f, name: heads[i] || PASTE_FIELD_LABEL[f], sample: wonSample(cells, guess.header, i) }] : []))
  const dropped = skippedHeads(cells, guess)
  const unread = going.reduce((n, r) => n + r.more.unread.length, 0)
  const unreadNames = [...new Set(going.flatMap((r) => r.more.unread))]
  const noKind = plan.add.filter((r) => !r.more.kind).length
  const works = planWorks(plan, kind)
  const worksShown = works.length <= WORKS_MAX ? works : []
  const monthly = monthlyIn([...plan.add, ...(fillOn ? plan.fills.map((f) => f.row) : [])], kind)
  const canRun = !busy && (plan.add.length > 0 ? noKind === 0 || !!kind : fills.length > 0)
  const shown = plan.add.slice(0, 6)
  const noCompany = cells.length > 0 && !guess.columns.includes('companyName')

  const pickColumn = (i: number, f: PasteField) => {
    // 한 칸만 될 수 있는 항목을 옮기면 — 그 항목이던 칸은 버리지 않고 메모로
    const next = guess.columns.map((c, j) => (j === i ? f : !isSharedField(f) && c === f ? (guess.header ? ('memo' as const) : ('skip' as const)) : c))
    setOverride({ width, columns: next })
  }

  /** 다른 목록으로 바뀌었다 — 앞 목록에서 고른 칸 · 단위('만원')가 새 목록에 그대로 붙으면 금액이 틀어진다 */
  const forgetPicks = () => {
    setOverride(null)
    setHeaderPick(null)
    setKind(null)
    setUnits({})
    setWorksOff([])
    setMonthlyOn(true)
    setFillOn(true)
    setAsNew(false)
    setFileNote('')
    setFileError('')
    setError('')
  }
  const clear = () => {
    setText('')
    setStop(null)
    forgetPicks()
  }

  const close = () => {
    if (busy) return
    // 중간에 멈춘 채 닫으면 넣은 곳을 기억해 둔다 — 다시 열어 이어서 넣거나 되돌릴 수 있게
    if (finished && !later) {
      setDone(null)
      setFinished(false)
    }
    setAskUndo(false)
    onClose()
  }

  const pickFile = async (file: File | undefined) => {
    if (!file || busy || fileBusy) return
    setFileBusy(true)
    setFileNote('')
    setFileError('')
    const res = await readBulkFile(file)
    setFileBusy(false)
    if (!res.ok) {
      setFileError(res.reason)
      return
    }
    setText(res.text)
    forgetPicks()
    setFileNote(res.note)
  }

  const run = async () => {
    if (!canRun) return
    setBusy(true)
    setError('')
    setProgress(0)
    const on = worksShown.map((w) => w.name).filter((w) => !worksOff.includes(w))
    try {
      const res = await importClients(workspaceId, { rows: read.rows, kind, fillExisting: fillOn, asNew, works: on, monthly: monthlyOn, resume: stop ?? undefined }, setProgress)
      setDone((prev) => (prev ? joinImports(prev, res) : res))
      setFinished(true)
      // 한 번에 넣는 수를 넘었으면 목록과 고른 것을 그대로 둔다 — 결과 화면에서 이어서 넣는다
      if (plan.later) setLater(plan.later)
      else clear()
      setStop(null)
      onDone()
    } catch (cause) {
      if (cause instanceof ImportStopped) {
        // 멈춘 곳까지는 들어갔다 — 이어서 넣은 것과 한 묶음으로 되돌릴 수 있게
        const part = cause.done
        setDone((prev) => (prev ? joinImports(prev, part) : part))
        setStop(cause.pending)
        setError(`${part.added.length + part.filled.length}곳은 넣었고, '${cause.at || '다음 곳'}' 에서 멈췄어요 — ${cause.message}. 다시 누르면 남은 곳만 이어서 넣습니다.`)
      } else setError(cause instanceof Error ? cause.message : '저장하지 못했습니다')
      onPartial()
    } finally {
      setBusy(false)
    }
  }

  const undo = async () => {
    if (!done || busy) return
    setBusy(true)
    try {
      const r = await undoImport(workspaceId, done, stop)
      setDone(null)
      setLater(0)
      setStop(null)
      setFinished(false)
      setAskUndo(false)
      setError('')
      onDone()
      onClose()
      showToast(`되돌렸어요 — 방금 등록한 ${r.removed}곳을 뺐어요${r.restored ? ` · 채운 칸 ${r.restored}곳도 비웠어요` : ''}${r.kept ? ` · 그사이 고친 ${r.kept}곳은 남겨 두었어요` : ''}`)
    } catch (cause) {
      setError(`모두 되돌리지는 못했어요 — ${cause instanceof Error ? cause.message : '다시 눌러 주세요'}`)
      onPartial()
    } finally {
      setBusy(false)
    }
  }

  const moved = done ? [...done.added, ...done.filled.map((f) => f.after)] : []
  const look = finished ? firstLook(moved, today) : []

  const undoBox =
    moved.length === 0 ? null : askUndo ? (
      <div className="flex flex-wrap items-center gap-2" data-testid="bulk-undo-ask">
        <p className="t-sub min-w-0 flex-1 break-keep text-slate-800">방금 등록한 업체를 다시 빼고, 채운 칸은 비울까요? 그사이 고친 업체는 남겨 둬요.</p>
        <Button variant="secondary" onClick={() => setAskUndo(false)} disabled={busy}>
          그대로 두기
        </Button>
        <Button variant="secondary" onClick={() => void undo()} disabled={busy} data-testid="bulk-undo-yes">
          {busy ? '되돌리는 중…' : '네, 되돌리기'}
        </Button>
      </div>
    ) : (
      <button type="button" onClick={() => setAskUndo(true)} disabled={busy} className="tap t-sub min-h-10 self-start font-semibold text-slate-600 underline underline-offset-2" data-testid="bulk-undo">
        {finished ? '잘못 옮겼으면 되돌리기' : `지금까지 넣은 ${moved.length}곳 되돌리기`}
      </button>
    )

  return (
    <Modal
      open={open}
      title={finished ? '고객 목록을 옮겼어요' : '여러 업체 한 번에 등록'}
      onClose={close}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>
            닫기
          </Button>
          {finished && later > 0 ? (
            <Button variant="primary" onClick={() => { setLater(0); setFinished(false) }} disabled={busy} data-testid="bulk-done-more">
              남은 {later}곳 이어서 넣기
            </Button>
          ) : finished ? (
            <Button variant="primary" onClick={() => { close(); navigate('/') }} disabled={busy} data-testid="bulk-done-today">
              오늘 화면에서 보기
            </Button>
          ) : (
            <Button variant="primary" onClick={() => void run()} disabled={!canRun} data-testid="bulk-paste-submit">
              {busy ? `넣는 중 ${progress} / ${going.length}` : plan.add.length > 0 ? `${plan.add.length}곳 등록` : fills.length > 0 ? `${fills.length}곳 빈 칸 채우기` : '등록'}
            </Button>
          )}
        </>
      }
    >
      {finished && done ? (
        <div className="flex flex-col gap-4" data-testid="bulk-done">
          <p className="t-body break-keep text-slate-800" role="status" data-testid="bulk-done-line">
            {done.added.length > 0 && (
              <>
                새로 <b className="font-bold text-slate-900">{done.added.length}곳</b>을 등록했어요
              </>
            )}
            {done.added.length > 0 && done.filled.length > 0 && ' · '}
            {done.filled.length > 0 && (
              <>
                이미 있던 <b className="font-bold text-slate-900">{done.filled.length}곳</b>의 빈 칸을 채웠어요
              </>
            )}
            {done.added.length + done.filled.length === 0 && '새로 넣을 것이 없었어요'}
          </p>
          <section className="rounded-(--radius-panel) border border-slate-200 bg-white p-3" aria-label="지금 챙길 것">
            <h3 className="t-body font-bold text-slate-900">지금 챙길 것</h3>
            {look.length === 0 ? (
              <p className="t-sub mt-1 break-keep text-slate-700">날짜가 가까운 일은 없어요 — 업체를 눌러 서류를 올리면 맞는 제안이 나와요.</p>
            ) : (
              <ul className="mt-1 flex flex-col divide-y divide-slate-100">
                {look.map((l) => (
                  <li key={l.key} className="py-2" data-testid="bulk-done-look" data-key={l.key}>
                    <p className="t-sub break-keep text-slate-700">
                      {l.label} <b className="font-bold text-slate-900 tabular-nums">{l.count}</b>
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3">
                      {l.items.map((x, i) => (
                        <button key={`${x.id}-${i}`} type="button" onClick={() => { close(); navigate(`/ops/clients/${x.id}`) }} disabled={busy} className="tap t-body min-h-10 text-left font-semibold break-keep text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-700" data-testid="bulk-done-client">
                          {x.text}
                        </button>
                      ))}
                      {l.count > l.items.length && <span className="t-sub text-slate-600">외 {l.count - l.items.length}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {error && (
            <p role="alert" className="t-sub font-semibold break-keep text-danger-700">
              {error}
            </p>
          )}
          {undoBox}
        </div>
      ) : (
      <div className="flex flex-col gap-4" data-testid="bulk-paste">
        <p className="t-body break-keep text-slate-800">
          <strong className="font-bold text-slate-900">엑셀에서 고객 목록을 복사해 아래 칸에 붙여넣거나, 엑셀 파일을 그대로 고르세요.</strong> 한 줄에 한 곳 — 칸 순서는 상관없어요. 전화 · 계약일 · 끝나는 날 · 받을 돈 · 업무 · 비고까지 알아서 제자리에 넣어요.
        </p>
        <label className="flex flex-col gap-1.5">
          <span className="t-sub flex items-center gap-1.5 font-semibold text-slate-800">
            <ClipboardPaste aria-hidden="true" className="size-4" /> 붙여넣는 칸
          </span>
          <textarea
            value={text}
            onChange={(e) => {
              const next = e.target.value
              // 한두 글자 고친 것이 아니라 통째로 바뀌었으면(붙여넣기 · 모두 지우기) 앞 목록에서 고른 것을 잊는다
              if ((e.nativeEvent as InputEvent).inputType === 'insertFromPaste' || changedSpan(text, next) > 20 || !next.trim()) forgetPicks()
              setText(next)
              setError('')
              setFileNote('')
            }}
            rows={cells.length > 0 ? 4 : 7}
            disabled={busy}
            placeholder={`예)\n${EXAMPLE}`}
            spellCheck={false}
            className="w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 font-mono text-[0.9375rem] whitespace-pre text-slate-900"
            data-testid="bulk-paste-text"
          />
        </label>
        {/* D-585 복사 · 붙여넣기가 어려우면 파일을 그대로 — 브라우저 안에서만 읽는다 */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <input
            ref={fileRef}
            type="file"
            accept={BULK_FILE_ACCEPT}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              void pickFile(f)
            }}
            data-testid="bulk-paste-file-input"
          />
          <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy || fileBusy} data-testid="bulk-paste-file">
            <FileSpreadsheet aria-hidden="true" className="size-4" />
            {fileBusy ? '읽는 중…' : '엑셀 파일 고르기'}
          </Button>
          <span className="t-sub break-keep text-slate-600">복사가 어려우면 파일을 그대로 고르세요(.xlsx · .xls · .csv) — 파일은 올리지 않고 이 화면에서만 읽어요.</span>
        </div>
        {fileNote && (
          <p role="status" className="t-sub font-semibold break-keep text-slate-800" data-testid="bulk-paste-file-note">
            {fileNote}
          </p>
        )}
        {fileError && (
          <p role="alert" className="t-sub font-semibold break-keep text-danger-700" data-testid="bulk-paste-file-error">
            {fileError}
          </p>
        )}

        {cells.length > 0 && (
          <section className="flex flex-col gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-3" aria-label="이렇게 읽었어요">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="t-body font-bold text-slate-900">이렇게 읽었어요</h3>
              <label className="t-sub flex min-h-10 cursor-pointer items-center gap-2 text-slate-800">
                <input type="checkbox" checked={guess.header} onChange={(e) => { setHeaderPick(e.target.checked); setOverride(null) }} disabled={busy || cells.length < 2} className="size-4" data-testid="bulk-paste-header" />
                첫 줄은 제목 줄이에요
              </label>
            </div>
            {/* 칸마다 무엇인지 — 틀리면 고르개로 바꾼다. 칸이 많으면 접어 둔다 */}
            <details open={guess.columns.length <= 6 || noCompany} key={`${width}-${noCompany}`}>
              <summary className="sum-chev t-sub min-h-10 cursor-pointer py-2 font-semibold text-slate-800" data-testid="bulk-paste-cols-open">
                칸 {guess.columns.length}개 — 잘못 읽었으면 고치기
              </summary>
            <div className="mt-1 grid grid-cols-[repeat(auto-fill,minmax(8rem,1fr))] gap-2" data-testid="bulk-paste-cols">
              {guess.columns.map((f, i) => (
                <label key={i} className="flex min-w-0 flex-col gap-1">
                  <span className="t-meta truncate text-slate-600">
                    {heads[i] || `${i + 1}번째 칸`} · {isSecretHead(heads[i] ?? '') ? '(비밀 칸)' : sampleOf(i)}
                  </span>
                  <select value={f} onChange={(e) => pickColumn(i, e.target.value as PasteField)} disabled={busy} className="min-h-10 w-full rounded-(--radius-control) border border-slate-300 bg-white px-2 text-[0.9375rem] text-slate-900" data-testid="bulk-paste-col" data-col={i}>
                    {PASTE_FIELDS.map((p) => (
                      <option key={p} value={p}>
                        {PASTE_FIELD_LABEL[p]}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            </details>
            {noCompany ? (
              <p role="status" className="t-sub font-semibold break-keep text-danger-700" data-testid="bulk-paste-nocompany">
                어느 칸이 회사 이름인지 찾지 못했어요 — 위 고르개에서 한 칸을 '회사 이름' 으로 골라 주세요.
              </p>
            ) : (
              <>
                <p className="t-sub font-semibold break-keep text-slate-900" role="status" data-testid="bulk-paste-summary" data-add={plan.add.length} data-dupes={plan.dupes.length} data-repeats={plan.repeats.length}>
                  {bulkSummaryLine(plan, read)}
                </p>
                {other > 0 && (
                  <p className="t-sub font-semibold break-keep text-slate-900" data-testid="bulk-paste-other">
                    아래에 칸이 다른 표가 하나 더 있어요 — 그 {other}줄은 이번에 넣지 않아요. 따로 복사해서 한 번 더 붙여넣어 주세요.
                  </p>
                )}
                {titles > 0 && (
                  <p className="t-sub break-keep text-slate-700" data-testid="bulk-paste-titles">
                    표 위의 {titles}줄(제목)은 빼고 읽었어요
                  </p>
                )}
                {bulkExtrasLine(plan.add, plan.joins) && (
                  <p className="t-sub break-keep text-slate-700" data-testid="bulk-paste-extras">
                    {bulkExtrasLine(plan.add, plan.joins)}
                  </p>
                )}
                {wonCols.map((c) => (
                  <div key={c.i} className="flex flex-wrap items-center gap-2" data-testid="bulk-paste-unit" data-col={c.i}>
                    <span className="t-sub font-semibold break-keep text-slate-900">‘{c.name}’ 숫자의 단위는?</span>
                    {WON_UNITS.filter((u) => u.value).map((u) => (
                      <button
                        key={u.value}
                        type="button"
                        aria-pressed={units[c.i] === u.value}
                        onClick={() => setUnits((m) => ({ ...m, [c.i]: u.value }))}
                        disabled={busy}
                        className={`tap min-h-10 rounded-full border px-3 text-[0.9375rem] font-semibold ${units[c.i] === u.value ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'}`}
                      >
                        {u.label}
                      </button>
                    ))}
                    <span className="t-sub break-keep text-slate-600" data-testid="bulk-paste-unit-sample">
                      {units[c.i] ? sampleText(c.sample, units[c.i], c.field === 'revenue' ? 'revenue' : 'fee') : '고르지 않으면 적힌 그대로 메모에 둬요'}
                    </span>
                  </div>
                ))}
                {unread > 0 && (
                  <p className="t-sub break-keep text-slate-700" data-testid="bulk-paste-unread">
                    또렷하게 못 읽은 값 {unread}개는 적힌 그대로 메모에 둬요 — {unreadNames.slice(0, 4).join(' · ')}
                  </p>
                )}
                {read.secrets > 0 && (
                  <p className="t-sub break-keep text-slate-700" data-testid="bulk-paste-secrets">
                    주민등록번호 · 비밀번호로 보이는 글을 {read.secrets}칸에서 빼고 읽었어요
                  </p>
                )}
                {dropped.length > 0 && (
                  <p className="t-sub break-keep text-slate-700" data-testid="bulk-paste-dropped">
                    넣지 않는 칸 — {dropped.map((d) => (d.secret ? `${d.name}(비밀 칸이라 읽지 않아요)` : d.name)).join(' · ')}
                  </p>
                )}
                {shown.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[30rem] border-collapse text-left text-[0.9375rem]" data-testid="bulk-paste-preview">
                      <thead>
                        <tr className="text-slate-600">
                          {(['companyName', 'contactName', 'contactPhone', 'businessNumber'] as const).map((f) => (
                            <th key={f} className="border-b border-slate-200 px-2 py-1.5 font-semibold">
                              {f === 'contactName' ? '대표 · 담당자' : PASTE_FIELD_LABEL[f]}
                            </th>
                          ))}
                          <th className="border-b border-slate-200 px-2 py-1.5 font-semibold">같이 넣는 것</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((r) => (
                          <tr key={r.line} data-testid="bulk-paste-row">
                            <td className="border-b border-slate-100 px-2 py-1.5 font-semibold break-keep text-slate-900">{r.companyName}</td>
                            <td className="border-b border-slate-100 px-2 py-1.5 text-slate-800">{r.contactName || '—'}</td>
                            <td className="border-b border-slate-100 px-2 py-1.5 whitespace-nowrap text-slate-800 tabular-nums">{r.contactPhone || '—'}</td>
                            <td className="border-b border-slate-100 px-2 py-1.5 whitespace-nowrap text-slate-800 tabular-nums">{r.businessNumber || '—'}</td>
                            <td className="min-w-48 border-b border-slate-100 px-2 py-1.5 break-keep text-slate-800" data-testid="bulk-paste-gist">{rowGist(r) || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {plan.add.length > shown.length && <p className="t-sub mt-1.5 text-slate-600">… 외 {plan.add.length - shown.length}곳</p>}
                  </div>
                )}
                {plan.fills.length > 0 && (
                  <label className="t-sub flex min-h-10 cursor-pointer items-center gap-2 text-slate-800">
                    <input type="checkbox" checked={fillOn} onChange={(e) => setFillOn(e.target.checked)} disabled={busy} className="size-4 shrink-0" data-testid="bulk-paste-fill" />
                    <span className="break-keep">
                      이미 있는 업체 가운데 <b className="font-bold text-slate-900">{plan.fills.length}곳</b>은 빈 칸만 채우기 — 적혀 있는 값은 그대로 둬요
                    </span>
                  </label>
                )}
                {plan.unsure.length > 0 && (
                  <div className="flex flex-col gap-1" data-testid="bulk-paste-unsure">
                    <label className="t-sub flex min-h-10 cursor-pointer items-center gap-2 text-slate-800">
                      <input type="checkbox" checked={asNew} onChange={(e) => setAsNew(e.target.checked)} disabled={busy} className="size-4 shrink-0" data-testid="bulk-paste-asnew" />
                      <span className="break-keep">
                        이름만 같고 대표 · 전화 · 지역이 다른 <b className="font-bold text-slate-900">{plan.unsure.length}곳</b>을 다른 회사로 새로 등록하기
                      </span>
                    </label>
                    <p className="t-sub break-keep text-slate-600">
                      {plan.unsure.slice(0, 5).map((u) => `${u.row.companyName}${u.row.more.representativeName ? `(${u.row.more.representativeName})` : ''}`).join(' · ')}
                      {plan.unsure.length > 5 ? ` 외 ${plan.unsure.length - 5}곳` : ''} — 켜지 않으면 이번에는 넣지 않아요
                    </p>
                  </div>
                )}
                {read.left.length > 0 && (
                  <details className="t-sub text-slate-800" data-testid="bulk-paste-left">
                    <summary className="sum-chev min-h-10 cursor-pointer py-2 font-semibold">업체가 아니라고 보고 뺀 줄 {read.left.length} 보기</summary>
                    <ul className="flex flex-col gap-1 pb-1 pl-1">
                      {read.left.slice(0, 30).map((l, i) => (
                        <li key={i} className="break-keep">
                          {l || '(빈 줄)'}
                        </li>
                      ))}
                      {read.left.length > 30 && <li>… 외 {read.left.length - 30}줄</li>}
                    </ul>
                  </details>
                )}
                {skips.length > 0 && (
                  <details className="t-sub text-slate-800" data-testid="bulk-paste-skips">
                    <summary className="sum-chev min-h-10 cursor-pointer py-2 font-semibold">이미 있거나 겹치는 곳 {skips.length} 보기</summary>
                    <ul className="flex flex-col gap-1 pb-1 pl-1">
                      {skips.slice(0, 30).map((s, i) => (
                        <li key={i} className="break-keep">
                          {s}
                        </li>
                      ))}
                      {skips.length > 30 && <li>… 외 {skips.length - 30}곳</li>}
                    </ul>
                  </details>
                )}
              </>
            )}
          </section>
        )}

        {plan.add.length > 0 && !noCompany && noKind < plan.add.length && (
          <p className="t-sub break-keep text-slate-800" data-testid="bulk-paste-kinds">
            목록의 구분대로 넣어요 — <b className="font-semibold text-slate-900">{kindLine(plan.add, kind, ROW_KIND_LABEL)}</b>
          </p>
        )}
        {plan.add.length > 0 && !noCompany && noKind > 0 && (
          <fieldset>
            <legend className="t-sub font-semibold text-slate-800">{noKind < plan.add.length ? `구분이 비어 있는 ${noKind}곳은 어떤 업체인가요` : '이 목록은 어떤 업체인가요'}</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {KINDS.map((o) => (
                <button
                  key={o.key}
                  type="button"
                  aria-pressed={kind === o.key}
                  onClick={() => setKind(o.key)}
                  disabled={busy}
                  className={`tap flex min-h-14 flex-col items-start rounded-(--radius-control) border px-3 py-2 text-left ${kind === o.key ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
                  data-testid="bulk-paste-kind"
                  data-value={o.key}
                >
                  <span className="text-[1rem] font-bold text-slate-900">{o.label}</span>
                  <span className="t-sub text-slate-600">{o.hint}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {(monthly.day > 0 || monthly.noDay > 0) && !noCompany && (
          <div className="flex flex-col gap-1" data-testid="bulk-paste-monthly">
            {monthly.day > 0 && (
              <label className="tap t-body flex min-h-11 cursor-pointer items-center gap-2.5 text-slate-900">
                <input type="checkbox" checked={monthlyOn} onChange={(e) => setMonthlyOn(e.target.checked)} disabled={busy} className="size-5 shrink-0 accent-brand-600" />
                <span className="break-keep">
                  매달 받는 돈 {monthly.day}곳 · 월 {monthly.amount.toLocaleString('ko-KR')}원 — 다음 받는 날부터 달마다 받을 돈으로
                </span>
              </label>
            )}
            {monthly.noDay > 0 && <p className="t-sub break-keep text-slate-600">매달 며칠에 받는지 안 적힌 {monthly.noDay}곳은 메모에 적어 둬요 — 업체 수금 탭에서 넣으세요.</p>}
          </div>
        )}
        {worksShown.length > 0 && !noCompany && (
          <fieldset data-testid="bulk-paste-works">
            <legend className="t-sub font-semibold break-keep text-slate-800">업무 탭에서 바로 시작할 일 — 끄면 메모에만 남아요</legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {worksShown.map((w) => {
                const on = !worksOff.includes(w.name)
                return (
                  <button
                    key={w.name}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setWorksOff((l) => (on ? [...l, w.name] : l.filter((x) => x !== w.name)))}
                    disabled={busy}
                    className={`tap min-h-10 rounded-full border px-3 text-[0.9375rem] font-semibold break-keep ${on ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
                    data-testid="bulk-paste-work"
                    data-name={w.name}
                  >
                    {on ? '✓ ' : ''}
                    {w.name} {w.count}곳
                  </button>
                )
              })}
            </div>
          </fieldset>
        )}

        {error && (
          <p ref={errorRef} role="alert" className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 font-semibold break-keep text-danger-700" data-testid="bulk-paste-error">
            {error}
          </p>
        )}
        {/* 중간에 멈췄을 때 — 넣은 곳까지만이라도 되돌릴 수 있게 */}
        {undoBox}
        <p className="t-sub break-keep text-slate-600">주민등록번호 · 비밀번호는 어느 칸에 있어도 넣지 않아요. 등록한 뒤 업체를 눌러 사업자등록증을 올리면 나머지 칸이 채워져요.</p>
      </div>
      )}
    </Modal>
  )
}
