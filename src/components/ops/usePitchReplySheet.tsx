/**
 * D-975 반응 남기기 창을 여는 한 길 — 오늘 '먼저 제안할 것' 줄 · 할 일을 눌렀을 때 뜨는 창(오늘 · 일정)이 같이 쓴다.
 *
 *  - 진단서(pitch:follow): 그 업체의 가장 최근 진단서 기록으로 무엇을 제안했는지 읽는다.
 *  - 맞는 공고(pitch:grants): 그 확인 할 일의 글에 적힌 공고 이름으로.
 *  - 영업 제안(pitch:offer · D-1011): 그 확인 할 일의 글에 적힌 상품 이름으로(그 뒤 저장한 새 초안이 아니라 고객이 받은 것).
 *  - 저장은 한 곳(recordPitchReply) — 반응 메모 + 다음 할 일 + 확인 끝내기. 두 번 눌러도 한 번.
 *  - 대표가 팀장 화면을 볼 때는 열지 않는다(대표 이름의 기록을 팀장 작업공간에 만들지 않는다).
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { contractStageOf, SALES_FLOW_STAGES, type ClientOpsRecord } from '../../types/clientOps'
import { contractReachable, nextSalesStep, nextSalesStepLabel, salesStageLabelOf, salesStageOf, withSalesStage } from '../../services/salesPipeline'
import { quoted } from '../../lib/josa'
import type { JournalEntry } from '../../types/bridge'
import { GRANT_FOLLOW_KEY, OFFER_FOLLOW_KEY, PITCH_FOLLOW_KEY, grantFollowCloses, grantFollowNames, offerDidOf, offerFollowNames, offerFollowText, offerSent, pitchDidOf, pitchFollowText, pitchReplyDone, pitchReplyText, pitchServiceMatch, type PitchKind } from '../../services/pitchState'
import { recordPitchReply, withPitchStart } from '../../services/pitchFollow'
import { listClients, saveClient } from '../../services/clientOpsService'
import { startableServices } from '../../content/clientOpsCatalog'
import { useToast } from '../ui/toastContext'
import { useViewingPilot } from '../../auth/osAccess'
import { useCustomerAudience } from '../../config/customerAudience'
import { PitchReplySheet } from './PitchReplySheet'
import { PitchYesSheet } from './PitchYesSheet'

interface ReplyTarget {
  clientId: string
  companyName: string
  kind: PitchKind
  key: string
  did: string
  picks: string[]
  since: string
  checkContent: string
}

export function usePitchReplySheet(o: {
  workspaceId: string | null
  userId: string | null
  clients: readonly ClientOpsRecord[]
  today: string
  /** 저장 · 다시 읽기 · 알림을 맡는 그 화면의 길 — 됐으면 true(오늘 화면 journalMutate · 일정 화면 mutate) */
  run: (fn: () => Promise<unknown>, done: string) => Promise<boolean>
  /** D-987 '관심 있음' 뒤 업무를 시작하면 저장된 업체 기록 — 그 화면의 업체 목록을 바꾼다 */
  onClientSaved?: (saved: ClientOpsRecord) => void
}): {
  /** 이 화면에서 반응을 남길 수 있나(팀장 화면 보기에서는 false) */
  enabled: boolean
  /** 오늘 '먼저 제안할 것' 줄에서 — 그 업체의 가장 최근 진단서 */
  openDiag: (clientId: string, did?: string) => void
  /** 이 할 일(확인 할 일)에서 반응을 남길 수 있나 */
  canReplyTodo: (entry: JournalEntry) => boolean
  openTodo: (entry: JournalEntry) => void
  sheet: ReactNode
} {
  const { workspaceId, userId, clients, today, run, onClientSaved } = o
  const navigate = useNavigate()
  const { showToast } = useToast()
  // 팀장 화면 보기에서는 열지 않는다 · 구독 고객 계정은 제안서 한 장(D-1012)의 확인 할 일만(진단서 · 공고 안내는 그 계정에 없는 화면이다)
  const customer = useCustomerAudience()
  const mine = useViewingPilot() === null
  const enabled = mine && !customer
  const [target, setTarget] = useState<ReplyTarget | null>(null)
  // D-987 '관심 있음' 을 남긴 진단서 — 업체 화면(D-984)과 같은 이어 하기 창(계약 중인 업체 · 시작 전인 업무가 있을 때만)
  const [yes, setYes] = useState<{ clientId: string; companyName: string; picks: string[] } | null>(null)

  const diagTarget = useCallback(
    (clientId: string, did?: string): ReplyTarget | null => {
      const rec = clients.find((c) => c.id === clientId)
      const last = rec?.diagnosisGiven?.[0]
      if (!rec || !last) return null
      const picks = last.lines.filter((l) => l.pick).map((l) => l.label)
      return { clientId, companyName: rec.companyName, kind: 'diag', key: PITCH_FOLLOW_KEY, did: did || pitchDidOf(last, today), picks, since: last.at, checkContent: pitchFollowText(picks) }
    },
    [clients, today],
  )
  const todoTarget = useCallback(
    (entry: JournalEntry): ReplyTarget | null => {
      if (entry.completed || entry.entryType !== 'follow_up' || !entry.clientId) return null
      if (entry.serviceKey === PITCH_FOLLOW_KEY) return diagTarget(entry.clientId)
      const rec = clients.find((c) => c.id === entry.clientId)
      if (!rec) return null
      if (entry.serviceKey === OFFER_FOLLOW_KEY) {
        // 무엇을 제안했는지는 할 일의 글로 — 그 뒤 새 초안을 저장했어도 고객이 받은 것에 대한 반응이다. 저장된 제안이 그 글과 같을 때만 상태 · 저장한 날을 같이 적는다
        const offer = rec.sales?.proposal
        const same = !!offer && (offerSent(offer.status) || !!offer.lines?.length) && offerFollowText(offer.packages) === entry.content
        return {
          clientId: rec.id,
          companyName: rec.companyName,
          kind: 'offer',
          key: OFFER_FOLLOW_KEY,
          did: same ? offerDidOf(offer, today) : '영업 제안',
          picks: same ? offer.packages : offerFollowNames(entry.content),
          since: entry.createdAt,
          checkContent: entry.content,
        }
      }
      if (entry.serviceKey !== GRANT_FOLLOW_KEY) return null
      return {
        clientId: rec.id,
        companyName: rec.companyName,
        kind: 'grants',
        key: GRANT_FOLLOW_KEY,
        // 날짜는 적지 않는다 — 같은 할 일에 여러 번 알릴 수 있어 처음 만든 날이 마지막으로 알린 날이 아닐 수 있다
        did: '맞는 공고 안내',
        picks: grantFollowNames(entry.content),
        since: entry.createdAt,
        checkContent: entry.content,
      }
    },
    [clients, diagTarget, today],
  )

  const openDiag = useCallback(
    (clientId: string, did?: string) => {
      if (enabled) setTarget(diagTarget(clientId, did))
    },
    [enabled, diagTarget],
  )
  const canReplyTodo = useCallback((entry: JournalEntry) => (enabled || (mine && entry.serviceKey === OFFER_FOLLOW_KEY)) && todoTarget(entry) !== null, [enabled, mine, todoTarget])
  const openTodo = useCallback(
    (entry: JournalEntry) => {
      if (canReplyTodo(entry)) setTarget(todoTarget(entry))
    },
    [canReplyTodo, todoTarget],
  )

  // D-1065 공고 확인 할 일이면 그 공고의 마감일 — '보류' 를 골랐을 때 마감이 지난 뒤로 미루지 않게(못 읽으면 예전처럼)
  const [closes, setCloses] = useState<{ of: string; day: string } | null>(null)
  const grantOf = target?.kind === 'grants' ? target.checkContent : ''
  useEffect(() => {
    if (!grantOf) return
    let alive = true
    void import('../../services/grants/grantStore')
      .then((m) => m.listNotices(workspaceId))
      .then((list) => alive && setCloses({ of: grantOf, day: grantFollowCloses(grantOf, list) }))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [grantOf, workspaceId])

  const sheet = target ? (
    <PitchReplySheet
      companyName={target.companyName}
      did={target.did}
      picks={target.picks}
      today={today}
      kind={target.kind}
      closes={closes?.of === grantOf ? closes.day : ''}
      onClose={() => setTarget(null)}
      onSave={async (choice) => {
        const t = target
        const addOn = t.kind === 'offer' && clients.some((c) => c.id === t.clientId && contractStageOf(c.status) === 'signed')
        const ok = await run(
          () =>
            recordPitchReply({
              workspaceId,
              userId,
              clientId: target.clientId,
              key: target.key,
              today,
              since: target.since,
              reply: choice.reply,
              note: choice.reply === 'unsent' ? '' : pitchReplyText(choice.reply, target.picks, choice.memo, target.kind),
              checkContent: target.checkContent,
              next: choice.next,
            }),
          `${pitchReplyDone(choice.reply, choice.next)}${addOn && choice.reply === 'yes' ? customer ? ' · 추가 계약은 업체 화면 › 맞춤 추천의 [추가 제안서] 에서' : ' · 추가 계약은 영업 관리 › 상품 · 제안에서' : ''}`,
        )
        if (ok && choice.reply === 'yes' && t.kind !== 'grants') {
          const rec = clients.find((c) => c.id === t.clientId)
          // D-1011 영업 제안은 계약 전 업체만 '계약으로' 잇는다 — 이미 계약한 업체의 추가 제안은 추가 계약(돈)부터라 업무를 바로 열지 않는다
          if (rec && ((t.kind === 'diag' && contractStageOf(rec.status) === 'signed' && startableServices(rec.services, 'work').length > 0) || contractReachable(rec))) setYes({ clientId: t.clientId, companyName: t.companyName, picks: [...t.picks] })
        }
        return ok
      }}
    />
  ) : null

  // 연 때의 기록으로 목록을 만든다(창이 열린 동안 칩이 바뀌지 않게 — 창 안에서 한 번 더 고정)
  const yesRec = yes ? clients.find((c) => c.id === yes.clientId) : undefined
  const yesServices = yesRec ? startableServices(yesRec.services, 'work').map((s) => ({ key: s.key, label: s.label, shortLabel: s.shortLabel })) : []
  // D-990 계약 전 업체 — 다음 영업 단계(창은 연 때 것을 고정해 두고 · 누를 때 새로 읽어 그대로일 때만 옮긴다)
  const yesStep = yesRec ? nextSalesStep(yesRec) : null
  const yesSheet =
    yes && yesRec ? (
      <PitchYesSheet
        companyName={yes.companyName}
        stage={contractStageOf(yesRec.status)}
        services={yesServices}
        preselect={pitchServiceMatch(yes.picks, yesServices)}
        requests={[]}
        // 서류 요청 문구(맞춤 추천)는 구독 고객 계정에 없는 칸이다
        onOpenClient={customer ? undefined : () => navigate(`/ops/clients/${yes.clientId}?tab=smart`)}
        sales={contractReachable(yesRec) ? { now: salesStageLabelOf(yesRec), next: yesStep ? nextSalesStepLabel(yesRec) : '', target: yesStep ?? '' } : null}
        onAdvance={async (target) => {
          try {
            const fresh = (await listClients(workspaceId).catch(() => null))?.find((c) => c.id === yes.clientId) ?? yesRec
            const to = SALES_FLOW_STAGES.find((s) => s === target && s !== 'contracted')
            const now = salesStageOf(fresh)
            if (!to || (now !== to && nextSalesStep(fresh) !== to)) {
              showToast('영업 단계가 그사이 바뀌었어요 — 영업 관리에서 보세요')
              return true
            }
            const saved = await saveClient(now === to ? fresh : withSalesStage(fresh, to))
            onClientSaved?.(saved)
            showToast(`영업 단계를 ${quoted(salesStageLabelOf(saved), '으로/로')} 옮겼어요 — 영업 관리`, { label: '영업 관리', onClick: () => navigate('/sales/board') })
            return true
          } catch (cause) {
            showToast(cause instanceof Error ? `${cause.message} — 영업 단계를 옮기지 못했어요. 다시 눌러 주세요` : '영업 단계를 옮기지 못했어요 — 다시 눌러 주세요')
            return false
          }
        }}
        onOpenClose={() => navigate(`/sales/board?close=${encodeURIComponent(yes.clientId)}`)}
        onClose={() => setYes(null)}
        record={yesRec}
        onStart={async (keys, orders) => {
          // 저장 직전에 새로 읽는다(다른 창 · 다른 기기에서 고친 것을 덮지 않게 — 오늘 대화창 업체 기록과 같은 길)
          try {
            const fresh = (await listClients(workspaceId).catch(() => null))?.find((c) => c.id === yes.clientId) ?? yesRec
            if (contractStageOf(fresh.status) !== 'signed') {
              showToast('계약 단계가 바뀌었어요 — 업체 화면에서 보세요')
              return true
            }
            const { next, started } = withPitchStart(fresh, keys, orders)
            if (started.length === 0) {
              showToast('고른 업무가 그사이 바뀌었어요 — 업무 탭에서 보세요')
              return true
            }
            const saved = await saveClient(next)
            onClientSaved?.(saved)
            const names = started.map((k) => yesServices.find((s) => s.key === k)?.shortLabel ?? k)
            showToast(`${names.join(' · ')} 업무를 '진행 중' 으로 시작했어요 — 업체 업무 탭`, { label: '업무 탭', onClick: () => navigate(`/ops/clients/${yes.clientId}?tab=work`) })
            return true
          } catch (cause) {
            showToast(cause instanceof Error ? `${cause.message} — 업무를 시작하지 못했어요. 다시 눌러 주세요` : '업무를 시작하지 못했어요 — 다시 눌러 주세요')
            return false
          }
        }}
      />
    ) : null

  return {
    enabled,
    openDiag,
    canReplyTodo,
    openTodo,
    sheet: (
      <>
        {sheet}
        {yesSheet}
      </>
    ),
  }
}
