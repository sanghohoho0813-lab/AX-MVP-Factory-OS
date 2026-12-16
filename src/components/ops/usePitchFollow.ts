/**
 * D-971 진단서를 뽑은 뒤 — '전달 · 반응 확인' 할 일 한 줄과 업체 화면의 상태 한 줄(D-974 할 일은 공용 길 services/pitchFollow).
 * 개요 탭 · 맞춤 추천 탭 어디서 드려도 같은 길로(진단서 창은 한 부품인데 여는 곳이 둘이다).
 *
 *  - 드린 기록이 저장된 뒤에만 부른다(ClientDiagnosisSheet onFollow).
 *  - 그 업체의 열린 '반응 확인' 만 좁혀 읽는다(일기 전체를 읽지 않는다).
 *  - 진행 중에 또 누르면 같은 일에 합류한다 — 운영(클라우드)에서 빠르게 두 번 눌러 두 줄이 생기지 않게.
 *  - 넣지 못했으면 'failed' — 이미 있어서 안 넣은 것과 가른다(조용히 '끝남' 으로 보이지 않게 알린다).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ClientOpsRecord, DiagnosisGiven } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { listJournalFor } from '../../services/journalService'
import { PITCH_FOLLOW_KEY, PITCH_REPLY_KEY, pitchFollowText, pitchReplyDone, pitchReplyText, pitchStateOf, type PitchState } from '../../services/pitchState'
import { ensureFollowTodo, recordPitchReply, type PitchFollowResult } from '../../services/pitchFollow'
import type { PitchReplyChoice } from './PitchReplySheet'
import { useToast } from '../ui/toastContext'
import { errorText } from '../../lib/errorText'
import { localDateOf } from '../../lib/appClock'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { useViewingPilot } from '../../auth/osAccess'

type Engine = typeof import('../../services/clientInsights')

export type { PitchFollowResult }

/** 반응 남기기 창에 넘길 묶음 — 업체 화면의 두 탭이 같은 것을 쓴다 */
export interface PitchReplyControl {
  companyName: string
  did: string
  picks: string[]
  today: string
  save: (choice: PitchReplyChoice) => Promise<boolean>
}

export function usePitchFollow(opts: {
  /** 구독 고객 계정 · 진단서를 드릴 수 없는 화면이면 false — 아무것도 읽지 않는다 */
  enabled: boolean
  workspaceId: string | null
  userId: string | null
  record: ClientOpsRecord
  today: string
}): {
  line: PitchState | null
  /** 팀장 화면 보기에서는 없다 — 대표 이름의 할 일을 팀장 작업공간에 만들지 않는다(팀장도 대표도 평소 화면에서 못 보는 줄이 된다) */
  onFollow: ((given: DiagnosisGiven) => Promise<PitchFollowResult>) | undefined
  /** D-975 반응 남기기 — 확인이 아직 안 끝난 진단서가 있을 때만(팀장 화면 보기 · 구독 고객 · 뽑은 적 없음은 null) */
  reply: PitchReplyControl | null
} {
  const { enabled, workspaceId, userId, record, today } = opts
  const { ent } = useEntitlements()
  const usable = useCallback((key: string) => featureUsable(ent, key), [ent])
  // 대표가 팀장 화면을 볼 때 — 업무 일기는 사람마다 따로라 팀장의 확인 할 일이 안 보인다(없다고 읽지 않는다)
  const blind = useViewingPilot() !== null
  const hasGiven = (record.diagnosisGiven?.length ?? 0) > 0
  // undefined = 아직 모름(읽는 중 · 읽기 실패) — 그동안은 상태 줄을 그리지 않는다('없음' 으로 읽어 틀린 글을 보이지 않게)
  // 열린 것만이 아니라 끝낸 것까지 — 사람이 확인을 끝냈는지(끝낸 때)가 상태를 가른다
  const [mine, setMine] = useState<JournalEntry[] | undefined>(undefined)
  // 할 일을 넣는 중 — 그동안은 줄을 그리지 않는다(기록은 남았는데 할 일은 아직이라 잠깐 '확인 기록이 없어요' 로 보이지 않게)
  const [adding, setAdding] = useState(false)
  const [engine, setEngine] = useState<Engine | null>(null)
  // 가장 나중에 시작한 읽기의 답만 쓴다 — 먼저 시작한 읽기가 늦게 와서 새 목록을 덮지 않게
  const seq = useRef(0)
  const reload = useCallback(async () => {
    const ticket = ++seq.current
    // 확인 할 일 + 반응 메모(D-975 — 상태 줄 끝에 '· 관심 있음' 을 보여 준다)
    const js = await Promise.all([listJournalFor(workspaceId, record.id, PITCH_FOLLOW_KEY), listJournalFor(workspaceId, record.id, PITCH_REPLY_KEY)])
      .then(([a, b]) => [...a, ...b])
      .catch(() => undefined)
    if (js && ticket === seq.current) setMine(js)
  }, [workspaceId, record.id])
  useEffect(() => {
    if (!enabled || !hasGiven) return
    let alive = true
    void reload()
    void import('../../services/clientInsights').then((m) => {
      if (alive) setEngine(m)
    })
    return () => {
      alive = false
      // 화면을 떠난 뒤에 온 답은 버린다
      seq.current += 1
    }
  }, [enabled, hasGiven, reload])

  const onFollow = useCallback(
    async (given: DiagnosisGiven): Promise<PitchFollowResult> => {
      setAdding(true)
      try {
        const r = await ensureFollowTodo({
          workspaceId,
          userId,
          clientId: record.id,
          key: PITCH_FOLLOW_KEY,
          day: localDateOf(given.at) || today,
          content: pitchFollowText(given.lines.filter((l) => l.pick).map((l) => l.label)),
        })
        await reload()
        return r
      } finally {
        setAdding(false)
      }
    },
    [workspaceId, userId, record.id, today, reload],
  )

  // 상태 한 줄 — 오늘 '먼저 제안할 것' 과 같은 칩(cardRecoChips · 지원사업 공고 수는 빼고) · 같은 함수
  const line = useMemo(() => {
    if (!enabled || !hasGiven || mine === undefined || adding || !engine) return null
    let chips: { key: string; label: string; tone: string }[] = []
    try {
      chips = engine.cardRecoChips(record, today, 0, usable)
    } catch {
      return null
    }
    return pitchStateOf(record, chips, mine, today, { blind })
  }, [enabled, hasGiven, mine, adding, engine, record, today, usable, blind])

  // D-975 반응 남기기 — 확인이 아직 안 끝난 진단서(확인할 때 · 확인 날을 기다림)에만. 고객이 확인 날보다 먼저 답했을 때도 여기서 바로
  const { showToast } = useToast()
  const last = record.diagnosisGiven?.[0]
  const saveReply = useCallback(
    async (choice: PitchReplyChoice): Promise<boolean> => {
      if (!last) return false
      const picks = last.lines.filter((l) => l.pick).map((l) => l.label)
      try {
        await recordPitchReply({
          workspaceId,
          userId,
          clientId: record.id,
          key: PITCH_FOLLOW_KEY,
          today,
          since: last.at,
          reply: choice.reply,
          note: choice.reply === 'unsent' ? '' : pitchReplyText(choice.reply, picks, choice.memo),
          checkContent: pitchFollowText(picks),
          next: choice.next,
        })
      } catch (cause) {
        showToast(errorText(cause, '반응을 저장하지 못했어요 — 다시 눌러 주세요'))
        return false
      }
      await reload()
      showToast(pitchReplyDone(choice.reply, choice.next))
      return true
    },
    [last, workspaceId, userId, record.id, today, reload, showToast],
  )
  const reply = useMemo<PitchReplyControl | null>(() => {
    if (blind || !last || !line || line.checked || (line.stage !== 'follow' && line.stage !== 'waiting')) return null
    return { companyName: record.companyName, did: line.did, picks: last.lines.filter((l) => l.pick).map((l) => l.label), today, save: saveReply }
  }, [blind, last, line, record.companyName, today, saveReply])

  return { line, onFollow: blind ? undefined : onFollow, reply }
}
