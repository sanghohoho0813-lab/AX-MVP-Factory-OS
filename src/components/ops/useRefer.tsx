/**
 * D-1023 소개 부탁 창을 여는 한 길 — 오늘(안부 챙길 계약 고객) · 업체 화면([더보기] · `?refer=1`)이 같이 쓴다.
 * 대표가 팀장 화면을 볼 때는 열지 않는다(상담 신청 주소는 그 작업공간 주인의 것).
 */
import { Suspense, lazy, useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useViewingPilot } from '../../auth/osAccess'
import { nowIso, todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { editClient } from '../../services/clientOpsService'
import { REFER_SKIP, referDue, withReferSkipped, withoutReferSkipped, type ReferMoment } from '../../services/referral'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'

const ReferSheet = lazy(() => import('./ReferSheet').then((m) => ({ default: m.ReferSheet })))
const ReviewSheet = lazy(() => import('./ReviewSheet').then((m) => ({ default: m.ReviewSheet })))
const ReferList = lazy(() => import('./ReferSheet').then((m) => ({ default: m.ReferList })))

/** 무엇을 부탁하나 — 소개 · 후기(D-1058) · 받은 후기 적기 */
export type AskMode = 'refer' | 'review' | 'got'

function AskSwitch({ mode, onPick }: { mode: AskMode; onPick: (m: AskMode) => void }) {
  return (
    <div role="group" aria-label="무엇을 부탁할까요" className="flex gap-1 self-start rounded-(--radius-control) bg-slate-100 p-1">
      {([['refer', '소개 부탁'], ['review', '후기 부탁']] as const).map(([k, l]) => (
        <button key={k} type="button" aria-pressed={mode === k} onClick={() => onPick(k)} className={`tap t-sub min-h-10 rounded-[8px] px-3 font-semibold ${mode === k ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`} data-testid={`ask-mode-${k}`}>
          {l}
        </button>
      ))}
    </div>
  )
}

export type ReferDue = readonly { client: ClientOpsRecord; moment: ReferMoment }[]

export function useReferDue(clients: readonly ClientOpsRecord[], today: string): ReferDue {
  const viewing = useViewingPilot() !== null
  return useMemo(() => (viewing ? [] : referDue(clients, today)), [clients, today, viewing])
}

export function useRefer(o: { workspaceId: string | null; clients: readonly ClientOpsRecord[]; onSaved: (saved: ClientOpsRecord) => void }): {
  enabled: boolean
  open: (record: ClientOpsRecord, mode?: AskMode) => void
  openDue: (due: ReferDue) => void
  sheet: (due?: ReferDue) => ReactNode
} {
  const { workspaceId, clients, onSaved } = o
  const enabled = useViewingPilot() === null
  const { showToast } = useToast()
  const [one, setOne] = useState<ClientOpsRecord | null>(null)
  const [list, setList] = useState(false)
  const [mode, setMode] = useState<AskMode>('refer')
  const open = useCallback(
    (record: ClientOpsRecord, m: AskMode = 'refer') => {
      if (!enabled) return
      setMode(m)
      setOne(record)
    },
    [enabled],
  )
  const openDue = useCallback(
    (due: ReferDue) => {
      if (!enabled || !due.length) return
      setMode('refer')
      if (due.length === 1) setOne(due[0].client)
      else setList(true)
    },
    [enabled],
  )
  const skipping = useRef(false)
  const skip = async (record: ClientOpsRecord) => {
    // 두 번 눌러도 한 번 — 두 번째가 앞의 '다음에' 를 '그 전' 으로 알면 되돌려지지 않는다
    if (skipping.current) return
    skipping.current = true
    let before: { a: 'yes' | 'no'; at: string } | undefined
    try {
      onSaved(
        await editClient(workspaceId, record.id, (r) => {
          before = r.decided?.[REFER_SKIP]
          return withReferSkipped(r, nowIso())
        }),
      )
      setOne(null)
      showToast(`${record.companyName} — 석 달 뒤쯤 다시 알려 드려요`, {
        label: '되돌리기',
        onClick: () => {
          editClient(workspaceId, record.id, (r) => withoutReferSkipped(r, before)).then(
            (r) => {
              onSaved(r)
              showToast('되돌렸어요')
            },
            () => showToast('되돌리지 못했어요 — 다시 눌러 주세요'),
          )
        },
      })
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요'))
    } finally {
      skipping.current = false
    }
  }
  const sheet = (due: ReferDue = []) => {
    const skipOf = one && due.some((d) => d.client.id === one.id) ? () => void skip(one) : undefined
    return (
    <Suspense fallback={null}>
      {list && !one && <ReferList due={due} onPick={setOne} onClose={() => setList(false)} />}
      {one && mode === 'refer' && <ReferSheet key={one.id} record={one} clients={clients} today={todayLocalDate()} workspaceId={workspaceId} switcher={<AskSwitch mode={mode} onPick={setMode} />} onSaved={onSaved} onSkip={skipOf} onClose={() => setOne(null)} />}
      {one && mode !== 'refer' && (
        <ReviewSheet
          key={one.id}
          // 후기를 저장한 뒤에도 창이 열려 있다 — 방금 저장된 기록으로 보인다
          record={clients.find((c) => c.id === one.id) ?? one}
          clients={clients}
          today={todayLocalDate()}
          workspaceId={workspaceId}
          start={mode === 'got' ? 'got' : 'ask'}
          switcher={<AskSwitch mode="review" onPick={setMode} />}
          onSaved={onSaved}
          onSkip={skipOf}
          onClose={() => setOne(null)}
        />
      )}
    </Suspense>
    )
  }
  return { enabled, open, openDue, sheet }
}
