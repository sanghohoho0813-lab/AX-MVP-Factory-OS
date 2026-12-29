/**
 * D-1018 같은 분의 기록이 둘일 때 — 하나로 모으는 창.
 *
 * 상담 신청 링크로 다시 신청한 고객 · 신청으로 먼저 들어온 분을 엑셀로 또 옮긴 때 같은 분이 두 곳이 된다.
 * 무엇이 어디로 가는지 보여 주고 한 번에 모은다. 옮긴 쪽은 지우지 않고 보관한다 — 바로 [되돌리기].
 * 서류 · 돈 · 업무가 붙은 기록은 저절로 옮기지 않는다(까닭을 알려 준다). 저절로 모으는 일은 없다.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { ArrowDown, Check, ChevronRight } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { CONTRACT_STAGE_LABEL, contractStageOf } from '../../types/clientOps'
import { gatherBlocks, gatherClients, gatherPick, gatherSummary, undoGather } from '../../services/clientGather'
import { twinKey } from '../../services/clientTwin'
import { editClient } from '../../services/clientOpsService'
import { listJournal } from '../../services/journalService'
import { BottomSheet } from '../ui/primitives'
import { Button } from '../ui/Button'
import { useToast } from '../ui/toastContext'

const nameOf = (r: ClientOpsRecord) => r.companyName || '(이름 없음)'
const md = (iso: string) => (iso ? `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}` : '')
const gist = (r: ClientOpsRecord) => [CONTRACT_STAGE_LABEL[contractStageOf(r.status)], r.contactName || r.representativeName, r.contactPhone, r.createdAt ? `${md(r.createdAt)} 등록` : ''].filter(Boolean).join(' · ')

interface Shared {
  a: ClientOpsRecord
  today: string
  workspaceId: string | null
  userId: string | null
  /** 모았거나 되돌렸다 — 화면이 목록을 다시 읽는다. keepId = 남은 업체 */
  onDone: (keepId: string, undone?: boolean) => void
  onClose: () => void
}

/**
 * others — 같은 분으로 보이는 기록. 한 대표가 회사 둘을 하면 둘이 온다(그때는 어느 업체인지 먼저 고른다).
 * manual — 번호 · 이름이 달라 저절로 못 찾은 것을 사람이 직접 고른다(업체 [더보기]) · others 는 고를 수 있는 업체 전부.
 */
export function GatherSheet({ others, manual = false, ...p }: Shared & { others: ClientOpsRecord[]; manual?: boolean }) {
  const { showToast } = useToast()
  const [chosen, setChosen] = useState(!manual && others.length === 1 ? others[0].id : '')
  const [find, setFind] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const b = others.find((c) => c.id === chosen) ?? null
  const word = find.replace(/[\s-]/g, '').toLowerCase()
  const shown = manual ? others.filter((c) => !word || [c.companyName, c.representativeName, c.contactName, c.contactPhone, c.businessNumber].some((v) => v.replace(/[\s-]/g, '').toLowerCase().includes(word))) : others

  const notSame = async () => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const at = new Date().toISOString()
      const no = Object.fromEntries((b ? [b] : others).map((c) => [twinKey(c.id), { a: 'no' as const, at }]))
      await editClient(p.workspaceId, p.a.id, (fresh) => ({ ...fresh, decided: { ...(fresh.decided ?? {}), ...no } }))
      p.onClose()
      p.onDone(p.a.id)
      showToast('다른 업체로 적어 두었어요 — 다시 묻지 않아요')
    } catch {
      setError('저장하지 못했어요 — 다시 눌러 주세요')
      setBusy(false)
    }
  }
  const none = manual ? (
    <Button variant="secondary" onClick={() => (b ? setChosen('') : p.onClose())} data-testid="gather-back">
      {b ? '다시 고르기' : '닫기'}
    </Button>
  ) : (
    <Button variant="secondary" disabled={busy} onClick={() => void notSame()} data-testid="gather-not-same">
      {b ? '다른 업체예요' : '모두 다른 업체예요'}
    </Button>
  )

  return createPortal(
    <BottomSheet title={manual ? '다른 기록과 모으기' : b ? '같은 분의 기록이 둘이에요' : '어느 업체 일인가요?'} onClose={p.onClose}>
      <div className="flex flex-col gap-3" data-testid="gather-sheet">
        {b ? (
          <GatherTwo {...p} b={b} none={none} locked={busy} />
        ) : (
          <>
            <p className="t-body break-keep text-slate-700">
              {manual ? `${nameOf(p.a)} 업체와 같은 곳을 고르세요 — 옮기기 전에 무엇이 옮겨지는지 먼저 보여 드려요.` : `연락처가 같은 업체가 ${others.length}곳이에요. ${nameOf(p.a)} 기록을 모을 업체를 고르세요.`}
            </p>
            {manual && (
              <input
                value={find}
                onChange={(e) => setFind(e.target.value)}
                placeholder="회사 이름 · 대표 · 전화"
                aria-label="모을 업체 찾기"
                className="t-body min-h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3"
                data-testid="gather-find"
              />
            )}
            <ul className="flex flex-col gap-2" data-testid="gather-which">
              {shown.slice(0, manual ? 5 : 20).map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setChosen(c.id)} className="tap flex min-h-14 w-full items-center gap-3 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-2 text-left hover:bg-slate-50" data-client={c.id}>
                    <span className="min-w-0 flex-1">
                      <span className="t-body block font-bold [overflow-wrap:anywhere] text-slate-900">{nameOf(c)}</span>
                      <span className="t-sub block break-keep [overflow-wrap:anywhere] text-slate-600">{gist(c)}</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-slate-400" />
                  </button>
                </li>
              ))}
            </ul>
            {manual && shown.length !== others.length && shown.length === 0 && <p className="t-sub text-slate-600">그런 업체가 없어요 — 이름을 짧게 적어 보세요.</p>}
            {manual && shown.length > 5 && <p className="t-sub text-slate-600">{shown.length - 5}곳 더 있어요 — 이름을 적으면 좁혀져요.</p>}
            <div className="flex justify-end">{none}</div>
          </>
        )}
        {error && (
          <p role="alert" className="t-sub font-semibold break-keep text-danger-700">
            {error}
          </p>
        )}
      </div>
    </BottomSheet>,
    document.body,
  )
}

function GatherTwo({ a, b, today, workspaceId, userId, onDone, onClose, none, locked }: Shared & { b: ClientOpsRecord; none: ReactNode; locked: boolean }) {
  const { showToast } = useToast()
  const [swap, setSwap] = useState(false)
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const busy = running || locked
  const picked = useMemo(() => gatherPick(a, b, today), [a, b, today])
  // 둘 다 옮길 수 있을 때만 남길 쪽을 바꿀 수 있다
  const canSwap = picked.blocks.length === 0 && gatherBlocks(picked.keep, today).length === 0
  const { keep, from, blocks } = swap && canSwap ? { keep: picked.from, from: picked.keep, blocks: [] as string[] } : picked
  const [journals, setJournals] = useState(0)
  useEffect(() => {
    let alive = true
    listJournal(workspaceId)
      .then((all) => alive && setJournals(all.filter((e) => e.clientId === from.id).length))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [workspaceId, from.id])
  const lines = useMemo(() => gatherSummary(keep, from, journals), [keep, from, journals])

  const run = async () => {
    if (busy) return
    setRunning(true)
    setError('')
    try {
      const done = await gatherClients({ workspaceId, userId, keepId: keep.id, from })
      onClose()
      onDone(keep.id)
      const undo = () => {
        void undoGather(workspaceId, done)
          .then(() => {
            onDone(keep.id, true)
            showToast(done.resumed ? '되돌렸어요 — 먼저 채운 빈 칸은 남아 있을 수 있어요' : '되돌렸어요 — 두 기록이 처음대로예요')
          })
          .catch(() => showToast('다 되돌리지 못했어요 — 다시 눌러 주세요', { label: '다시 되돌리기', onClick: undo }))
      }
      showToast(`${done.keepName} 기록으로 모았어요 — '${nameOf(from)}' 기록은 보관했어요`, { label: '되돌리기', onClick: undo })
    } catch (cause) {
      setError(cause instanceof Error && /[가-힣]/.test(cause.message) ? cause.message : '다 모으지 못했어요 — 다시 누르면 이어서 해요')
      setRunning(false)
    }
  }

  return (
    <>
      {blocks.length === 0 ? (
        <>
          <Card tag="옮길 기록" record={from} testId="gather-from" />
          <ArrowDown aria-hidden="true" className="size-5 self-center text-slate-400" />
          <Card tag="남길 업체" record={keep} testId="gather-keep" />
          {canSwap && (
            <button type="button" onClick={() => setSwap((v) => !v)} disabled={busy} className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline" data-testid="gather-swap">
              남길 업체 바꾸기
            </button>
          )}
          {lines.length > 0 && (
            <ul className="flex flex-col gap-1.5" data-testid="gather-lines">
              {lines.map((l) => (
                <li key={l} className="t-body flex gap-2 break-keep [overflow-wrap:anywhere] text-slate-800">
                  <Check aria-hidden="true" className="mt-1 size-4 shrink-0 text-slate-500" />
                  {l}
                </li>
              ))}
            </ul>
          )}
          <p className="t-sub break-keep text-slate-600">이미 적힌 값은 바꾸지 않아요. 옮긴 기록은 지우지 않고 보관해요.</p>
        </>
      ) : (
        <>
          <p className="t-body break-keep text-slate-800" data-testid="gather-blocked">
            두 곳 모두 이미 쓰고 있는 기록이라 한 번에 모을 수 없어요. 옮길 것을 옮긴 뒤 한 곳을 보관해 주세요.
          </p>
          {[from, keep].map((r) => (
            <Link key={r.id} to={`/ops/clients/${r.id}`} onClick={onClose} className="tap flex min-h-14 items-center gap-3 rounded-(--radius-control) border border-slate-200 px-4 py-2 hover:bg-slate-50">
              <span className="min-w-0 flex-1">
                <span className="t-body block font-bold [overflow-wrap:anywhere] text-slate-900">{nameOf(r)}</span>
                <span className="t-sub block break-keep text-slate-600">{gatherBlocks(r, today).join(' · ')}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-slate-400" />
            </Link>
          ))}
        </>
      )}
      {error && (
        <p role="alert" className="t-sub font-semibold break-keep text-danger-700" data-testid="gather-error">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        {none}
        {blocks.length === 0 && (
          <Button variant="primary" disabled={busy} onClick={() => void run()} data-testid="gather-run">
            {running ? '모으는 중…' : '하나로 모으기'}
          </Button>
        )}
      </div>
    </>
  )
}

function Card({ tag, record, testId }: { tag: string; record: ClientOpsRecord; testId: string }) {
  return (
    <div className="rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3" data-testid={testId}>
      <p className="t-meta font-semibold text-slate-500">{tag}</p>
      <p className="t-body font-bold [overflow-wrap:anywhere] text-slate-900">{nameOf(record)}</p>
      <p className="t-sub break-keep [overflow-wrap:anywhere] text-slate-600">{gist(record)}</p>
    </div>
  )
}
