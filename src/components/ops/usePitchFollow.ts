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
import { useNavigate } from 'react-router-dom'
import { contractStageOf, SALES_FLOW_STAGES, type ClientOpsRecord, type ContractStage, type DiagnosisGiven } from '../../types/clientOps'
import { contractReachable, nextSalesStep, nextSalesStepLabel, salesStageLabelOf, salesStageOf, withSalesStage } from '../../services/salesPipeline'
import { quoted } from '../../lib/josa'
import type { PitchYesSales } from './PitchYesSheet'
import type { JournalEntry } from '../../types/bridge'
import { listJournalFor } from '../../services/journalService'
import { PITCH_FOLLOW_KEY, PITCH_REPLY_KEY, pitchFollowText, pitchReplyDone, pitchReplyHistory, pitchReplyLine, pitchReplyText, pitchServiceMatch, pitchStateOf, nowOfChips, soonOfChips, type PitchState } from '../../services/pitchState'
import { startableServices } from '../../content/clientOpsCatalog'
import type { WorkOrder } from '../../services/workSteps'
import { ensureFollowTodo, recordPitchReply, withPitchStart, type PitchFollowResult } from '../../services/pitchFollow'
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

/** D-984 '관심 있음' 뒤 이어 하기 — 업체 화면의 두 탭이 같은 것을 쓴다(계약 완료 창과 같은 '시작할 업무' 목록) */
export interface PitchYesControl {
  /** 계약 단계 — 계약 중(signed)일 때만 업무를 연다 · 계약 전(pre) · 끝난(closed) 업체는 계약할 때 */
  stage: ContractStage
  services: { key: string; label: string; shortLabel: string }[]
  /** 제안한 이름 → 미리 골라 둘 칸(이름이 그대로 맞는 하나뿐일 때만) */
  preselect: (picks: readonly string[]) => string[]
  /** 고른 칸을 '진행 중' 으로(비어 있는 '다음 단계' 칸에만 '진행 준비 — 서류 · 일정 잡기') · 됐으면 true */
  start: (keys: string[], orders?: WorkOrder[]) => Promise<boolean>
  /** D-1056 이 업체 기록 — 고른 업무의 지난번 순서를 찾을 때 */
  record: ClientOpsRecord
  /** D-990 계약 전 업체 — 지금 영업 단계 · 다음 단계(계약 전이 아니면 null) */
  sales: PitchYesSales | null
  /** D-990 영업 단계를 연 때 본 그 단계로(withSalesStage · 활동 기록) · 됐으면 true */
  advance: (target: string) => Promise<boolean>
  /** D-990 영업 관리의 계약 완료 창으로 */
  openClose: () => void
}

export function usePitchFollow(opts: {
  /** 구독 고객 계정 · 진단서를 드릴 수 없는 화면이면 false — 아무것도 읽지 않는다 */
  enabled: boolean
  workspaceId: string | null
  userId: string | null
  record: ClientOpsRecord
  today: string
  /** D-984 업체 기록 저장(알림 없이) — 있으면 '관심 있음' 뒤 [업무 시작] 을 연다 */
  commit?: (next: ClientOpsRecord) => Promise<boolean>
}): {
  line: PitchState | null
  /** 팀장 화면 보기에서는 없다 — 대표 이름의 할 일을 팀장 작업공간에 만들지 않는다(팀장도 대표도 평소 화면에서 못 보는 줄이 된다) */
  onFollow: ((given: DiagnosisGiven) => Promise<PitchFollowResult>) | undefined
  /** D-975 반응 남기기 — 확인이 아직 안 끝난 진단서가 있을 때만(팀장 화면 보기 · 구독 고객 · 뽑은 적 없음은 null) */
  reply: PitchReplyControl | null
  /**
   * D-983 가장 최근에 남긴 반응 한 줄('지난 반응 12/16 보류(진단서) — 들은 말: …') — 다음 제안을 준비하는 화면(진단서 창 · 말하기 대본)에.
   * 화면에만(고객 종이 · 복사 글 · AI 자료 0). 반응이 없거나 · 팀장 화면 보기 · 아직 못 읽었으면 ''.
   */
  lastReply: string
  /** 상태 줄 밑에 붙일 때 — 상태 줄 끝 '· 보류' 와 같은 말뿐이면 ''(들은 말 · 앞선 제안의 반응 · 공고 안내 반응일 때만) */
  lastReplyExtra: string
  /** D-984 '관심 있음' 뒤 이어 하기 — 팀장 화면 보기 · 저장 길이 없으면 null */
  yesNext: PitchYesControl | null
} {
  const { enabled, workspaceId, userId, record, today, commit } = opts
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
    // 확인 할 일 + 반응 메모(D-975 — 상태 줄 끝에 '· 관심 있음' 을 보여 준다 · D-983 지난 반응 한 줄)
    // 진단서를 뽑은 적이 없어도 읽는다 — 맞는 공고 안내(D-974)에 남긴 반응도 다음 제안 때 보이게.
    // 확인 할 일도 늘 같이 읽는다: 처음 진단서를 뽑은 순간 진단서 창이 쥐고 있던 예전 reload 가 가장 늦게 돌아와도 방금 넣은 확인 할 일이 빠지지 않게(빠지면 '확인 기록이 없어요' 로 잘못 보였다)
    const js = await Promise.all([listJournalFor(workspaceId, record.id, PITCH_FOLLOW_KEY), listJournalFor(workspaceId, record.id, PITCH_REPLY_KEY)])
      .then(([a, b]) => [...a, ...b])
      .catch(() => undefined)
    if (js && ticket === seq.current) setMine(js)
  }, [workspaceId, record.id])
  useEffect(() => {
    // 진단서를 뽑은 적이 없으면 반응 메모만 — 팀장 화면 보기에서는 그것도 읽지 않는다(업무 일기는 사람마다 따로라 팀장의 메모가 안 보인다)
    // 뽑은 적이 있으면 예전처럼 읽는다(팀장 화면 보기의 '담당자 화면에서 보여요' 상태 줄이 이 읽기를 기다린다)
    if (!enabled || (blind && !hasGiven)) return
    let alive = true
    void reload()
    if (hasGiven)
      void import('../../services/clientInsights').then((m) => {
        if (alive) setEngine(m)
      })
    return () => {
      alive = false
      // 화면을 떠난 뒤에 온 답은 버린다
      seq.current += 1
    }
  }, [enabled, hasGiven, blind, reload])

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
    let chips: { key: string; label: string; tone: string; soon?: { on: string; why: string }; now?: string }[] = []
    try {
      chips = engine.cardRecoChips(record, today, 0, usable)
    } catch {
      return null
    }
    // D-1002 오늘 줄과 같은 곧 넘는 문턱(칩의 soon) — 업체 화면이 '새로 제안할 것 없음' 이라고 따로 말하지 않게
    return pitchStateOf(record, chips, mine, today, { blind, soon: soonOfChips(chips), now: nowOfChips(chips) })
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

  // D-983 지난 반응 — 보여 주기만(단계 · 줄 차례에는 쓰지 않는다)
  const lastNote = useMemo(() => (enabled && !blind && mine ? pitchReplyHistory(mine, record.id)[0] : undefined), [enabled, blind, mine, record.id])
  const lastReply = useMemo(() => pitchReplyLine(lastNote, today), [lastNote, today])
  const lastReplyExtra = useMemo(() => {
    if (!lastNote) return ''
    // 진단서를 뽑은 업체인데 상태 줄이 아직이면(읽는 중 · 할 일 넣는 중) 기다린다 — 나타났다 사라지지 않게
    if (hasGiven && !line) return ''
    // 상태 줄 끝에 이미 같은 반응('· 보류')이 보이고(확인을 마친 줄만 반응을 붙인다) 더할 말이 없으면 겹쳐 그리지 않는다
    const same = !!line && line.stage === 'settled' && line.checked && line.reply === lastNote.label && lastNote.kind === 'diag' && !lastNote.said
    return same ? '' : lastReply
  }, [lastNote, line, lastReply, hasGiven])
  // D-984 '관심 있음' 뒤 — 계약 중인 업체만 업무를 연다(계약 전 · 끝난 업체는 계약 완료 창에서) · 고른 것만 · 적어 둔 '다음 단계' 는 덮지 않는다
  const navigate = useNavigate()
  const yesNext = useMemo<PitchYesControl | null>(() => {
    if (!enabled || blind || !commit) return null
    const services = startableServices(record.services, 'work').map((s) => ({ key: s.key, label: s.label, shortLabel: s.shortLabel }))
    const stage = contractStageOf(record.status)
    const step = nextSalesStep(record)
    return {
      stage,
      services,
      // 보류 · 이탈 · 보관한 업체는 계약으로 잇지 않는다(영업 보드에서 다시 연다)
      sales: contractReachable(record) ? { now: salesStageLabelOf(record), next: step ? nextSalesStepLabel(record) : '', target: step ?? '' } : null,
      advance: async (target) => {
        // 연 때 본 다음 단계가 그대로일 때만 — 그 사이 다른 곳에서 옮겼으면 옮기지 않는다.
        // 지금 단계가 이미 그 단계면(앞선 저장이 실패해 화면만 옮겨진 것) 그대로 다시 저장한다 — 두 칸 가지 않게
        const now = salesStageOf(record)
        const to = SALES_FLOW_STAGES.find((s) => s === target && s !== 'contracted')
        if (!to || (now !== to && nextSalesStep(record) !== to)) {
          showToast('영업 단계가 그사이 바뀌었어요 — 영업 관리에서 보세요')
          return true
        }
        const next = now === to ? record : withSalesStage(record, to)
        const label = salesStageLabelOf(next)
        const ok = await commit(next).catch(() => null)
        if (ok === null) showToast('영업 단계를 옮기지 못했어요 — 다시 눌러 주세요')
        else if (ok) showToast(`영업 단계를 ${quoted(label, '으로/로')} 옮겼어요 — 영업 관리`)
        return ok === true
      },
      openClose: () => navigate(`/sales/board?close=${encodeURIComponent(record.id)}`),
      preselect: (picks) => pitchServiceMatch(picks, services),
      record,
      start: async (keys, orders) => {
        if (stage !== 'signed') return false
        const { next, started } = withPitchStart(record, keys, orders)
        const names = started.map((k) => services.find((s) => s.key === k)?.shortLabel ?? k)
        if (names.length === 0) {
          showToast('고른 업무가 그사이 바뀌었어요 — 업무 탭에서 보세요')
          return true
        }
        // 저장이 실패하면 저장 길이 알리고 다시 불러온다 — 같은 말을 또 띄우지 않는다(창은 열린 채 · 다시 누를 수 있다)
        const ok = await commit(next).catch(() => null)
        if (ok === null) showToast('업무를 시작하지 못했어요 — 다시 눌러 주세요')
        else if (ok) showToast(`${names.join(' · ')} 업무를 '진행 중' 으로 시작했어요 — 업무 탭`)
        return ok === true
      },
    }
  }, [enabled, blind, commit, record, showToast, navigate])
  return { line, onFollow: blind ? undefined : onFollow, reply, lastReply, lastReplyExtra, yesNext }
}
