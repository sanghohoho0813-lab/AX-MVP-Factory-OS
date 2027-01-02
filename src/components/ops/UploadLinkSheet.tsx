/**
 * L-41 · D-652 서류 올리기 링크 — 업체 서류함에서.
 *
 *  - 한 줄(UploadLinkBar): 고객이 올리고 아직 칸에 안 넣은 파일 n개 · 열린 링크 기한. 없으면 아무것도 안 그린다.
 *  - 판(UploadLinkSheet): 한 화면에 한 가지 — ① 받을 서류 고르기 → ② 링크 · 카톡 문구 복사 → ③ 고객이 올린 서류 넣기.
 *  - 넣기는 서류 올리기와 같은 길(uploadLinkAccept) — 덮지 않고 '(2)' 칸 · 글자 읽어 회사 정보 · 되돌리기.
 *  - 0031 전 · 로컬 모드 · 쓸 수 없는 사람(허락 없는 대표 등)은 상태가 none/missing → 아무것도 안 그린다.
 */
import { SmsButton } from './SmsButton'
import { ontoNow, undoEdits } from '../../services/clientMerge'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Check, Copy, Inbox, Link2, Send } from 'lucide-react'
import type { ClientOpsRecord, DocumentKey } from '../../types/clientOps'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'
import { copyText } from '../../lib/copyText'
import { allDocumentMetas } from '../../services/clientOpsDocuments'
import { collectMissingDocuments } from '../../services/clientOpsMessages'
import { docInHand, dueMd, linkDocGot, pendingDocKeys, requestLinesOf, requestProgress, sameOpenRequest, timesAsked } from '../../services/docRequests'
import { documentFileUrl, normalizeClientOps, readClientNow } from '../../services/clientOpsService'
import { withUploadSummary } from '../../services/docUploadLog'
import type { PlacedUpload } from '../../services/uploadLinkAccept'
import { claimUploads, claimsDone, releaseUploads, settleUploadClaims } from '../../services/uploadClaim'
import { generateId } from '../../storage/localStore'
import { nowIso } from '../../lib/appClock'
import {
  UPLOAD_CHANGED,
  UPLOAD_DAYS,
  UPLOAD_DOCS_MAX,
  decideUploadedFile,
  linkUntil,
  loadSetAside,
  loadUploadLink,
  offUploadLink,
  rotateUploadLink,
  saveUploadLink,
  sizeText,
  uploadErrorText,
  uploadRequestText,
  uploadUrl,
  uploadsChanged,
  type SetAsideFile,
  type UploadDoc,
  type UploadLinkInfo,
  type UploadLoad,
  type UploadState,
  type UploadedFile,
} from '../../services/uploadLink'

type Writer = Extract<UploadState, { role: 'writer' }>

/** 이 업체 올리기 링크 상태 — 화면으로 돌아오면 · 다른 곳에서 바꾸면 다시 읽는다 */
export function useUploadLink(workspaceId: string | null | undefined, clientId: string | undefined, enabled: boolean): { state: Writer | null; refresh: () => void } {
  const [load, setLoad] = useState<UploadLoad | null>(null)
  const refresh = useCallback(() => {
    if (!enabled || !clientId) return
    // 넣다가 앱이 꺼진 서류가 있으면 받은 목록으로 돌려놓는다(D-1073)
    void settleUploadClaims(workspaceId, readClientNow)
    void loadUploadLink(workspaceId, clientId).then(setLoad)
  }, [workspaceId, clientId, enabled])
  useEffect(() => {
    refresh()
    if (!enabled) return
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    window.addEventListener(UPLOAD_CHANGED, refresh)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener(UPLOAD_CHANGED, refresh)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [refresh, enabled])
  const state = load?.status === 'ready' && load.state.role === 'writer' ? load.state : null
  return { state: enabled ? state : null, refresh }
}

/** 서류함 한 줄 — 고객이 올린 서류가 있으면 그것 먼저 */
export function UploadLinkBar({ state, onOpen }: { state: Writer; onOpen: (view: 'inbox' | 'ready') => void }) {
  const waiting = state.files.length
  const link = state.link
  if (waiting === 0 && !link) return null
  const expired = Boolean(link && (link.expired || Date.parse(link.expiresAt) <= Date.parse(nowIso())))
  return (
    <button
      type="button"
      onClick={() => onOpen(waiting > 0 ? 'inbox' : 'ready')}
      className="tap flex min-h-11 w-full items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50"
      data-testid="upload-link-bar"
      data-waiting={waiting}
    >
      {waiting > 0 ? <Inbox aria-hidden="true" className="size-4 shrink-0 text-brand-600" /> : <Link2 aria-hidden="true" className="size-4 shrink-0 text-slate-500" />}
      <span className="t-sub min-w-0 flex-1 truncate text-slate-800">
        {waiting > 0 ? (
          <>
            <b className="font-semibold text-brand-700">고객이 올린 서류 {waiting}개</b> — 칸에 넣기
          </>
        ) : expired ? (
          '올리기 링크 기한이 지났어요'
        ) : (
          `올리기 링크 · ${linkUntil(link?.expiresAt ?? '')}까지 · 받은 ${link?.uploaded ?? 0}개`
        )}
      </span>
    </button>
  )
}

/** 링크를 처음 만들 때 고를 서류 — 요청해 둔 것 · 진행 업무에 아직 없는 것 먼저 */
export function suggestedUploadDocs(record: ClientOpsRecord, today: string): { picked: DocumentKey[]; options: UploadDoc[] } {
  const metas = allDocumentMetas(record).filter((m) => m.needsFile)
  const want = new Set<string>([...pendingDocKeys(record, today).keys(), ...collectMissingDocuments(record, today).map((l) => l.key)])
  const picked = metas.filter((m) => want.has(m.key)).map((m) => m.key).slice(0, 12)
  const options = [...metas.filter((m) => want.has(m.key)), ...metas.filter((m) => !want.has(m.key))].map((m) => ({ key: m.key, label: m.label }))
  return { picked, options }
}

export function UploadLinkSheet({
  record,
  workspaceId,
  today,
  state,
  initialView,
  onClose,
  onCommit,
  current,
  onLink,
  onSent,
  notify,
}: {
  record: ClientOpsRecord
  workspaceId: string
  today: string
  state: Writer
  initialView?: 'make' | 'ready' | 'inbox'
  onClose: () => void
  onCommit: (next: ClientOpsRecord) => Promise<boolean>
  /** 지금 화면의 가장 새 기록 */
  current: () => ClientOpsRecord | null
  /** D-656 링크를 만들거나 · 바꾸거나 · 닫았다 — 업체 기록의 사본도 같이(다시 부탁 문구에 주소) */
  onLink?: (link: UploadLinkInfo | null, again?: Record<string, string>) => void
  /** D-656 문구를 보냈다 — 서류함 '요청한 서류' · 3일 뒤 할 일로 잇는다(성공하면 보일 글 · 실패면 false) */
  onSent?: (text: string) => Promise<string | false>
  /** D-672 넣은 서류가 부탁한 서류였다 — 이 판에서 바로 '받았다고 알리기'(count = 걸린 안내 수 · open = 그 문구 판) */
  notify?: { count: number; open: () => void }
}) {
  const { showToast } = useToast()
  const [view, setView] = useState<'make' | 'ready' | 'inbox'>(initialView ?? (state.files.length ? 'inbox' : state.link ? 'ready' : 'make'))
  /** 뺀 서류를 다시 꺼냈다 — 받은 목록이 새로 읽히면 그 목록을 연다 */
  const [backToInbox, setBackToInbox] = useState(false)
  useEffect(() => {
    if (!backToInbox || state.files.length === 0) return
    setBackToInbox(false)
    setView('inbox')
  }, [backToInbox, state.files.length])
  /** D-1038 넣은 서류 가운데 살펴볼 것(칸과 다른 서류 · 다른 회사 서류) — 알림이 사라져도 판에 남는다 */
  const [note, setNote] = useState('')
  const title = view === 'inbox' ? '고객이 올린 서류' : view === 'make' ? '받을 서류 고르기' : '서류 올리기 링크'
  return (
    <BottomSheet title={title} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="upload-link-sheet" data-view={view}>
        {note && (
          <p role="status" className="t-sub break-keep rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 font-semibold text-danger-700" data-testid="upload-link-note">
            {note}
          </p>
        )}
        {view === 'make' && (
          <MakeView
            record={record}
            workspaceId={workspaceId}
            today={today}
            state={state}
            onDone={() => setView('ready')}
            onCancel={state.link ? () => setView('ready') : undefined}
            onLink={onLink}
          />
        )}
        {view === 'ready' && state.link && (
          <ReadyView record={record} workspaceId={workspaceId} today={today} state={state} onEdit={() => setView('make')} onInbox={() => setView('inbox')} onLink={onLink} onSent={onSent} notify={notify} />
        )}
        {view === 'ready' && !state.link && <MakeView record={record} workspaceId={workspaceId} today={today} state={state} onDone={() => setView('ready')} onLink={onLink} />}
        {view === 'inbox' && (
          <InboxView
            record={record}
            state={state}
            onCommit={onCommit}
            current={current}
            onEmpty={() => (state.link ? setView('ready') : onClose())}
            showToast={showToast}
            onNote={setNote}
          />
        )}
        <SetAsideList workspaceId={workspaceId} clientId={record.id} showToast={showToast} onBack={() => setBackToInbox(true)} />
      </div>
    </BottomSheet>
  )
}

/** D-1073 [빼기] 로 뺀 서류 — 알림의 [되돌리기] 를 놓쳐도 다시 꺼낼 수 있게(파일은 지우지 않았다) */
function SetAsideList({ workspaceId, clientId, showToast, onBack }: { workspaceId: string; clientId: string; showToast: ReturnType<typeof useToast>['showToast']; onBack: () => void }) {
  const [list, setList] = useState<SetAsideFile[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let alive = true
    const read = () => void loadSetAside(workspaceId, clientId).then((l) => alive && setList(l))
    read()
    window.addEventListener(UPLOAD_CHANGED, read)
    return () => {
      alive = false
      window.removeEventListener(UPLOAD_CHANGED, read)
    }
  }, [workspaceId, clientId])
  const back = async (f: SetAsideFile) => {
    if (busy) return
    setBusy(true)
    try {
      await decideUploadedFile(f.id, 'uploaded')
      setList((l) => l.filter((x) => x.id !== f.id))
      showToast(`'${f.fileName}' 을 받은 목록으로 돌려놨어요 — 칸에 넣어 주세요`)
      onBack()
    } catch (cause) {
      showToast(uploadErrorText(cause))
    } finally {
      setBusy(false)
    }
  }
  if (list.length === 0) return null
  return (
    <div className="flex flex-col border-t border-slate-200 pt-1" data-testid="upload-aside">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="tap t-sub min-h-10 self-start font-semibold text-slate-600 hover:underline" data-testid="upload-aside-open">
        뺀 서류 {list.length}개 {open ? '접기' : '보기'}
      </button>
      {open && (
        <ul className="flex flex-col">
          {list.map((f) => (
            <li key={f.id} className="flex items-center gap-2 border-t border-slate-100 py-1.5 first:border-t-0" data-testid="upload-aside-row">
              <span className="t-sub min-w-0 flex-1 truncate text-slate-800" title={f.fileName}>
                {f.fileName}
              </span>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void back(f)} data-testid="upload-aside-back">
                다시 꺼내기
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MakeView({
  record,
  workspaceId,
  today,
  state,
  onDone,
  onCancel,
  onLink,
}: {
  record: ClientOpsRecord
  workspaceId: string
  today: string
  state: Writer
  onDone: () => void
  onCancel?: () => void
  onLink?: (link: UploadLinkInfo | null, again?: Record<string, string>) => void
}) {
  const { showToast } = useToast()
  const sug = useMemo(() => suggestedUploadDocs(record, today), [record, today])
  // D-1038 이미 받은 서류는 켜 두지 않는다 — 예전에는 서류를 하나 더 부탁하면 받은 세 가지를 또 달라는 문구가 나갔다
  const inHand = useMemo(() => new Set(sug.options.filter((o) => docInHand(record, o.key, today)).map((o) => o.key)), [sug, record, today])
  const [picked, setPicked] = useState<Set<string>>(() => new Set(state.link ? state.link.docs.filter((d) => !docInHand(record, d.key, today)).map((d) => d.key) : sug.picked))
  const [days, setDays] = useState<number>(14)
  const [more, setMore] = useState(false)
  const [busy, setBusy] = useState(false)
  const shown = more ? sug.options : sug.options.filter((o, i) => i < 6 || picked.has(o.key))
  const hidden = sug.options.length - shown.length

  const toggle = (key: string) =>
    setPicked((cur) => {
      const next = new Set(cur)
      if (next.has(key)) next.delete(key)
      else if (next.size < UPLOAD_DOCS_MAX) next.add(key)
      return next
    })

  const save = async () => {
    if (busy) return
    setBusy(true)
    try {
      const docs = sug.options.filter((o) => picked.has(o.key))
      const next = await saveUploadLink(workspaceId, record.id, docs, days)
      // 이미 받은 서류를 골랐으면 새로 부탁하는 것이다 — 문구 · 받은 수에서 '받았다' 고 빠지지 않게
      const at = nowIso()
      const again = Object.fromEntries(docs.filter((d) => inHand.has(d.key)).map((d) => [d.key, at]))
      if (next.role === 'writer') onLink?.(next.link, again)
      onDone()
    } catch (cause) {
      showToast(uploadErrorText(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <p className="t-sub break-keep text-slate-700">대표님이 휴대폰으로 바로 올려요 · 로그인 없이</p>
      <fieldset className="flex flex-col gap-1" data-testid="upload-link-docs">
        <legend className="sr-only">받을 서류</legend>
        {shown.map((o) => {
          const on = picked.has(o.key)
          return (
            <label key={o.key} className="tap flex min-h-11 cursor-pointer items-center gap-2.5 rounded-(--radius-control) px-2 hover:bg-slate-50" data-testid="upload-link-doc" data-key={o.key}>
              <input type="checkbox" checked={on} onChange={() => toggle(o.key)} className="size-5 shrink-0 accent-brand-600" />
              <span className="t-body min-w-0 truncate text-slate-800">{o.label}</span>
              {inHand.has(o.key) && <span className="t-meta shrink-0 text-success-700" data-testid="upload-link-got">{on ? '받음 · 새로 부탁' : '받음'}</span>}
            </label>
          )
        })}
        {hidden > 0 && (
          <button type="button" onClick={() => setMore(true)} className="tap t-sub min-h-11 self-start px-2 font-semibold text-brand-700 hover:underline" data-testid="upload-link-more">
            서류 더 고르기 {hidden}
          </button>
        )}
      </fieldset>
      {picked.size === 0 && (
        <p className="t-sub break-keep text-slate-600" data-testid="upload-link-none">
          고르지 않으면 무엇을 올릴지 문구에 안 들어가요
        </p>
      )}
      <div role="group" aria-label="열어 둘 기간" className="flex flex-wrap items-center gap-1.5">
        {UPLOAD_DAYS.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={`tap t-sub min-h-10 rounded-full border px-3.5 font-semibold ${days === d ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
            data-testid="upload-link-days"
            data-days={d}
          >
            {d}일
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" onClick={() => void save()} disabled={busy} data-testid="upload-link-save">
          <Link2 aria-hidden="true" className="size-4" />
          {busy ? '만드는 중…' : state.link ? '이대로 고치기' : `링크 만들기${picked.size ? ` · ${picked.size}가지` : ''}`}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            그만두기
          </Button>
        )}
      </div>
    </>
  )
}

function ReadyView({
  record,
  workspaceId,
  today,
  state,
  onEdit,
  onInbox,
  onLink,
  onSent,
  notify,
}: {
  record: ClientOpsRecord
  workspaceId: string
  today: string
  state: Writer
  onEdit: () => void
  onInbox: () => void
  onLink?: (link: UploadLinkInfo | null, again?: Record<string, string>) => void
  onSent?: (text: string) => Promise<string | false>
  notify?: { count: number; open: () => void }
}) {
  const { showToast } = useToast()
  const link = state.link!
  const url = uploadUrl(link.slug)
  const [confirm, setConfirm] = useState<'rotate' | 'off' | null>(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [sent, setSent] = useState<{ busy: boolean; done: string }>({ busy: false, done: '' })
  /** 아직 안 받은 것만 부탁한다(D-1038) — 받은 서류를 또 달라고 하지 않게 */
  const left = useMemo(() => link.docs.filter((d) => !linkDocGot(record, link, d.key, today)), [record, link, today])
  /** D-1073 고객이 이미 올렸고 우리가 아직 안 넣은 것 — 또 부탁하지 않는다(다른 서류를 잘못 올렸으면 넣을 때 알린다) */
  const came = useMemo(() => new Set(state.files.map((f) => f.docKey).filter(Boolean)), [state.files])
  const need = useMemo(() => left.filter((d) => !came.has(d.key)), [left, came])
  const allGot = link.docs.length > 0 && left.length === 0
  /** 받을 서류를 골라 둔 링크만 '요청한 서류' 로 잇는다(그 밖의 서류만 받는 링크는 셀 줄이 없다) */
  const canMark = Boolean(onSent && need.length && !link.expired)
  /** D-665 이 문구로 이미 부탁해 둔 열린 요청 — 판을 다시 열어도(다음 날 · 다른 기기) 처음처럼 보이지 않게 */
  const asked = useMemo(() => {
    if (link.expired || !link.docs.length) return null
    const labels = (docs: UploadDoc[]) => requestLinesOf(uploadRequestText({ link: { ...link, docs } })).map((l) => l.label)
    const req = sameOpenRequest(record, labels(link.docs)) ?? sameOpenRequest(record, labels(need))
    return req ? requestProgress(record, req, today) : null
  }, [record, link, need, today])
  // 오늘 처음 보낸 글을 다시 여는 것은 두 번째가 아니다
  const again = asked && asked.req.sentAt !== today ? timesAsked(asked.req) + (asked.req.resentAt === today ? 0 : 1) : 0
  const message = uploadRequestText({ who: record, link: { ...link, docs: need }, again })

  /** D-1016 링크를 먼저 만들고 나중에 서류를 부탁했다 — 대표님 화면 · 문구에 그 서류가 없다 */
  const lacking = useMemo(() => {
    const has = new Set<string>(link.docs.map((d) => d.key))
    const want = pendingDocKeys(record, today)
    return allDocumentMetas(record).filter((m) => m.needsFile && want.has(m.key) && !has.has(m.key)).map((m) => ({ key: m.key, label: m.label }))
  }, [record, link, today])
  const addLacking = async () => {
    if (busy) return
    setBusy(true)
    try {
      // 화면을 연 뒤 다른 기기에서 고친 링크일 수 있다 — 지금 링크에 더한다
      const now = await loadUploadLink(workspaceId, record.id)
      const live = now.status === 'ready' && now.state.role === 'writer' ? now.state.link : null
      if (now.status !== 'ready') throw new Error('지금 링크를 읽지 못했어요 — 잠시 뒤 다시 눌러 주세요')
      const base = live && !live.expired ? live : { ...link, docs: live?.docs ?? link.docs }
      const has = new Set<string>(base.docs.map((d) => d.key))
      const room = UPLOAD_DOCS_MAX - base.docs.length
      const add = lacking.filter((d) => !has.has(d.key)).slice(0, Math.max(0, room))
      if (!add.length) {
        if (live) onLink?.(live)
        showToast(room <= 0 ? `링크 하나에 서류 ${UPLOAD_DOCS_MAX}가지까지예요 — [받을 서류 고치기] 에서 받은 것을 빼 주세요` : '이미 링크에 들어 있어요')
        return
      }
      // 남은 기간이 더 길면 줄이지 않는다
      const left = Math.ceil((Date.parse(base.expiresAt) - Date.now()) / 86_400_000)
      const next = await saveUploadLink(workspaceId, record.id, [...base.docs, ...add], Math.max(14, left || 0), base.note ?? '')
      if (next.role !== 'writer' || !next.link) throw new Error('링크에 넣지 못했어요 — 다시 눌러 주세요')
      onLink?.(next.link)
      setCopied(false)
      showToast(next.link.slug === link.slug ? `링크에 서류 ${add.length}가지를 넣었어요 — 주소는 그대로예요` : `링크를 새로 만들어 서류 ${add.length}가지를 넣었어요 — 주소가 바뀌었으니 새 문구로 보내 주세요`)
    } catch (cause) {
      showToast(uploadErrorText(cause))
    } finally {
      setBusy(false)
    }
  }

  const copy = async (what: 'msg' | 'url') => {
    const ok = await copyText(what === 'msg' ? message : url)
    if (ok && what === 'msg') setCopied(true)
    showToast(
      ok
        ? what === 'msg'
          ? canMark
            ? '문구를 복사했어요 — 카톡 · 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요'
            : '문구를 복사했어요 — 카톡 · 문자에 붙여 보내세요'
          : '주소를 복사했어요'
        : '복사하지 못했어요 — 주소를 길게 눌러 복사해 주세요',
    )
  }
  const markSent = async () => {
    if (!onSent || sent.busy || sent.done) return
    setSent({ busy: true, done: '' })
    const r = await onSent(message).catch(() => false as const)
    setSent({ busy: false, done: r || '' })
    if (!r) showToast('적지 못했어요 — 다시 눌러 주세요')
  }
  const act = async (kind: 'rotate' | 'off') => {
    if (confirm !== kind) {
      setConfirm(kind)
      return
    }
    setBusy(true)
    try {
      const next = kind === 'rotate' ? await rotateUploadLink(workspaceId, record.id) : await offUploadLink(workspaceId, record.id)
      if (next.role === 'writer') onLink?.(next.link)
      showToast(kind === 'rotate' ? '새 주소를 만들었어요 — 예전 주소는 이제 안 열려요' : '링크를 닫았어요 — 받은 서류는 그대로예요')
      setConfirm(null)
    } catch (cause) {
      showToast(uploadErrorText(cause))
    } finally {
      setBusy(false)
    }
  }

  /** D-672 받은 서류를 방금 넣었고 '받았다고 알리기' 가 걸려 있다 — 다음에 누를 것은 그 단추(문구 복사는 한 단계 옅게) */
  const tell = notify && notify.count > 0 && state.files.length === 0 ? notify : null
  return (
    <>
      {tell && (
        <Button variant="primary" onClick={tell.open} className="w-full justify-center" data-testid="upload-link-tell">
          <Send aria-hidden="true" className="size-4" />
          받았다고 알리기 — 문구 보기
        </Button>
      )}
      {lacking.length > 0 && !link.expired && (
        <button type="button" disabled={busy} onClick={() => void addLacking()} data-testid="upload-link-add" className="tap t-sub flex min-h-11 w-full items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 text-left hover:bg-slate-50">
          <span className="min-w-0 flex-1 break-keep text-slate-700">부탁한 서류 {lacking.length}가지가 이 링크에 없어요 — {lacking.slice(0, 2).map((d) => d.label).join(' · ')}{lacking.length > 2 ? ' …' : ''}</span>
          <span className="shrink-0 font-semibold text-brand-700">{busy ? '넣는 중…' : '링크에 넣기'}</span>
        </button>
      )}
      <input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="t-sub h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 text-slate-800" aria-label="서류 올리기 주소" data-testid="upload-link-url" />
      <div className="flex flex-wrap items-center gap-2">
        {link.expired ? (
          // D-1038 기한이 지난 주소는 보내지 않게 — 다시 여는 것이 먼저
          <Button variant="primary" onClick={onEdit} data-testid="upload-link-reopen">
            <Link2 aria-hidden="true" className="size-4" />
            링크 다시 열기
          </Button>
        ) : (
          <Button variant={tell || allGot || (copied && canMark && !sent.done) ? 'secondary' : 'primary'} onClick={() => void copy('msg')} data-testid="upload-link-copy-msg">
            {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
            카톡 문구 복사
          </Button>
        )}
        {!link.expired && <SmsButton phone={record.contactPhone} text={message} name={record.companyName} onOpen={() => setCopied(true)} testId="upload-link-sms" />}
        {canMark && (
          <Button variant={copied && !sent.done ? 'primary' : 'secondary'} disabled={sent.busy || !!sent.done} onClick={() => void markSent()} data-testid="upload-link-sent">
            {sent.done ? <Check aria-hidden="true" className="size-4" /> : null}
            {sent.busy ? '적는 중…' : sent.done ? '보낸 것으로 적음' : asked ? '다시 보냈어요' : '보냈어요'}
          </Button>
        )}
        {!link.expired && (
          <button type="button" onClick={() => void copy('url')} className="tap t-sub min-h-10 font-semibold text-brand-700 hover:underline" data-testid="upload-link-copy-url">
            주소만 복사
          </button>
        )}
      </div>
      {sent.done ? (
        <p role="status" className="t-sub break-keep text-success-700" data-testid="upload-link-sent-done">
          {sent.done}
        </p>
      ) : (
        asked && (
          <p className={`t-sub break-keep ${!asked.done && asked.waitingDays >= 3 ? 'font-semibold text-danger-700' : 'text-slate-700'}`} data-testid="upload-link-asked" data-days={asked.waitingDays}>
            {asked.done ? '부탁한 서류를 다 받았어요' : `${asked.due ? `${dueMd(asked.due)}까지 주시기로` : asked.waitingDays === 0 ? '오늘 부탁함' : `부탁한 지 ${asked.waitingDays}일째`} · 받은 ${asked.got}/${asked.total}`}
          </p>
        )
      )}
      <p className="t-sub text-slate-600" data-testid="upload-link-meta">
        {link.expired ? '기한이 지나 고객에게는 안 열려요' : `${linkUntil(link.expiresAt)}까지 · 받은 ${link.uploaded}개`}
        {link.docs.length > 0 && (allGot ? ' · 부탁한 서류는 다 받았어요' : need.length === 0 ? ' · 부탁한 서류는 다 올리셨어요 — 칸에 넣어 주세요' : ` · 부탁할 서류 ${need.length}가지`)}
      </p>
      {state.files.length > 0 && (
        <Button variant="secondary" onClick={onInbox} data-testid="upload-link-to-inbox">
          <Inbox aria-hidden="true" className="size-4" />
          고객이 올린 서류 {state.files.length}개 넣기
        </Button>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-200 pt-2">
        <button type="button" onClick={onEdit} className="tap t-sub min-h-10 font-semibold text-slate-700 hover:underline" data-testid="upload-link-edit">
          받을 서류 고치기
        </button>
        <button type="button" disabled={busy} onClick={() => void act('rotate')} className="tap t-sub min-h-10 font-semibold text-slate-700 hover:underline" data-testid="upload-link-rotate">
          {confirm === 'rotate' ? '예전 주소를 막고 새로 만들기' : '새 주소'}
        </button>
        <button type="button" disabled={busy} onClick={() => void act('off')} className="tap t-sub min-h-10 font-semibold text-danger-700 hover:underline" data-testid="upload-link-off">
          {confirm === 'off' ? '정말 닫기' : '링크 닫기'}
        </button>
      </div>
    </>
  )
}

const INBOX_SHOWN = 5

function InboxView({
  record,
  state,
  onCommit,
  current,
  onEmpty,
  showToast,
  onNote,
}: {
  record: ClientOpsRecord
  state: Writer
  onCommit: (next: ClientOpsRecord) => Promise<boolean>
  current: () => ClientOpsRecord | null
  onEmpty: () => void
  showToast: ReturnType<typeof useToast>['showToast']
  onNote: (text: string) => void
}) {
  const [busy, setBusy] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const [chosen, setChosen] = useState<Record<string, string>>({})
  const metas = useMemo(() => allDocumentMetas(record).filter((m) => m.needsFile), [record])
  const files = state.files
  const shown = all ? files : files.slice(0, INBOX_SHOWN)

  useEffect(() => {
    if (files.length === 0 && !busy) onEmpty()
  }, [files.length, busy, onEmpty])

  const preview = async (f: UploadedFile) => {
    const w = window.open('', '_blank')
    const url = await documentFileUrl(f.storagePath)
    if (!url) {
      w?.close()
      showToast('파일을 열지 못했어요 — 잠시 뒤 다시 눌러 주세요')
      return
    }
    if (w) w.location.href = url
    else window.open(url, '_blank')
  }

  /**
   * 파일들을 칸에 넣고 한 번에 저장 — 서류함에 저장된 뒤에만 '넣은 것' 으로 바꾼다(D-1022).
   * 예전에는 먼저 '넣은 것' 으로 바꾸고 파일을 읽어, 읽는 사이 창을 닫거나 인터넷이 끊기면 받은 목록에도 서류함에도 없는 파일이 생겼다.
   */
  const accept = async (list: UploadedFile[]) => {
    const start = current() ?? record
    /** 파일마다 어디에 넣었나 — 다시 넣은 파일은 마지막 것으로 */
    const outs = new Map<string, PlacedUpload>()
    try {
      const holds = (r: ClientOpsRecord, f: UploadedFile) => Object.values(r.documents).some((d) => !!d?.storagePath && d.storagePath === f.storagePath)
      // 다른 기기에서 이미 넣거나 뺀 서류는 건너뛴다(뺀 서류를 다시 넣지 않게) — 못 읽으면 이 화면이 아는 대로
      const link = await loadUploadLink(record.workspaceId, record.id)
      const waiting = link.status === 'ready' && link.state.role === 'writer' ? link.state.files : []
      const open = link.status === 'ready' && link.state.role === 'writer' ? list.filter((f) => waiting.some((x) => x.id === f.id)) : list
      if (open.length === 0) {
        uploadsChanged()
        showToast('다른 화면에서 이미 처리한 서류예요')
        return
      }
      // 저장은 됐는데 받은 목록에서 빼지 못했던 것 — 칸에 또 넣지 않고 목록만 맞춘다
      const had = open.filter((f) => holds(current() ?? start, f))
      let todo = open.filter((f) => !had.includes(f))
      /** 넣는 사이 다른 화면이 먼저 맡은 것 — 여기서는 넣지 않는다 */
      let taken: UploadedFile[] = []
      let undo: (() => Promise<UploadedFile[] | null>) | null = null
      let warn = ''
      if (todo.length > 0) {
        const accepting = await import('../../services/uploadLinkAccept')
        const { placeUploadedFile } = accepting
        const put = async (on: ClientOpsRecord, files: UploadedFile[]) => {
          let rec = on
          for (const f of files) {
            const out = await placeUploadedFile(rec, f, (chosen[f.id] ?? f.docKey) as DocumentKey | '')
            rec = out.record
            outs.set(f.id, out)
          }
          return rec
        }
        /** 읽는 사이 이 업체에 적은 것(메모 · 돈 · 다른 서류) 위에 얹는다 — 그 사이 같은 칸이 찼으면 '(2)' 칸에 다시 넣는다 */
        const placeAll = async (from: ClientOpsRecord, files: UploadedFile[]) => {
          let next = await put(from, files)
          let base = current() ?? from
          next = ontoNow(from, next, base)
          for (let turn = 0; turn < 3; turn += 1) {
            const lost = files.filter((f) => !holds(next, f))
            if (lost.length === 0) break
            const over = await put(next, lost)
            const now = current() ?? base
            next = now === base ? over : ontoNow(base, over, now)
            base = now
          }
          return { base, next, placed: files.filter((f) => holds(next, f)) }
        }
        let out = await placeAll(start, todo)
        if (out.placed.length === 0) throw new Error('save')
        // D-1073 저장하기 직전에 '내가 맡는다' — 두 기기에서 같이 눌러도 먼저 맡은 쪽만 넣는다(예전에는 같은 서류가 두 칸에 들어갔다)
        const got = await claimUploads(out.placed, record.workspaceId ?? '', record.id)
        taken = got.taken
        let saved = false
        try {
          if (got.mine.length > 0 && got.taken.length > 0) {
            outs.clear()
            out = await placeAll(current() ?? start, got.mine)
          }
          todo = got.mine.filter((f) => out.placed.includes(f))
          if (todo.length > 0) {
            // D-1038 서류 올리기와 같은 기록 한 줄 — '이번 달 받은 서류' · '확인할 것' · 회신 부탁이 이 기록을 읽는다(예전에는 링크로 받은 서류가 빠졌다)
            out.next = withUploadSummary(out.next, accepting.joinUploads(todo.map((f) => outs.get(f.id)?.summary).filter((x) => x !== undefined)), `up_${generateId()}`)
            warn = accepting.acceptNote(todo.map((f) => outs.get(f.id)).filter((x) => x !== undefined), out.next)
            saved = await onCommit(out.next)
            if (!saved) throw new Error('save')
          }
        } finally {
          // 저장하지 못한 것은 받은 목록으로 돌려놓는다(앱이 꺼지면 다음에 열 때 settleUploadClaims 가)
          if (saved) claimsDone(todo)
          const undone = got.mine.filter((f) => !saved || !todo.includes(f))
          if (undone.length > 0) await releaseUploads(undone)
        }
        if (todo.length === 0 && had.length === 0) {
          uploadsChanged()
          showToast('다른 화면에서 방금 넣은 서류예요 — 서류함을 확인해 주세요')
          return
        }
        const before = out.base
        const next = out.next
        const after = normalizeClientOps(next)
        // 넣은 뒤 그 칸을 또 고쳤으면(발급일을 적음) 그 서류는 그대로 둔다 → 정말 빠진 서류만 돌려준다
        const placed = todo
        undo = async () => {
          const back = undoEdits(before, after, current() ?? after)
          return (await onCommit(back)) ? placed.filter((f) => !holds(back, f)) : null
        }
      }
      const marks = await Promise.allSettled(had.map((f) => decideUploadedFile(f.id, 'accepted')))
      const stuck = marks.filter((m) => m.status === 'rejected').length
      if (todo.length === 0) {
        showToast(stuck ? '서류함에는 이미 있어요 — 받은 목록에서 빼지 못했어요. 다시 눌러 주세요' : '이미 넣은 서류예요')
        return
      }
      const head = todo.length === 1 ? `'${outs.get(todo[0].id)?.label ?? ''}' 칸에 넣었어요` : `서류 ${todo.length}개를 칸에 넣었어요`
      const back = undo
      const entered = todo.reduce((n, f) => n + (outs.get(f.id)?.entered ?? 0), 0)
      onNote([warn, taken.length ? `${taken.length}개는 다른 화면에서 먼저 처리해 여기서는 넣지 않았어요` : ''].filter(Boolean).join(' · '))
      showToast(`${warn ? '살펴볼 것이 있어요 — ' : ''}${head}${entered ? ` · 회사 정보 ${entered}개 채움` : ''}${stuck ? ' — 받은 목록에서는 아직 못 뺐어요. 다시 누르면 목록만 정리돼요' : ''}`, {
        label: '되돌리기',
        onClick: () => {
          void (async () => {
            const out = back ? await back() : null
            if (!out) return showToast('되돌리지 못했어요 — 다시 눌러 주세요')
            onNote('')
            await Promise.all(out.map((f) => decideUploadedFile(f.id, 'uploaded').catch(() => null)))
            const kept = todo.length - out.length
            showToast(kept ? `${out.length ? '되돌렸어요 — ' : ''}그 뒤 칸을 고친 서류 ${kept}개는 서류함에 그대로 뒀어요` : '되돌렸어요 — 고객이 올린 서류로 다시 보여요')
          })()
        },
      })
    } catch (cause) {
      showToast(cause instanceof Error && cause.message === 'save' ? '서류함에 넣지 못했어요 — 다시 눌러 주세요' : uploadErrorText(cause))
    }
  }

  const run = async (id: string, job: () => Promise<void>) => {
    if (busy) return
    setBusy(id)
    try {
      await job()
    } finally {
      setBusy(null)
    }
  }

  const dismiss = async (f: UploadedFile) => {
    try {
      const d = await decideUploadedFile(f.id, 'dismissed')
      if (!d.changed) {
        showToast('다른 화면에서 이미 처리한 서류예요')
        return
      }
      showToast(`'${f.fileName}' 은 넣지 않았어요`, {
        label: '되돌리기',
        onClick: () => void decideUploadedFile(f.id, 'uploaded').then(() => showToast('되돌렸어요')).catch(() => showToast('되돌리지 못했어요')),
      })
    } catch (cause) {
      showToast(uploadErrorText(cause))
    }
  }

  return (
    <>
      {files.length > 1 && (
        <Button variant="primary" disabled={Boolean(busy)} onClick={() => void run('all', () => accept(files))} data-testid="upload-inbox-all">
          <Check aria-hidden="true" className="size-4" />
          {busy === 'all' ? '넣는 중…' : `모두 칸에 넣기 · ${files.length}개`}
        </Button>
      )}
      <ul className="flex flex-col" data-testid="upload-inbox">
        {shown.map((f) => (
          <li key={f.id} className="flex flex-col gap-1.5 border-t border-slate-200 py-2.5 first:border-t-0" data-testid="upload-inbox-row" data-id={f.id}>
            <div className="flex items-center gap-2">
              <span className="t-body min-w-0 flex-1 truncate font-semibold text-slate-900" title={f.fileName}>
                {f.fileName}
              </span>
              <span className="t-meta shrink-0 text-slate-500">{sizeText(f.fileSize)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={chosen[f.id] ?? f.docKey}
                onChange={(e) => setChosen((c) => ({ ...c, [f.id]: e.target.value }))}
                aria-label="넣을 칸"
                className="t-sub h-10 min-w-0 max-w-full flex-1 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-slate-800"
                data-testid="upload-inbox-slot"
              >
                <option value="">알아서 칸 정하기</option>
                {metas.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
              <Button size="sm" variant="primary" disabled={Boolean(busy)} onClick={() => void run(f.id, () => accept([f]))} data-testid="upload-inbox-accept">
                {busy === f.id ? '넣는 중…' : '넣기'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void preview(f)} data-testid="upload-inbox-view" title="미리 보기">
                보기
              </Button>
              <Button size="sm" variant="ghost" disabled={Boolean(busy)} onClick={() => void run(`x${f.id}`, () => dismiss(f))} data-testid="upload-inbox-dismiss" title="칸에 넣지 않고 목록에서 빼기(파일은 지우지 않아요)">
                빼기
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {!all && files.length > INBOX_SHOWN && (
        <button type="button" onClick={() => setAll(true)} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="upload-inbox-more">
          {files.length - INBOX_SHOWN}개 더 보기
        </button>
      )}
    </>
  )
}
