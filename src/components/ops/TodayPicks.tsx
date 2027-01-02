/**
 * NX-1 오늘 화면 '오늘 먼저 제안할 것' — 대표 목표 2 "맞는 모듈을 알아서 싹 다 추천하고, 눈에 잘 띄게".
 * 예전엔 '먼저 제안할 업체 n곳' 이 처음엔 접혀 있는 '영업' 칸 안 문장 속 작은 링크라 새로 쓰는 사람에게는 보이지 않았다.
 *  - 추천 모듈이 있는 업체를 가능성 높은 것 많은 순으로 3곳(휴대폰 2곳) · 업체마다 모듈 칩(가능성 높음 초록 · 검토해 볼 만함 노랑) · [맞춤 추천] 으로 바로.
 *  - 판정은 고객 관리 카드 띠와 같은 규칙 계산(AI 아님) — 지원사업 공고 수는 빼고 모듈 판정만.
 *
 * D-974 인쇄 · 복사만으로 '받았다' 고 보지 않는다 — 줄의 글은 한 일('12/14 진단서 인쇄')로, 전달 · 반응은 사람이 [확인했어요] 를 눌러야 끝.
 *  - 확인 기록이 한 번도 없는 진단서(이 기능 전에 뽑은 것 · 할 일을 못 넣은 것)는 한 달 동안 줄에 올린다 — 조용히 '끝난 곳' 으로 내리지 않는다.
 *  - 대표가 팀장 화면을 볼 때(blind)는 팀장의 확인 할 일이 안 보인다 — '없다' 고 올리지 않고 아래 한 줄로만.
 *
 * D-971 제안한 뒤를 안다 — 예전에는 진단서를 드렸든 아니든 '가능성 높은 모듈 수' 로만 줄을 세워 같은 업체가 날마다 맨 위였다.
 *  - 줄 세우기: 드린 뒤 새 추천이 생긴 곳 → 반응 확인할 때인 곳 → 아직 제안 전인 곳(pitchState — 진단서 드린 기록 + '반응 확인' 할 일로만 읽는다).
 *    드리고 반응을 기다리는 곳 · 드린 뒤 새 제안이 없는 곳은 줄에서 내려 아래 한 줄 숫자로만(머리 숫자 · '모두 보기' 는 예전처럼 전부).
 *  - 줄마다: 왜 지금(상태 한 줄) · 확인할 것(판정에 더 필요한 서류 · 정보 — 맞춤 추천과 같은 엔진의 missing) · 다음 행동 하나.
 *
 * D-975 확인할 곳의 줄에는 [반응 남기기] — 누르면 반응 넷 가운데 하나 · 다음 할 일까지 그 자리에서(예전 [확인했어요] 는 할 일만 끝냈다).
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lightbulb } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { serviceCallName } from '../../content/clientOpsCatalog'
import type { ClientReco } from './useClientReco'
import { HelpHeading } from '../ui/fold'
import { improvedSinceGiven } from '../../services/diagnosisGiven'
import { PITCH_ORDER, pitchActionable, pitchStateOf, nowOfChips, soonOfChips, type PitchEntry, type PitchState } from '../../services/pitchState'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { localDateOf } from '../../lib/appClock'
import { koCompare } from '../../lib/koCompare'

/** 업무 일기를 안 넘긴 부름의 기본값 — 렌더마다 새 배열이면 아래 계산 · 효과가 끝없이 다시 돈다 */
const NO_JOURNAL: readonly PitchEntry[] = []

/** 서류를 받은 지 이 날 수 안이면 '○/○ 받은 서류로 판정이 나왔어요' */
const DOCS_FRESH_DAYS = 14

function recentDocsDay(c: ClientOpsRecord, today: string): string {
  const day = localDateOf(c.docUploads?.[0]?.at ?? '')
  if (!day || day > today) return ''
  const gap = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000
  return gap <= DOCS_FRESH_DAYS ? day : ''
}

/** D-995 최근에 마친 업무 — 30일 안 · 이 기기 날짜 · 이름은 업무 탭 짧은 이름(둘까지) */
const DONE_FRESH_DAYS = 30
function recentDone(c: ClientOpsRecord, today: string): { day: string; what: string } | undefined {
  const done = Object.entries(c.services ?? {})
    .filter(([, v]) => !!v && v.status === 'done' && !!v.completedAt)
    .map(([key, v]) => ({ key, day: localDateOf(v.completedAt ?? '') }))
    .filter((x) => !!x.day && x.day <= today && (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${x.day}T00:00:00Z`)) / 86_400_000 <= DONE_FRESH_DAYS)
    .sort((a, b) => b.day.localeCompare(a.day))
  if (!done.length) return undefined
  const names = [...new Set(done.map((x) => serviceCallName(x.key)).filter(Boolean))].slice(0, 2)
  return { day: done[0].day, what: names.join(' · ') }
}

/** 줄의 다음 행동 하나 — 단계마다 이미 있는 화면으로 */
function nextStep(stage: PitchState['stage'], clientId: string, improved = true): { label: string; to: string } {
  const base = `/ops/clients/${clientId}`
  // D-975 반응은 줄의 [반응 남기기] 로 그 자리에서 — 링크는 그 업체의 기록(업무 일기)을 보러 가는 길
  if (stage === 'follow') return { label: '기록 보기 →', to: `${base}?tab=journal` }
  // D-1002 판정이 좋아진 것이 아니라 곧 넘는 문턱 때문에 다시 올린 줄이면 그 말로
  if (stage === 'fresh') return { label: improved ? '달라진 것 보고 다시 드리기 →' : '문턱 전에 다시 드리기 →', to: `${base}?tab=smart` }
  return { label: '근거 보고 제안 준비 →', to: `${base}?tab=smart` }
}

export function TodayPicks({
  clients,
  reco,
  phone,
  journal = NO_JOURNAL,
  today = '',
  meets,
  blind = false,
  onReply,
}: {
  clients: readonly ClientOpsRecord[]
  reco: ClientReco
  phone: boolean
  /** D-971 업무 일기 — '반응 확인' 할 일(열림 · 기한)을 읽는다 */
  journal?: readonly PitchEntry[]
  today?: string
  /** 업체 → 다가오는 약속 날(오늘 ~ 7일) */
  meets?: ReadonlyMap<string, string>
  /** 대표가 팀장 화면을 볼 때 — 담당자의 확인 할 일이 안 보인다 */
  blind?: boolean
  /**
   * D-975 [반응 남기기] — 확인한 반응(관심 있음 · 보류 · 필요 없음 · 아직 전달 전)을 그 자리에서 남기는 창을 연다.
   * 창 · 저장은 부르는 화면이(오늘 화면) — 확인 할 일이 없던 진단서도 같은 길로 끝난다.
   */
  onReply?: (clientId: string, did: string) => void
}) {
  const { ent } = useEntitlements()
  const all = useMemo(
    () =>
      clients
        .filter((c) => c.archivedAt === null && c.status !== 'completed')
        .map((c) => {
          const chips = reco.chips.get(c.id) ?? []
          return { c, chips, good: chips.filter((x) => x.tone === 'good').length, score: reco.scores.get(c.id) ?? 0 }
        })
        .filter((p) => p.chips.length > 0)
        .map((p) => ({ ...p, pitch: pitchStateOf(p.c, p.chips, journal, today, { meetOn: meets?.get(p.c.id) ?? '', soon: soonOfChips(p.chips), now: nowOfChips(p.chips), doneOn: recentDone(p.c, today), docsOn: recentDocsDay(p.c, today), blind }) }))
        // 같은 'follow' 안에서는 기한이 된 할 일이 있는 곳이 확인 기록 없는 곳보다 먼저
        .sort(
          (a, b) =>
            PITCH_ORDER[a.pitch.stage] - PITCH_ORDER[b.pitch.stage] ||
            (a.pitch.stage === 'follow' && b.pitch.stage === 'follow' ? Number(!a.pitch.follow) - Number(!b.pitch.follow) : 0) ||
            b.good - a.good ||
            b.score - a.score ||
            koCompare(a.c.companyName, b.c.companyName),
        ),
    [clients, reco, journal, today, meets, blind],
  )
  const picks = useMemo(() => all.filter((p) => pitchActionable(p.pitch.stage)), [all])
  const shown = useMemo(() => picks.slice(0, phone ? 2 : 3), [picks, phone])
  // 확인할 것 — 보이는 줄만 맞춤 추천과 같은 엔진으로(판정에 더 필요한 서류 · 정보). 엔진은 추천 칩을 만들 때 이미 받아 둔 것
  const [needs, setNeeds] = useState<ReadonlyMap<string, string[]>>(new Map())
  // D-1123 여쭤보면 되는 회사 정보가 둘 넘게 비어 있는 곳 — [여쭤볼 글]
  const [blanks, setBlanks] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    if (!shown.length || !today) return
    let alive = true
    void Promise.all([import('../../services/clientInsights'), import('../../services/blankFacts')]).then(([m, b]) => {
      if (!alive) return
      setBlanks(new Set(shown.filter(({ c }) => b.blankFactCount(c) >= 2).map(({ c }) => c.id)))
      const out = new Map<string, string[]>()
      for (const { c } of shown) {
        try {
          const ins = m.buildInsights(c, today, [], (k) => k !== 'grants' && featureUsable(ent, k), true)
          const names = [...new Set([...ins.filter(m.isOffer).flatMap((i) => i.missing), ...m.missingForPicks(ins, 3)])]
          // 이름만 짧게('체납 확인 — 국세 납세증명서 · …' → '체납 확인') · 셋까지 — 자세한 것은 그 업체 맞춤 추천에
          out.set(c.id, [...new Set(m.waitingLabels(names).map((n) => n.split(' — ')[0].trim()).filter(Boolean))].slice(0, 3))
        } catch {
          // 한 업체 값이 엔진을 넘어뜨려도 줄은 그대로
        }
      }
      setNeeds(out)
    })
    return () => {
      alive = false
    }
  }, [shown, today, ent])
  if (!reco.ready) return null
  if (!all.length) return null
  // 머리 숫자 · '모두 보기' 는 예전처럼 추천이 있는 업체 전부(드린 곳 포함) — 영업 칸 '먼저 제안할 업체 n곳' · 고객 관리 '추천 많은 순' 과 같은 기준
  const goodCount = all.filter((p) => p.good > 0).length
  // 줄에서 내린 곳 — 확인 날을 기다림 · 확인을 마침 · 확인 기록 없이 한 달 넘음 · (팀장 화면 보기) 담당자 화면에서만 보임
  const down = all.filter((p) => !pitchActionable(p.pitch.stage))
  const waitingCount = down.filter((p) => p.pitch.stage === 'waiting' && p.pitch.follow).length
  // 열린 할 일 없이 '기다림' 인 곳은 팀장 화면 보기에서만 나온다(pitchStateOf blind)
  const unseenCount = down.filter((p) => p.pitch.stage === 'waiting' && !p.pitch.follow).length
  const checkedCount = down.filter((p) => p.pitch.stage === 'settled' && p.pitch.checked).length
  const staleCount = down.filter((p) => p.pitch.stage === 'settled' && !p.pitch.checked).length
  const restParts = [
    waitingCount > 0 ? `확인 날을 기다리는 곳 ${waitingCount}` : '',
    checkedCount > 0 ? `확인을 마친 곳 ${checkedCount}` : '',
    staleCount > 0 ? `확인 기록 없이 한 달 넘은 곳 ${staleCount}` : '',
    unseenCount > 0 ? `담당자 화면에서 확인하는 곳 ${unseenCount}` : '',
  ].filter(Boolean)
  return (
    <section aria-labelledby="today-picks-title" className="flex flex-col gap-2.5 rounded-(--radius-panel) border border-slate-200 bg-white p-4" data-testid="today-picks">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <HelpHeading
          id="today-picks-title"
          label="오늘 먼저 제안할 것"
          help="업체 기록 · 서류로 맞는 모듈을 규칙으로 가려 보여 줘요(AI 아님). 차례는 진단서 뒤 새 추천이 생겼거나 곧 넘는 문턱(업력 · 대표 나이 · 창업 3년 특례)이 두 달 안인 곳 → 전달 · 반응을 확인할 곳 → 아직 제안 전인 곳. 인쇄 · 복사만으로는 받으신 것으로 보지 않아요 — [반응 남기기] 로 들은 반응을 적어야 끝나요. 확인 날을 기다리는 곳은 줄에서 내리고 아래 숫자로만 보여요. 초록은 가능성 높음 · 노랑은 검토해 볼 만함."
          className="t-section flex items-center gap-2 break-keep text-slate-900"
        >
          <Lightbulb aria-hidden="true" className="size-5 shrink-0 text-amber-500" />
          오늘 먼저 제안할 것
        </HelpHeading>
        <span className="t-sub break-keep text-slate-600">
          {goodCount > 0 ? (
            <>
              가능성 높은 모듈이 있는 업체 <b className="text-slate-900">{goodCount}곳</b>
              {all.length > goodCount ? ` · 검토해 볼 만한 곳 ${all.length - goodCount}곳` : ''}
            </>
          ) : (
            <>
              검토해 볼 만한 모듈이 있는 업체 <b className="text-slate-900">{all.length}곳</b>
            </>
          )}
        </span>
      </div>
      {/* D-698 토스처럼 — 판 안의 줄마다 또 상자를 두르지 않고 얇은 칸막이 줄로 */}
      <ul className="flex flex-col divide-y divide-slate-100">
        {shown.map(({ c, chips, pitch }) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5" data-testid="today-pick" data-client={c.id} data-stage={pitch.stage}>
            <span className="t-body min-w-0 font-bold break-keep text-slate-900">{c.companyName}</span>
            <span className="flex min-w-0 flex-[1_1_12rem] flex-wrap gap-1.5">
              {chips.slice(0, 4).map((g) => (
                <span
                  key={g.key}
                  title={g.tone === 'good' ? '가능성 높음' : '검토해 볼 만함'}
                  className={`t-meta rounded-full px-2 py-0.5 font-semibold break-keep ${g.tone === 'good' ? 'bg-success-100 text-success-800' : 'bg-warning-50 text-warning-800'}`}
                  data-testid="today-pick-chip"
                  data-tone={g.tone}
                >
                  {g.label}
                  {g.tone === 'good' ? ' · 가능성 높음' : ''}
                </span>
              ))}
              {chips.length > 4 && <span className="t-meta text-slate-600">+{chips.length - 4}</span>}
            </span>
            {/* D-368 진단서를 드린 뒤 새로 추천할 수 있게 된 모듈 — 다시 드릴 때 */}
            {(() => {
              const fresh = improvedSinceGiven(c.diagnosisGiven, chips)
              return fresh.length > 0 ? (
                <span className="t-meta rounded-full bg-amber-50 px-2 py-0.5 font-semibold break-keep text-amber-900 ring-1 ring-amber-200" data-testid="today-pick-new">
                  진단서 뒤 새 추천: {fresh.join(' · ')}
                </span>
              ) : null
            })()}
            <span className="order-4 ml-auto flex shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1 sm:order-3">
              {/* 전달 · 반응 확인할 때 — 들은 반응을 여기서 바로 남긴다(관심 있음 · 보류 · 필요 없음 · 아직 전달 전) */}
              {pitch.stage === 'follow' && onReply && (
                <button type="button" onClick={() => onReply(c.id, pitch.did)} className="tap t-sub inline-flex min-h-10 items-center font-semibold text-slate-700 hover:text-brand-700 hover:underline" data-testid="today-pick-reply" data-guide="fn-pitch-reply">
                  반응 남기기
                </button>
              )}
              <Link to={nextStep(pitch.stage, c.id, pitch.fresh.length > 0).to} className="tap t-sub inline-flex min-h-10 shrink-0 items-center font-semibold text-brand-700 hover:underline" data-testid="today-pick-go">
                {nextStep(pitch.stage, c.id, pitch.fresh.length > 0).label}
              </Link>
            </span>
            {/* 왜 지금 · 확인할 것 — 휴대폰에서는 단추보다 먼저 읽히게(차례만 바꾼다) */}
            <span className="t-sub order-3 flex w-full min-w-0 flex-wrap gap-x-3 gap-y-0.5 break-keep text-slate-600 sm:order-4">
              <span className={pitch.stage === 'follow' ? 'font-semibold text-danger-700' : ''} data-testid="today-pick-why">
                {pitch.text}
              </span>
              {(needs.get(c.id)?.length ?? 0) > 0 && (
                <span className="min-w-0 [overflow-wrap:anywhere]" data-testid="today-pick-need">
                  확인할 것: {needs.get(c.id)!.join(' · ')}
                </span>
              )}
              {!blind && blanks.has(c.id) && (
                <Link to={`/ops/clients/${c.id}?facts=1`} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline sm:min-h-0" data-testid="today-pick-ask">
                  여쭤볼 글
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
      {restParts.length > 0 && (
        <p className="t-sub break-keep text-slate-600" data-testid="today-picks-rest">
          {picks.length === 0 ? '지금 새로 제안할 곳은 없어요 — ' : ''}
          {restParts.join(' · ')}
          {picks.length > 0 ? ' — 위 줄에서 내렸어요' : ''}
        </p>
      )}
      {all.length > shown.length && (
        <Link to="/ops/clients?sort=reco" className="tap t-sub self-start font-semibold text-brand-700 hover:underline" data-testid="today-picks-all">
          {all.length}곳 모두 보기(추천 많은 순) →
        </Link>
      )}
    </section>
  )
}

/**
 * D-482 판정을 기다리는 동안의 자리 — 같은 테두리 · 제목에 한 줄. 판정이 끝나 칸이 끼어들며 아래 칸을 밀어내던 것(휴대폰 화면 밀림의 남은 몫).
 * 높이는 실제 칸과 비슷하게(휴대폰 2곳 · PC 3곳 한 줄).
 */
export function TodayPicksPlaceholder() {
  return (
    <section aria-busy="true" aria-label="오늘 먼저 제안할 것 — 맞는 모듈을 가리는 중" className="flex min-h-[13.5rem] flex-col gap-2.5 rounded-(--radius-panel) border border-slate-200 bg-white p-4 sm:min-h-[8.5rem]" data-testid="today-picks-loading">
      <p className="t-section flex items-center gap-2 break-keep text-slate-900">
        <Lightbulb aria-hidden="true" className="size-5 shrink-0 text-amber-500" />
        오늘 먼저 제안할 것
      </p>
      <p className="t-sub text-slate-500">업체마다 맞는 모듈을 가리는 중…</p>
    </section>
  )
}
