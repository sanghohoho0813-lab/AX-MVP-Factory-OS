/**
 * D-711 AI 비서 — 한 번 묻기: 보낼 자료 묶기 → 서버 단추(assistant.chat) → 답.
 * 오늘 대화창(HomeAsk)이 쓰는 업체 찾기(findClients) · 업체 자료(clientBundle + 모듈 판정 buildInsights) · 묶음 합치기(mergeBundles)를 그대로 쓴다 —
 * 판정을 따로 만들지 않는다(D-618). 브라우저는 AI 공급자를 직접 부르지 않는다(callAssist → /api/ai-assist).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import type { AssistBundle, AssistSection } from '../aiAssist/context'
import { callAssist, type AssistAnswer, type AssistRun } from '../aiAssist/client'
import { newRequestId, readChoice } from '../aiAssist/store'
import { answerOf, chatAnswerOf } from '../aiAssist/looseJson'
import { findClients } from '../homeAsk/homeAsk'
import { personNames, safeText } from '../aiAssist/context'
import { ASSISTANT_ID, attachmentSection, memorySection, priorSection, type ChatAttachment, type ChatMessage, type Memory } from './model'
import { activitySection, type ActivityEntry } from './activity'
import { NOTICE_KIND_WORD, outboundNotices } from '../outbound'
import { JOURNAL_TYPE_LABEL } from '../journalService'
import { journalForAi } from '../kakaoShape'
import { localDateOf } from '../../lib/appClock'
import { isDailyTodo, todoDoneOn } from '../journalKind'
import type { Expense, FinanceSettings, Income, Subscription } from '../finance/financeCore'
import { namedSpan } from '../command/moneyCompare'
import { fitSections, moneySectionsFor, overviewScopes, slimOverview } from './overview'

/** D-748 매출 · 비용 화면이 쓰는 자료 — 물음이 내 돈을 가리킬 때만 읽는다 */
export interface MoneyData {
  subscriptions: Subscription[]
  expenses: Expense[]
  settings: FinanceSettings
  incomes: Income[]
}

export interface TurnInput {
  question: string
  attachments: ChatAttachment[]
  /** 이 대화의 앞선 말(지금 말 빼고) */
  prior: ChatMessage[]
  memories: Memory[]
  clients: ClientOpsRecord[]
  journal: JournalEntry[]
  /** 업무 일기를 읽었나(false 면 '다시 연락' 을 싣지 않는다) */
  journalRead?: boolean
  /** 이 대화를 묶은 업체 */
  clientId: string
  today: string
  /** D-712 가운데 화면에서 AI 로 한 일(최근 · 모든 기기) */
  activities?: ActivityEntry[]
  aliases?: Record<string, string>
  signal?: AbortSignal
  /** D-748 물음이 '내 돈 · 비용' 을 가리킬 때만 부른다(매출 · 비용 화면과 같은 자료) */
  loadMoney?: () => Promise<MoneyData>
  /** D-748 고객 전체 추천 칩 — 고객 관리 카드 띠와 같은 권한(없으면 모두) */
  usable?: (key: string) => boolean
  /** D-761 말로 시킨 모듈 결과(규칙 계산) — 맨 앞에 같이 보낸다(AI 는 숫자를 그대로 옮긴다) */
  extra?: AssistSection[]
}

/** 이번에 보낸 것 — 화면의 '진행 단계' 와 답 아래 한 줄(무엇을 같이 보고 답했는지) */
export interface TurnSent {
  clients: { id: string; name: string }[]
  memories: number
  memoryTotal: number
  priorTurns: number
  attachments: number
  todos: number
  /** D-712 같이 보낸 '화면에서 한 AI 일' 수 */
  activities: number
  /** D-727 같이 보낸 '오늘 고객에게 보낼 안내' 수(오늘 [보낼 안내] 판과 같은 목록) */
  notices: number
  /** D-736 '이번 주 · 지난 주' 를 물었을 때 같이 보낸 기록 수 */
  week?: number
  /** D-748 물음이 OS 전체를 가리켜 같이 보낸 것 — 고객 전체 n곳 · 영업 n곳 · 이번 달 돈 · 비용 */
  overview?: { clients?: number; sales?: number; money?: boolean; cost?: boolean }
}

/** D-736 주간 정리를 묻는 말 — 이번 주 · 지난 주 · 주간 · 일주일 · 회고 · 주간 보고 */
const WEEK_ASK = /이번\s*주|금주|지난\s*주|저번\s*주|주간|일주일|한\s*주|회고|위클리/
const LAST_WEEK = /지난\s*주|저번\s*주/

const ymdShift = (ymd: string, days: number) => {
  const d = new Date(`${ymd}T00:00:00`)
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * D-736 "이번 주 한 일 정리해 줘" — 그 주(월 ~ 일)의 업무 일기 · 끝낸 할 일을 날짜순으로.
 * D-1081 주는 월요일부터 — 예전에는 '오늘부터 7일 · 8~14일 전' 이라 월요일에 물은 '지난주' 가 그 앞 주였다(주간 돌아보기 화면 · 돈 · 목록과 같은 주로).
 * 물음이 주간을 물을 때만 보낸다(평소 물음에는 안 실어 자료를 아낀다). 사람 이름 · 전화는 가린다(할 일과 같은 규칙).
 */
/** D-737 월간 — 이번 달 · 지난달 · 월간 */
// '한 달' 은 넣지 않는다('한 달 안에 받을 수 있어?' 같은 물음에 기록을 싣지 않게)
const MONTH_ASK = /이번\s*달|금월|지난\s*달|저번\s*달|월간/
/** 그 기간에 한 일 · 기록을 묻는 말 */
const DID_ASK = /한\s*(?:일|거|것)|[뭐뭘]\s*했|무슨\s*일|끝낸|마친|기록|회고|돌아보|통화|전화|미팅|상담|방문|회의/
const LAST_MONTH = /지난\s*달|저번\s*달/

/** 물음이 가리키는 기간(주 · 달) — 없으면 null */
export function periodOf(question: string, today: string): { from: string; to: string; label: string } | null {
  if (MONTH_ASK.test(question)) {
    const [y, m] = today.split('-').map(Number)
    if (LAST_MONTH.test(question)) {
      const py = m === 1 ? y - 1 : y
      const pm = m === 1 ? 12 : m - 1
      const last = new Date(py, pm, 0).getDate()
      return { from: `${py}-${String(pm).padStart(2, '0')}-01`, to: `${py}-${String(pm).padStart(2, '0')}-${String(last).padStart(2, '0')}`, label: '지난달' }
    }
    return { from: `${today.slice(0, 7)}-01`, to: today, label: '이번 달' }
  }
  if (WEEK_ASK.test(question)) {
    const last = LAST_WEEK.test(question)
    const mon = ymdShift(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7))
    return last ? { from: ymdShift(mon, -7), to: ymdShift(mon, -1), label: '지난 주' } : { from: mon, to: today, label: '이번 주' }
  }
  // D-1081 달 · 분기 · 해를 이름으로 — '12월 한 일 정리해 줘 · 작년에 뭐 했지'(한 일을 묻는 말만 — '12월에 받을 수 있어?' 같은 물음에 기록을 싣지 않게)
  const named = DID_ASK.test(question) ? namedSpan(question, today) : null
  return named
}

export function weekSection(journal: readonly JournalEntry[], clients: readonly ClientOpsRecord[], today: string, question: string, given?: { from: string; to: string; label: string }): AssistSection | null {
  // given — 말로 하루를 물었을 때(D-801 '어제 뭐 했어')처럼 부르는 쪽이 기간을 정해 준 경우
  const period = given ?? periodOf(question, today)
  if (!period) return null
  const { from, to } = period
  // D-748 끝낸 때(UTC 시각)는 이 기기 날짜로 — 한국 오전 9시 전에 끝낸 일이 전날로 묶이지 않게(localDateOf · D-120)
  const dayOf = (d: string | null | undefined) => localDateOf(d)
  const inRange = (d: string | null | undefined) => !!d && dayOf(d) >= from && dayOf(d) <= to
  const byId = new Map(clients.map((c) => [c.id, c]))
  const picked = journal
    .filter((j) => j.serviceKey !== 'personal' && (inRange(j.entryDate) || (j.completed && inRange(j.completedAt))))
    .sort((a, b) => (a.completed && inRange(a.completedAt) ? dayOf(a.completedAt) : a.entryDate).localeCompare(b.completed && inRange(b.completedAt) ? dayOf(b.completedAt) : b.entryDate))
  if (!picked.length) return null
  const rows = picked.slice(-80).map((j) => {
    const c = j.clientId ? byId.get(j.clientId) : undefined
    const done = j.completed && inRange(j.completedAt)
    return {
      날짜: done ? dayOf(j.completedAt) : j.entryDate,
      종류: JOURNAL_TYPE_LABEL[j.entryType] ?? j.entryType,
      내용: safeText(journalForAi(j), c ? personNames(c) : [], 140),
      업체: c?.companyName ?? '',
      상태: done ? '끝냄' : j.completed ? '이후 끝냄' : j.entryType === 'follow_up' ? '할 일' : '',
    }
  })
  return { name: `${period.label} 기록(${from} ~ ${to} · 업무 일기 · 끝낸 할 일)`, rows, ...(picked.length > rows.length ? { total: picked.length } : {}) }
}

/**
 * D-727 오늘 고객에게 보낼 안내 — 오늘 화면 [보낼 안내] 판 · 오늘 대화창(D-670)과 같은 목록(outboundNotices).
 * 업체 · 종류 · 한 줄만 — 문구 · 연락처 · 사람 이름은 보내지 않는다(문구는 오늘 [보낼 안내] 에 만들어져 있다).
 */
export function noticeSection(clients: readonly ClientOpsRecord[], today: string, journal?: readonly JournalEntry[] | null): AssistSection | null {
  const list = outboundNotices(clients, today, '', clients, journal)
  if (!list.length) return null
  const byId = new Map(clients.map((c) => [c.id, c]))
  return {
    name: '오늘 고객에게 보낼 안내(문구는 오늘 [보낼 안내] 에 만들어져 있음)',
    rows: list.slice(0, 20).map((n) => {
      const c = byId.get(n.clientId)
      return { 업체: n.companyName, 종류: n.kindWord ?? NOTICE_KIND_WORD[n.kind], 내용: safeText(n.title, c ? personNames(c) : [], 120) }
    }),
    total: list.length,
  }
}

/** 열린 할 일(늦은 것 · 오늘 · 7일 안 · 고정) — 업체 이름과 함께 */
export function todoSection(journal: readonly JournalEntry[], clients: readonly ClientOpsRecord[], today: string): AssistSection | null {
  const byId = new Map(clients.map((c) => [c.id, c]))
  const d = new Date(`${today}T00:00:00`)
  d.setDate(d.getDate() + 7)
  const week = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const open = journal
    // D-752 매일 고정 할 일은 '오늘 끝냈는가' 로 — 어제 끝낸 것도 오늘은 열린 할 일
    .filter((j) => !todoDoneOn(j, today) && j.serviceKey !== 'personal' && (j.entryType === 'follow_up' || j.dueDate || j.pinned))
    .filter((j) => j.pinned || (j.dueDate && j.dueDate <= week))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'))
    .slice(0, 30)
  if (!open.length) return null
  // 할 일 글에 섞인 사람 이름(대표 · 담당자 · 주주) · 전화번호는 가린다 — 업체 묶음과 같은 규칙(safeText)
  const names = clients.flatMap((c) => personNames(c))
  return {
    name: '내 할 일(늦은 것 · 오늘 · 7일 안)',
    rows: open.map((j) => ({
      할일: safeText(journalForAi(j), names, 120),
      기한: j.dueDate || '',
      상태: isDailyTodo(j) ? '매일' : j.dueDate && j.dueDate < today ? '늦음' : j.dueDate === today ? '오늘' : '',
      업체: j.clientId ? byId.get(j.clientId)?.companyName ?? '' : '',
    })),
  }
}

export interface TurnContext {
  bundle: AssistBundle
  sent: TurnSent
  focusIds: string[]
  /** 보낼 물음 — 등록된 업체의 사람 이름을 '(이름)' 으로 가린 것 */
  ask: string
}

/** 등록된 업체의 사람 이름(대표 · 담당자 · 주주)을 '(이름)' 으로 — 줄바꿈은 그대로(녹취 · 앞선 대화). 전화 · 주민번호는 서버가 한 번 더 가린다 */
export function maskNames(text: string, names: readonly string[]): string {
  let out = text
  for (const n of [...new Set(names.map((x) => x.trim()).filter((x) => x.length >= 2))].sort((a, b) => b.length - a.length)) out = out.split(n).join('(이름)')
  return out
}

function maskSection(sec: AssistSection | null, names: readonly string[]): AssistSection | null {
  if (!sec || !names.length) return sec
  return { ...sec, rows: sec.rows.map((row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === 'string' && k !== 'ref' ? maskNames(v, names) : v])) as typeof row) }
}

/** 보낼 자료 묶기 — 순서가 곧 우선순위(서버는 칸 12개 · 4만 자까지): 내 기억 → 첨부 → 물어본 업체 → 할 일 → 앞선 대화 */
export async function buildTurnContext(i: TurnInput): Promise<TurnContext> {
  const found = findClients(i.question, i.clients, i.aliases ?? {})
  const focusIds = [...new Set([i.clientId, ...found].filter(Boolean))].slice(0, 2)
  const focus = focusIds.map((id) => i.clients.find((c) => c.id === id)).filter((c): c is ClientOpsRecord => !!c)
  const nameOf = (id: string) => i.clients.find((c) => c.id === id)?.companyName ?? ''
  const names = i.clients.flatMap((c) => personNames(c))
  const { section: memRaw, used } = memorySection(i.memories, i.question, focusIds, nameOf)
  const memSec = maskSection(memRaw, names)
  const attSec = maskSection(attachmentSection(i.attachments, i.prior), names)
  const prior = maskSection(priorSection(i.prior), names)
  const acts = maskSection(activitySection(i.activities ?? [], focusIds, nameOf), names)
  const todos = todoSection(i.journal, i.clients, i.today)
  const notices = noticeSection(i.clients, i.today, i.journalRead === false ? null : i.journal)
  const week = weekSection(i.journal, i.clients, i.today, i.question)
  type Part = { bundle: AssistBundle; take?: (n: string) => boolean; rename?: (n: string) => string }
  let parts: Part[] = []
  if (focus.length) {
    const [{ buildInsights }, { clientBundle }] = await Promise.all([import('../clientInsights'), import('../aiAssist/builders')])
    parts = focus.map((r) => ({ bundle: clientBundle(r, i.today, buildInsights(r, i.today, [])), rename: (n: string) => `업체 · ${r.companyName} · ${n}` }))
  }
  // D-748 물음이 '우리 고객 전체 · 영업 · 내 돈' 을 가리키면 그 화면들의 AI 도우미 묶음을 그대로 같이(판정 · 숫자를 따로 만들지 않음)
  const ov = await overviewParts(i, overviewScopes(i.question, focusIds.length > 0))
  let overview: TurnSent['overview']
  if (ov.length) {
    // 칸 자리(12) — 기억 · 첨부 · 할 일 · 앞선 대화 같은 고정 칸이 먼저 · 물어본 업체는 회사 · 판정 두 칸 · 남은 자리에 전체 자료
    const fixed = [memSec, attSec, acts, week, todos, notices, prior].filter(Boolean).length + (i.extra?.length ?? 0)
    const FOCUS_CORE = new Set(['회사', 'OS 모듈 판정(규칙 계산)'])
    const focusNames = parts.map((p) => p.bundle.context.sections.filter((s) => s.rows.length > 0 && FOCUS_CORE.has(s.name)).map((s) => s.name))
    const fit = fitSections(fixed, [...focusNames, ...ov.map((o) => o.names)])
    parts = [
      ...parts.map((p, k) => ({ ...p, take: (n: string) => fit[k].includes(n) })),
      ...ov.flatMap((o, k) => {
        const keep = fit[focusNames.length + k]
        return keep.length ? [{ bundle: o.bundle, take: (n: string) => keep.includes(n), rename: o.rename }] : []
      }),
    ]
    ov.forEach((o, k) => {
      if (!fit[focusNames.length + k].length) return
      overview = { ...overview, ...o.sent }
    })
  }
  const { mergeBundles } = await import('../homeAsk/homeAsk')
  const bundle = mergeBundles(
    parts,
    { title: 'AI 비서', today: i.today, purpose: '이 사람의 중소기업 컨설팅 일을 돕는 한 대화창 — 기억 · 업체 자료 · 할 일을 알고 이어서 답한다' },
    {
      before: [...(i.extra ?? []), memSec, attSec, acts].filter((s): s is AssistSection => !!s),
      after: [week, todos, notices, prior].filter((s): s is AssistSection => !!s),
    },
  )
  return {
    bundle,
    focusIds,
    ask: maskNames(i.question, names),
    sent: {
      clients: focus.map((c) => ({ id: c.id, name: c.companyName })),
      memories: used.length,
      memoryTotal: i.memories.length,
      priorTurns: prior?.rows.length ?? 0,
      attachments: i.attachments.length,
      todos: todos?.rows.length ?? 0,
      activities: acts?.rows.length ?? 0,
      notices: notices?.rows.length ?? 0,
      ...(week ? { week: week.rows.length } : {}),
      ...(overview ? { overview } : {}),
    },
  }
}

/**
 * D-748 OS 전체 자료 — 고객 관리 · 영업 관리 · 매출 · 비용 화면의 AI 도우미 묶음을 그대로(clientsBundle · salesBundle · moneyBundle).
 * 업체 한 줄의 긴 글(메모 · 고민)은 빼고 전체 1만 8천 자 안(slimOverview) — 앞선 대화 · 할 일이 서버 예산에서 밀리지 않게.
 * 읽기 실패(돈 자료를 못 읽음 · 판정 엔진 오류)는 그 칸만 빠지고 답은 나간다.
 */
async function overviewParts(i: TurnInput, scopes: ReturnType<typeof overviewScopes>): Promise<{ bundle: AssistBundle; names: string[]; rename: (n: string) => string; sent: NonNullable<TurnSent['overview']> }[]> {
  if (!scopes.length) return []
  const b = await import('../aiAssist/builders')
  const live = i.clients.filter((c) => c.archivedAt === null)
  const out: { bundle: AssistBundle; names: string[]; rename: (n: string) => string; sent: NonNullable<TurnSent['overview']> }[] = []
  const nonEmpty = (bundle: AssistBundle) => bundle.context.sections.filter((s) => s.rows.length > 0).map((s) => s.name)
  if (scopes.includes('clients') && live.length) {
    const chips = new Map<string, { label: string; tone: string }[]>()
    try {
      const { cardRecoChips } = await import('../clientInsights')
      for (const r of live) {
        try {
          chips.set(r.id, cardRecoChips(r, i.today, 0, i.usable ?? (() => true)))
        } catch {
          // 한 업체 값이 엔진을 넘어뜨려도 목록은 그대로(고객 관리 카드 띠와 같음)
        }
      }
    } catch {
      // 엔진을 못 받으면 추천 칩 없이 목록만
    }
    const bundle = b.clientsBundle(i.clients, i.today, { chips })
    out.push({ bundle, names: nonEmpty(bundle), rename: (n) => `고객 전체 · ${n}`, sent: { clients: live.length } })
  }
  if (scopes.includes('sales')) {
    const { salesRisks } = await import('../salesSignals')
    const bundle = b.salesBundle(i.clients, i.today, salesRisks(i.clients, i.today))
    const total = bundle.context.sections[0]?.total ?? 0
    if (total > 0) out.push({ bundle, names: nonEmpty(bundle), rename: (n) => `영업 · ${n}`, sent: { sales: total } })
  }
  if ((scopes.includes('money') || scopes.includes('cost')) && i.loadMoney) {
    const data = await i.loadMoney().catch(() => null)
    if (data) {
      const ym = i.today.slice(0, 7)
      const bundle = b.moneyBundle({ today: i.today, ym, records: i.clients, ...data })
      const has = new Set(nonEmpty(bundle))
      const names = moneySectionsFor(scopes, ym).filter((n) => has.has(n))
      if (names.length) out.push({ bundle, names, rename: (n) => `돈 · ${n}`, sent: { ...(scopes.includes('money') ? { money: true } : {}), ...(scopes.includes('cost') ? { cost: true } : {}) } })
    }
  }
  // 긴 글 빼기 · 전체 1만 8천 자 안 — 실을 칸만 재서 줄인다(묶음의 칸을 그 자리에서 바꾼다 · 번호(ref)는 그대로)
  const picked = out.flatMap((o) => o.bundle.context.sections.filter((s) => o.names.includes(s.name)))
  const slim = slimOverview(picked)
  picked.forEach((s, k) => {
    s.rows = slim[k].rows
    if (slim[k].total !== undefined) s.total = slim[k].total
  })
  return out
}

export interface TurnResult {
  run: AssistRun
  answer: AssistAnswer
  /** 답의 업체 번호(c1 …) → 업체 id */
  idOf: (ref: string) => string | undefined
}

/** onText — D-740 답이 흐르는 동안 지금까지 쓴 본문(서버 지킴이를 지난 글 · 끝난 답이 언제나 이긴다) */
export async function runTurn(ctx: TurnContext, question: string, signal?: AbortSignal, onText?: (text: string) => void): Promise<TurnResult> {
  const run = await callAssist({ requestId: newRequestId(), assistId: ASSISTANT_ID, page: 'today', choice: readChoice(), context: ctx.bundle.context, ask: (ctx.ask || question).slice(0, 2000), signal, origin: 'panel', ...(onText ? { onText } : {}) })
  const answer = run.structured ?? answerOf(run) ?? chatAnswerOf({ structured: null, raw: run.raw, finish: run.finish })
  const ids = ctx.bundle.ids ?? {}
  return { run, answer, idOf: (ref) => (ref ? ids[ref.trim().toLowerCase()] ?? ids[ref.trim()] : undefined) }
}
