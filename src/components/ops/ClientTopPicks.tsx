/**
 * 이 업체에 먼저 제안할 것 (D-190) — 업체 상세 맨 위, 크게.
 *
 * 대표 지시(고도화 최종 목표 2): 서류가 다 들어오면 모듈 추천이 먼저 — 맞는 모듈을 알아서 싹 다 추천하고, 눈에 잘 띄게.
 *  - 맞춤 추천 탭의 '모듈별 판정' 과 같은 엔진(buildInsights) — 가능성 높음 · 검토해 볼 만함만, 좋은 것 먼저 3개.
 *  - 카드 하나를 누르면 그 모듈이 이 업체로 열린다(업체 숫자가 미리 채워진 채로).
 *  - 제안할 것이 없으면 무엇을 받으면 판정이 나오는지 + [서류 올리기].
 * 규칙 계산이다 — 'AI' 라고 부르지 않는다. 선정 · 승인을 보장하지 않는다.
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarRange, ChevronDown, FileText, FileUp, History, MessageCircle, MessageCircleQuestion, Scale, Send, Sparkles } from 'lucide-react'
import { ClientDiagnosisSheet } from './ClientDiagnosisSheet'
import { usePitchFollow, type PitchReplyControl, type PitchYesControl } from './usePitchFollow'
import { PitchReplySheet } from './PitchReplySheet'
import { PitchYesSheet } from './PitchYesSheet'
import { ClientYearPlanSheet } from './ClientYearPlanSheet'
import { ClientTalkSheet } from './ClientTalkSheet'
import { activityTimeText } from '../../services/clientOpsActivity'
import type { ClientOpsRecord } from '../../types/clientOps'
import { Badge, type Tone } from '../ui/primitives'
import { Button } from '../ui/Button'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { useGrantNotices } from '../grants/useGrants'
import { INSIGHT_TONE_LABEL, buildInsights, isOffer, missingForPicks, topPicks, waitingLabels, waitingNames, type Insight, type InsightTone } from '../../services/clientInsights'
import { pendingFacts } from '../../services/customerFacts'
import { finPair } from '../../services/finCompare'
import { finYearsOf } from '../../services/finYears'
import { recoRequestMessage } from '../../services/recoRequest'
import { diagnosisNote } from '../../services/clientDiagnosis'
import { HintTip, useFold } from '../ui/fold'
import { hintFor } from '../../content/sectionHints'

const TONE: Record<InsightTone, Tone> = { good: 'success', maybe: 'brand', done: 'neutral', need: 'warning', no: 'neutral' }

/** 이미 계산한 판정으로 그린다(맞춤 추천 탭은 자기 판정을 넘긴다) */
/** D-702 토스처럼 — 판 머리의 보조 단추(말하기 대본 · 맞춤 진단서 · 1년 일정표)는 테두리 없는 글자 단추(판 안의 주인공은 제안 카드) */
const QUIET = 'tap t-sub inline-flex min-h-10 items-center gap-1 rounded-(--radius-control) px-2 font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900'

export function TopPicksCard({
  insights,
  onUpload,
  onShowAll,
  showUpload = true,
  onRequest,
  onPickRequest,
  pendingKeys,
  onDiagnosis,
  diagNote,
  onTalk,
  onYearPlan,
  onFin,
  onAsk,
  pitch,
  pitchReply,
  pitchNote,
  pitchYes,
}: {
  /** D-984 '관심 있음' 을 남긴 뒤 이어 하기(업무 시작 · 서류 요청 문구) — 없으면 예전처럼 창만 닫힌다 */
  pitchYes?: PitchYesControl | null
  /** D-983 지난 반응 한 줄(상태 줄과 겹치지 않을 때만 — usePitchFollow lastReplyExtra) */
  pitchNote?: string
  /** D-971 제안한 뒤 지금 상태 한 줄(드린 적 있을 때만) — 오늘 '먼저 제안할 것' 과 같은 함수 · 같은 글 */
  pitch?: { stage: string; text: string } | null
  /** D-975 반응 남기기(확인이 안 끝난 진단서가 있을 때만) — 상태 줄 옆 단추 하나 · 창은 이 카드가 연다 */
  pitchReply?: PitchReplyControl | null
  /** D-640 1년 자금 일정표(이번 달부터 12달 — 기한 · 맞는 공고 · 제안 · 신고 달) — 없으면 단추를 그리지 않는다 */
  onYearPlan?: () => void
  /** D-1104 지난해와 결산 비교 — 견줄 수 있을 때만 단추를 그린다 */
  onFin?: () => void
  /** D-1123 모르는 회사 정보를 고객께 여쭙는 창(모르는 것이 있을 때만) */
  onAsk?: () => void
  /** D-508 상담 자리에서 읽을 말하기 대본(미팅 순서 · 제안마다 말하기) — 없으면 단추를 그리지 않는다 */
  onTalk?: () => void
  /** D-352 대표님께 드릴 맞춤 진단서 한 장(없으면 단추를 그리지 않는다) */
  onDiagnosis?: () => void
  /** D-366 지난번 드린 진단서와 견준 한 줄(드린 적 없으면 없음) */
  diagNote?: { state: 'changed' | 'same' | 'today'; text: string } | null
  insights: readonly Insight[]
  onUpload: () => void
  onShowAll?: () => void
  showUpload?: boolean
  /** D-191: '받으면 더 추천' → 고객에게 보낼 자료 요청 문구(없으면 단추를 그리지 않는다) */
  onRequest?: () => void
  /** D-313: 제안할 모듈의 '아직 받을 서류' 문구(정책자금 신청 서류) — 없으면 단추를 그리지 않는다 */
  onPickRequest?: (pick: Insight) => void
  /** D-447 서류에서 읽어 확인만 기다리는 사실 열쇠 — 그 이름은 '받으면' 이 아니라 '확인만 하면' */
  pendingKeys?: ReadonlySet<string>
}) {
  const picks = topPicks(insights)
  const more = insights.filter(isOffer).length - picks.length
  const allNeed = missingForPicks(insights)
  const waiting = pendingKeys ? waitingNames(allNeed, pendingKeys) : []
  const need = allNeed.filter((m) => !waiting.includes(m))
  const asks = onPickRequest ? picks.filter((p) => p.request) : []
  // D-627 글자 수 한도 — 처음엔 모듈 이름 · 판정만. [자세히] 를 누르면 한 줄 설명 · 금액 · 지난번 · 받을 서류(기억 · [모두 펼치기] 따름)
  const [detail, setDetail] = useFold('picks.detail', false)
  const [replyOpen, setReplyOpen] = useState(false)
  // D-984 '관심 있음' 을 남긴 제안(이름) — 있으면 이어 하기 창을 연다(반응 창이 닫힌 뒤)
  const [yes, setYes] = useState<{ picks: string[]; company: string } | null>(null)
  const yesPicks = yes?.picks ?? null
  // 서류 요청 문구를 열 수 있는 제안 — 맞춤 추천의 '아직 받을 서류' 문구 그대로(제안 이름이 같은 것만)
  const requestsFor = (names: readonly string[]) => (onPickRequest ? insights.filter((i) => i.request && names.includes(i.label)).map((i) => ({ label: i.label, open: () => onPickRequest(i) })) : [])
  const yesRequests = yesPicks ? requestsFor(yesPicks) : []
  const hasMore = picks.some((p) => p.headline || p.amount || p.last) || more > 0 || need.length > 0 || asks.length > 0 || waiting.length > 0 || !!(onDiagnosis && diagNote)
  return (
    <section data-testid="top-picks" aria-labelledby="top-picks-title" className="rounded-(--radius-panel) border border-brand-200 bg-white px-4 py-4 shadow-sm sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Sparkles aria-hidden="true" className="size-5 shrink-0 text-brand-600" />
        {/* D-192: 설명은 화면에 깔지 않고 ⓘ · 마우스를 올리면 */}
        <HintTip tip={hintFor('이 업체에 먼저 제안할 것')} label="이 업체에 먼저 제안할 것">
          <h2 id="top-picks-title" className="text-[1.2rem] font-bold break-keep text-slate-900">
            이 업체에 먼저 제안할 것
          </h2>
        </HintTip>
        {onTalk && insights.length > 0 && (
          <button type="button" onClick={onTalk} className={`${QUIET} ml-auto`} data-testid="top-picks-talk" title="상담 자리에서 읽을 말 — 미팅 순서 · 제안마다 '고객에게 이렇게 말하세요' · 대표님이 물으면">
            <MessageCircle aria-hidden="true" className="size-4" /> 말하기 대본
          </button>
        )}
        {onDiagnosis && insights.length > 0 && (
          <button type="button" onClick={onDiagnosis} className={`${QUIET} ${onTalk ? '' : 'ml-auto'}`} data-testid="top-picks-diagnosis" title="이 판정 그대로 대표님께 드릴 한 장 — 인쇄 · PDF · 카톡 요약">
            <FileText aria-hidden="true" className="size-4" /> 맞춤 진단서
          </button>
        )}
        {onYearPlan && insights.length > 0 && (
          <button type="button" onClick={onYearPlan} className={`${QUIET} ${onTalk || onDiagnosis ? '' : 'ml-auto'}`} data-testid="top-picks-yearplan" data-guide="fn-year-plan" title="이번 달부터 12달 — 언제 무엇을 하면 되는지 한 장(인쇄 · 카톡 요약)">
            <CalendarRange aria-hidden="true" className="size-4" /> 1년 일정표
          </button>
        )}
        {onFin && insights.length > 0 && (
          <button type="button" onClick={onFin} className={QUIET} data-testid="top-picks-fin" data-guide="fn-fin-compare" title="지난해와 올해 결산을 나란히 — 무엇이 달라졌는지 · 같이 확인할 것(인쇄 · 카톡 요약)">
            <Scale aria-hidden="true" className="size-4" /> 결산 비교
          </button>
        )}
        {onShowAll && insights.length > 0 && (
          <button type="button" onClick={onShowAll} data-testid="top-picks-all" className={`tap t-sub inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline ${onDiagnosis || onTalk || onYearPlan ? '' : 'ml-auto'}`}>
            모듈별 판정 {insights.length}개 <ArrowRight aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      {pitch && (
        <p className="t-sub mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 break-keep text-slate-700">
          <span data-testid="top-picks-pitch" data-stage={pitch.stage}>
            {pitch.text}
          </span>
          {pitchReply && (
            <button type="button" onClick={() => setReplyOpen(true)} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="top-picks-reply" data-guide="fn-pitch-reply">
              반응 남기기
            </button>
          )}
        </p>
      )}
      {pitchNote && (
        <p className="t-sub mt-1 break-keep text-slate-600 [overflow-wrap:anywhere]" data-testid="top-picks-last-reply">
          {pitchNote}
        </p>
      )}
      {replyOpen && pitchReply && (
        <PitchReplySheet
          companyName={pitchReply.companyName}
          did={pitchReply.did}
          picks={pitchReply.picks}
          today={pitchReply.today}
          onSave={async (choice) => {
            // 저장하면 반응 단추가 사라진다(확인을 마친 줄) — 제안 이름 · 업체 이름을 먼저 잡아 둔다
            const now = { picks: [...pitchReply.picks], company: pitchReply.companyName }
            const ok = await pitchReply.save(choice)
            // 계약 중 · 계약으로 이을 수 있는 계약 전(D-990 — 보류 · 이탈 · 보관 빼고) · 받을 서류가 있을 때만 — 이어 할 것이 없으면 창을 띄우지 않는다(반응은 이미 남았다)
            if (ok && choice.reply === 'yes' && pitchYes && (pitchYes.stage === 'signed' || (pitchYes.stage === 'pre' && !!pitchYes.sales) || requestsFor(now.picks).length > 0)) setYes(now)
            return ok
          }}
          onClose={() => setReplyOpen(false)}
        />
      )}
      {yesPicks && pitchYes && (
        <PitchYesSheet
          companyName={yes?.company ?? ''}
          stage={pitchYes.stage}
          services={pitchYes.services}
          preselect={pitchYes.preselect(yesPicks)}
          requests={yesRequests}
          sales={pitchYes.sales}
          onAdvance={pitchYes.advance}
          onOpenClose={pitchYes.openClose}
          onStart={pitchYes.start}
          record={pitchYes.record}
          onClose={() => setYes(null)}
        />
      )}
      {detail && onDiagnosis && diagNote && (
        <button
          type="button"
          onClick={onDiagnosis}
          data-testid="top-picks-diag-note"
          data-state={diagNote.state}
          className={`tap t-sub mt-1.5 inline-flex max-w-full items-center gap-1.5 self-start rounded-full px-2.5 py-0.5 text-left font-semibold break-keep hover:underline ${diagNote.state === 'changed' ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-200' : 'text-slate-500'}`}
        >
          <History aria-hidden="true" className="size-4 shrink-0" /> {diagNote.text}
        </button>
      )}

      {picks.length > 0 ? (
        <ol className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3" data-testid="top-pick-list">
          {picks.map((p, i) => (
            <li key={p.key} className="min-w-0" data-testid="top-pick" data-key={p.key} data-tone={p.tone}>
              <Link
                to={p.openPath}
                title={detail ? undefined : `${p.headline} — ${p.openLabel}`}
                className="tap group flex h-full flex-col gap-1.5 rounded-(--radius-card) border border-slate-200 bg-white px-3.5 py-3 hover:border-brand-400 hover:shadow-sm"
              >
                <span className="flex flex-wrap items-center gap-2">
                  <span aria-hidden="true" className="t-meta flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-600 font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="t-card font-bold text-slate-900">{p.label}</span>
                  <Badge tone={TONE[p.tone]}>{INSIGHT_TONE_LABEL[p.tone]}</Badge>
                </span>
                {detail && <span className="t-sub line-clamp-3 break-keep text-slate-700 [overflow-wrap:anywhere]">{p.headline}</span>}
                {/* D-191: 엔진이 계산한 금액만(명부 진단 최대 지원금 · 세액공제 · 공고 금액 글) */}
                {detail && p.amount && (
                  <span data-testid="top-pick-amount" className="t-sub font-bold break-keep text-success-700 [overflow-wrap:anywhere]">
                    {p.amount}
                  </span>
                )}
                {/* D-238: 이미 해 본 모듈이면 지난번 결과 · 언제 — 처음부터 다시 하지 않고 이어서 */}
                {detail && p.last && (
                  <span data-testid="top-pick-last" className="t-meta flex items-start gap-1 break-keep text-slate-600 [overflow-wrap:anywhere]">
                    <History aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-slate-500" />
                    <span className="min-w-0 line-clamp-2">
                      지난번 {p.last.label} · {activityTimeText(p.last.at)}
                    </span>
                  </span>
                )}
                {detail && (
                  <span className="t-sub mt-auto inline-flex items-center gap-1 pt-0.5 font-semibold text-brand-700 group-hover:underline">
                    {p.openLabel} <ArrowRight aria-hidden="true" className="size-4" />
                  </span>
                )}
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <p className="t-body mt-2 break-keep text-slate-700" data-testid="top-picks-none">
          지금 바로 제안할 모듈은 아직 없어요.{waiting.length > 0 ? ' 서류에서 읽은 정보를 확인하면 판정이 바로 나와요.' : need.length > 0 ? ' 아래 서류 · 정보를 받으면 판정이 바로 나와요.' : ''}
        </p>
      )}

      {hasMore && (
        <button
          type="button"
          onClick={() => setDetail(!detail)}
          aria-expanded={detail}
          data-testid="top-picks-detail"
          className="tap t-sub mt-2 inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
        >
          {detail ? '간단히' : need.length > 0 ? `자세히 · 받을 서류 ${need.length}` : '자세히'}
          <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${detail ? 'rotate-180' : ''}`} />
        </button>
      )}
      {detail && (more > 0 || need.length > 0 || asks.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
          {/* D-313 제안할 모듈이 판정 났으면 — 아직 받을 신청 서류를 카톡 문구로. 카드는 통째로 링크라 단추는 이 줄에(새 줄을 만들면 아래 회사 정보가 첫 화면 밖으로 밀린다) */}
          {asks.map((p) => (
            <Button key={p.key} size="sm" variant="secondary" onClick={() => onPickRequest?.(p)} data-testid="top-pick-request" data-key={p.key}>
              <Send aria-hidden="true" className="size-4 shrink-0" /> {p.label} 신청 서류 {p.request!.count}가지 요청
            </Button>
          ))}
          {more > 0 && onShowAll && (
            <button type="button" onClick={onShowAll} className="tap t-sub font-semibold text-slate-600 hover:text-brand-700 hover:underline">
              검토할 모듈 {more}개 더
            </button>
          )}
          {/* D-447 이미 서류에서 읽어 확인만 남은 것 — 다시 받으라고 하지 않는다. 누르면 맞춤 추천 탭의 확인 카드로 */}
          {waiting.length > 0 && (
            <button type="button" onClick={() => document.getElementById('fact-inbox')?.scrollIntoView({ behavior: 'smooth', block: 'start' })} className="tap t-sub flex min-w-0 flex-wrap items-center gap-1.5 text-left font-semibold break-keep text-brand-700 hover:underline" data-testid="top-picks-waiting">
              확인만 하면 더 추천: {waitingLabels(waiting).join(' · ')} — 서류에서 읽었어요
              <ArrowRight aria-hidden="true" className="size-4 shrink-0" />
            </button>
          )}
          {need.length > 0 && (
            <span className="t-sub flex min-w-0 flex-wrap items-center gap-1.5 text-slate-600" data-testid="top-picks-need">
              <span className="text-slate-500">받으면 더 추천:</span>
              {need.map((m) => (
                <span key={m} className="t-meta rounded-full border border-warning-200 bg-warning-50 px-2 py-0.5 font-semibold break-keep text-warning-800">
                  {m}
                </span>
              ))}
            </span>
          )}
          {/* D-191: 빠진 자료를 고객에게 — 어디서 떼는지 · 왜 필요한지 붙은 카톡 문구 */}
          {need.length > 0 && onRequest && (
            <Button size="sm" variant="secondary" onClick={onRequest} data-testid="top-picks-request">
              <Send aria-hidden="true" className="size-4" /> 요청 문구
            </Button>
          )}
          {/* D-1123 서류가 아니라 여쭤보면 되는 것 — 번호로 한 번에 */}
          {onAsk && (
            <Button size="sm" variant="secondary" onClick={onAsk} data-testid="top-picks-ask" data-guide="fn-ask-facts">
              <MessageCircleQuestion aria-hidden="true" className="size-4" /> 모르는 것 여쭙기
            </Button>
          )}
          {/* 서류 올리기 단추는 제안할 것이 아직 없을 때만 — 있으면 머리줄 [서류 올리기] 와 겹친다 */}
          {need.length > 0 && picks.length === 0 && showUpload && (
            <Button size="sm" variant="primary" onClick={onUpload} className="sm:ml-auto" data-testid="top-picks-upload">
              <FileUp aria-hidden="true" className="size-4" /> 서류 올리기
            </Button>
          )}
        </div>
      )}
    </section>
  )
}

/** 개요 탭 맨 위 — 판정을 스스로 계산한다(공고 · 요금제 권한 포함) */
export default function ClientTopPicks({
  record,
  today,
  workspaceId,
  onUpload,
  onShowAll,
  onRequestText,
  onCommitQuiet,
  userId = null,
  compact = false,
  onFin,
  onAsk,
}: {
  /** D-1123 모르는 회사 정보를 고객께 여쭙는 창(모르는 것이 있을 때만) */
  onAsk?: () => void
  /** D-1104 결산 비교 창 열기 */
  onFin?: () => void
  /** D-627 글자 수 한도 — 처음엔 한 줄(먼저 제안할 모듈 이름만). 누르면 카드 전체(기억 · [모두 펼치기] 따름) */
  compact?: boolean
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  /** D-508 말하기 대본 [미팅 메모] 를 업무 일기에 적을 사람 */
  userId?: string | null
  onUpload: () => void
  onShowAll: () => void
  onRequestText?: (text: string, meta?: { title: string; description: string }) => void
  /** D-363 진단서를 드리면 드린 기록을 알림 없이 저장 */
  onCommitQuiet?: (next: ClientOpsRecord) => Promise<boolean>
}) {
  const { ent } = useEntitlements()
  const notices = useGrantNotices(workspaceId)
  const insights = useMemo(() => buildInsights(record, today, notices, (key) => featureUsable(ent, key)), [record, today, notices, ent])
  // D-352 대표님께 드릴 맞춤 진단서 — 개요 맨 위에서도 바로
  const [diag, setDiag] = useState(false)
  // D-508 말하기 대본(미팅 순서 · 제안마다 말하기)
  const [talk, setTalk] = useState(false)
  // D-640 1년 자금 일정표
  const [year, setYear] = useState(false)
  // D-447 확인 기다리는 사실(스캔본에서 읽음)
  const pendingKeys = useMemo(() => new Set(pendingFacts(record).map((p) => p.key)), [record])
  const text = useMemo(() => recoRequestMessage(record, insights, pendingKeys), [record, insights, pendingKeys])
  const diagNote = useMemo(() => diagnosisNote(record, insights, today), [record, insights, today])
  // D-971 개요에서 드려도 '반응 확인' 할 일 · 상태 한 줄(맞춤 추천 탭과 같은 훅)
  const pitch = usePitchFollow({ enabled: !!onCommitQuiet, workspaceId, userId: userId ?? null, record, today, commit: onCommitQuiet })
  const [open, setOpen] = useFold('overview.picks', false)
  const finReady = useMemo(() => finPair(finYearsOf(record)) !== null, [record])
  if (compact && !open) {
    const picks = topPicks(insights)
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={false}
        data-testid="top-picks-line"
        className="tap flex w-full min-w-0 items-center gap-2 rounded-(--radius-panel) border border-brand-200 bg-white px-4 py-3 text-left hover:bg-brand-50"
      >
        <Sparkles aria-hidden="true" className="size-5 shrink-0 text-brand-600" />
        <span className="t-body shrink-0 font-bold text-slate-900">먼저 제안할 것</span>
        <span className="t-body min-w-0 flex-1 truncate font-semibold text-brand-700">{picks.length > 0 ? picks.map((p) => p.label).join(' · ') : '받을 서류 보기'}</span>
        <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-slate-500" />
      </button>
    )
  }
  return (
    <>
      {diag && <ClientDiagnosisSheet record={record} insights={insights} today={today} onClose={() => setDiag(false)} onGiven={onCommitQuiet} onFollow={onCommitQuiet ? pitch.onFollow : undefined} lastReply={pitch.lastReply} />}
      {talk && <ClientTalkSheet record={record} insights={insights} notices={featureUsable(ent, 'grants') ? notices : undefined} onClose={() => setTalk(false)} memo={onCommitQuiet ? { workspaceId, userId, onCommit: onCommitQuiet } : undefined} lastReply={pitch.lastReply} />}
      {year && <ClientYearPlanSheet record={record} insights={insights} notices={featureUsable(ent, 'grants') ? notices : []} season={featureUsable(ent, 'grants')} today={today} onClose={() => setYear(false)} todo={{ workspaceId, userId }} />}
      <TopPicksCard
        insights={insights}
        onUpload={onUpload}
        onShowAll={onShowAll}
        onDiagnosis={() => setDiag(true)}
        onTalk={() => setTalk(true)}
        onYearPlan={() => setYear(true)}
        onFin={finReady ? onFin : undefined}
        diagNote={diagNote}
        pitch={pitch.line}
        pitchReply={pitch.reply}
        pitchNote={pitch.lastReplyExtra}
        pitchYes={pitch.yesNext}
        onRequest={onRequestText && text ? () => onRequestText(text) : undefined}
        onAsk={onAsk}
        onPickRequest={onRequestText ? (p) => p.request && onRequestText(p.request.text, { title: p.request.title, description: p.request.description }) : undefined}
        pendingKeys={pendingKeys}
      />
    </>
  )
}
