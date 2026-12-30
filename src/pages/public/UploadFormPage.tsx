/**
 * L-41 · D-652 서류 올리기 공개 화면 (/up/<20자리>) — 로그인 없음 · OS 로고 · 이름 없음.
 *
 * 컨설턴트가 카톡으로 보낸 주소를 업체 대표가 휴대폰으로 연다 → 서류마다 [사진 찍기 · 파일 고르기] → 그 업체 서류함으로 바로 간다
 * (서버 0031 — 서버가 정한 경로에만 넣는다 · 컨설턴트가 [이 칸에 넣기] 를 눌러야 서류함 칸이 바뀐다).
 *
 *  - 화면이 읽는 것은 업체 이름 · 받을 서류 이름 · 한 줄 안내 · 기한 · 서류마다 올린 개수뿐(파일 이름 · 다른 서류 · 작업공간 0).
 *  - 라우터 · 로그인 준비 밖에서 바로 그린다(App.tsx) — 컨설턴트 브라우저에서 열어도 그 사람 자격으로 올리지 않는다(세션 없는 연결).
 *  - 60대 기준: 글자 16px 이상 · 누르는 칸 52px · 쉬운 말 · 한 줄에 한 서류. 사진으로 찍어도 된다.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, CheckCircle2, RotateCcw } from 'lucide-react'
import {
  OTHER_UPLOAD_LABEL,
  UploadRetryError,
  linkUntil,
  loadPublicUploadForm,
  uploadAccept,
  uploadErrorText,
  uploadPublicFile,
  type PublicUploadLoad,
} from '../../services/uploadLink'

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-slate-50 px-4 py-6 sm:py-10" data-testid="up-page">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4 rounded-(--radius-panel) border border-slate-200 bg-white p-5 sm:p-7">{children}</div>
      <p className="mx-auto mt-3 max-w-[560px] px-1 text-[0.9375rem] break-keep text-slate-600">올린 서류는 이 주소를 보내 준 분께만 전달돼요.</p>
    </main>
  )
}

interface RowState {
  busy: boolean
  /** 이번에 올린 수 */
  added: number
  error: string
  progress: string
  /** 이번에 올린 파일 이름 — 제대로 골랐는지 눈으로 보게(이 화면에서 올린 것만 · 예전에 올린 것은 개수만) */
  names: string[]
  /** 끊겨서 못 올린 파일 — 다시 고르지 않고 [다시 올리기] */
  failed: File[]
  /** 형식 · 크기 때문에 받지 못한 파일 수(이번에 고른 것) */
  refused: number
}

const EMPTY_ROW: RowState = { busy: false, added: 0, error: '', progress: '', names: [], failed: [], refused: 0 }

const idOf = (f: File) => `${f.name}|${f.size}|${f.lastModified}`
/** 'IMG_5.jpg · IMG_6.jpg 외 4장' — 몇 장인지 빠뜨리지 않는다 */
const namesOf = (list: readonly string[]) => `${list.slice(0, 3).join(' · ')}${list.length > 3 ? ` 외 ${list.length - 3}개` : ''}`

function DocRow({
  label,
  docKey,
  sent,
  row,
  onFiles,
  onRetry,
}: {
  label: string
  docKey: string
  sent: number
  row: RowState
  onFiles: (files: File[]) => void
  onRetry: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const total = sent + row.added
  return (
    <li className="flex flex-col gap-2 border-t border-slate-200 pt-3.5 first:border-t-0 first:pt-0" data-testid="up-doc" data-key={docKey}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-lg font-semibold break-keep text-slate-900">{label}</span>
        {total > 0 && (
          <span className="inline-flex shrink-0 items-center gap-1 text-base font-semibold text-success-700" data-testid="up-doc-done">
            <CheckCircle2 aria-hidden="true" className="size-5" />
            {total}개 올렸어요
          </span>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={uploadAccept()}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="up-file"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
      <button
        type="button"
        disabled={row.busy}
        onClick={() => inputRef.current?.click()}
        className={`inline-flex min-h-13 items-center justify-center gap-2 rounded-(--radius-control) px-4 text-lg font-bold disabled:opacity-60 ${
          total > 0 ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50' : 'bg-brand-600 text-white hover:bg-brand-700'
        }`}
        data-testid="up-pick"
      >
        <Camera aria-hidden="true" className="size-5" />
        {row.busy ? row.progress || '올리는 중…' : total > 0 ? '더 올리기' : '사진 찍기 · 파일 고르기'}
      </button>
      {row.names.length > 0 && (
        <ul className="flex flex-col gap-0.5" data-testid="up-names">
          {row.names.slice(-5).map((n, i) => (
            <li key={`${n}-${i}`} className="truncate text-base text-slate-700">
              {n}
            </li>
          ))}
        </ul>
      )}
      {row.error && (
        <p role="alert" className="text-base break-keep text-danger-700" data-testid="up-error">
          {row.error}
        </p>
      )}
      {row.failed.length > 0 && !row.busy && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-13 items-center justify-center gap-2 rounded-(--radius-control) bg-brand-600 px-4 text-lg font-bold text-white hover:bg-brand-700"
          data-testid="up-retry"
        >
          <RotateCcw aria-hidden="true" className="size-5" />
          못 올린 {row.failed.length}개 다시 올리기
        </button>
      )}
    </li>
  )
}

export default function UploadFormPage({ slug }: { slug: string }) {
  const [load, setLoad] = useState<PublicUploadLoad | null>(null)
  const [rows, setRows] = useState<Record<string, RowState>>({})
  const [tries, setTries] = useState(0)

  useEffect(() => {
    let alive = true
    void loadPublicUploadForm(slug).then((r) => {
      if (!alive) return
      setLoad(r)
      if (r.status === 'open') document.title = `${r.title} 서류 올리기`
    })
    return () => {
      alive = false
    }
  }, [slug, tries])

  /** 이 화면에서 이미 올린 파일(칸 + 이름 + 크기) — 같은 파일을 두 번 고르면 다시 올리지 않는다 */
  const sentFiles = useRef(new Set<string>())
  const patch = (key: string, p: Partial<RowState>) => setRows((cur) => ({ ...cur, [key]: { ...EMPTY_ROW, ...cur[key], ...p } }))

  /** 올리는 중 링크가 닫혔을 때 — 못 보낸 수 */
  const [cut, setCut] = useState(0)
  const anyBusy = Object.values(rows).some((r) => r.busy)
  // D-1062 올리는 중에 창을 닫거나 새로 고치면 남은 사진이 조용히 빠진다 — 한 번 묻는다
  useEffect(() => {
    if (!anyBusy) return
    const ask = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [anyBusy])

  const send = async (key: string, files: File[]) => {
    if (!files.length) return
    const picked = new Set(files.map(idOf))
    // 다시 고른 파일은 '못 올린 것' 에서 빼고 새로 올린다 — 고르지 않은 것은 그대로 남는다
    const keep = (rows[key]?.failed ?? []).filter((f) => !picked.has(idOf(f)))
    patch(key, { busy: true, error: '', progress: '', failed: keep, refused: 0 })
    const again: File[] = []
    const why = new Map<string, string[]>()
    const note = (msg: string, name: string) => why.set(msg, [...(why.get(msg) ?? []), name])
    let refused = 0
    let same = 0
    let down = 0
    for (let i = 0; i < files.length; i += 1) {
      const f = files[i]
      if (files.length > 1) patch(key, { progress: `올리는 중… ${i + 1}/${files.length}` })
      if (sentFiles.current.has(`${key}|${idOf(f)}`)) {
        same += 1
        continue
      }
      try {
        const r = await uploadPublicFile(slug, key, f)
        if (r === 'closed') {
          setCut(files.length - i - same + keep.length + again.length)
          patch(key, { busy: false, progress: '' })
          setLoad({ status: 'closed' })
          return
        }
        down = 0
        sentFiles.current.add(`${key}|${idOf(f)}`)
        setRows((cur) => ({ ...cur, [key]: { ...EMPTY_ROW, ...cur[key], added: (cur[key]?.added ?? 0) + 1, names: [...(cur[key]?.names ?? []), f.name] } }))
      } catch (cause) {
        const msg = cause instanceof Error ? cause.message : uploadErrorText(cause)
        if (!(cause instanceof UploadRetryError)) {
          refused += 1
          note(msg, f.name)
          continue
        }
        again.push(f)
        note(msg, f.name)
        down += 1
        // 연달아 둘이 안 되면 연결이 끊긴 것 — 남은 것을 하나씩 기다리게 하지 않고 [다시 올리기] 로
        if (down >= 2) {
          for (const rest of files.slice(i + 1)) {
            if (sentFiles.current.has(`${key}|${idOf(rest)}`)) continue
            again.push(rest)
            note(msg, rest.name)
          }
          break
        }
      }
    }
    const lines = [...why].map(([msg, names]) => (files.length > 1 ? `${names.length}개는 못 올렸어요(${namesOf(names)}) — ${msg}` : msg))
    if (same > 0) lines.push(files.length > 1 ? `${same}개는 이미 올린 파일이에요.` : `${files[0].name} — 이미 올린 파일이에요`)
    patch(key, { busy: false, progress: '', error: lines.join(' '), failed: [...keep, ...again], refused })
  }

  if (!load) {
    return (
      <Shell>
        <p role="status" className="text-base text-slate-700" data-testid="up-loading">
          서류 올리기 화면을 여는 중…
        </p>
      </Shell>
    )
  }
  if (load.status === 'closed') {
    // 올리는 도중에 닫혔으면 앞서 올라간 것은 전달됐다 — 하나도 안 간 줄 알고 처음부터 다시 보내지 않게
    const went = Object.values(rows).flatMap((r) => r.names)
    return (
      <Shell>
        <h1 className="text-xl font-bold break-keep text-slate-900" data-testid="up-closed">
          이 주소는 지금 서류를 받지 않아요
        </h1>
        {went.length > 0 && (
          <p className="text-base break-keep text-slate-800" data-testid="up-closed-sent">
            <b className="font-semibold">이미 올리신 {went.length}개는 전달됐어요</b> — {namesOf(went)}.{cut > 0 ? ` 나머지 ${cut}개는 새 주소로 보내 주세요.` : ''}
          </p>
        )}
        <p className="text-base break-keep text-slate-700">기한이 지났거나 닫힌 주소예요. 주소를 보내 준 분께 새 주소를 물어봐 주세요.</p>
      </Shell>
    )
  }
  if (load.status === 'error') {
    return (
      <Shell>
        <h1 className="text-xl font-bold break-keep text-slate-900" data-testid="up-error-page">
          잠깐 연결이 안 됐어요
        </h1>
        <button type="button" onClick={() => setTries((n) => n + 1)} className="tap min-h-12 rounded-(--radius-control) border border-slate-300 bg-white px-4 text-base font-semibold text-slate-800 hover:bg-slate-50">
          다시 열기
        </button>
      </Shell>
    )
  }

  const until = linkUntil(load.expiresAt)
  const docs = [...load.docs, { key: '', label: load.docs.length ? OTHER_UPLOAD_LABEL : '올릴 서류' }]
  const doneIn = (key: string) => (load.sent[key] ?? 0) + (rows[key]?.added ?? 0) > 0
  const anyDone = docs.some((d) => doneIn(d.key))
  /** D-1038 부탁받은 서류 가운데 아직 안 올린 것 — 하나만 올리고 '닫으셔도 돼요' 를 보고 닫아 버리지 않게 */
  const left = load.docs.filter((d) => !doneIn(d.key))
  /** 이번에 하나라도 올렸나 · 지난번에 올린 것뿐인 서류 — 같은 서류를 새로 부탁받고 다시 연 분께 '다 올리셨어요' 라고 하지 않는다 */
  const now = docs.some((d) => (rows[d.key]?.added ?? 0) > 0)
  /** 아직 안 끝났거나 못 올린 것이 있으면 '다 올리셨어요 · 닫으셔도 돼요' 라고 하지 않는다 */
  const waiting = docs.reduce((n, d) => n + (rows[d.key]?.failed.length ?? 0), 0)
  const refused = docs.reduce((n, d) => n + (rows[d.key]?.refused ?? 0), 0)
  const before = load.docs.filter((d) => (load.sent[d.key] ?? 0) > 0 && !(rows[d.key]?.added ?? 0))

  return (
    <Shell>
      <header className="flex flex-col gap-1.5">
        <p className="text-base font-semibold text-slate-600">서류 올리기</p>
        <h1 className="text-xl font-bold break-keep text-slate-900 sm:text-2xl" data-testid="up-title">
          {load.title}
        </h1>
        {load.note && (
          <p className="text-base break-keep text-slate-800" data-testid="up-note">
            {load.note}
          </p>
        )}
        <p className="text-base break-keep text-slate-700">
          서류마다 아래 단추를 눌러 사진을 찍거나 파일을 고르세요.{until ? ` ${until}까지 열려 있어요.` : ''}
        </p>
      </header>
      <ul className="flex flex-col gap-3.5" data-testid="up-docs">
        {docs.map((d) => (
          <DocRow key={d.key || 'other'} label={d.label} docKey={d.key} sent={load.sent[d.key] ?? 0} row={rows[d.key] ?? EMPTY_ROW} onFiles={(files) => void send(d.key, files)} onRetry={() => void send(d.key, rows[d.key]?.failed ?? [])} />
        ))}
      </ul>
      {(anyDone || anyBusy || waiting > 0) && (
        <p role="status" className="text-base break-keep text-slate-800" data-testid="up-all-done">
          {anyBusy ? (
            <b className="font-semibold">올리는 중이에요 — 끝날 때까지 이 창을 닫지 마세요.</b>
          ) : waiting > 0 ? (
            <>
              <b className="font-semibold">아직 {waiting}개를 못 올렸어요</b> — 위의 [못 올린 {waiting}개 다시 올리기]를 눌러 주세요.{now ? ' 이름이 보이는 것은 전달됐어요.' : ''}
            </>
          ) : refused > 0 && left.length === 0 ? (
            <>
              {anyDone ? '올린 서류는 담당자에게 전달됐어요. ' : ''}
              <b className="font-semibold">받지 못한 파일이 {refused}개 있어요</b> — 위의 빨간 글을 보고 다시 골라 주세요. 필요 없는 파일이면 닫으셔도 돼요.
            </>
          ) : left.length === 0 && now && before.length === 0 ? (
            '다 올리셨어요 — 이 창을 닫으셔도 돼요. 담당자에게 바로 전달됐어요.'
          ) : left.length === 0 ? (
            <>
              {now ? '올린 서류는 담당자에게 전달됐어요. ' : ''}
              {before.slice(0, 3).map((d) => d.label).join(' · ')}
              {before.length > 3 ? ` 외 ${before.length - 3}가지` : ''} — 앞서 올려 주신 것이 있어요. 새로 부탁받으셨으면 다시 올려 주시고, 아니면 닫으셔도 돼요.
            </>
          ) : (
            <>
              올린 서류는 담당자에게 전달됐어요. <b className="font-semibold">아직 {left.length}가지 남았어요</b> — {left.slice(0, 3).map((d) => d.label).join(' · ')}
              {left.length > 3 ? ` 외 ${left.length - 3}가지` : ''}. 지금 없으면 나중에 이 주소로 다시 올리셔도 돼요.
            </>
          )}
        </p>
      )}
    </Shell>
  )
}
