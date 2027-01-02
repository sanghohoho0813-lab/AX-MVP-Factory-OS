/**
 * D-653 오늘 — 고객에게 보낼 안내(약속 전날 · 서류 3일째 · 받을 돈 · D-658 새 상담 신청 첫 인사 · D-666 서류 받았다고 알리기).
 *
 * 오늘 머리 줄에 '보낼 안내 n건' 단추 하나(없으면 안 그림) → 누르면 아래에서 올라오는 판에 한 줄씩.
 * 줄마다 [카톡 문구 복사](D-661 — 올리기 링크 · 공고 알림과 같은 말) → 카톡 · 문자에 붙여 보내고 → [보냈어요] → 업체 기록에 남고 목록에서 빠진다(+ 되돌리기).
 * 보내는 것은 사람이다(외부 발송 · 비용 0). 문구는 규칙 글(services/outbound) — AI 가 쓰지 않는다.
 */
import { Suspense, lazy, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { Check, Copy, Layers, Send } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { errorText } from '../../lib/errorText'
import { NOTICE_KIND_WORD, accountText, outboundNotices, type OutboundNotice } from '../../services/outbound'
import { useBrandProfile } from '../../services/brandProfile'
import { markEachSent, markNoticeSent, skipAgain } from '../../services/noticeSend'
import { bundleGroups, bundleNotice, inLetterOrder, pieceName } from '../../services/outboundBundle'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import { Button } from '../ui/Button'
import { BottomSheet } from '../ui/primitives'
import { CallButton } from './opsControls'
import { SmsButton } from './SmsButton'
import { metLaterReset } from './metLater'
import { twinsOf } from '../../services/clientTwin'
import { FromPostLine } from '../sales/FromPostLine'
import { FromLine, SaidLine } from '../sales/LeftWordsLine'
import { useBankLine, useSenderLine } from '../layout/useCurrentUser'
import { useUploadWaitingRev } from './useUploadInbox'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'

/** D-1053 [하나로 모으기] 를 누를 때만 */
/** D-1135 첫 인사 뒤에 보낼 내 소개 한 장 */
const IntroSheet = lazy(() => import('./IntroSheet').then((m) => ({ default: m.IntroSheet })))
const GatherSheet = lazy(() => import('./GatherSheet').then((m) => ({ default: m.GatherSheet })))

const SHOW = 5

const KIND_WORD = NOTICE_KIND_WORD

export function TodayNotices({
  clients,
  today,
  workspaceId,
  onSaved,
  chip = false,
  onGathered,
  openSignal = 0,
  journal,
}: {
  clients: ClientOpsRecord[]
  today: string
  /** 누르기 직전에 이 작업실 기록을 새로 읽는다(D-212 — 아침에 열어 둔 화면으로 덮지 않게) */
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
  /** 휴대폰 — 숫자 한 줄(가로로 넘기는 칩 줄) 맨 앞 칩 모양으로(머리 줄에 줄을 하나 더 쓰지 않게 · qa:firstscreen) */
  chip?: boolean
  /** D-1018 같은 분의 기록을 모으면 업무 일기 · 할 일의 업체가 바뀐다 — 화면이 다시 읽는다 */
  onGathered?: () => void
  /** D-673 밖에서 판을 연다(종의 '첫 인사 보내기' → /?notices=1) — 값이 바뀔 때마다 한 번 */
  openSignal?: number
  /** D-1026 업무 일기 — 있어야 '다시 연락' 이 나온다(팀장 화면 보기에서는 넘기지 않는다) */
  journal?: readonly JournalEntry[] | null
}) {
  const sender = useSenderLine()
  const bank = useBankLine()
  const uploads = useUploadWaitingRev()
  const items = useMemo(() => {
    void uploads // 올리셨는데 아직 안 넣은 서류가 생기거나 없어지면 다시 고른다
    return outboundNotices(clients, today, sender, clients, journal, bank)
  }, [clients, today, sender, journal, bank, uploads])
  const [open, setOpen] = useState(openSignal > 0)
  useEffect(() => {
    if (openSignal > 0) setOpen(true)
  }, [openSignal])
  if (!items.length && !open) return null
  return (
    <>
      {items.length > 0 &&
        (chip ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label={`보낼 안내 ${items.length}건 — 문구를 복사해 고객에게 보내요`}
            className="tap inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-left hover:border-slate-300 hover:bg-slate-50"
            data-testid="today-notices-open"
            data-count={items.length}
            data-guide="fn-today-notices"
          >
            <Send aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
            <span className="t-sub break-keep whitespace-nowrap text-slate-600">보낼 안내</span>
            <strong className="t-body font-bold whitespace-nowrap text-brand-700 tabular-nums">{items.length}건</strong>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="tap t-sub inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-700 hover:underline"
            data-testid="today-notices-open"
            data-count={items.length}
            data-guide="fn-today-notices"
          >
            <Send aria-hidden="true" className="size-4" />
            보낼 안내 {items.length}건
          </button>
        ))}
      {/* 판은 body 로 — 오늘 머리 띠(HeroFrame) 안에 그리면 아래 대화창 칸이 판 위로 올라온다(쌓임 순서) */}
      {open &&
        createPortal(
          <NoticeSheet items={items} today={today} workspaceId={workspaceId} clients={clients} onSaved={onSaved} onGathered={onGathered} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  )
}

/** D-667 판만 — 업체 화면 '지금 할 것' 알약이 연다(이 업체 것만 · 오늘 화면과 같은 판 · 같은 [보냈어요]) */
export function NoticesSheet({
  clients,
  among,
  today,
  workspaceId,
  journal,
  peek,
  onSaved,
  onClose,
}: {
  /** D-1037 하나뿐이면 문구를 펼친 채로 */
  peek?: boolean
  clients: ClientOpsRecord[]
  /** D-1026 업무 일기 — 있어야 '다시 연락' 이 나온다 */
  journal?: readonly JournalEntry[] | null
  /** 업체 하나만 볼 때 — 소개한 분 · 같은 분을 찾아볼 전체 목록 */
  among?: readonly ClientOpsRecord[]
  today: string
  workspaceId: string | null
  onSaved: (record: ClientOpsRecord) => void
  onClose: () => void
}) {
  const sender = useSenderLine()
  const bank = useBankLine()
  const uploads = useUploadWaitingRev()
  const items = useMemo(() => {
    void uploads // 올리셨는데 아직 안 넣은 서류가 생기거나 없어지면 다시 고른다
    return outboundNotices(clients, today, sender, among, journal, bank)
  }, [clients, today, sender, among, journal, bank, uploads])
  return createPortal(<NoticeSheet items={items} first={peek && items.length === 1 ? items[0].key : null} today={today} workspaceId={workspaceId} clients={clients} onSaved={onSaved} onClose={onClose} />, document.body)
}

function NoticeSheet({
  items,
  first = null,
  today,
  workspaceId,
  clients,
  onSaved,
  onGathered,
  onClose,
}: {
  items: OutboundNotice[]
  /** 처음부터 펼쳐 둘 문구 */
  first?: string | null
  today: string
  workspaceId: string | null
  clients: ClientOpsRecord[]
  onSaved: (record: ClientOpsRecord) => void
  onGathered?: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  // D-747 보낸 글은 사람마다 기록(Ctrl K 에서 다시 찾기) — 대표가 팀장 화면을 볼 때는 적지 않는다
  const auth = useContext(AuthContext)
  const viewing = useViewingPilot() !== null
  const logOwner = viewing ? '' : (auth?.session?.user.id ?? 'local')
  const [all, setAll] = useState(false)
  const [peek, setPeek] = useState<string | null>(first)
  const [busy, setBusy] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  /** 문구를 가져간 줄(복사 · 문자로 열기) — [보냈어요] 가 다음 할 일 */
  const [took, setTook] = useState<string | null>(null)
  const [gather, setGather] = useState<{ a: ClientOpsRecord; others: ClientOpsRecord[] } | null>(null)
  /** D-1070 한 통으로 묶은 업체 → 뺀 안내의 열쇠(그 안내는 따로 보낸다) */
  const [joined, setJoined] = useState<Readonly<Record<string, readonly string[]>>>({})
  const groups = useMemo(() => bundleGroups(items), [items])
  /** 화면에 그릴 줄 — 묶은 업체는 첫 줄 자리에 한 통, 나머지는 숨긴다(뺀 것만 따로) */
  const rows = useMemo(() => {
    const out: { n: OutboundNotice; group?: readonly OutboundNotice[]; parts?: readonly OutboundNotice[] }[] = []
    const seen = new Set<string>()
    for (const n of items) {
      const group = groups.get(n.clientId)
      if (!group || !group.includes(n)) {
        out.push({ n })
        continue
      }
      const off = joined[n.clientId]
      const top = !seen.has(n.clientId)
      seen.add(n.clientId)
      if (!off) {
        out.push(top ? { n, group } : { n })
        continue
      }
      const parts = group.filter((x) => !off.includes(x.key))
      const one = parts.length >= 2 ? bundleNotice(parts) : null
      if (!one) out.push(top ? { n, group } : { n })
      else if (parts[0] === n) out.push({ n: one, group, parts })
      else if (off.includes(n.key)) out.push({ n })
    }
    return out
  }, [items, groups, joined])
  const shown = all ? rows : rows.slice(0, SHOW)
  const join = (id: string, off: readonly string[] | null) =>
    setJoined((prev) => {
      const next = { ...prev }
      if (off) next[id] = off
      else delete next[id]
      return next
    })
  // D-1028 돈 이야기를 하는 글인데 받을 계좌를 아직 안 적어 뒀으면 한 줄(읽은 뒤에만 · 팀장 화면을 볼 때는 없음)
  const mine = useBrandProfile()
  const askBank = !viewing && mine.loaded && mine.workspaceId === workspaceId && !accountText(mine.profile.bank) && items.some((n) => n.kind === 'fee' || n.kind === 'start')

  const [intro, setIntro] = useState<ClientOpsRecord | null>(null)
  const openGather = (id: string) => {
    const a = clients.find((c) => c.id === id)
    const others = a ? twinsOf(a, clients) : []
    if (a && others.length) setGather({ a, others })
  }

  const copy = async (n: OutboundNotice) => {
    const ok = await copyText(n.text)
    setCopied(ok ? n.key : null)
    if (ok) setTook(n.key)
    showToast(ok ? '문구를 복사했어요 — 카톡 · 문자에 붙여 보내고 [보냈어요] 를 눌러 주세요' : '복사하지 못했어요 — [문구 보기] 에서 길게 눌러 복사해 주세요')
  }

  const undoLabel = (undo: () => Promise<readonly ClientOpsRecord[]>) => ({
    label: '되돌리기',
    onClick: () => {
      void (async () => {
        try {
          for (const r of await undo()) onSaved(r)
          showToast('되돌렸어요 — 보낼 안내에 다시 보여요')
        } catch {
          showToast('되돌리지 못했어요 — 다시 눌러 주세요')
        }
      })()
    },
  })

  const sent = async (n: OutboundNotice, parts?: readonly OutboundNotice[]) => {
    if (busy) return
    setBusy(n.key)
    try {
      // D-1070 한 통으로 보냈으면 묶은 안내 모두에 — 보낸 글 기록은 고객이 받은 한 통 그대로 하나
      if (parts) {
        const r = await markEachSent(parts, { workspaceId, logOwner, today, known: clients, logAs: { title: `한 통으로 — ${n.title}`, text: n.text } })
        const last = r.saved.at(-1)
        if (last) onSaved(last)
        join(n.clientId, null)
        showToast(`${n.companyName} — 안내 ${parts.length}가지를 보낸 것으로 적었어요`, undoLabel(async () => (await r.undo()).slice(-1)))
        return
      }
      // D-797 [보냈어요] 한 번은 말로 한 '○○ 안내 보냈어' 와 같은 함수(기록 · 보낸 글 · 요청 끝내기 · 할 일 완료 · 되돌리기)
      const r = await markNoticeSent(n, { workspaceId, logOwner, today, known: clients })
      if (n.kind === 'met') metLaterReset()
      onSaved(r.saved)
      showToast(`${n.companyName} — 보낸 것으로 적었어요${r.closedRequest ? ` · 서류 요청을 끝냈어요${r.todoDone ? '(할 일도 완료)' : ''}` : ''}`, undoLabel(async () => [await r.undo()]))
    } catch (cause) {
      showToast(cause instanceof Error && cause.message ? cause.message : '저장하지 못했어요 — 다시 눌러 주세요')
    } finally {
      setBusy(null)
    }
  }

  /** D-1026 이번엔 넘기기 — 보낸 것으로 적지 않고 한 달 뒤에 다시 */
  const skip = async (n: OutboundNotice) => {
    if (busy) return
    setBusy(n.key)
    try {
      const r = await skipAgain(n.clientId, workspaceId)
      onSaved(r.saved)
      showToast(`${n.companyName} — 이번엔 넘겼어요 · 한 달 뒤에 다시 보여요`, {
        label: '되돌리기',
        onClick: () => {
          void r.undo().then(onSaved, () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'))
        },
      })
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
    <BottomSheet title="오늘 고객에게 보낼 안내" onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="notice-sheet">
        {items.length === 0 ? (
          <p className="t-body break-keep text-slate-700" data-testid="notice-empty">
            오늘 보낼 안내를 다 보냈어요.
          </p>
        ) : (
          <p className="t-sub break-keep text-slate-700">복사해서 보내고 [보냈어요] 를 누르면 목록에서 빠져요</p>
        )}
        {askBank && (
          <Link to="/me?open=company&at=bank" onClick={onClose} className="tap t-sub flex min-h-10 items-center self-start font-semibold break-keep text-brand-700 hover:underline" data-testid="notice-bank">
            받을 계좌를 적어 두면 입금 안내에 같이 들어가요 ›
          </Link>
        )}
        <ul className="flex flex-col divide-y divide-slate-200">
          {shown.map(({ n, group, parts }) => (
            <li key={n.key} className="flex flex-col gap-2 py-3 first:pt-0" data-testid="notice-row" data-kind={parts ? 'bundle' : n.kind} data-client={n.clientId}>
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="t-meta font-semibold text-slate-500">{n.kindWord ?? KIND_WORD[n.kind]}</span>
                  <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                    <Link to={`/ops/clients/${n.clientId}`} className="tap t-body font-bold [overflow-wrap:anywhere] text-slate-900 hover:text-brand-700 hover:underline" onClick={onClose}>
                      {n.companyName}
                    </Link>
                    <span className={`t-sub break-keep ${n.kind === 'fee' && /지남/.test(n.title) ? 'font-semibold text-danger-700' : 'text-slate-700'}`} data-testid="notice-title">
                      {n.title}
                    </span>
                  </span>
                </div>
                {/* D-671 글 대신 전화로 — 첫 인사 · 약속 확인은 통화가 빠를 때가 많다(번호가 없으면 안 그림). 통화한 뒤에도 [보냈어요] 로 적는다 */}
                <CallButton phone={n.phone} name={n.companyName} clientId={n.clientId} />
              </div>
              {/* D-1070 같은 분께 오늘 갈 안내가 여럿이면 한 통으로 — 칸을 눌러 뺄 수 있다 */}
              {group && !parts && (
                <button type="button" onClick={() => { join(n.clientId, []); setPeek(`${n.clientId}|bundle`) }} className="tap t-sub flex min-h-10 items-center gap-1.5 self-start font-semibold break-keep text-brand-700 hover:underline" data-testid="notice-join" data-guide="fn-notice-join">
                  <Layers aria-hidden="true" className="size-4 shrink-0" />
                  오늘 이 업체에 갈 안내 {group.length}건 — 한 통으로 묶기
                </button>
              )}
              {group && parts && (
                <div className="flex flex-wrap items-center gap-1.5" data-testid="notice-parts">
                  {inLetterOrder(group).map((x) => {
                    const on = parts.includes(x)
                    const off = joined[n.clientId] ?? []
                    return (
                      <button
                        key={x.key}
                        type="button"
                        aria-pressed={on}
                        title={x.title}
                        onClick={() => join(n.clientId, on ? [...off, x.key] : off.filter((k) => k !== x.key))}
                        className={`tap t-sub inline-flex min-h-10 items-center gap-1 rounded-full border px-3 font-semibold ${on ? 'border-brand-300 bg-white text-brand-700' : 'border-slate-200 bg-white text-slate-500'}`}
                      >
                        {on && <Check aria-hidden="true" className="size-4" />}
                        {pieceName(x)}
                      </button>
                    )
                  })}
                  <button type="button" onClick={() => join(n.clientId, null)} className="tap t-sub min-h-10 px-1 font-semibold text-slate-600 hover:underline" data-testid="notice-split">
                    따로 보내기
                  </button>
                </div>
              )}
              {/* D-1023 누구 소개로 온 분인지 먼저 — 첫마디가 달라진다 */}
              <FromLine from={n.from} />
              <FromPostLine code={n.postCode} workspaceId={workspaceId} />
              {/* D-1107 어떤 말을 듣고 만든 안내인지 — 잘못 알아들은 계획이면 보내기 전에 보인다 */}
              {[n, ...(parts ?? [])].find((x) => x.heard) && (
                <p className="t-sub break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="notice-heard">
                  {[n, ...(parts ?? [])].find((x) => x.heard)?.heard}
                </p>
              )}
              {n.doubt && (
                <p className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]" data-testid="notice-doubt">
                  {n.doubt}
                  {n.fix && (
                    <Link to={n.fix} onClick={onClose} className="tap ml-1 inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="notice-fix">
                      요청한 서류 보기 ›
                    </Link>
                  )}
                </p>
              )}
              {/* D-1014 무엇을 물었는지 보고 전화 · 인사한다 */}
              <SaidLine said={n.said} max={90} />
              {n.same && (
                <div className="flex flex-wrap items-center gap-x-3">
                  <Link to={`/ops/clients/${n.same.id}`} onClick={onClose} className="tap t-sub flex min-h-10 items-center self-start font-semibold break-keep text-brand-700 hover:underline" data-testid="notice-same">
                    같은 분의 기록이 이미 있어요 — {n.same.name} ›
                  </Link>
                  {/* D-1018 신청 링크로 또 들어온 고객 — 손으로 옮겨 적지 않게 그 자리에서 하나로 */}
                  {!viewing && clients.some((c) => c.id === n.same?.id) && (
                    <Button variant="secondary" onClick={() => openGather(n.clientId)} data-testid="notice-gather" data-guide="fn-gather">
                      하나로 모으기
                    </Button>
                  )}
                </div>
              )}
              {peek === n.key && (
                <p className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2 break-keep whitespace-pre-wrap text-slate-800" data-testid="notice-text">
                  {n.text}
                </p>
              )}
              {/* D-1135 신청하신 분은 내가 누구인지 모른다 — 통화 전에 소개 한 장 */}
              {n.kind === 'hello' && !parts && !viewing && clients.some((c) => c.id === n.clientId) && (
                <button type="button" onClick={() => setIntro(clients.find((c) => c.id === n.clientId) ?? null)} className="tap t-sub flex min-h-10 items-center self-start font-semibold break-keep text-brand-700 hover:underline" data-testid="notice-intro" data-guide="fn-intro-card">
                  내 소개 한 장도 보내기 ›
                </button>
              )}
              {/* D-1124 고객 회사에서 종이를 달라고 하면 */}
              {peek === n.key && n.kind === 'fee' && (
                <Link to={`/ops/clients/${encodeURIComponent(n.clientId)}?bill=bill`} className="tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="notice-bill">
                  청구서 한 장으로 만들기
                </Link>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" onClick={() => void copy(n)} data-testid="notice-copy">
                  {copied === n.key ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
                  카톡 문구 복사
                </Button>
                {/* D-1044 휴대폰 — 문자 앱이 번호 · 글이 채워진 채 열린다 */}
                <SmsButton phone={n.phone} text={n.text} name={n.companyName} onOpen={() => setTook(n.key)} testId="notice-sms" />
                <Button variant={took === n.key ? 'primary' : 'secondary'} disabled={busy === n.key} onClick={() => void sent(n, parts)} data-testid="notice-sent">
                  {busy === n.key ? '적는 중…' : '보냈어요'}
                </Button>
                <button type="button" onClick={() => setPeek(peek === n.key ? null : n.key)} className="tap t-sub font-semibold text-brand-700 hover:underline" data-testid="notice-peek">
                  {peek === n.key ? '문구 접기' : '문구 보기'}
                </button>
                {n.kind === 'again' && (
                  <button type="button" disabled={busy === n.key} onClick={() => void skip(n)} className="tap t-sub font-semibold text-slate-600 hover:underline" data-testid="notice-skip">
                    이번엔 넘기기
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {!all && rows.length > SHOW && (
          <button type="button" onClick={() => setAll(true)} className="tap t-sub self-start font-semibold text-brand-700 hover:underline" data-testid="notice-more">
            {rows.length - SHOW}건 더 보기
          </button>
        )}
      </div>
    </BottomSheet>
    {intro && (
      <Suspense fallback={null}>
        <IntroSheet workspaceId={workspaceId} to={intro} after onClose={() => setIntro(null)} />
      </Suspense>
    )}
    {gather && (
      <Suspense fallback={null}>
      <GatherSheet
        a={gather.a}
        others={gather.others}
        today={today}
        workspaceId={workspaceId}
        userId={auth?.session?.user.id ?? null}
        onDone={() => onGathered?.()}
        onClose={() => setGather(null)}
      />
      </Suspense>
    )}
    </>
  )
}
