/**
 * D-971 진단서를 드린 뒤 — '반응 확인' 할 일 한 줄과 업체 화면의 상태 한 줄.
 * 개요 탭 · 맞춤 추천 탭 어디서 드려도 같은 길로(진단서 창은 한 부품인데 여는 곳이 둘이다).
 *
 *  - 드린 기록이 저장된 뒤에만 부른다(ClientDiagnosisSheet onFollow).
 *  - 그 업체의 열린 '반응 확인' 만 좁혀 읽는다(일기 전체를 읽지 않는다).
 *  - 진행 중에 또 누르면 같은 일에 합류한다 — 운영(클라우드)에서 빠르게 두 번 눌러 두 줄이 생기지 않게.
 *  - 넣지 못했으면 'failed' — 이미 있어서 안 넣은 것과 가른다(조용히 '끝남' 으로 보이지 않게 알린다).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ClientOpsRecord, DiagnosisGiven } from '../../types/clientOps'
import { createJournalEntry, listJournalFor, updateJournalEntry } from '../../services/journalService'
import { PITCH_FOLLOW_KEY, openPitchFollows, pitchFollowPlan, pitchStateOf, type PitchState } from '../../services/pitchState'
import { localDateOf } from '../../lib/appClock'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'

type Engine = typeof import('../../services/clientInsights')

/** 넣음 · 기한을 옮김 · 이미 있어 그대로 · 넣지 못함 */
export type PitchFollowResult = { kind: 'added' | 'moved' | 'kept'; due: string } | { kind: 'failed' }

export function usePitchFollow(opts: {
  /** 구독 고객 계정 · 진단서를 드릴 수 없는 화면이면 false — 아무것도 읽지 않는다 */
  enabled: boolean
  workspaceId: string | null
  userId: string | null
  record: ClientOpsRecord
  today: string
}): { line: PitchState | null; onFollow: (given: DiagnosisGiven) => Promise<PitchFollowResult> } {
  const { enabled, workspaceId, userId, record, today } = opts
  const { ent } = useEntitlements()
  const usable = useCallback((key: string) => featureUsable(ent, key), [ent])
  const hasGiven = (record.diagnosisGiven?.length ?? 0) > 0
  // undefined = 아직 모름(읽는 중 · 읽기 실패) — 그동안은 상태 줄을 그리지 않는다('없음' 으로 읽어 틀린 글을 보이지 않게)
  const [open, setOpen] = useState<{ dueDate: string } | null | undefined>(undefined)
  const [engine, setEngine] = useState<Engine | null>(null)
  useEffect(() => {
    if (!enabled || !hasGiven) return
    let alive = true
    void listJournalFor(workspaceId, record.id, PITCH_FOLLOW_KEY)
      .then((js) => {
        const first = openPitchFollows(js, record.id)[0]
        if (alive) setOpen(first ? { dueDate: first.dueDate } : null)
      })
      .catch(() => undefined)
    void import('../../services/clientInsights').then((m) => {
      if (alive) setEngine(m)
    })
    return () => {
      alive = false
    }
  }, [enabled, hasGiven, workspaceId, record.id])

  const busy = useRef<Promise<PitchFollowResult> | null>(null)
  const onFollow = useCallback(
    (given: DiagnosisGiven): Promise<PitchFollowResult> => {
      if (busy.current) return busy.current
      const run = (async (): Promise<PitchFollowResult> => {
        try {
          const mine = openPitchFollows(await listJournalFor(workspaceId, record.id, PITCH_FOLLOW_KEY), record.id)
          const first = mine[0] ?? null
          const plan = pitchFollowPlan(first, localDateOf(given.at) || today, given.lines.filter((l) => l.pick).map((l) => l.label))
          if (plan.act === 'add') {
            await createJournalEntry(workspaceId, userId, { entryType: 'follow_up', content: plan.content, clientId: record.id, serviceKey: PITCH_FOLLOW_KEY, dueDate: plan.due })
          } else if (plan.act === 'move' && first) {
            await updateJournalEntry(first, { dueDate: plan.due, content: plan.content })
          }
          setOpen({ dueDate: plan.due })
          return { kind: plan.act === 'add' ? 'added' : plan.act === 'move' ? 'moved' : 'kept', due: plan.due }
        } catch {
          return { kind: 'failed' }
        }
      })()
      busy.current = run
      void run.finally(() => {
        if (busy.current === run) busy.current = null
      })
      return run
    },
    [workspaceId, userId, record.id, today],
  )

  // 상태 한 줄 — 오늘 '먼저 제안할 것' 과 같은 칩(cardRecoChips · 지원사업 공고 수는 빼고) · 같은 함수
  const line = useMemo(() => {
    if (!enabled || !hasGiven || open === undefined || !engine) return null
    let chips: { key: string; label: string; tone: string }[] = []
    try {
      chips = engine.cardRecoChips(record, today, 0, usable)
    } catch {
      return null
    }
    const mine = open ? [{ id: 'open', entryType: 'follow_up', serviceKey: PITCH_FOLLOW_KEY, clientId: record.id, dueDate: open.dueDate, completed: false }] : []
    return pitchStateOf(record, chips, mine, today)
  }, [enabled, hasGiven, open, engine, record, today, usable])

  return { line, onFollow }
}
