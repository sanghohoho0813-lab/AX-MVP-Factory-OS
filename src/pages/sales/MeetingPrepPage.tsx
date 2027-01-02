/**
 * 영업 관리 › 미팅 준비 (D-114 2단계 · D-121 다시 짬).
 *
 * D-121 대표 지시 — "스크롤이 너무 길고 쓸데없는 게 많다. 정말 필요한 것만."
 *  - 맨 위 한 장: 업체 · 단계 · 점수 · 다음 약속. 영업 흐름은 한 줄로 접어 둔다.
 *  - 1차 미팅 준비 = 크레탑 분석기 그대로(단독 판매 부품 CretopWorkbench). 분석하면 이 업체에 바로 반영.
 *    엔진 대본(오프닝 · 질문 · 자료 · 전략 3가지)은 그 아래 '영업 대본' 으로 접는다.
 *  - 2차 · 3차는 운영 OS 흐름: 크레탑 전략에서 이어서 물을 것 → 핵심 대본 → 제안 · 계약. 나머지는 '더 보기'.
 *  - 카톡 문구는 한 묶음으로 접는다. 글은 지우지 않았다.
 *
 * 기업컨설팅 OS 의 '미팅 준비' · '고객 카드 분석' · '녹취/메모 분석' 을 고객 관리 한 장부 위로 옮겼다.
 *  - 고객을 고르면: 리드 점수 · 등급 · 전략 3가지 · 미팅 테마, 그리고 첫 연락 · 1차 · 2차 · 3차 대본(원본 문구 그대로).
 *  - 고객 정보(대표 나이 · 매출 · 체크 17 · 메모)를 고치면 점수 · 대본이 바로 바뀐다. 메모 글로 빈 칸을 채울 수 있다.
 *  - 미팅 뒤 적은 메모를 규칙으로 나눠(반응 · 주제 · 망설임 · 다음 자료) 기록하고, 단계 · 다음 할 일을 한 번에 옮긴다.
 * 모두 규칙 계산이다(LLM 호출 없음). 'AX 1차 미팅 체크리스트'(/sales/first-meeting) 자리와는 따로다.
 */

import { LoadFailed } from '../../components/ui/LoadFailed'
import { useCustomerAudience } from '../../config/customerAudience'
import { Suspense, lazy, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { fromState } from '../../lib/navFrom'
import { copyText } from '../../lib/copyText'
import { noteCall } from '../../lib/callBack'
import { savedBook } from '../../lib/savedBook'
import { NEXT_QUICK_DAYS, friendlyDate } from '../../services/clientOpsNextAction'
import { useDraftState } from '../../lib/useSessionDraft'
import { Check, ChevronDown, ChevronRight, FileText, MessageCircle, NotebookPen, Phone, Presentation, ScanSearch, Send, Scale } from 'lucide-react'
import { WorkspaceScope } from '../../components/workspace/WorkspaceScope'
import { useToast } from '../../components/ui/toastContext'
import { LINK_BUTTON } from '../../components/sales/salesStyle'
import { CallButton } from '../../components/ops/opsControls'
import { Disclosure, ScreenTitle } from '../../components/ui/primitives'
import { Button } from '../../components/ui/Button'
import { SalesTabs } from '../../components/sales/SalesTabs'
import { rampAt } from '../../components/sales/salesColor'
import { CopyButton, NumberedList, PillList, ScriptBlock, StageBadge } from '../../components/sales/salesParts'
import { LeadLevel } from '../../components/sales/LeadLevel'
import { NextStepEditor } from '../../components/ops/NextStepEditor'
import { ToolClientScope } from '../../tools/shared/toolClientContext'
import type { CretopMiniUi } from '../../tools/cretop/mini/MiniApp.jsx'
import { companyKey } from '../../services/clientMatch'
import { withSalesPath } from '../../services/salesPath'
import { listClients, saveClient } from '../../services/clientOpsService'
import { nextFor } from '../../services/workLook'
import { readDraft, writeDraft } from '../../services/meetingDraft'
import { apptDue, apptPath, minutesNow } from '../../services/apptDue'
import { AuthContext } from '../../auth/authContext'
import { useViewingPilot } from '../../auth/osAccess'
import { useOfferSheet } from '../../components/sales/useOfferSheet'
import { useAskFacts } from '../../components/ops/useAskFacts'
import { blankFactCount } from '../../services/blankFacts'
import { offerHeard, savedOfferLine } from '../../services/offerSheet'
import { isMeetingAppt } from '../../services/apptKind'
import { apptMd } from '../../services/apptResult'
import { metDay, readMeeting, saveMeetingRecord, type MeetingInput, type MeetingRead } from '../../services/meetingMemo'
import { recordRequestSent } from '../../services/docRequests'
import { createJournalEntry } from '../../services/journalService'
import { generateId } from '../../storage/localStore'
import { nowIso } from '../../lib/appClock'
import { CLOSING_ROUNDS, canMoveStage, closingRoundOf, salesStageLabelOf, salesStageOf, stageReached, withClosingRound } from '../../services/salesPipeline'
import { SALES_INTERESTS } from '../../content/salesCatalog'
import {
  factSalesDefaults,
  interestsFromIssues,
  liveRoundOf,
  profileFromMemo,
  stageAfterMeeting,
  toEngineItem,
  withSalesProfile,
} from '../../services/salesMeeting'
import {
  CUST_FLAGS,
  CUST_SECTIONS,
  MEETING_THEMES,
  buildLeadPlan,
  buildMeetingPlan,
  detectTheme,
  followUpKakao,
  recommendedStrategiesFor,
  scoreLead,
  scoreTier,
} from '../../services/salesEngine'
import { todayLocalDate, localDateOf } from '../../lib/appClock'
import { useJudgedOffers } from '../../components/sales/useJudgedOffers'
import { SALES_STAGE_LABEL, SALES_STAGE_ORDER, contractStageOf, type ClientOpsRecord, type SalesStage } from '../../types/clientOps'
import { josa, particle } from '../../lib/josa'
import { SALES_SIMPLE } from '../../config/salesSimple'
import { FromPostLine } from '../../components/sales/FromPostLine'
import { FromLine, LeftWordsLine } from '../../components/sales/LeftWordsLine'
import { StopWhyLine } from '../../components/sales/StopWhyLine'
import { freshFinYear } from '../../services/finLight'
import { referIndex, referredBy } from '../../services/referral'
import { customerWho } from '../../services/customerWho'
import { HintTip } from '../../components/ui/fold'
import { hintFor } from '../../content/sectionHints'
import { useClientSaveNews } from '../../services/clientSaveNews'

// D-1055 크레탑 분석기(대표 · 팀장 1차 미팅)와 지원사업 이야기는 그 칸이 보일 때 받는다
const CretopWorkbench = lazy(() => import('../../tools/cretop/CretopWorkbench').then((m) => ({ default: m.CretopWorkbench })))
const SalesJourneyCard = lazy(() => import('../../components/sales/SalesJourneyCard').then((m) => ({ default: m.SalesJourneyCard })))
const DirectPickPanel = lazy(() => import('../../components/sales/DirectPickPanel').then((m) => ({ default: m.DirectPickPanel })))
const CretopFollowUp = lazy(() => import('../../components/sales/CretopFollowUp').then((m) => ({ default: m.CretopFollowUp })))
const MeetingYearNews = lazy(() => import('../../components/sales/MeetingYearNews'))
const MeetingAgm = lazy(() => import('../../components/sales/MeetingAgm'))
const MeetingKeep = lazy(() => import('../../components/sales/MeetingKeep'))
const MeetingStaff = lazy(() => import('../../components/sales/MeetingStaff'))
// D-1112 계약한 고객을 만나기 전 — 여쭐 것 · 그동안 한 일 · 지난 이야기
const MeetingCare = lazy(() => import('../../components/sales/MeetingCare'))
const MeetPapersRow = lazy(() => import('../../components/ops/MeetPapersRow'))
const MeetingStories = lazy(() => import('../../components/sales/MeetingStories'))
const MeetingGrantTalk = lazy(() => import('../../components/grants/MeetingGrantTalk').then((m) => ({ default: m.MeetingGrantTalk })))

/** D-167: 1차 미팅 준비 방법 — 고른 쪽을 이 브라우저에 남긴다(크레탑을 안 쓰는 사람은 매번 고르지 않게) */
const PREP_MODE_KEY = 'axmvp.ui.meeting_prep_mode'
function readPrepMode(): 'cretop' | 'direct' {
  try {
    return localStorage.getItem(PREP_MODE_KEY) === 'direct' ? 'direct' : 'cretop'
  } catch {
    return 'cretop'
  }
}

type Round = 0 | 1 | 2 | 3
const ROUNDS: { key: Round; label: string }[] = [
  ...(SALES_SIMPLE.showFirstContact ? [{ key: 0 as Round, label: '첫 연락' }] : []),
  { key: 1, label: '1차 미팅' },
  { key: 2, label: '2차 미팅' },
  { key: 3, label: '3차 클로징' },
]


const inputClass = 'mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2 text-[0.9375rem] text-slate-800 focus:border-brand-500 focus:outline-none'

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T00:00:00`)
  d.setDate(d.getDate() + n)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/* ------------------------------------------------------------------ */
/* 고객 정보 (점수 · 대본 재료)                                          */
/* ------------------------------------------------------------------ */

function ProfileEditor({ record, onSave }: { record: ClientOpsRecord; onSave: (next: ClientOpsRecord, msg: string) => Promise<boolean> }) {
  const s = record.sales
  const init = useMemo(
    () => ({
      ceoAge: s?.ceoAge ? String(s.ceoAge) : '',
      revenueEok: s?.revenueM ? String(Math.round(s.revenueM) / 100) : '',
      flags: { ...(s?.flags ?? {}) } as Record<string, boolean>,
      memo: s?.memo ?? '',
    }),
    [s],
  )
  // D-125: 적던 것은 이 탭에 남긴다 — 다른 화면에 다녀와도(저장 전이면) 그대로
  const [d, setD, resetD] = useDraftState(`axmvp.draft.profile.${record.id}`, init)
  /** D-218: 저장하는 동안 · 저장이 안 됐을 때 지킬 값 — 예전엔 저장이 실패하면 저장 전 기록으로 돌아가면서 칸도 옛 값으로 비워져 적은 것이 사라졌다 */
  const holdRef = useRef<typeof d | null>(null)
  // D-120: 값으로 비교 — 다른 저장(단계 · 계약 경로 …)에 적던 칸이 지워지지 않게
  const initKey = JSON.stringify(init)
  const [seen, setSeen] = useState(initKey)
  if (seen !== initKey) {
    setSeen(initKey)
    if (holdRef.current) setD(holdRef.current)
    else resetD()
  }
  const dirty = JSON.stringify(d) !== JSON.stringify(init)
  const onCount = Object.values(d.flags).filter(Boolean).length
  // D-238: 비워 둔 칸은 서류에서 읽은 값으로 계산된다 — 무엇으로 계산 중인지 칸에 보여 준다
  const fact = useMemo(() => factSalesDefaults(record), [record])
  const factLine = [!d.revenueEok && fact.revenueM ? `매출 ${Math.round(fact.revenueM) / 100}억` : '', !d.ceoAge && fact.ceoAge ? `대표 ${fact.ceoAge}세` : ''].filter(Boolean).join(' · ')

  const save = async () => {
    const age = parseInt(d.ceoAge, 10)
    const eok = parseFloat(d.revenueEok)
    holdRef.current = d
    const ok = await onSave(
      withSalesProfile(record, {
        ceoAge: Number.isFinite(age) && age > 0 ? age : null,
        revenueM: Number.isFinite(eok) && eok > 0 ? Math.round(eok * 100) : null,
        flags: d.flags,
        memo: d.memo,
      }),
      '회사 사정을 저장했습니다. 중요도 · 대본이 새 값으로 바뀌었습니다.',
    )
    if (ok) holdRef.current = null
    else setD(holdRef.current ?? d) // 저장이 안 됐다 — 적은 것 그대로(다시 누르면 저장)
  }
  const fillFromMemo = () => {
    const { patch, filled } = profileFromMemo({ ...record, sales: record.sales ? { ...record.sales, ceoAge: d.ceoAge ? parseInt(d.ceoAge, 10) : null, revenueM: d.revenueEok ? Math.round(parseFloat(d.revenueEok) * 100) : null, flags: d.flags } : record.sales }, d.memo)
    if (filled.length === 0) {
      onSave(record, '메모에서 새로 채울 값을 찾지 못했습니다.')
      return
    }
    setD((prev) => ({
      ...prev,
      ceoAge: patch.ceoAge ? String(patch.ceoAge) : prev.ceoAge,
      revenueEok: patch.revenueM ? String(Math.round(patch.revenueM) / 100) : prev.revenueEok,
      flags: patch.flags ? { ...prev.flags, ...patch.flags } : prev.flags,
    }))
    onSave(record, `메모에서 채웠습니다 — ${filled.join(' · ')}. 확인하고 저장하세요.`)
  }

  return (
    // D-548 설명 상자에 같은 말이 두 번 — "무엇을 적는 곳인지" 는 목차 사전(sectionHints)이 말하니 여기는 지금 상황만
    <Disclosure title="미팅에서 알게 된 회사 사정" hint={`지금 대표 ${d.ceoAge || (fact.ceoAge ? `${fact.ceoAge}(서류)` : '?')}세 · 매출 ${d.revenueEok ? `${d.revenueEok}억` : fact.revenueM ? `${Math.round(fact.revenueM) / 100}억(서류)` : '?'} · 체크 ${onCount}개`}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="block text-[0.875rem] text-slate-500">
            대표 나이
            <input value={d.ceoAge} inputMode="numeric" placeholder={fact.ceoAge ? `서류: ${fact.ceoAge}` : undefined} onChange={(e) => setD({ ...d, ceoAge: e.target.value.replace(/[^0-9]/g, '') })} className={inputClass} />
          </label>
          <label className="block text-[0.875rem] text-slate-500">
            매출 (억원)
            <input value={d.revenueEok} inputMode="decimal" placeholder={fact.revenueM ? `서류: ${Math.round(fact.revenueM) / 100}` : undefined} onChange={(e) => setD({ ...d, revenueEok: e.target.value.replace(/[^0-9.]/g, '') })} className={inputClass} />
          </label>
          <p className="t-meta col-span-2 self-end pb-2 break-keep text-slate-500">
            직원 수 · 설립일 · 업종은 고객 관리 기본 정보에서 읽습니다.
            {factLine && (
              <span className="block text-slate-600" data-testid="meeting-fact-defaults">
                비워 둔 칸은 서류에서 읽은 값({factLine})으로 계산해요 — 다르면 적으세요.
              </span>
            )}
          </p>
        </div>
        {CUST_SECTIONS.map((sec) => (
          <fieldset key={sec}>
            <legend className="t-sub font-semibold text-slate-700">{sec}</legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {CUST_FLAGS.filter((f) => f[2] === sec).map(([key, label]) => {
                const on = !!d.flags[key]
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setD({ ...d, flags: { ...d.flags, [key]: !on } })}
                    className={`tap t-meta rounded-full border px-2.5 py-1 font-medium ${on ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </fieldset>
        ))}
        <label className="block text-[0.875rem] text-slate-500">
          상담 메모
          <textarea
            value={d.memo}
            rows={3}
            onChange={(e) => setD({ ...d, memo: e.target.value })}
            placeholder="예) 제조업 매출 35억 직원 26명 대표 58세, 자녀 근무, 가지급금 있음"
            className={inputClass}
          />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={fillFromMemo} disabled={d.memo.trim() === ''}>
            메모로 빈 칸 채우기
          </Button>
          <Button variant="primary" size="sm" onClick={() => void save()} disabled={!dirty} data-testid="profile-save">
            저장
          </Button>
        </div>
      </div>
    </Disclosure>
  )
}

/* ------------------------------------------------------------------ */
/* 미팅 기록                                                             */
/* ------------------------------------------------------------------ */

/** 받을 자료 → 보낼 카톡 한 덩어리 */
function docRequestText(record: ClientOpsRecord, docs: string[], withGreeting = true): string {
  const who = customerWho(record, `${record.companyName} 대표님`)
  return [
    ...(withGreeting ? [`${who}, 오늘 시간 내 주셔서 감사합니다.`] : []),
    '말씀 나눈 내용을 정확히 검토하려고, 편하실 때 아래 자료를 부탁드립니다.',
    '',
    ...docs.map((d, i) => `${i + 1}. ${d}`),
    '',
    '사진이나 파일 어느 쪽이든 괜찮습니다. 받는 대로 정리해서 다음 미팅 때 말씀드리겠습니다.',
  ].join('\n')
}

/** D-125: 미팅 기록을 저장한 뒤 한 번에 할 것 — 카톡 한 덩어리 · 전화 · 다음 약속 */
interface WrapUp {
  kakao: string
  phone: string
  nextAction: string
  due: string
  moved: string | null
  /** 보내 주시기로 한 서류 — '요청한 서류' 로 이미 적었다 */
  promised: string[]
  /** 말하지 않았지만 부탁할 자료 — 문구를 보낸 뒤 [보냈어요] 를 눌러야 '요청한 서류' 가 된다 */
  asks: string[]
}

/** 휴대폰이면 공유 창(카카오톡 고르기), 아니면 복사 */
function ShareTextButton({ text }: { text: string }) {
  const { showToast } = useToast()
  const share = async () => {
    const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> }
    if (typeof nav.share === 'function') {
      try {
        await nav.share({ text })
        return
      } catch (cause) {
        // 보내기 판을 그냥 닫은 것이면 아무것도 하지 않는다 — 보내기가 안 되는 기기만 복사로
        if (cause instanceof DOMException && cause.name === 'AbortError') return
      }
    }
    if (await copyText(text)) {
      showToast('카톡 문구를 복사했습니다. 카카오톡에 붙여 넣으세요.')
    } else {
      showToast('복사하지 못했습니다. 글을 길게 눌러 복사해 주세요.')
    }
  }
  return (
    <Button variant="primary" size="sm" onClick={() => void share()} data-testid="wrapup-share">
      <Send aria-hidden="true" className="size-4" />
      카톡 보내기
    </Button>
  )
}

function MeetingRecorder({
  record,
  round,
  today,
  onRecord,
  onNextRound,
  onPinRound,
  onOffer,
  onSent,
}: {
  record: ClientOpsRecord
  round: 1 | 2 | 3
  today: string
  /** 저장 — 됐으면 '요청한 서류' 로 적은 이름들, 안 됐으면 null */
  onRecord: (input: MeetingInput, msg: string) => Promise<string[] | null>
  onNextRound: () => void
  onPinRound: () => void
  /** D-1012 구독 계정 — 제안서 한 장 */
  onOffer?: () => void
  /** 자료 요청 문구를 보냈다 — 알릴 한 줄(못 적었으면 false) */
  onSent: (docs: string[]) => Promise<string | false>
}) {
  const customer = useCustomerAudience()
  const stage = salesStageOf(record)
  const target = stageAfterMeeting(round)
  // D-171: 클로징은 3차가 아닐 수도 — 고른 차수(3 · 4 · 5)로 부른다
  const roundNo = round === 3 ? closingRoundOf(record) : round
  const targetLabel = target === 'closing' ? `${closingRoundOf(record)}차 클로징` : SALES_STAGE_LABEL[target]
  const canMove = canMoveStage(stage, target)
  const [text, setTextState] = useState(() => readDraft(record.id, round))
  const setText = (v: string) => {
    setTextState(v)
    writeDraft(record.id, round, v)
  }
  const [saving, setSaving] = useState(false)
  const [read, setRead] = useState<MeetingRead | null>(null)
  const [move, setMove] = useState(true)
  const [next, setNext] = useState('')
  const [due, setDue] = useState(addDays(today, 3))
  /** D-1016 말한 사정 · 숫자 → 업체 정보 · 보내 주시기로 한 서류 → 요청한 서류 */
  const [heardOn, setHeardOn] = useState(true)
  /** null = 확실히 읽은 말이면 켠 채(약속 결과 창과 같다) */
  const [docsSet, setDocsOn] = useState<boolean | null>(null)
  const heardDocs = [...(read?.promised ?? []), ...(read?.dated ?? [])]
  const docsOn = docsSet ?? heardDocs.every((d) => d.sure)
  /** 지금 적힌 값과 다른 숫자로 바꾸기 — 언제나 끈 채 */
  const [replaceOn, setReplaceOn] = useState(false)
  /** 만난 날 — 적어 둔 그 차수의 약속이 어제였으면 어제 */
  const [met, setMet] = useState('')

  /** D-125: 저장한 뒤 마무리 카드 — 예전에는 저장하면 카톡 문구가 사라져 먼저 저장한 대표는 복사할 수 없었다 */
  const [wrap, setWrap] = useState<WrapUp | null>(null)
  /** 부탁할 자료 — 보내 주시기로 한 서류를 말했으면 그것만 받는 것이 기본(나머지는 끈 채) · 말이 없으면 흔히 부탁하는 것을 켠 채 */
  const [asks, setAsks] = useState<string[]>([])
  /** D-124: 1차 미팅에서 확인한 관심사 — 관심사는 1차 미팅을 마친 뒤에 정한다(미리 적어 둔 것 + 메모에 나온 주제) */
  const [interests, setInterests] = useState<string[]>([])
  /** D-218: 메모를 고쳐 다시 정리해도 사람이 고친 다음 약속 · 관심사 · 뺀 서류 칸은 그대로 둔다(예전엔 다시 정리하면 처음 값으로) */
  const [touched, setTouched] = useState({ next: false, interests: false })
  const [asksSet, setAsksSet] = useState<Record<string, boolean>>({})
  /** 정리할 때의 관심사 — 저장할 때 견줘 켠 것 · 끈 것만 고친다 */
  const [had, setHad] = useState<string[]>([])
  const analyze = (day = met || metDay(record, roundNo, today)) => {
    const r = readMeeting(text, record, roundNo, today, undefined, day)
    setRead(r)
    setMet(day)
    setHad(record.sales?.interests ?? [])
    const on = r.asks.filter((d) => asksSet[d] ?? r.promised.length + r.dated.length === 0)
    setAsks(on)
    if (round === 1 && !touched.interests) setInterests([...new Set([...(record.sales?.interests ?? []), ...interestsFromIssues(r.analysis.issues)])])
    if (touched.next) return
    // 들은 말에 다음 약속이 있으면 그것 · 이미 잡아 둔 다음 미팅이 있으면 그대로 · 없으면 기본 글
    if (r.next) {
      setNext(r.next.text)
      setDue(r.next.date)
      return
    }
    const docs = [...r.promised.map((d) => d.name), ...on].slice(0, 3).join(' · ')
    setNext(round === 3 ? '계약 조건 회신 확인' : `${round + 1}차 미팅 준비${docs ? ` — 자료 받기: ${docs}` : ''}`)
    setDue(r.promised.map((d) => d.due).filter(Boolean).sort()[0] ?? addDays(today, 3))
  }
  const save = async () => {
    if (!read || saving) return
    setSaving(true)
    // D-218: 단계가 옮겨 가도 이 차수에 머문다 — 예전엔 주소에 차수가 없으면(영업 보드 · 오늘 약속에서 들어오면) 1차 저장과 함께
    // 단계가 '1차 미팅 완료' 가 되며 화면이 2차로 넘어가, 저장 뒤 마무리 카드(요청 자료 · 카톡 · 전화)가 한 번도 보이지 않았다
    onPinRound()
    const promised = await onRecord(
      {
        round,
        roundNo,
        text,
        asks,
        heard: heardOn,
        replace: replaceOn,
        docs: docsOn,
        // 잡아 둔 약속을 건드리지 않았으면 저장하는 순간의 약속 그대로(그사이 고친 약속을 덮지 않는다)
        next: read.next?.from === 'kept' && !touched.next ? null : { text: next.trim(), date: due },
        met,
        move,
        ...(round === 1 ? { interests: { base: had, picked: interests } } : {}),
      },
      `${roundNo}차 미팅을 기록했습니다${canMove && move ? ` · ${josa(targetLabel, '으로/로')} 옮김` : ''}`,
    )
    setSaving(false)
    // D-120: 저장이 된 뒤에만 비운다 — 실패하면 적은 메모가 그대로 남는다
    if (promised) {
      writeDraft(record.id, round, '')
      setTouched({ next: false, interests: false })
      setAsksSet({})
      const docs = [...promised, ...asks]
      setWrap({
        // 감사 인사는 한 번만 — 자료 요청 쪽의 인사 줄은 뺀다
        // D-167: 카톡 인사 문구는 숨기고 받을 자료 요청만(대표: 요청 자료는 있으면 좋다)
        kakao: SALES_SIMPLE.showKakao
          ? [read.analysis.kakao, docs.length > 0 ? docRequestText(record, docs, false) : ''].filter(Boolean).join('\n\n')
          : docs.length > 0 ? docRequestText(record, docs, true) : '',
        phone: record.contactPhone.trim() || record.companyPhone.trim(),
        nextAction: next.trim(),
        due,
        moved: canMove && move ? targetLabel : null,
        promised,
        asks,
      })
      setSent({ busy: false, done: '' })
      setTextState('')
      setRead(null)
      setMet('')
      resetChecks()
    }
  }
  const resetChecks = () => {
    setHeardOn(true)
    setReplaceOn(false)
    setDocsOn(null)
  }
  const [sent, setSent] = useState<{ busy: boolean; done: string }>({ busy: false, done: '' })
  const markSent = async (docs: string[]) => {
    if (sent.busy || sent.done) return
    setSent({ busy: true, done: '' })
    const done = await onSent(docs)
    setSent({ busy: false, done: done || '' })
  }

  const result = read?.analysis ?? null
  /** 지금 켜 둔 대로 저장하면 받을 자료 */
  const docsNow = read ? [...(docsOn ? read.promised.map((d) => d.name) : []), ...asks] : []
  const pickDue = (v: string) => {
    setDue(v)
    setTouched((t) => ({ ...t, next: true }))
  }
  const check = (on: boolean, set: (v: boolean) => void, testId: string, label: ReactNode) => (
    <label className="t-sub flex min-h-10 cursor-pointer items-center gap-2 text-slate-700">
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} data-testid={testId} className="size-5 shrink-0 accent-brand-600" />
      <span className="min-w-0 break-keep">{label}</span>
    </label>
  )

  if (wrap) {
    return (
      <section aria-label="미팅 마무리" data-testid="meeting-wrapup" className="flex flex-col gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="t-section flex items-center gap-2 text-slate-900">
          <Check aria-hidden="true" className="size-5 text-success-600" />
          {roundNo}차 미팅을 기록했습니다
        </h2>
        <p className="t-sub break-keep text-slate-600">
          {[wrap.moved ? `영업 단계 → ${wrap.moved}` : '', wrap.promised.length > 0 ? `요청한 서류 ${wrap.promised.length}가지` : '', wrap.nextAction ? `다음 약속 ${wrap.due} · ${wrap.nextAction}` : ''].filter(Boolean).join(' · ')}
        </p>
        <div className="rounded-(--radius-control) border border-slate-200 bg-white p-3">
          {wrap.kakao !== '' && (
            <>
              <p className="t-sub font-semibold text-slate-700">{SALES_SIMPLE.showKakao ? `보낼 카톡 — 감사 인사${wrap.kakao.includes('자료') ? ' · 받을 자료' : ''}를 한 번에` : `요청 자료 — ${[wrap.promised.length > 0 ? '보내 주시기로 한 것' : '', wrap.asks.length > 0 ? '부탁할 것' : ''].filter(Boolean).join(' · ')}`}</p>
              <pre data-testid="wrapup-kakao" className="t-sub mt-1.5 font-[inherit] break-keep whitespace-pre-wrap text-slate-700">{wrap.kakao}</pre>
            </>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {wrap.kakao !== '' && <ShareTextButton text={wrap.kakao} />}
            {wrap.kakao !== '' && <CopyButton text={wrap.kakao} />}
            {/* 보내 주시기로 한 서류는 저장할 때 이미 '요청한 서류' 로 적었다 — 새로 부탁한 것만 보낸 뒤에 */}
            {wrap.asks.length > 0 && !sent.done && (
              <Button variant="secondary" size="sm" onClick={() => void markSent(wrap.asks)} disabled={sent.busy} data-testid="wrapup-sent">
                {sent.busy ? '적는 중…' : '보냈어요'}
              </Button>
            )}
            {wrap.phone && (
              <a href={`tel:${wrap.phone.replace(/[^0-9+]/g, '')}`} onClick={() => noteCall(record.id)} className={LINK_BUTTON.secondary}>
                <Phone aria-hidden="true" className="size-4" />
                전화 {wrap.phone}
              </a>
            )}
          </div>
        </div>
        {sent.done && <p role="status" data-testid="wrapup-sent-done" className="t-sub break-keep text-slate-600">{sent.done}</p>}
        <p className="t-meta break-keep text-slate-500">다음 약속 날짜는 위 '다음 약속' 의 [고치기] 에서 바꿀 수 있습니다.</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setWrap(null)}>
            기록 하나 더
          </Button>
          {/* D-126: 2차 뒤에는 제안서 · 견적, 3차 뒤에는 계약 준비로 바로 — 예전엔 3차 기록 뒤 갈 곳이 없었다 */}
          {/* D-617 외부 구독 고객에게는 상품·제안 화면이 없다 */}
          {round >= 2 && !customer && (
            <Link to={`/sales/proposal?client=${record.id}`} data-testid="wrapup-proposal" className={LINK_BUTTON.primary}>
              {round === 2 ? '제안서 · 견적 만들기' : '계약 준비 · 계약 완료로'}
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          )}
          {/* D-1012 구독 계정 — 상담 뒤에는 제안서 한 장, 클로징 뒤에는 계약 완료 창 */}
          {customer && onOffer && round < 3 && (
            <Button variant="primary" size="sm" onClick={onOffer} data-testid="wrapup-offer">
              제안서 만들기
            </Button>
          )}
          {customer && round === 3 && salesStageOf(record) !== 'contracted' && (
            <Link to={`/ops/clients/${record.id}?contract=1`} data-testid="wrapup-contract" className={LINK_BUTTON.primary}>
              계약 완료 창 열기
              <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          )}
          {round < 3 && (
            <Button variant="secondary" size="sm" onClick={onNextRound} data-testid="wrapup-next">
              {round + 1}차 미팅 준비 보기
            </Button>
          )}
        </div>
      </section>
    )
  }

  return (
    <section aria-label="미팅 기록" data-testid="meeting-recorder" className="flex flex-col gap-3 rounded-(--radius-panel) border border-slate-200 bg-white p-4 sm:p-5">
      <HintTip tip={hintFor('미팅 기록')} label={`${roundNo}차 미팅 기록`}>
        <h2 className="t-section flex items-center gap-2 text-slate-900">
          <NotebookPen aria-hidden="true" className="size-5 text-brand-600" />
          {roundNo}차 미팅 기록
        </h2>
      </HintTip>
      <label className="block text-[0.875rem] text-slate-500">
        미팅에서 나온 말 · 메모
        <textarea
          value={text}
          rows={4}
          readOnly={saving}
          onChange={(e) => {
            setText(e.target.value)
            // 말이 바뀌면 앞 말에서 켜고 끈 것은 처음으로(다른 말에 그대로 적용되지 않게)
            setRead(null)
            resetChecks()
          }}
          placeholder="예) 직원 12명. 가지급금 정리는 관심 있는데 비용이 부담된다. 재무제표는 금요일까지 보내 주시기로. 다음 주 수요일 10시에 2차 미팅"
          className={inputClass}
        />
      </label>
      <div className="flex justify-end">
        <Button variant="secondary" size="sm" data-guide="fn-meeting-memo" onClick={() => analyze()} disabled={text.trim() === '' || saving}>
          메모 정리하기
        </Button>
      </div>
      {read && result && (
        <div data-testid="meeting-analysis" className="flex flex-col gap-3 rounded-(--radius-control) border border-slate-200 bg-slate-50 p-3.5">
          <p className="t-body break-keep text-slate-800">{result.summary}</p>
          <label className="t-sub flex min-h-10 flex-wrap items-center gap-2 text-slate-600">
            미팅한 날
            <input
              type="date"
              value={met}
              max={today}
              onChange={(e) => e.target.value && e.target.value <= today && analyze(e.target.value)}
              data-testid="meeting-met"
              className="t-sub h-10 rounded-(--radius-control) border border-slate-300 bg-white px-2 text-slate-700"
            />
          </label>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div>
              <dt className="t-meta font-semibold text-slate-500">반응</dt>
              <dd className="t-sub font-semibold text-slate-800">{result.reaction}</dd>
            </div>
            <div>
              <dt className="t-meta font-semibold text-slate-500">망설이는 이유</dt>
              <dd className="t-sub text-slate-700">{result.hesitant.join(' · ') || '없음'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="t-meta font-semibold text-slate-500">나온 주제</dt>
              <dd className="mt-1"><PillList items={result.issues} /></dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="t-meta font-semibold text-slate-500">다음에 받을 자료</dt>
              <dd className="mt-1">{docsNow.length > 0 ? <PillList items={docsNow} /> : <span className="t-sub text-slate-500">더 받을 자료 없음</span>}</dd>
              {read.had.length > 0 && <dd data-testid="meeting-docs-had" className="t-meta mt-1 break-keep text-slate-500">이미 받은 자료는 뺐습니다 — {read.had.join(' · ')}</dd>}
              {read.asked.length > 0 && <dd data-testid="meeting-docs-asked" className="t-meta mt-1 break-keep text-slate-500">이미 부탁해 둔 자료는 뺐습니다 — {read.asked.join(' · ')}</dd>}
            </div>
          </dl>
          {/* D-126: 카톡 문구는 저장 뒤 마무리 카드에서 한 번만 — 여기서는 방향만, 접어서 */}
          <Disclosure title="다음 미팅 방향" hint="누르면 펼쳐집니다">
            <p className="t-sub break-keep whitespace-pre-line text-slate-700">{result.strategy}</p>
          </Disclosure>
          {(SALES_SIMPLE.showKakao || docsNow.length > 0) && (
            <p className="t-meta break-keep text-slate-500">저장하면 {[SALES_SIMPLE.showKakao ? '감사 카톡' : '', docsNow.length > 0 ? '자료 요청 카톡' : ''].filter(Boolean).join(' · ')} 문구가 한 번에 나옵니다.</p>
          )}
          {read.words.length > 0 &&
            check(heardOn, setHeardOn, 'meeting-heard', <>업체 정보에도 적기 — <strong className="font-semibold">{read.words.slice(0, 4).join(' · ')}</strong>{read.words.length > 4 ? ` 외 ${read.words.length - 4}가지` : ''}</>)}
          {read.replaces.length > 0 &&
            check(replaceOn, setReplaceOn, 'meeting-replace', <>서류에서 확인한 값 바꾸기 — <strong className="font-semibold">{read.replaces.join(' · ')}</strong> · 맞으면 켜 주세요</>)}
          {heardDocs.length > 0 &&
            check(docsOn, setDocsOn, 'meeting-promised', <>보내 주시기로 한 서류로 적기 — <strong className="font-semibold">{heardDocs.map((d) => `${d.name}${d.due ? `(${apptMd(d.due)}까지)` : ''}`).join(' · ')}</strong>{heardDocs.every((d) => d.sure) ? '' : ' · 맞으면 켜 주세요'}</>)}
          {round === 1 && (
            <fieldset data-testid="meeting-interests" className="rounded-(--radius-control) border border-brand-200 bg-white p-3">
              {/* float: 글이 두 줄이 되어도 테두리 위에 겹치지 않게 */}
              <legend className="t-sub float-left w-full font-semibold break-keep text-slate-800">이 회사 관심사 — 1차 미팅에서 확인한 것</legend>
              <p className="t-meta clear-both pt-1 break-keep text-slate-500">메모에 나온 주제와 미리 적어 둔 주제를 켜 두었습니다. 맞는 것만 남기세요. 저장하면 영업 보드 · 제안 · 작업실 도구 추천에 쓰입니다.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[...new Set([...SALES_INTERESTS, ...(record.sales?.interests ?? []), ...interestsFromIssues(result.issues)])].map((x) => {
                  const on = interests.includes(x)
                  return (
                    <button
                      key={x}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setTouched((t) => ({ ...t, interests: true }))
                        setInterests((cur) => (on ? cur.filter((v) => v !== x) : [...cur, x]))
                      }}
                      className={`tap t-meta rounded-full border px-2.5 py-1 font-medium ${on ? 'border-brand-400 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}
                    >
                      {on && <Check aria-hidden="true" className="mr-0.5 inline size-3.5" />}
                      {x}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          )}
          {read.asks.length > 0 && (
            <fieldset data-testid="meeting-doc-slots" className="rounded-(--radius-control) border border-slate-200 bg-white p-3">
              <legend className="t-sub float-left w-full font-semibold break-keep text-slate-700">{read.promised.length > 0 ? '더 부탁할 자료가 있으면 켜세요' : '부탁할 자료 — 요청 문구에 들어가요'}</legend>
              <div className="clear-both flex flex-col gap-1.5 pt-1.5">
                {read.asks.map((d) => (
                  <label key={d} className="t-sub flex min-h-10 cursor-pointer items-center gap-2 text-slate-700 sm:min-h-8">
                    <input
                      type="checkbox"
                      checked={asks.includes(d)}
                      onChange={(e) => {
                        const on = e.target.checked
                        setAsks((cur) => (on ? [...cur, d] : cur.filter((x) => x !== d)))
                        setAsksSet((cur) => ({ ...cur, [d]: on }))
                      }}
                      className="size-4 accent-brand-600"
                    />
                    {d}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem]">
            <label className="block text-[0.875rem] text-slate-500">
              다음 약속{read.next && !touched.next ? (read.next.from === 'said' ? ' — 들은 말에서 읽었어요' : ' — 이미 잡아 둔 약속') : ''}
              <input
                value={next}
                aria-label="다음 약속"
                onChange={(e) => {
                  setNext(e.target.value)
                  setTouched((t) => ({ ...t, next: true }))
                }}
                className={inputClass}
              />
            </label>
            <label className="block text-[0.875rem] text-slate-500">
              날짜
              <input type="date" value={due} onChange={(e) => pickDue(e.target.value)} className={inputClass} />
            </label>
          </div>
          {read.alt && !touched.next && (
            <button
              type="button"
              data-testid="meeting-next-alt"
              onClick={() => {
                if (!read.alt) return
                setNext(read.alt.text)
                setDue(read.alt.date)
                setTouched((t) => ({ ...t, next: true }))
              }}
              className="tap t-sub -mt-1 min-h-10 self-start text-left font-semibold break-keep text-brand-700 hover:underline"
            >
              들은 말의 약속으로 바꾸기 — {friendlyDate(read.alt.date)} {read.alt.text}
            </button>
          )}
          {/* D-126: 다른 곳(다음 약속)과 같은 빠른 날짜 단추 */}
          <div className="-mt-1 flex flex-wrap gap-1.5" aria-label="날짜 빨리 고르기">
            {NEXT_QUICK_DAYS.map((q) => {
              const v = addDays(today, q.days)
              const on = due === v
              return (
                <button key={q.label} type="button" aria-pressed={on} onClick={() => pickDue(v)} className={`tap rounded-full border px-3 py-1.5 t-meta font-medium ${on ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`}>
                  {q.label}
                </button>
              )
            })}
          </div>
          {canMove && (
            <label className="t-sub flex items-center gap-2 text-slate-700">
              <input type="checkbox" checked={move} onChange={(e) => setMove(e.target.checked)} className="size-4 accent-brand-600" />
              {/* D-218: '3차 클로징로' → '3차 클로징으로' — 받침에 맞는 조사 */}
              <span>
                영업 단계를 <strong className="font-semibold">{targetLabel}</strong>
                {particle(targetLabel, '으로/로')} 옮기기
              </span>
            </label>
          )}
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => void save()} disabled={saving}>
              {saving ? '저장 중…' : '기록 저장'}
            </Button>
          </div>
        </div>
      )}
      <p className="t-meta break-keep text-slate-400">메모 속 낱말로 나눈 것입니다. 실제 뜻은 다시 확인하세요.</p>
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* 화면                                                                 */
/* ------------------------------------------------------------------ */

function MeetingContent({ workspaceId }: { workspaceId: string | null }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { showToast } = useToast()
  const userId = useContext(AuthContext)?.session?.user.id ?? null
  const today = todayLocalDate()
  const [params, setParams] = useSearchParams()
  const [records, setRecords] = useState<ClientOpsRecord[]>([])
  // SYNC-6 업체 저장이 끝나면(합쳐 저장 · 같은 칸을 고른 뒤 포함) — 미팅 준비도 그 판으로(막혀 다시 읽은 화면이 고른 값을 바로 보이게)
  useClientSaveNews(setRecords)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (quiet = false) => {
    try {
      // D-120: 저장 실패 뒤 다시 읽을 때는 화면을 비우지 않는다(적던 칸이 사라지지 않게)
      if (!quiet) setLoading(true)
      setRecords(await listClients(workspaceId))
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '업체 목록을 불러오지 못했습니다.')
    } finally {
      if (!quiet) setLoading(false)
    }
  }, [workspaceId])
  useEffect(() => {
    void load()
  }, [load])

  // 고르는 칸 — 영업 흐름 순서(잠재 → 클로징), 계약 · 보류 · 이탈은 뒤로
  const live = useMemo(() => records.filter((r) => r.archivedAt === null), [records])
  const grouped = useMemo(
    () => SALES_STAGE_ORDER.map((st) => ({ st, list: live.filter((r) => salesStageOf(r) === st).sort((a, b) => a.companyName.localeCompare(b.companyName, 'ko')) })).filter((g) => g.list.length > 0),
    [live],
  )
  const firstPick = grouped.find((g) => g.st === 'm1sched')?.list[0] ?? grouped[0]?.list[0] ?? null
  const clientId = params.get('client') ?? firstPick?.id ?? ''
  const record = live.find((r) => r.id === clientId) ?? null
  const stage: SalesStage = record ? salesStageOf(record) : 'lead'
  // 차수 — 고르지 않았으면 단계로 정한다(잠재 고객은 첫 연락부터)
  const rp = params.get('round')
  // D-167: '첫 연락' 차수를 숨기면 잠재고객도 1차 미팅부터(예전 주소 round=0 도 1차로)
  // D-124: 지금 기록할 수 있는 차수 — 그보다 뒤는 미리 보기. D-218: 이미 남긴 미팅 기록까지 본다(2차를 기록하면 다음은 클로징)
  const liveRound: Round = record ? liveRoundOf(record) : 1
  // D-218: 미팅 기록을 저장하는 그 차수에 머문다 — 주소 바꾸기는 기록 저장과 따로 그려져, 그 사이 단계가 옮겨 간 기록으로
  // 차수를 다시 셈하면 기록 칸이 새로 그려지며 마무리 카드가 사라졌다. 화면 상태로 붙잡아 저장과 같은 차례에 그린다
  const [pin, setPin] = useState<{ id: string; round: Round } | null>(null)
  const pinned = pin && record && pin.id === record.id ? pin.round : null
  const round: Round = (rp === '0' && SALES_SIMPLE.showFirstContact) || rp === '1' || rp === '2' || rp === '3' ? (Number(rp) as Round) : pinned ?? (stage === 'lead' && SALES_SIMPLE.showFirstContact ? 0 : liveRound)
  const closingN = record ? closingRoundOf(record) : 3
  const ahead = round > liveRound
  // D-1112 계약한 고객은 차수(1 · 2 · 3차 · 클로징)가 아니라 만나서 여쭐 것부터 — 추가 계약 이야기면 차수를 눌러 연다
  const signed = record !== null && contractStageOf(record.status) === 'signed'
  const care = signed && rp === null && pinned === null
  const [savedPrepMode, setPrepModeState] = useState<'cretop' | 'direct'>(readPrepMode)
  // D-617 외부 구독 고객은 크레탑(전문 모듈 · D-562)이 닫혀 있다 — 1차 준비는 '항목만 바로 고르기' 하나
  const customer = useCustomerAudience()
  const prepMode = customer ? 'direct' : savedPrepMode
  // D-1012 구독 계정에는 상품·제안 화면이 없다 — 제안서 한 장을 여기서 만든다
  const canResult = useViewingPilot() === null
  const askFacts = useAskFacts({ workspaceId, userId, today, onSaved: (saved) => setRecords((list) => list.map((r) => (r.id === saved.id ? saved : r))), onPicks: (id) => navigate(`/ops/clients/${id}?tab=smart`) })
  const offer = useOfferSheet({ workspaceId, userId, onSaved: (saved) => setRecords((list) => list.map((r) => (r.id === saved.id ? saved : r))) })
  const setPrepMode = (m: 'cretop' | 'direct') => {
    setPrepModeState(m)
    try {
      localStorage.setItem(PREP_MODE_KEY, m)
    } catch {
      /* 저장 못 해도 이번 화면에는 적용 */
    }
  }

  // D-124: 업체를 바꾸면 기록을 남긴다 — 뒤로가기로 앞 업체에 돌아온다(예전엔 한 번에 영업 관리 밖으로 나갔다)
  const pick = (id: string) => setParams((p) => { const n = new URLSearchParams(p); n.set('client', id); n.delete('round'); return n })
  const backToCare = () => setParams((p) => { const n = new URLSearchParams(p); n.delete('round'); return n }, { replace: true })
  const setRound = (r: Round) => setParams((p) => { const n = new URLSearchParams(p); if (record) n.set('client', record.id); n.set('round', String(r)); return n }, { replace: true })

  // D-1010 '먼저 볼 전략' · '핵심 이슈' 도 맞춤 추천과 같은 판정으로(읽는 동안은 관심사만으로)
  const judged = useJudgedOffers(record, today)
  const item = useMemo(() => (record ? toEngineItem(record, new Date(`${today}T00:00:00`), judged ?? []) : null), [record, today, judged])
  const score = item ? scoreLead(item) : 0
  const tier = scoreTier(score)
  const theme = item ? MEETING_THEMES[detectTheme(item)] : null
  /** 계약한 고객에게 이번에 이야기해 볼 것 — 맞춤 추천 카드의 머리글 둘까지(구독 고객은 판정 대신 내 기록에서) */
  const careOffers = useMemo(() => {
    if (!care || !item) return []
    // D-1129 구독 고객은 판정이 닫혀 있다 — 내 고객들이 이어서 하신 일에서
    if (customer) return record ? nextFor(record, records) : []
    const names = new Map(recommendedStrategiesFor(item).map((st) => [st.id, st.name]))
    return [...(judged ?? [])]
      .sort((a, b) => b.score - a.score)
      .map((j) => ({ name: j.pkg || (names.get(j.strat) ?? ''), why: j.why }))
      .filter((o) => o.name)
      .slice(0, 2)
  }, [care, item, judged, customer, record, records])

  const [book] = useState(() => savedBook<ClientOpsRecord>())
  /** 저장 — 됐으면 true. 실패하면 알리고 저장된 내용으로 조용히 다시 읽는다 */
  const persist = async (next: ClientOpsRecord, msg: string): Promise<boolean> => {
    if (next === record) {
      showToast(msg)
      return true
    }
    const prev = records.find((r) => r.id === next.id)
    if (prev) book.start(prev)
    setRecords((list) => list.map((r) => (r.id === next.id ? next : r)))
    try {
      const saved = await saveClient(next)
      book.done(saved)
      setRecords((list) => list.map((r) => (r === next ? saved : r))) // D-125: 그 사이 더 새로 고친 것이 있으면 늦게 온 응답으로 덮지 않는다
      showToast(msg)
      return true
    } catch (cause) {
      // D-218: 저장이 안 됐으면 화면도 저장 전으로 — 예전엔 다시 읽기마저 실패하면(인터넷 끊김) 저장 안 된 미팅 기록 · 단계가
      // 저장된 것처럼 남고, 다시 누르면 같은 미팅 기록이 두 번 쌓였다
      // 연달아 고친 것이 모두 실패하면 '저장 안 된 첫 번째' 가 아니라 마지막으로 저장된 기록으로
      const back = book.back(next.id) ?? prev
      if (back) setRecords((list) => list.map((r) => (r === next ? back : r)))
      showToast(saveFailMessage(cause))
      void load(true)
      return false
    }
  }

  /** D-1016 미팅 기록 — 화면이 들고 있던 기록이 아니라 그 순간 저장된 판 위에(그사이 올라온 서류 · 다른 기기에서 고친 칸을 덮지 않게) */
  const recordMeeting = async (input: MeetingInput, msg: string): Promise<string[] | null> => {
    if (!record) return null
    try {
      const r = await saveMeetingRecord({ workspaceId, userId, clientId: record.id, input, today })
      setRecords((list) => list.map((x) => (x.id === r.record.id ? r.record : x)))
      showToast(`${msg}${r.promised.length > 0 ? ` · 요청한 서류 ${r.promised.length}가지` : ''}.`)
      return r.promised
    } catch (cause) {
      showToast(saveFailMessage(cause))
      void load(true)
      return null
    }
  }
  /** 자료 요청 문구를 보냈다 — 업체 화면 요청 문구 [보냈어요] 와 한 길('요청한 서류' · 3일 뒤 받았는지 확인) */
  const markAsked = async (rec: ClientOpsRecord, docs: string[]): Promise<string | false> => {
    const latest = { current: records.find((x) => x.id === rec.id) ?? rec }
    const r = await recordRequestSent({
      title: '미팅 뒤 자료 요청',
      text: docs.map((d, i) => `${i + 1}. ${d}`).join('\n'),
      today,
      due: addDays(today, 3),
      nowIso: nowIso(),
      newId: generateId(),
      dedupe: true,
      current: () => latest.current,
      commit: async (nextRec) => {
        const saved = await saveClient(nextRec)
        latest.current = saved
        setRecords((list) => list.map((x) => (x.id === saved.id ? saved : x)))
        return true
      },
      createTodo: (content, dueDate) => createJournalEntry(workspaceId, userId, { entryType: 'follow_up', entryDate: today, content, clientId: rec.id, dueDate }),
    }).catch(() => false as const)
    if (!r) showToast('적지 못했어요 — 다시 눌러 주세요')
    return r
  }

  /** 크레탑 분석 → 이 업체 기록에 (빈 칸 채우기 · 추천 전략 · 도구 결과). 분석 이력은 작업대가 이미 남겼다 */
  const applyCretop = async (rec: ClientOpsRecord, ui: CretopMiniUi, selected: string[], msg: string): Promise<boolean> => {
    try {
      const r = await (await import('../../services/salesIntake')).registerFromCretop({ workspaceId, ui, existing: rec, selected, saveHistory: false })
      setRecords((list) => list.map((x) => (x.id === r.record.id ? r.record : x)))
      showToast(`${msg}${r.filled.length > 0 ? ` — 채운 칸: ${r.filled.join(' · ')}` : ''}`)
      return true
    } catch (cause) {
      showToast(cause instanceof Error ? `업체에 반영하지 못했습니다 — ${cause.message}` : '업체에 반영하지 못했습니다.')
      return false
    }
  }

  // D-650 머리의 'AI로 미팅 질문 다듬기 · 준비 중' 자리 단추(D-142)를 뺐다 — 맨 위 가장 눈에 띄는 보라 단추가 '준비 중' 알림만 띄웠다.
  // 미팅 질문 · 대본은 지금 [말하기 대본](판정 그대로)으로 쓴다. AI 로 다듬기가 실제로 붙을 때 이 자리(ScreenTitle actions)에 다시 둔다.
  return (
    <div className="flex flex-col gap-4">
      <ScreenTitle
        title="영업 관리"
        sub={`${today} · 미팅 준비 — 1차는 ${customer ? '물어볼 항목 고르기' : '크레탑 분석기 또는 항목 바로 고르기'}, 2차부터 앞 미팅 메모 · ${customer ? '제안서' : '이어서 물을 것'}`}
      />
      {/* D-1112 계약한 고객에게는 '영업 순서 2/3 · 다음: 상품·제안' 을 그리지 않는다(누군지 읽기 전에도 — 떴다 사라지지 않게) */}
      <SalesTabs part={care || (loading && rp === null && params.get('client') !== null) ? 'tabs' : 'all'} />

      {error && live.length > 0 && (
        <p role="alert" className="rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-[0.9375rem] text-danger-700">
          {error}
        </p>
      )}

      {loading ? (
        <p className="t-sub text-slate-500">불러오는 중…</p>
      ) : error && live.length === 0 ? (
        // D-1068 못 읽은 것을 '업체가 없습니다' 라고 하지 않는다
        <LoadFailed onRetry={() => void load()} />
      ) : live.length === 0 ? (
        <div className="rounded-(--radius-panel) border border-slate-200 bg-white px-5 py-12 text-center">
          <Presentation aria-hidden="true" className="mx-auto size-9 text-brand-400" />
          <p className="mt-3 text-[1.2rem] font-bold text-slate-900">미팅을 준비할 업체가 없습니다</p>
          <p className="mx-auto mt-2 max-w-xl text-[1rem] break-keep text-slate-600">영업 보드에서 새 잠재고객을 등록하면 여기서 대본을 준비합니다.</p>
          <Link to="/sales/board" className="mt-5 inline-flex font-semibold text-brand-700 hover:underline">영업 보드로 →</Link>
        </div>
      ) : (
        <>
          {/* D-698 토스처럼 — 입력 상자 대신 고르기 줄(오른쪽 ▾ · 회색 테두리 하나) */}
          <label className="relative flex max-w-xl flex-col gap-1 text-[0.875rem] text-slate-500">
            고객
            <select value={record?.id ?? ''} onChange={(e) => pick(e.target.value)} aria-label="미팅 준비할 고객" className={`${inputClass} !mt-0 cursor-pointer appearance-none !border-slate-200 pr-9 font-semibold text-slate-900 hover:bg-slate-50`}>
              {grouped.map((g) => (
                <optgroup key={g.st} label={g.st === 'closing' ? '클로징' : SALES_STAGE_LABEL[g.st]}>
                  {g.list.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.companyName}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 bottom-3.5 size-4 text-slate-400" />
          </label>
          {!record && clientId !== '' && (
            <p role="status" data-testid="client-missing" className="t-body rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 break-keep text-slate-800">
              이 업체를 찾을 수 없습니다 — 보관했거나 지운 업체일 수 있습니다. 위 칸에서 다른 업체를 골라 주세요.
            </p>
          )}

          {record && item && (
            <>
              {/* D-121: 요약 한 장 — 누구 · 어디까지 · 점수 · 다음 약속 */}
              <section aria-label="고객 요약" data-testid="meeting-summary" className="flex flex-col gap-2.5 rounded-(--radius-panel) border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <Link to={`/ops/clients/${record.id}`} state={fromState(location)} className="t-card inline-flex min-w-0 items-center gap-1 font-bold text-slate-900 [overflow-wrap:anywhere] hover:text-brand-700 hover:underline">
                    <span className="min-w-0">{record.companyName}</span>
                    <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                  </Link>
                  <StageBadge stage={stage} label={salesStageLabelOf(record)} />
                  <span className="ml-auto"><CallButton phone={record.contactPhone.trim() || record.companyPhone.trim()} name={record.companyName} clientId={record.id} /></span>
                  {/* D-123: 점수(64점) 대신 중요도 5단계 색 — 빨강 · 주황 · 노랑 · 초록 · 파랑 */}
                  {!care && <LeadLevel tier={tier.key} score={score} withHint booked={record.nextActionDueDate >= today && isMeetingAppt(record.nextAction)} />}
                  {theme && !care && <span className="t-sub text-slate-500">미팅 테마 · {theme.label}</span>}
                </div>
                {/* D-1014 신청하며 남긴 말 · 대표 고민 — 질문을 고르기 전에 먼저 읽는다 */}
                {record.sales && <FromLine from={referredBy(record, referIndex(records))?.label} />}
                <FromPostLine code={record.sales?.postCode} workspaceId={workspaceId} />
                <LeftWordsLine record={record} />
                {/* D-1123 아직 모르는 회사 정보 — 만나기 전에 한 통으로 */}
                {!care && askFacts.enabled && blankFactCount(record) > 0 && (
                  <p className="t-sub flex flex-wrap items-center gap-x-2 break-keep text-slate-700" data-testid="meeting-blank">
                    아직 모르는 회사 정보 {blankFactCount(record)}가지
                    <button type="button" onClick={() => askFacts.open(record)} className="tap inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline" data-testid="meeting-ask" data-guide="fn-ask-facts">
                      만나기 전에 여쭤보기
                    </button>
                  </p>
                )}
                {/* D-1118 지난번에 왜 멈췄는지 — 같은 이야기로 다시 멈추지 않게 */}
                {!care && <StopWhyLine record={record} onOffer={customer ? () => offer.open(record) : undefined} />}
                {/* D-508 이 업체 맞춤 추천 판정 그대로 만든 말하기 대본(미팅 순서 · 제안마다 '고객에게 이렇게 말하세요') */}
                {care ? null : customer ? (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Button variant="secondary" onClick={() => offer.open(record)} data-testid="meeting-offer" data-guide="fn-offer-sheet">
                      <FileText aria-hidden="true" className="size-4" /> {savedOfferLine(record) ? '제안서 보기' : '제안서 만들기'}
                    </Button>
                    {savedOfferLine(record) && <span className="t-sub min-w-0 break-keep text-slate-600">{savedOfferLine(record)}</span>}
                  </div>
                ) : (
                <Link to={`/ops/clients/${record.id}?tab=smart&talk=1`} state={fromState(location)} data-testid="meeting-talk" className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start rounded-(--radius-control) border border-slate-200 bg-white px-3 font-semibold text-slate-800 hover:border-brand-400">
                  <MessageCircle aria-hidden="true" className="size-4" /> 판정 그대로 말하기 대본 — 미팅 순서 · 고객에게 이렇게 말하세요
                </Link>
                )}
                {/* D-1104 새 결산이 들어온 업체 — 만나면 숫자 이야기부터 */}
                {freshFinYear(record, today) > 0 && (
                  <Link to={`/ops/clients/${record.id}?fin=1`} state={fromState(location)} data-testid="meeting-fin" className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start font-semibold text-brand-700 hover:underline">
                    <Scale aria-hidden="true" className="size-4" /> {freshFinYear(record, today)}년 결산 — 지난해와 견줘 보기
                  </Link>
                )}
                {/* D-1137 만나서 같이 볼 종이 — 업무 화면을 그대로 돌려 보이지 않게 */}
                <Suspense fallback={null}>
                  <MeetPapersRow key={record.id} record={record} records={live} workspaceId={workspaceId} today={today} />
                </Suspense>
                <div className="border-t border-slate-100 pt-2.5">
                  {/* D-218: 업체를 바꾸면 새로 — 예전엔 열어 둔 고치기 창이 앞 업체의 글 · 날짜를 다음 업체로 가져갔다 */}
                  <NextStepEditor key={record.id} record={record} today={today} onSave={(n, m) => persist(n, m)} onResult={canResult && apptDue(record.nextActionDueDate, record.nextAction, today, minutesNow(new Date())) ? () => navigate(apptPath(record.id)) : undefined} />
                </div>
              </section>

              {/* 영업 흐름 — 한 줄로 접어 둔다(펼치면 걸음 · 할 일 · 작업실 도구). D-167: 숨김(대표: 오히려 헷갈린다) */}
              {SALES_SIMPLE.showJourney && <Suspense fallback={null}><SalesJourneyCard
                record={record}
                today={today}
                foldable
                onPathChange={(path) => void persist(withSalesPath(record, path), path ? '계약 경로를 정했습니다.' : '계약 경로를 비웠습니다.')}
              /></Suspense>}

              {care && (
                <Suspense fallback={<p role="status" className="t-sub py-3 text-slate-500">여는 중…</p>}>
                  <MeetingCare key={record.id} record={record} workspaceId={workspaceId} today={today} offers={careOffers} onRounds={() => setRound(2)} onSave={persist} talk={!customer} onOffer={customer ? () => offer.open(record) : undefined}>
                    <MeetingStories record={record} today={today} onSave={persist} />
                  </MeetingCare>
                </Suspense>
              )}
              {signed && !care && (
                <button type="button" onClick={backToCare} data-testid="care-back" className="tap t-sub min-h-10 self-start font-semibold text-brand-700 underline decoration-slate-300 underline-offset-4 hover:decoration-current">
                  계약한 고객 만나기 준비로
                </button>
              )}

              {/* 차수 고르기 */}
              {!care && <div role="group" aria-label="미팅 차수" data-testid="meeting-rounds" className={`grid ${ROUNDS.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} gap-1 rounded-(--radius-control) border border-slate-200 bg-white p-1 sm:inline-flex sm:self-start`}>
                {ROUNDS.map((r) => ({ ...r, label: r.key === 3 ? `${closingN}차 클로징` : r.label })).map((r) => (
                  <button
                    key={r.key}
                    type="button"
                    aria-pressed={round === r.key}
                    data-ahead={r.key > liveRound ? '1' : undefined}
                    onClick={() => setRound(r.key)}
                    className={`tap rounded-[8px] px-2 py-2 text-[0.875rem] font-semibold break-keep sm:px-4 ${round === r.key ? 'bg-brand-600 text-white' : r.key > liveRound ? 'text-slate-400 hover:bg-slate-50' : 'text-slate-600 hover:bg-slate-50'}`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>}

              {/* D-171: 클로징이 3차가 아닐 수도(4 · 5차) — 한 번 눌러 고른다. 단계는 그대로 '클로징' 하나 */}
              {!care && round === 3 && (
                <div role="radiogroup" aria-label="클로징 차수" data-testid="closing-round" className="flex flex-wrap items-center gap-1.5">
                  <span className="t-sub font-semibold text-slate-600">몇 차 미팅에서 클로징하나요?</span>
                  {CLOSING_ROUNDS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={closingN === n}
                      onClick={() => closingN !== n && void persist(withClosingRound(record, n), `클로징을 ${n}차 미팅으로 정했습니다.`)}
                      className={`tap t-sub min-h-10 rounded-full border px-3.5 font-semibold ${closingN === n ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700 hover:border-brand-400'}`}
                    >
                      {n}차
                    </button>
                  ))}
                </div>
              )}

              {/* D-124: 아직 오지 않은 차수는 미리 보기만 — 기록 · 회사 사정 칸은 그 미팅을 마친 뒤에 */}
              {!care && ahead && (
                <p data-testid="round-ahead" className="t-sub break-keep rounded-(--radius-control) border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-slate-600">
                  아직 {liveRound === 3 ? closingN : liveRound}차 미팅 단계입니다. {round === 3 ? closingN : round}차 미팅은 미리 보기만 — 기록은 그 미팅을 마친 뒤에 남깁니다.
                </p>
              )}

              {!care && round === 0 && <FirstContactPlan item={item} />}

              {/* D-126: 미팅 날이 됐으면(오늘 · 지남) 기록 칸이 분석기 한참 아래에 있다 — 한 번에 내려가는 단추 */}
              {/* D-218: 1차 미팅 예정이고 1차 기록이 아직 없을 때만 — 예전엔 '첫 연락' 같은 다른 약속 날에도 '오늘 1차 미팅' 이라고 떴다 */}
              {!care && round === 1 && !ahead && stage === 'm1sched' && !(record.sales?.meetings ?? []).some((m) => m.round === 1) && record.nextActionDueDate !== '' && record.nextActionDueDate <= today && (
                <button
                  type="button"
                  data-testid="meeting-jump-record"
                  onClick={() => document.querySelector('[data-testid="meeting-recorder"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="tap flex w-full items-center justify-between gap-3 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 text-left hover:bg-brand-100/60"
                >
                  <span className="t-body font-semibold text-slate-900">
                    {record.nextActionDueDate === today ? '오늘 1차 미팅' : '1차 미팅 날짜가 지났습니다'} — 미팅이 끝났으면 기록부터
                  </span>
                  <span className="t-sub inline-flex shrink-0 items-center gap-1 font-semibold text-brand-700">
                    기록 적기 <ChevronRight aria-hidden="true" className="size-4" />
                  </span>
                </button>
              )}
              {!care && round === 1 && (
                <>
                  {/* D-167: 1차 준비 방법 둘 — 크레탑 분석기로 · 크레탑 없이 항목만 바로 고르기(경험 많은 컨설턴트) */}
                  {!customer && <div role="radiogroup" aria-label="1차 미팅 준비 방법" data-testid="prep-mode" className="grid grid-cols-2 gap-1 rounded-(--radius-control) bg-slate-100 p-1 sm:inline-flex sm:self-start">
                    {([['cretop', '크레탑 분석기로'], ['direct', '항목만 바로 고르기']] as const).map(([k, label]) => (
                      <button key={k} type="button" role="radio" aria-checked={prepMode === k} onClick={() => setPrepMode(k)} className={`tap rounded-[8px] px-3 py-2 text-[0.875rem] font-semibold break-keep sm:px-4 ${prepMode === k ? 'bg-white text-slate-900 shadow-(--shadow-card)' : 'text-slate-500 hover:text-slate-800'}`}>
                        {label}
                      </button>
                    ))}
                  </div>}
                  {prepMode === 'direct' && <Suspense fallback={<p role="status" className="t-sub py-4 text-slate-500">여는 중…</p>}><DirectPickPanel record={record} onSave={(n, m) => persist(n, m)} /></Suspense>}
                  {/* D-121: 1차 미팅 준비 = 크레탑 분석기 그대로(단독 판매 부품) — 분석하면 이 업체에 바로 반영 */}
                  {prepMode === 'cretop' && <section aria-label="크레탑 분석기" data-testid="meeting-cretop" className="flex flex-col gap-2">
                    <HintTip tip={hintFor('크레탑 분석기')} label="크레탑 분석기">
                      <h2 className="t-section flex items-center gap-2 text-slate-900">
                        <ScanSearch aria-hidden="true" className="size-5 text-brand-600" />
                        크레탑 분석기
                        <span className="t-sub font-medium text-slate-500">· 1차 미팅 준비</span>
                      </h2>
                    </HintTip>
                    <ToolClientScope workspaceId={workspaceId} client={record}>
                      <Suspense fallback={<p role="status" className="t-sub py-6 text-center text-slate-500">크레탑 분석기를 여는 중…</p>}><CretopWorkbench
                        embedded
                        onAnalyzed={(ui) => {
                          // 다른 회사 보고서를 넣었으면 저절로 붙이지 않는다 — 맞으면 결과 막대의 '이 업체에 반영' 으로
                          if (!sameCompany(record, ui)) {
                            showToast(`${ui.companyInfo?.companyName || '이 보고서'} — ${josa(record.companyName, '과/와')} 다른 회사 같아 반영하지 않았습니다. 맞으면 '이 업체에 반영' 을 누르세요.`)
                            return
                          }
                          void applyCretop(record, ui, [], '크레탑 분석을 이 업체에 반영했습니다')
                        }}
                        attachSlot={(ui, selected) => (
                          <Button
                            variant="secondary"
                            size="sm"
                            data-testid="meeting-cretop-apply"
                            onClick={() => {
                              // D-218: 다른 회사 보고서면 한 번 더 묻는다 — 예전엔 이력에서 아무 회사 분석을 열어 눌러도 그 회사 사업자번호 · 대표자 · 주소가 이 업체 빈 칸에 들어갔다
                              if (!sameCompany(record, ui) && !window.confirm(`${ui.companyInfo?.companyName || '이 보고서'} 보고서는 ${josa(record.companyName, '과/와')} 다른 회사 같습니다.\n그래도 이 업체에 반영할까요? (빈 칸이 이 보고서 값으로 채워집니다)`)) return
                              void applyCretop(record, ui, selected, selected.length > 0 ? `고른 항목 ${selected.length}개를 이 업체에 반영했습니다` : '이 업체에 다시 반영했습니다')
                            }}
                          >
                            <Check aria-hidden="true" className="size-4" />
                            {selected.length > 0 ? `고른 항목 ${selected.length}개 반영` : '이 업체에 반영'}
                          </Button>
                        )}
                      /></Suspense>
                    </ToolClientScope>
                  </section>}
                  {/* D-167: 이야기할 지원사업은 1차 미팅에 같이 */}
                  <Suspense fallback={null}><MeetingGrantTalk workspaceId={workspaceId} record={record} today={today} /></Suspense>
                  <FirstMeetingScript item={item} />
                </>
              )}

              {!care && (round === 2 || round === 3) && <LaterRoundPlan record={record} item={item} round={round} onGoFirst={() => setRound(1)} onOffer={customer ? () => offer.open(record) : undefined} />}

              {!care && round !== 0 && !ahead && <Suspense fallback={null}><MeetingYearNews record={record} today={today} /></Suspense>}
              {/* D-1109 총회 철이면 — 임원 임기 · 보수 한도 · 배당 */}
              {!care && round !== 0 && !ahead && <Suspense fallback={null}><MeetingAgm record={record} today={today} /></Suspense>}
              {/* D-1110 곧 다시 신청할 인증 · 연차료 · 날짜를 모르는 인증 */}
              {!care && round !== 0 && !ahead && <Suspense fallback={null}><MeetingKeep record={record} today={today} /></Suspense>}
              {/* D-1108 직원이 늘면 새로 챙길 것 — 곧 넘거나 지금 해당되는 것만 */}
              {!care && round !== 0 && !ahead && <Suspense fallback={null}><MeetingStaff key={record.id} record={record} today={today} onSave={persist} /></Suspense>}

              {!care && round !== 0 && !ahead && <MeetingRecorder
                  key={`${record.id}-${round}`}
                  record={record}
                  round={round}
                  today={today}
                  onRecord={recordMeeting}
                  onSent={(docs) => markAsked(record, docs)}
                  // D-125: 저장하면 마무리 카드(카톡 · 전화 · 다음 약속) — 다음 차수로는 누를 때 간다
                  onNextRound={() => setRound((round + 1) as Round)}
                  onOffer={customer ? () => offer.open(record) : undefined}
                  onPinRound={() => {
                    if (params.get('round') === null) setPin({ id: record.id, round })
                  }}
                />}

              {/* D-123: 미팅에서 알게 된 것은 미팅 기록 바로 아래 — 크레탑을 보기도 전(맨 위)에는 알 수 없는 것들이었다 */}
              {!care && round !== 0 && !ahead && <ProfileEditor key={record.id} record={record} onSave={persist} />}

              {(record.sales?.meetings?.length ?? 0) > 0 && (
                <Disclosure title="지난 미팅 기록" hint={`${record.sales?.meetings?.length}건`}>
                  <ul className="flex flex-col gap-2.5">
                    {record.sales?.meetings?.map((m) => (
                      <li key={m.id} className="rounded-(--radius-control) border border-slate-200 bg-white p-3">
                        <p className="t-meta text-slate-500">
                          {[localDateOf(m.at), `${m.roundNo ?? m.round}차`, m.reaction].filter(Boolean).join(' · ')}
                        </p>
                        <p className="t-sub mt-1 break-keep whitespace-pre-line text-slate-700">{m.text}</p>
                        {m.issues.length > 0 && <div className="mt-1.5"><PillList items={m.issues} /></div>}
                      </li>
                    ))}
                  </ul>
                </Disclosure>
              )}

              {SALES_SIMPLE.showKakao && <KakaoGroup item={item} record={record} />}
            </>
          )}
        </>
      )}
      {offer.sheet}
      {askFacts.sheet}
    </div>
  )
}

type EngineItem = ReturnType<typeof toEngineItem>

/** D-218: 저장 실패 알림 — 영어 오류(Failed to fetch 등)는 쉬운 말로 */
function saveFailMessage(cause: unknown): string {
  const m = cause instanceof Error ? cause.message.trim() : ''
  return m !== '' && /[가-힣]/.test(m) ? `${m} — 다시 눌러 주세요.` : '저장하지 못했습니다(인터넷 연결을 확인해 주세요). 다시 눌러 주세요.'
}

/** 보고서가 이 업체 것인가 — 사업자번호가 둘 다 있으면 그것으로, 아니면 이름으로. 모르면 같다고 본다 */
function sameCompany(record: ClientOpsRecord, ui: CretopMiniUi): boolean {
  const d = (v: string) => v.replace(/[^0-9]/g, '')
  const a = d(record.businessNumber)
  const b = d(ui.companyInfo?.businessNo ?? '')
  if (a.length === 10 && b.length === 10) return a === b
  const x = companyKey(record.companyName)
  const y = companyKey(ui.companyInfo?.companyName ?? '')
  if (x === '' || y === '') return true
  return x.includes(y) || y.includes(x)
}

/** 앞의 몇 줄만 — 나머지는 '더 보기' (글은 지우지 않는다) */
function MoreList({ items, first = 5 }: { items: string[]; first?: number }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, first)
  return (
    <div className="flex flex-col gap-2">
      <NumberedList items={shown} />
      {items.length > first && (
        <button type="button" onClick={() => setAll((v) => !v)} className="t-sub self-start font-semibold text-brand-700 hover:underline">
          {all ? '접기' : `더 보기 (${items.length - first}개)`}
        </button>
      )}
    </div>
  )
}

/** 요청할 자료 — 서류함에 이미 있는 것은 뺀다(D-1010). 남은 것이 없으면 그렇다고 */
function DocsToAsk({ items }: { items: string[] }) {
  return items.length > 0 ? <PillList items={items} /> : <p className="t-sub break-keep text-slate-600">필요한 자료는 서류함에 모두 있어요.</p>
}

/** 첫 연락 — 첫 마디 · 전화 대본만 펼쳐 두고 나머지는 접기 (원본 buildLeadPlan 문구 그대로) */
function FirstContactPlan({ item }: { item: EngineItem }) {
  const p = buildLeadPlan(item)
  return (
    <div data-testid="meeting-plan" className="flex flex-col gap-3">
      <ScriptBlock title="첫 마디" text={p.hook} copy />
      <ScriptBlock title="전화 대본" text={p.phone} copy />
      <Disclosure title="거절과 답 · 1차 미팅으로 넘기는 말" hint={`거절 ${p.objections.length}가지`}>
        <div className="flex flex-col gap-3">
          <ObjectionList items={p.objections} />
          <ScriptBlock title="1차 미팅으로 넘기는 말" text={p.meetingBridge} copy />
        </div>
      </Disclosure>
    </div>
  )
}

/** 맞춤 추천에서 온 전략이면 그 까닭(머리글 그대로) */
const judgedWhy = (item: EngineItem, strat: string): string | undefined => {
  const j = item.judged?.find((x) => x.strat === strat)
  return j && `맞춤 추천 — ${j.why}`
}

/** 1차 영업 대본 — 크레탑 분석기 아래 접어 둔다. 규칙으로 고른 전략 3가지 도 여기 */
function FirstMeetingScript({ item }: { item: EngineItem }) {
  const p = buildMeetingPlan(item, 'm1')
  const strategies = recommendedStrategiesFor(item)
  return (
    <Disclosure title={SALES_SIMPLE.showScripts ? '영업 대본 — 오프닝 · 질문 · 요청 자료' : '1차 포인트 — 질문 · 요청할 자료 · 전략 3가지'} hint={`질문 ${p.questions.length}개 · 전략 3가지`}>
      <div data-testid="meeting-plan" className="flex flex-col gap-3">
        {SALES_SIMPLE.showScripts && <ScriptBlock title="목표" text={p.goal} />}
        {/* D-167: 멘트(오프닝 · 피할 것 · 다음 단계 말)는 숨기고 포인트만 */}
        {SALES_SIMPLE.showScripts && <ScriptBlock title="오프닝" text={p.opening} copy />}
        <ScriptBlock title={`질문 ${p.questions.length}개`}>
          <MoreList items={p.questions} />
        </ScriptBlock>
        <ScriptBlock title="요청할 자료">
          <DocsToAsk items={p.docs} />
        </ScriptBlock>
        <ScriptBlock title="먼저 볼 전략 3가지">
          <ol className="grid gap-2 lg:grid-cols-3">
            {strategies.map((st, i) => (
              <li key={st.id} className="ramp-edge relative flex flex-col gap-1 overflow-hidden rounded-(--radius-control) border bg-white p-3" style={rampAt(i, 3)}>
                <span className="t-sub font-bold text-slate-900">
                  <span className="ramp-text tabular-nums" style={rampAt(i, 3)}>{i + 1}.</span> {st.name}
                </span>
                <span className="t-meta break-keep text-slate-600">{judgedWhy(item, st.id) ?? st.fit}</span>
                <span className="t-meta text-slate-500">
                  수임료 {st.fee}
                  {st.needTaxPro ? ' · 세무사 검토 필요' : ''}
                </span>
              </li>
            ))}
          </ol>
        </ScriptBlock>
        {SALES_SIMPLE.showScripts && <ScriptBlock title="피할 것" text={p.avoid} />}
        {SALES_SIMPLE.showScripts && <ScriptBlock title="다음 단계" text={p.next} />}
      </div>
    </Disclosure>
  )
}

/**
 * 2차 · 3차 — 운영 OS 흐름(D-121): 크레탑 전략에서 이어서 물을 것 → 이번 차수 핵심 대본 → 제안 · 계약으로.
 * 원본 대본의 나머지(진행 순서 · 거절과 답 · 수임료 · 전략)는 '더 보기' 로 접는다.
 */
function LaterRoundPlan({ record, item, round, onGoFirst, onOffer }: { record: ClientOpsRecord; item: EngineItem; round: 2 | 3; onGoFirst: () => void; /** D-1012 구독 계정 — 제안서 한 장 */ onOffer?: () => void }) {
  // D-617 외부 구독 고객 — 상품·제안(제안서 · 견적 · 계약 준비) 바로 가기 칸 없음
  const customer = useCustomerAudience()
  const proposal = record.sales?.proposal ?? null
  const prep = record.sales?.contractPrep?.length ?? 0
  const followUp = (
    <section aria-label="이어서 물을 것" className="flex flex-col gap-2">
      <HintTip tip={hintFor('이어서 물을 것')} label="이어서 물을 것">
      <h2 className="t-section text-slate-900">
        이어서 물을 것 <span className="t-sub font-medium text-slate-500">· 크레탑 전략 {round === 2 ? 'D 제안 연결' : 'E 다음 액션'}</span>
      </h2>
      </HintTip>
      <Suspense fallback={null}><CretopFollowUp record={record} round={round} onGoFirst={onGoFirst} /></Suspense>
    </section>
  )
  // D-1012 구독 계정에는 크레탑 전략 · 상품·제안 화면이 없다 — 들은 말 → 제안서 한 장 → 계약 완료 창으로 잇는다
  const said = customer ? offerHeard(record).said : []
  const saidRow = said.length > 0 && (
    <p data-testid="meeting-said" className="t-sub rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-3 break-keep text-slate-700">
      <b className="text-slate-900">상담 때 말씀하신 것</b> · {said.join(' · ')}
    </p>
  )
  const offerLine = customer ? savedOfferLine(record) : ''
  const cardClass = 'flex min-h-10 w-full items-center gap-2.5 rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-3 text-left hover:bg-slate-50'
  const offerCard = onOffer && (
    <button type="button" onClick={onOffer} data-testid="meeting-offer-card" data-guide="fn-offer-sheet" className={cardClass}>
      <FileText aria-hidden="true" className="size-5 shrink-0 text-brand-600" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-sub font-bold text-slate-900">제안서 한 장</span>
        <span className="t-meta break-keep text-slate-500">{offerLine || '아직 없어요 — 2차 미팅 전에 만들어 두세요'}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
    </button>
  )
  const contractCard = customer && salesStageOf(record) !== 'contracted' && (
    <Link to={`/ops/clients/${record.id}?contract=1`} data-testid="meeting-contract-card" className={cardClass}>
      <Check aria-hidden="true" className="size-5 shrink-0 text-brand-600" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-sub font-bold text-slate-900">계약 완료 창</span>
        <span className="t-meta break-keep text-slate-500">{offerLine ? '제안서의 항목 · 금액으로 채워져 열려요' : '하기로 하셨으면 계약일 · 금액을 적어요'}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
    </Link>
  )
  const nextLink = (
    <Link
      to={`/sales/proposal?client=${record.id}`}
      data-testid="meeting-proposal-link"
      className="flex items-center gap-2.5 rounded-(--radius-control) border border-slate-200 bg-white px-3.5 py-3 hover:bg-slate-50"
    >
      <FileText aria-hidden="true" className="size-5 shrink-0 text-brand-600" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-sub font-bold text-slate-900">{round === 2 ? '제안서 · 견적' : '계약 준비'}</span>
        <span className="t-meta break-keep text-slate-500">
          {round === 2
            ? proposal
              ? `${proposal.packages.length}개 상품 · ${proposal.status}`
              : '아직 제안서가 없습니다 — 2차 미팅 전에 만들어 두세요'
            : `계약 준비 체크 ${prep}개 끝냄${proposal ? ` · 제안 ${proposal.status}` : ''}`}
        </span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
    </Link>
  )
  // D-167: 앞 미팅에서 적은 것 — 2차 · 3차는 이걸 가지고 한 번 더(자세히) 짚는다
  const prevNotes = <PrevMeetingPoints record={record} round={round} />
  if (round === 2) {
    const p = buildMeetingPlan(item, 'm2')
    return (
      <>
        {!customer && followUp}
        {prevNotes}
        {saidRow}
        <div data-testid="meeting-plan" className="flex flex-col gap-3">
          <ScriptBlock title={`핵심 이슈 ${p.topIssues.length}가지`}>
            <NumberedList items={p.topIssues.map((t) => t.replace(/^\d+\.\s*/, ''))} />
          </ScriptBlock>
          {SALES_SIMPLE.showScripts && <ScriptBlock title="마무리 말" text={p.close} copy />}
          {customer ? offerCard : nextLink}
          <Disclosure title={SALES_SIMPLE.showScripts ? '더 보기 — 목표 · 진행 순서 · 거절과 답 · 받을 자료 · 수임료' : '더 보기 — 목표 · 받을 자료 · 수임료'}>
            <div className="flex flex-col gap-3">
              <ScriptBlock title="목표" text={p.goal} />
              {SALES_SIMPLE.showScripts && <ScriptBlock title="진행 순서" text={p.approach} />}
              {SALES_SIMPLE.showScripts && (
                <ScriptBlock title="거절과 답">
                  <ObjectionList items={p.objections} />
                </ScriptBlock>
              )}
              <ScriptBlock title="받을 자료">
                <DocsToAsk items={p.docs} />
              </ScriptBlock>
              <ScriptBlock title="수임료 범위 (내부)" text={p.fee} />
            </div>
          </Disclosure>
        </div>
      </>
    )
  }
  const p = buildMeetingPlan(item, 'm3')
  return (
    <>
      {!customer && followUp}
      {prevNotes}
      {saidRow}
      <div data-testid="meeting-plan" className="flex flex-col gap-3">
        {SALES_SIMPLE.showScripts && <ScriptBlock title="1차 계약 제안" text={p.proposal} copy />}
        {SALES_SIMPLE.showScripts && <ScriptBlock title="가격 이야기" text={p.priceTalk} copy />}
        {SALES_SIMPLE.showScripts && <ScriptBlock title="'생각해 볼게요' 에 대한 답" text={p.holdTalk} copy />}
        {customer ? <>{contractCard}{offerCard}</> : nextLink}
        <Disclosure title="더 보기 — 목표 · 전략">
          <div className="flex flex-col gap-3">
            <ScriptBlock title="목표" text={p.goal} />
            <ScriptBlock title="전략" text={p.strategy} />
          </div>
        </Disclosure>
      </div>
    </>
  )
}

/**
 * D-167: 앞 미팅에서 적은 것 — 대표: "1차 미팅 때 메모를 남기면 2차 때 그걸 가지고 한 번 더 짚어 주면 된다".
 * 앞 차수마다 가장 최근 기록 하나 — 메모 · 나온 주제 · 망설인 점 · 받을 자료(보내 주시기로 한 것 · 부탁한 것). 없으면 그리지 않는다.
 */
function PrevMeetingPoints({ record, round }: { record: ClientOpsRecord; round: 2 | 3 }) {
  const notes = record.sales?.meetings ?? []
  const prev = ([1, 2] as const)
    .filter((r) => r < round)
    .map((r) => notes.find((m) => m.round === r))
    .filter((m): m is NonNullable<typeof m> => !!m)
  if (prev.length === 0) return null
  return (
    <section aria-label="앞 미팅에서 적은 것" data-testid="meeting-prev-points" className="flex flex-col gap-2 rounded-(--radius-panel) border border-slate-200 bg-white p-4">
      <HintTip tip={hintFor('앞 미팅에서 적은 것')} label="앞 미팅에서 적은 것">
        <h2 className="t-section text-slate-900">앞 미팅에서 적은 것 <span className="t-sub font-medium text-slate-500">· 이걸 짚고 시작</span></h2>
      </HintTip>
      {prev.map((m) => (
        <div key={m.id} className="flex flex-col gap-1.5 rounded-(--radius-control) border border-slate-200 bg-white p-3">
          <p className="t-meta font-semibold text-slate-500">{m.roundNo ?? m.round}차 · {localDateOf(m.at)}{m.reaction ? ` · ${m.reaction}` : ''}</p>
          {m.text.trim() !== '' && <p className="t-sub break-keep whitespace-pre-line text-slate-700">{m.text}</p>}
          {m.issues.length > 0 && <p className="t-sub break-keep text-slate-700"><b>나온 주제</b> · {m.issues.join(' · ')}</p>}
          {m.hesitant.length > 0 && <p className="t-sub break-keep text-warning-800"><b>망설인 점</b> · {m.hesitant.join(' · ')}</p>}
          {m.nextDocs.length > 0 && <p className="t-sub break-keep text-slate-700"><b>받을 자료</b> · {m.nextDocs.join(' · ')}</p>}
        </div>
      ))}
    </section>
  )
}

/** 카톡 문구 — 차수마다 흩어져 있던 것을 한 묶음으로 접어 둔다 */
/** D-124: 지금 단계에 보낼 카톡만 — 1차 미팅 전에 계약 안내 카톡이 보이지 않게 */
function KakaoGroup({ item, record }: { item: EngineItem; record: ClientOpsRecord }) {
  const lead = buildLeadPlan(item)
  const m1 = buildMeetingPlan(item, 'm1')
  const m3 = buildMeetingPlan(item, 'm3')
  const met = stageReached(record, 'm1done')
  const blocks: { title: string; text: string }[] = [
    ...(!met ? [{ title: '통화 뒤 카톡', text: lead.kakao }] : []),
    ...(stageReached(record, 'm1sched') ? [{ title: '1차 미팅 뒤 카톡', text: m1.kakao }] : []),
    { title: '다음 연락 카톡 (고객 유형별)', text: followUpKakao(item) },
    ...(stageReached(record, 'm2') ? [{ title: '계약 안내 카톡', text: m3.contractKakao }] : []),
  ]
  return (
    <Disclosure title="카톡 문구" hint={blocks.map((b) => b.title.replace(/ 카톡.*$/, '')).join(' · ')}>
      <div data-testid="meeting-kakao" className="flex flex-col gap-3">
        {blocks.map((b) => (
          <ScriptBlock key={b.title} title={b.title} text={b.text} copy />
        ))}
      </div>
    </Disclosure>
  )
}

function ObjectionList({ items }: { items: [string, string][] }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map(([q, a]) => (
        <li key={q} className="flex flex-col gap-0.5">
          <span className="t-sub font-semibold text-slate-800">“{q}”</span>
          <span className="t-body flex items-start gap-2 break-keep text-slate-700">
            <span className="min-w-0 flex-1">{a}</span>
            <CopyButton text={a} />
          </span>
        </li>
      ))}
    </ul>
  )
}

export function MeetingPrepPage() {
  return <WorkspaceScope>{(ctx) => <MeetingContent workspaceId={ctx.workspaceId} />}</WorkspaceScope>
}
