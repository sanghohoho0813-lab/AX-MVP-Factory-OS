/**
 * D-251 콘텐츠 묶음 — 이번 주 키워드 하나를 누르면 한 번에(제목 · 유튜브 대본 · 릴스 대본 · 블로그 글 · 카드뉴스 · 올릴 때 글).
 * 대표: "버튼 누르면 검증된 방식으로 유튜브 대본부터 릴스 대본 · 블로그 글 등 다 한 번에 쫙".
 *
 *  - 먼저 규칙 초안(contentPack · AI 아님)을 바로 보여 준다 — 기다리지 않게.
 *  - D-253: AI 는 [AI로 다 쓰기] 를 눌렀을 때만(모델은 바로 옆에서 고른다) — 세 갈래(유튜브 · 릴스 묶음 · 블로그)를 동시에 다시 쓴다.
 *    갈래 하나가 끝날 때마다 그 칸이 바뀐다. 실패한 갈래는 누르기 전 글 그대로 + 이유 한 줄.
 *  - AI 결과는 이 브라우저(로그인한 사람별 금고)에 키워드별로 남긴다 — 다시 열어도 다시 부르지 않는다. [AI로 다시 쓰기] 로만 다시.
 *  - 팀장 화면을 보는 중이면 AI 를 부르지 않는다(규칙 초안만 · 저장 안 함).
 */
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ArrowLeft, AtSign, BookmarkPlus, ChevronDown, ClipboardCopy, CloudOff, ExternalLink, FileText, Film, GalleryHorizontalEnd, ListChecks, Loader2, MonitorPlay, RotateCcw, Send, Smartphone, Sparkles, Type, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button } from '../../../components/ui/Button'
import { Fold, HintTip } from '../../../components/ui/fold'
import { packBundle } from '../../../services/aiAssist/marketingBuilders'
import { todayLocalDate } from '../../../lib/appClock'
import { otherDeviceNote } from '../../../services/marketing/keyedSync'
import { afterTopicRules } from '../../../services/marketing/topicFacts'
import { packAiVersion, packCloudFailed, packRun, packSaved, startPackAi, subscribePackAi, type PartState } from '../../../services/marketing/packAi'
import { ModelPicker } from '../../../components/ai/ModelPicker'
import type { ChannelBrief } from '../../../services/marketing/radarStore'
import { PACK_AI_PARTS, PACK_LABEL, makePack, packPartLabel, packText, sectionText, withAi, type ContentPack, type PackAiPart, type PackAiSaved, type PackSectionId, type PackSource } from '../../../services/marketing/contentPack'
import { AiConfirm } from '../../../components/ai/AiConfirm'
import { mkText } from '../../../services/marketing/persona'
import { plainLabel } from '../../../services/marketing/plainWords'
import { useClientCase } from '../ClientCase'

const SECTION_LOOK: Record<PackSectionId, { icon: LucideIcon; chip: string }> = {
  titles: { icon: Type, chip: 'bg-violet-100 text-violet-700' },
  video: { icon: MonitorPlay, chip: 'bg-red-100 text-red-600' },
  shorts: { icon: Smartphone, chip: 'bg-fuchsia-100 text-fuchsia-700' },
  blog: { icon: FileText, chip: 'bg-emerald-100 text-emerald-700' },
  cards: { icon: GalleryHorizontalEnd, chip: 'bg-amber-100 text-amber-700' },
  upload: { icon: Send, chip: 'bg-sky-100 text-sky-700' },
  checks: { icon: ListChecks, chip: 'bg-slate-100 text-slate-600' },
}

const when = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}월 ${d.getDate()}일 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function PackView({
  source,
  brief,
  rank,
  readOnly,
  ownerAi,
  savedIdeaHref,
  onBack,
  onCopy: copyOut,
  onSave,
  briefSlot,
  whySlot,
  guide,
}: {
  source: PackSource
  brief: ChannelBrief
  /** 이번 주 키워드 몇 번째(직접 쓴 주제면 0 · D-295 고정 키워드면 -1) */
  rank: number
  readOnly: boolean
  /** 대표 AI 를 쓸 수 있음 */
  ownerAi: boolean
  /** 이미 내 콘텐츠에 있으면 그 줄 주소 */
  savedIdeaHref: string | null
  onBack: () => void
  onCopy: (text: string, what: string) => void
  onSave: (pack: ContentPack) => Promise<string | null>
  /** 채널 설계 기준 카드(인사 · 말투 · 끝맺음) */
  briefSlot?: ReactNode
  /** 이 키워드를 고른 이유 · 관련 영상(레이더 후보) — 빨간 머리 상자 안 [펼쳐보기] 로(D-253) */
  whySlot?: ReactNode
  /** D-507 '이 화면은' 한 줄(뒤로 단추 아래) */
  guide?: ReactNode
}) {
  const rule = useMemo(() => makePack(source, brief), [source, brief])
  // AI 진행 · 결과는 화면 밖(packAi)에 — 나갔다 들어와도 쓰는 중 · 나간 사이에 온 답이 그대로 보인다
  const version = useSyncExternalStore(subscribePackAi, packAiVersion)
  const run = useMemo(() => packRun(source.key), [source.key, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const saved = useMemo(() => packSaved(source.key), [source.key, version]) // eslint-disable-line react-hooks/exhaustive-deps
  const parts = run.parts
  const [savedHref, setSavedHref] = useState<string | null>(savedIdeaHref)
  const [saving, setSaving] = useState(false)
  useEffect(() => setSavedHref(savedIdeaHref), [savedIdeaHref])

  const pack = useMemo(() => (saved ? withAi(rule, saved.sections) : rule), [rule, saved])
  const running = Object.values(parts).includes('running')
  const canAi = ownerAi && !readOnly
  const runAi = () => {
    const day = todayLocalDate()
    if (canAi) void afterTopicRules([`${rule.topic} ${source.topic}`], day, () => startPackAi(source.key, packBundle({ today: day, pack: rule, brief }).context, rule.headline))
  }

  // D-253 대표 "들어가면 바로 AI 로 써지게 말고 내가 눌렀을 때만" — 열 때 저절로 부르지 않는다. 모델을 고르고 [AI로 다 쓰기] 를 눌러야.
  const [whyOpen, setWhyOpen] = useState(false)

  const save = async () => {
    setSaving(true)
    try {
      const href = await onSave(pack)
      if (href) setSavedHref(href)
    } finally {
      setSaving(false)
    }
  }

  /*
   * MK-SIMPLE(D-553) 칸 일곱 개를 줄줄이(휴대폰 16화면 · PC 9.5화면) 대신 탭 — 위 칩 하나를 누르면 그 칸 하나만 보인다(화면 원칙 '여러 형식 결과는
   * 프로젝트 박스 → 안에서 탭'). 칸은 모두 그대로 있고(전체 복사 · AI 결과 · 시험 이름 그대로) 고른 칸만 보인다. 칸 끝 [다음 칸 →] 로 차례대로.
   */
  const [current, setCurrent] = useState<PackSectionId>(pack.sections[0]?.id ?? 'titles')
  const go = (id: PackSectionId) => {
    setCurrent(id)
    const nav = document.querySelector<HTMLElement>('[data-testid="mk-pack-nav"]')
    if (nav && nav.getBoundingClientRect().top < 0) nav.scrollIntoView({ block: 'start' })
  }
  useEffect(() => {
    const chip = document.querySelector<HTMLElement>(`[data-testid="mk-pack-chip"][data-chip="${current}"]`)
    const nav = chip?.parentElement
    if (!chip || !nav || nav.scrollWidth <= nav.clientWidth + 1) return
    nav.scrollTo({ left: Math.max(0, chip.offsetLeft - (nav.clientWidth - chip.offsetWidth) / 2), behavior: 'smooth' })
  }, [current])
  const aiIds = new Set(Object.keys(saved?.sections ?? {}))
  // D-691 고객 이름 확인(LINK-4) — 직접 고른 주제 · 묶음 글에 내 고객 이름 · 번호가 있으면 짚고, 복사는 가린 채로(clean)
  const allText = useMemo(() => `${source.topic}\n${packText(pack)}`, [source.topic, pack])
  const cc = useClientCase({ testPrefix: 'mk-pack', today: todayLocalDate(), fields: { pack: allText }, readOnly, output: true })
  const onCopy = (t: string, what: string) => copyOut(cc.clean(t), what)

  return (
    <div className="flex flex-col gap-4" data-testid="mk-pack" data-key={source.key}>
      <div>
        <button type="button" onClick={onBack} className="tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) px-2 font-semibold text-slate-700 hover:bg-slate-100" data-testid="mk-pack-back">
          <ArrowLeft aria-hidden="true" className="size-4" /> 주제 다시 고르기
        </button>
      </div>
      {guide}
      {cc.guard('output')}

      {/* D-603 대표 "유튜브 화면도 박스 너무 많아 — 스레드 · 릴스처럼" — 머리 · AI · 칸 고르기 · 다른 채널 · 고른 칸 · 채널 설계 기준 · 다음엔 이것이
          따로따로 떨어진 판 일곱 개 → 큰 판 하나 안에 가는 가로선으로 나눈다(같은 내용 · 같은 시험 이름) */}
      <div className="flex min-w-0 flex-col rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="mk-pack-box">
      {/* D-478 빨간 그라데이션 머리 → 흰 칸(박스 색은 하나 · 빨강 = 주의만). 단추: 주 단추 하나(전체 복사) + 나머지 테두리 단추 */}
      <header className="p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <p className="t-meta inline-flex items-center gap-1.5 font-semibold text-slate-500">
            <span aria-hidden="true" className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 font-bold ${rank > 0 ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}>{rank > 0 ? rank : rank < 0 ? '고정' : '직접'}</span>
            {rank > 0 ? `이번 주 뜨는 주제 ${rank}번` : rank < 0 ? '우리 본업 주제' : '직접 고른 주제'}
          </p>
          <HintTip tip="이 키워드 하나로 만든 묶음이에요 — 아래 칸마다 [이 칸 복사] 로 가져가 쓰고, 찍을 거면 [내 콘텐츠에 담기]." label={source.topic}>
            <h2 className="t-page break-keep text-slate-900 [overflow-wrap:anywhere]" data-testid="mk-pack-topic">
              {source.topic}
            </h2>
          </HintTip>
          <p className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]" data-testid="mk-pack-headline">
            추천 제목: {pack.headline}
          </p>
        </div>
        {/* D-478 휴대폰: 전체 복사 · 담기 한 줄에 둘 · '왜 이 키워드?' 는 아래 한 줄(예전: 한 줄에 하나씩 세 줄) */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button type="button" onClick={() => onCopy(packText(pack), '전체 묶음')} className="tap t-sub inline-flex min-h-11 items-center justify-center gap-1.5 rounded-(--radius-control) bg-slate-900 px-3.5 font-semibold text-white shadow-sm hover:bg-slate-800" data-testid="mk-pack-copy-all">
            <ClipboardCopy aria-hidden="true" className="size-4" /> 전체 복사
          </button>
          {savedHref ? (
            <Link to={savedHref} className="tap t-sub inline-flex min-h-11 items-center justify-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50" data-testid="mk-pack-open-idea">
              <ExternalLink aria-hidden="true" className="size-4" /> 내 콘텐츠에서 보기
            </Link>
          ) : null}
          {whySlot && (
            <button
              type="button"
              onClick={() => setWhyOpen((v) => !v)}
              aria-expanded={whyOpen}
              aria-controls="mk-pack-why"
              className="tap t-sub col-span-2 inline-flex min-h-11 items-center justify-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50 max-sm:order-last"
              data-testid="mk-pack-why-toggle"
            >
              <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${whyOpen ? 'rotate-180' : ''}`} /> {whyOpen ? '접기' : '왜 이 키워드? · 관련 영상 펼쳐보기'}
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="tap t-sub inline-flex min-h-11 items-center justify-center gap-1 rounded-(--radius-control) border border-slate-300 bg-white px-2 font-semibold whitespace-nowrap text-slate-800 hover:bg-slate-50 disabled:opacity-60 sm:gap-1.5 sm:px-3"
              data-testid="mk-pack-save"
              data-guide="fn-mk-keep"
            >
              <BookmarkPlus aria-hidden="true" className="size-4" />
              {/* D-478 휴대폰 반 칸(360 에서 약 140px)에 한 줄로 */}
              <span className="sm:hidden">{savedHref ? '다시 저장' : '콘텐츠에 담기'}</span>
              <span className="max-sm:hidden">{savedHref ? '대본 다시 저장' : '내 콘텐츠에 담기'}</span>
            </button>
          )}
        </div>
        {whySlot && whyOpen && (
          <div id="mk-pack-why" className="mt-3 border-t border-slate-100 pt-3 text-slate-900" data-testid="mk-pack-why">
            {whySlot}
          </div>
        )}
      </header>

      <AiBar canAi={canAi} ownerAi={ownerAi} readOnly={readOnly} parts={parts} errors={run.errors} saved={saved} storeFull={run.storeFull} cloudFailed={!readOnly && packCloudFailed()} onRun={runAi} />

      {/* MUX-2 같은 주제를 스레드 · 릴스 · 틱톡 전용 공식으로 — 주제를 들고 가면 그 화면이 형식을 추천해 [AI로 바로 쓰기] 하나만 누르면 된다
          D-603 따로 떨어진 칸 → 판 안 한 줄(가는 선 위) */}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-4 py-2.5 sm:px-5" data-testid="mk-pack-channels">
        <span className="t-sub min-w-[10rem] flex-1 break-keep font-semibold text-slate-800">같은 주제로 다른 채널 — 채널마다 공식이 달라 따로 써요</span>
        <Link to={`/marketing/threads?topic=${encodeURIComponent(source.topic)}`} className="tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50" data-testid="mk-pack-to-threads">
          <AtSign aria-hidden="true" className="size-4" /> 스레드 글 쓰기
        </Link>
        <Link to={`/marketing/shorts?topic=${encodeURIComponent(source.topic)}`} className="tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-semibold text-slate-800 hover:bg-slate-50" data-testid="mk-pack-to-shorts">
          <Film aria-hidden="true" className="size-4" /> 릴스 · 틱톡 대본 쓰기
        </Link>
      </div>

      {/* D-478 칸 이동 칩은 스크롤해도 머리줄 바로 아래에 붙어 있다(휴대폰 묶음은 1만 px 넘게 길다 — 길을 잃지 않게) */}
      <nav aria-label="묶음 칸 고르기" className="sticky top-16 z-20 flex gap-1.5 overflow-x-auto border-t border-slate-100 bg-white/95 px-3 py-2 backdrop-blur [scrollbar-width:none] sm:px-4" data-testid="mk-pack-nav">
        {pack.sections.map((x) => {
          const L = SECTION_LOOK[x.id]
          return (
            <button key={x.id} type="button" onClick={() => go(x.id)} aria-current={current === x.id ? 'true' : undefined} className={`tap t-sub inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 font-semibold whitespace-nowrap ${current === x.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-brand-400'}`} data-testid="mk-pack-chip" data-chip={x.id}>
              <L.icon aria-hidden="true" className="size-4" />
              {plainLabel(x.label)}
              {x.id === 'checks' && pack.holes > 0 && <span className="t-meta rounded-full bg-amber-100 px-1.5 font-bold text-amber-900">{pack.holes}</span>}
            </button>
          )
        })}
      </nav>

      {pack.sections.map((x, idx) => {
        const L = SECTION_LOOK[x.id]
        const ai = aiIds.has(x.id)
        const busy = running && PACK_AI_PARTS.some((p) => parts[p.part] === 'running' && p.sections.includes(x.id))
        const next = pack.sections[idx + 1]
        return (
          <section key={x.id} id={`pack-${x.id}`} hidden={current !== x.id} className="flex scroll-mt-36 flex-col gap-3 px-4 pt-2 pb-4 sm:px-5" data-testid="mk-pack-section" data-sec={x.id} data-ai={ai ? '1' : '0'}>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span aria-hidden="true" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${L.chip}`}>
                <L.icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1 basis-40">
                <h3 className="t-section break-keep text-slate-900">{plainLabel(x.label)}</h3>
                <p className="t-meta break-keep text-slate-500">{plainLabel(x.hint)}</p>
              </div>
              {x.id !== 'checks' && (
                <span className={`t-meta inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${ai ? 'bg-violet-100 text-violet-800' : 'bg-slate-100 text-slate-600'}`} data-testid="mk-pack-origin">
                  {busy ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : ai ? <Sparkles aria-hidden="true" className="size-3.5" /> : null}
                  {busy ? 'AI가 쓰는 중' : ai ? 'AI가 씀' : '규칙 초안'}
                </span>
              )}
              <Button size="sm" variant="secondary" onClick={() => onCopy(sectionText(x), x.label)} data-testid="mk-pack-copy">
                <ClipboardCopy aria-hidden="true" className="size-4" /> 이 칸 복사
              </Button>
            </div>
            {/* D-603 회색 칠한 칸 → 가는 선으로만 나눈 줄(칸마다 [복사] 그대로) */}
            <div className="flex flex-col divide-y divide-slate-100 border-t border-slate-100">
              {x.blocks.map((b, i) => (
                <div key={`${b.label}-${i}`} className="flex flex-col gap-1 py-3" data-testid="mk-pack-block">
                  <div className="flex items-start gap-2">
                    <p className="t-sub min-w-0 flex-1 font-bold break-keep text-slate-800 [overflow-wrap:anywhere]">{plainLabel(b.label)}</p>
                    <button type="button" onClick={() => onCopy(b.text, b.label)} className="tap t-meta -my-1 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-(--radius-control) px-2 font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900">
                      <ClipboardCopy aria-hidden="true" className="size-3.5" /> 복사
                    </button>
                  </div>
                  <p className="t-body break-keep whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere]">{b.text}</p>
                </div>
              ))}
            </div>
            {next && (
              <button type="button" onClick={() => go(next.id)} className="tap t-sub inline-flex min-h-11 items-center justify-center gap-1.5 self-end rounded-(--radius-control) border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-50" data-testid="mk-pack-next-sec">
                다음 칸 — {plainLabel(next.label)} →
              </button>
            )}
          </section>
        )
      })}

      {briefSlot && (
        <div className="border-t border-slate-100 px-3 py-1 sm:px-4">
          <Fold id="mk-pack-brief" title="채널 설계 기준 — 인사 · 말투 · 끝맺음" hint="대본의 인사 · 끝맺음과 AI 가 쓰는 말투가 이 기준을 따릅니다. 바꾸면 다음 묶음부터 바뀌어요." testId="mk-pack-brief" keepClosed className="data-[open=1]:pb-3">
            {briefSlot}
          </Fold>
        </div>
      )}
      {/* D-507 끝까지 내려온 사람에게 '다음엔 이것' — 담아 두면 다음에 첫 화면 [이어서 하기] 에서 바로 이어진다(계속 쓰기 쉽게) */}
      <section className="flex flex-col gap-2 border-t border-slate-100 px-4 py-4 sm:px-5" data-testid="mk-pack-next" aria-label="다음엔 이것">
        <p className="t-card font-bold text-slate-900">다 쓰셨나요? 다음엔 이것</p>
        <p className="t-sub break-keep text-slate-700">
          {savedHref ? '내 콘텐츠에 담아 두었어요 — 찍는 날 · 올리는 날을 적어 두면 첫 화면 [이어서 하기] 에서 바로 이어져요.' : '찍을 거면 내 콘텐츠에 담아 두세요 — 다음에 마케팅을 열면 첫 화면 [이어서 하기] 에서 바로 이어져요.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {savedHref ? (
            <Link to={savedHref} className="tap t-sub inline-flex min-h-11 items-center gap-1.5 rounded-(--radius-control) bg-brand-600 px-4 font-bold text-white hover:bg-brand-700" data-testid="mk-pack-next-open">
              <FileText aria-hidden="true" className="size-4" /> 내 콘텐츠에서 이어서 하기
            </Link>
          ) : (
            !readOnly && (
              <Button onClick={() => void save()} disabled={saving} data-testid="mk-pack-next-save" data-guide="fn-mk-keep">
                <BookmarkPlus aria-hidden="true" className="size-4" /> 내 콘텐츠에 담기
              </Button>
            )
          )}
          <Button variant="secondary" onClick={onBack} data-testid="mk-pack-next-back">
            <ArrowLeft aria-hidden="true" className="size-4" /> 다른 주제 고르기
          </Button>
        </div>
      </section>
      </div>
      <p className="t-meta break-keep text-slate-500">{PACK_LABEL.checks} 칸의 □ 를 모두 확인한 뒤 올리세요. 규칙 초안은 규칙으로 만든 글이고(AI 아님), ✨ 표시가 있는 칸만 AI 가 쓴 글이에요.</p>
    </div>
  )
}

/** D-514 다른 기기에서 쓴 결과면 한마디 — 같은 기기면 아무것도 */
const otherDevice = (saved: PackAiSaved): string => {
  const n = otherDeviceNote(saved.device)
  return n ? ` · ${n}` : ''
}

function AiBar({
  canAi,
  ownerAi,
  readOnly,
  parts,
  errors,
  saved,
  storeFull,
  cloudFailed,
  onRun,
}: {
  canAi: boolean
  ownerAi: boolean
  readOnly: boolean
  parts: Record<PackAiPart, PartState>
  errors: string[]
  saved: PackAiSaved | null
  storeFull: boolean
  /** D-514 클라우드에 못 올려 이 기기에만 있음 */
  cloudFailed: boolean
  onRun: () => void
}) {
  if (!canAi) {
    return (
      <p className="t-sub break-keep border-t border-slate-100 px-4 py-2.5 text-slate-600 empty:hidden sm:px-5" data-testid="mk-pack-ai-off">
        {readOnly ? '팀장 화면을 보는 중이라 규칙 초안만 보여 드려요(AI 를 부르지 않고 저장하지 않아요).' : ownerAi ? '' : 'AI 로 다시 쓰기는 지금 이 계정에서 쓸 수 없어요 — 아래는 규칙으로 만든 초안이에요.'}
      </p>
    )
  }
  const running = Object.values(parts).includes('running')
  const icon = (s: PartState) => (s === 'running' ? <Loader2 aria-hidden="true" className="size-3.5 animate-spin" /> : s === 'done' ? '✓' : s === 'error' ? '!' : '·')
  return (
    // D-603 보라 칠한 띠 → 판 안 한 줄(가는 선 위) — AI 글자 · 단추만 보라
    <div className="flex flex-col gap-2 border-t border-slate-100 px-4 py-3 sm:px-5" data-testid="mk-pack-ai" data-state={running ? 'running' : errors.length ? 'error' : saved ? 'done' : 'idle'}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Sparkles aria-hidden="true" className="size-5 shrink-0 text-violet-700" />
        <p className="t-sub min-w-0 flex-1 basis-56 break-keep font-semibold text-violet-950">
          {running
            ? 'AI 가 검증된 방법대로 쓰는 중이에요(20~60초) — 그동안 아래 초안을 먼저 보세요.'
            : saved
              ? `AI 가 쓴 글이에요${saved.model ? ` · ${saved.model}` : ''}${when(saved.at) ? ` · ${when(saved.at)}` : ''}${otherDevice(saved)}`
              : (
                <>
                  {/* D-478 휴대폰은 네 줄이던 안내를 한 줄로(같은 뜻) */}
                  <span className="sm:hidden">{mkText('[AI로 다 쓰기] 를 눌러야 AI 가 다시 써요')}</span>
                  <span className="max-sm:hidden">{mkText('모델을 고르고 [AI로 다 쓰기] 를 누르면 제목 · 대본 · 블로그 · 카드뉴스를 검증된 방법대로 다시 써요. 누르기 전에는 부르지 않아요.')}</span>
                </>
              )}
        </p>
        <div className="flex min-w-0 flex-wrap items-start gap-2 max-sm:basis-full">
          <ModelPicker />
          <AiConfirm><Button size="sm" variant={saved ? 'secondary' : 'primary'} onClick={onRun} disabled={running} data-testid="mk-pack-ai-run">
            {saved ? <RotateCcw aria-hidden="true" className="size-4" /> : <Sparkles aria-hidden="true" className="size-4" />}
            {running ? '쓰는 중…' : saved ? 'AI로 다시 쓰기' : 'AI로 다 쓰기'}
          </Button></AiConfirm>
        </div>
      </div>
      {(running || Object.values(parts).some((s) => s !== 'idle')) && (
        <ul className="flex flex-wrap gap-1.5" data-testid="mk-pack-ai-parts">
          {PACK_AI_PARTS.map((p) => (
            <li key={p.part} className={`t-meta inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold ${parts[p.part] === 'error' ? 'bg-amber-100 text-amber-900' : parts[p.part] === 'done' ? 'bg-violet-100 text-violet-800' : 'bg-white text-slate-600'}`} data-part={p.part} data-state={parts[p.part]}>
              {icon(parts[p.part])} {packPartLabel(p)}
            </li>
          ))}
        </ul>
      )}
      {errors.length > 0 && (
        <p role="alert" className="t-sub break-keep text-danger-700" data-testid="mk-pack-ai-error">
          일부를 AI 로 쓰지 못했어요 — {errors.join(' · ')} 못 쓴 칸은 누르기 전 글 그대로예요.
        </p>
      )}
      {cloudFailed && saved && !running && (
        <p role="status" className="t-sub flex items-center gap-1.5 break-keep text-slate-700" data-testid="mk-pack-cloud-failed">
          <CloudOff aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
          인터넷이 불안해 AI 글을 이 기기에만 남겼어요 — 연결되면 다시 올려요.
        </p>
      )}
      {storeFull && <p className="t-meta break-keep text-danger-700">이 브라우저 저장 공간이 가득 차 AI 결과를 남기지 못했어요 — 지금 화면의 글은 [전체 복사] 로 가져가세요.</p>}
    </div>
  )
}
