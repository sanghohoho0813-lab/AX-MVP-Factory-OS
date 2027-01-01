/**
 * D-497 오늘 대화창 — 대화 · 묻는 중 · 평가 · 별명을 화면 밖(이 모듈)에 둔다.
 * 답을 기다리는 사이 다른 화면으로 가도 답은 여기로 와서 저장되고, 오늘로 돌아오면 그대로 보인다(오른쪽 판 AI 대화와 같은 방식).
 * 저장은 이 기기(axmvp.home.ask.* — 사람별 금고로 옮겨짐 · 대표 ↔ 팀장 섞이지 않음).
 * D-517 대화창이 배운 것(업체 별명 · 👍👎 평가)은 작업공간 기록에도 — PC 에서 가르친 별명 · 말투를 휴대폰 대화창도 안다(keyedSync · 별명마다 한 칸).
 *   대화 기록 자체는 이 기기에만 둔다 — 남길 것(업체 사정 · 숫자 · 다음 약속 · 할 일)은 [업체에 기록] · [할 일로] 로 업체 기록에 들어간다(D-502~D-506).
 */
import { answerSpeech, speakResult } from '../../lib/speakPref'
import { useSyncExternalStore } from 'react'
import { callAssist, type AssistAnswer } from '../aiAssist/client'
import { newRequestId, readChoice } from '../aiAssist/store'
import { resumable, resumeOnce } from '../aiAssist/resume'
import { chatAnswerOf } from '../aiAssist/looseJson'
import type { AssistBundle } from '../aiAssist/context'
import { EMPTY_FEEDBACK, parseFeedback, preferenceRules, priorTurnsSection, withFeedback, type DownReason, type HomeFeedback, type PlanChip, type RuleAnswer } from './homeAsk'
import type { ChatDoc, DocCompany } from './homeDocs'
import type { TalkAnswer, TalkNumber } from './homeTalk'
import type { TalkNext } from './talkAppt'
import type { RuleSource } from '../ruleFacts'
import { keyedCloudSync, type KeyedRowSpec } from '../marketing/keyedSync'

export const HOME_ASK_KEY = 'axmvp.home.ask.v1'
export const HOME_FB_KEY = 'axmvp.home.ask.fb.v1'
export const HOME_ALIAS_KEY = 'axmvp.home.ask.alias.v1'
const MAX_TURNS = 20

export interface HomeTurn {
  id: string
  at: string
  q: string
  clientIds: string[]
  /** pending 묻는 중 · ai AI 가 답함 · rule 규칙으로 정리(AI 연결 없음 · 실패) */
  status: 'pending' | 'ai' | 'rule'
  answer?: AssistAnswer
  links?: Record<string, string>
  model?: string
  /** rule 일 때 까닭(AI 연결 오류 문구) — 연결이 없어서가 아니라 고른 것이면 '' */
  why?: string
  rated?: 'up' | 'down'
  /** D-498 이 질문과 함께 올린 서류(이름 · 종류) · 서류의 회사 · 저장했나 — 파일 자체는 메모리(pendingDocs)에만 */
  docs?: { names: string[]; labels: string[]; company?: DocCompany | null; saved?: 'client' | 'new' }
  /** D-499 답에서 이미 할 일로 넣은 것(다음에 할 일 번호) — 다시 눌러 같은 할 일이 두 번 생기지 않게 */
  todoDone?: number[]
  /** D-501 물어본 업체에 맞는 상황 예시(최대 3) — 누르면 그 업체 숫자로 모듈이 열린다 */
  plans?: PlanChip[]
  /** D-502 질문에서 읽은 업체 사정(상황 질문의 답 · 아직 업체에 없는 것만) — [업체에 기록] 한 번 */
  talk?: { clientId: string; company: string; answers: TalkAnswer[]; numbers?: TalkNumber[]; changes?: string[]; next?: TalkNext; saved?: boolean; /** D-1022 들은 말을 업무 일기에 아직 못 남겼다 */ memoLeft?: boolean }
  /** D-638 AI 요청 번호 — 답을 기다리다 화면이 닫혀도 다시 열면 이 번호로 답을 받아 온다(두 번 세지 않음) */
  rid?: string
  /** D-638 다시 받아 오는 중 */
  resume?: boolean
  /** D-638 답이 길어 끝이 잘림 */
  cut?: boolean
  /** D-1114 이 답에 같이 보낸 '확인한 기준' 문서 */
  basis?: RuleSource[]
  /** D-730 "기억해 줘: …" 로 AI 비서 기억 창고에 넣은 글 */
  remembered?: string
  /** D-899 AI 가 알아들은 '시킬 말' — 길잡이가 읽어 본 한 문장('' = 읽어 봤는데 쓸 말이 없음 · 없음 = 아직 안 읽어 봄) */
  doSay?: string
  /** D-899 그 말이 읽기만 하는 한 장이라 그 자리에서 바로 보여 줬다 */
  doAuto?: boolean
  /** D-902 여러 걸음 — 그 자리에서 바로 보여 준 말(읽기만 하는 앞쪽 걸음) */
  doShown?: string[]
  /** D-902 여러 걸음 — 한 번씩 누를 말(첫 쓰는 일 · 화면 이동부터 끝까지 · 차례대로) */
  doSteps?: string[]
  /** D-902 누른 걸음 차례(doSteps 의 자리) — 누르면 그 단추는 사라진다(새로 고쳐도) */
  doDone?: number[]
}

export interface HomeAskState {
  turns: HomeTurn[]
  busy: boolean
  /** D-740 흐르는 답(그 줄 · 지금까지 쓴 글) — 저장하지 않는다(끝난 답이 그 자리를 채운다) */
  preview?: { id: string; text: string } | null
}

const read = <T,>(key: string, parse: (raw: string | null) => T, fallback: T): T => {
  try {
    return parse(localStorage.getItem(key))
  } catch {
    return fallback
  }
}
const write = (key: string, v: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(v))
  } catch {
    /* 저장 공간이 가득 차도 이번 접속 동안은 보인다 */
  }
}

export function parseTurns(raw: string | null): HomeTurn[] {
  try {
    const v = raw ? (JSON.parse(raw) as unknown) : []
    if (!Array.isArray(v)) return []
    return v
      .filter((t): t is HomeTurn => !!t && typeof t === 'object' && typeof (t as HomeTurn).id === 'string' && typeof (t as HomeTurn).q === 'string')
      // 묻는 중에 닫았던 것은 '다시 묻기' 로 보이게(답이 영영 안 오는 회색 줄이 남지 않게)
      // D-638 AI 요청 번호가 있고 30분 안이면 '다시 받아 오는 중'(열리면 그 번호로 답을 받아 온다)
      .map((t) => {
        if (t.status !== 'pending' && !t.resume) return t
        if (resumable(t)) return { ...t, status: 'rule' as const, resume: true, why: '화면이 닫혀 있던 사이에 온 답을 받아 오는 중…', answer: t.answer ?? { headline: '답을 받아 오는 중이에요…', items: [] } }
        return { ...t, status: 'rule' as const, resume: undefined, why: '답을 받기 전에 화면을 닫았어요 — 다시 물어봐 주세요.', answer: t.answer ?? { headline: '답을 받지 못했어요.', items: [] } }
      })
      .slice(-MAX_TURNS)
  } catch {
    return []
  }
}

const parseAliases = (raw: string | null): Record<string, string> => {
  const v = raw ? (JSON.parse(raw) as unknown) : {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k, id]) => k.length >= 2 && typeof id === 'string').slice(-200)) as Record<string, string>
}

let state: HomeAskState = { turns: typeof window === 'undefined' ? [] : read(HOME_ASK_KEY, parseTurns, []), busy: false }
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
const set = (patch: Partial<HomeAskState>) => {
  state = { ...state, ...patch }
  emit()
}
function commit(fn: (cur: HomeTurn[]) => HomeTurn[]) {
  const turns = fn(state.turns).slice(-MAX_TURNS)
  write(HOME_ASK_KEY, turns)
  set({ turns })
}

/** 지금 꺼내 놓은 사람 — 묻는 사이 계정이 바뀌면 답을 버린다 */
const liveOwner = () => read('axmvp.vault.live', (r) => r ?? '', '')
const uid = () => `h_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`

export const homeFeedback = (): HomeFeedback => read(HOME_FB_KEY, parseFeedback, EMPTY_FEEDBACK)
export const homeAliases = (): Record<string, string> => read(HOME_ALIAS_KEY, parseAliases, {})
export function addAliases(list: readonly string[], clientId: string): void {
  if (!list.length) return
  write(HOME_ALIAS_KEY, { ...homeAliases(), ...Object.fromEntries(list.map((a) => [a, clientId])) })
  const at = readLearnAt()
  const now = new Date().toISOString()
  for (const a of list) at.aliases[a] = now
  write(HOME_LEARN_AT_KEY, at)
  learnCloud.push()
}

/* ------------------------------------------------------------------ */
/* D-517 배운 것(별명 · 평가) — 다른 기기에서도                             */
/* ------------------------------------------------------------------ */

/** 배운 때 — 별명마다 · 평가 한 번(예전 기록에는 없다 → 빈 값 = 가장 예전) */
const HOME_LEARN_AT_KEY = 'axmvp.home.ask.learnat.v1'
interface LearnAt {
  aliases: Record<string, string>
  fb: string
}
const parseLearnAt = (raw: string | null): LearnAt => {
  const v = (raw ? JSON.parse(raw) : {}) as { aliases?: unknown; fb?: unknown }
  const aliases = v.aliases && typeof v.aliases === 'object' && !Array.isArray(v.aliases) ? Object.fromEntries(Object.entries(v.aliases as Record<string, unknown>).filter((e): e is [string, string] => typeof e[1] === 'string')) : {}
  return { aliases, fb: typeof v.fb === 'string' ? v.fb : '' }
}
const readLearnAt = (): LearnAt => read(HOME_LEARN_AT_KEY, parseLearnAt, { aliases: {}, fb: '' })

/** 한 칸 — 별명('alias:별명' → 업체) 또는 평가('fb' → 쌓인 평가) */
export interface Learned {
  at: string
  client?: string
  fb?: HomeFeedback
}

/** 클라우드 한 줄 다듬기 — 모르는 칸 · 깨진 값은 버린다 */
export function learnedOf(v: unknown): Record<string, Learned> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return {}
  const out: Record<string, Learned> = {}
  for (const [k, x0] of Object.entries(v as Record<string, unknown>)) {
    const x = x0 as Record<string, unknown>
    if (!x || typeof x !== 'object' || typeof x.at !== 'string') continue
    if (k === 'fb' && x.fb && typeof x.fb === 'object') out.fb = { at: x.at, fb: parseFeedback(JSON.stringify(x.fb)) }
    else if (k.startsWith('alias:') && k.length >= 8 && k.length <= 66 && typeof x.client === 'string' && x.client) out[k] = { at: x.at, client: x.client.slice(0, 80) }
  }
  return out
}

/** 이 기기의 별명 · 평가 → 칸들(배운 때가 없는 예전 기록은 빈 시각 — 클라우드 쪽이 있으면 그쪽이 이긴다) */
export function learnedStore(aliases: Record<string, string>, fb: HomeFeedback, at: LearnAt): Record<string, Learned> {
  const out: Record<string, Learned> = {}
  for (const [a, client] of Object.entries(aliases)) out[`alias:${a}`] = { at: at.aliases[a] ?? '', client }
  const used = fb.up > 0 || Object.keys(fb.down).length > 0 || fb.liked.length > 0
  if (used || at.fb) out.fb = { at: at.fb, fb }
  return out
}

/** 별명 200 + 평가 1 */
export const LEARN_ROW: KeyedRowSpec<Learned> = { module: 'home', bucket: 'ask', rowPrefix: 'homelearn_', field: 'learned', max: 201, parse: learnedOf }

const learnCloud = keyedCloudSync<Learned>({
  ...LEARN_ROW,
  local: () => learnedStore(homeAliases(), homeFeedback(), readLearnAt()),
  running: () => new Set(),
  adopt: (next, keys) => {
    const aliases = homeAliases()
    const at = readLearnAt()
    let fb: HomeFeedback | null = null
    for (const k of keys) {
      const x = next[k]
      if (k === 'fb' && x.fb) {
        fb = x.fb
        at.fb = x.at
      } else if (k.startsWith('alias:') && x.client) {
        aliases[k.slice(6)] = x.client
        at.aliases[k.slice(6)] = x.at
      }
    }
    write(HOME_ALIAS_KEY, aliases)
    if (fb) write(HOME_FB_KEY, fb)
    write(HOME_LEARN_AT_KEY, at)
  },
  changed: () => undefined,
})

/** 오늘 화면을 열 때 · 돌아올 때 · 인터넷이 다시 될 때 — ws 가 null 이면(팀장 화면 보기 · 브라우저 저장 모드) 올리지 않는다 */
export const openHomeLearnSync = (ws: string | null): Promise<void> => learnCloud.open(ws)

export interface AskPlan {
  question: string
  clientIds: string[]
  /** AI 를 부를 수 있나(대표 · 팀장) */
  canAI: boolean
  /** D-498 함께 올린 서류(읽기 끝난 것) */
  docs?: readonly ChatDoc[]
  /** D-730 AI 비서 기억 창고(대표 · 내부 팀장만 — 구독 고객 · 대표가 팀장 화면으로 볼 때는 null) */
  memory?: { ws: string | null; owner: string } | null
  /** 보낼 자료 · 규칙 답 — 묻는 순간 만든다(판정 엔진은 이때 받는다) */
  prepare: () => Promise<{ bundle: AssistBundle; rule: RuleAnswer; docCompany?: DocCompany | null; plans?: PlanChip[]; talk?: HomeTurn['talk'] }>
}

/** D-498 질문마다 올린 파일(메모리에만 — 새로 고치면 사라진다 · 저장하면 지운다) */
const pendingDocs = new Map<string, ChatDoc[]>()
export const docsOfTurn = (id: string): ChatDoc[] => pendingDocs.get(id) ?? []

/** 서류를 업체 서류함 · 새 업체 등록으로 넘긴 뒤 — 같은 파일을 두 번 넘기지 않게 */
export function markDocsSaved(id: string, how: 'client' | 'new'): void {
  pendingDocs.delete(id)
  commit((cur) => cur.map((t) => (t.id === id && t.docs ? { ...t, docs: { ...t.docs, saved: how } } : t)))
}

/** 묻기 — 묻는 중이면 무시. AI 가 안 되면(연결 없음 · 오류) 규칙으로 정리한 답을 같은 자리에 */
export async function askHome(plan: AskPlan): Promise<void> {
  const q = plan.question.trim()
  if (!q || state.busy) return
  const id = uid()
  const owner = liveOwner()
  const before = state.turns
  const docs = (plan.docs ?? []).filter((d) => d.status === 'done')
  if (docs.length) pendingDocs.set(id, [...docs])
  commit((cur) => [...cur, { id, at: new Date().toISOString(), q, clientIds: plan.clientIds, status: 'pending', ...(docs.length ? { docs: { names: docs.map((d) => d.file.name), labels: docs.map((d) => d.label) } } : {}) }])
  set({ busy: true })
  const finish = (patch: Partial<HomeTurn>, say = true) => {
    if (liveOwner() !== owner) return
    commit((cur) => cur.map((t) => (t.id === id ? { ...t, ...patch } : t)))
    // D-788 답도 소리로 — 켜 둔 사람만 · 답 머리 한 줄(AI 가 못 답해도 규칙 정리는 읽는다 · 답을 못 만든 안내는 읽지 않는다)
    if (say && patch.answer?.headline) speakResult(answerSpeech(patch.answer.headline))
  }
  let rule: RuleAnswer | null = null
  try {
    const prep = await plan.prepare()
    rule = prep.rule
    // 서류의 회사(등록된 업체 · 새 업체) — 답 아래 [서류함에 넣기 · 새 업체로 등록] 단추가 쓴다
    if (docs.length && prep.docCompany !== undefined) {
      const company = prep.docCompany
      commit((cur) => cur.map((t) => (t.id === id && t.docs ? { ...t, docs: { ...t.docs, company }, clientIds: company?.clientId && !t.clientIds.includes(company.clientId) ? [company.clientId, ...t.clientIds].slice(0, 3) : t.clientIds } : t)))
    }
    // 맞는 상황 예시 — AI 답이든 규칙 정리든 답 아래 같은 단추
    const hasTalk = !!prep.talk && (prep.talk.answers.length > 0 || (prep.talk.numbers?.length ?? 0) > 0 || !!prep.talk.next)
    if (prep.plans?.length || hasTalk) {
      const extra: Partial<HomeTurn> = { ...(prep.plans?.length ? { plans: prep.plans } : {}), ...(hasTalk ? { talk: prep.talk } : {}) }
      commit((cur) => cur.map((t) => (t.id === id ? { ...t, ...extra } : t)))
    }
    if (!plan.canAI) {
      finish({ status: 'rule', answer: prep.rule, links: prep.rule.links, why: '' })
      return
    }
    const prior = priorTurnsSection(before.map((t) => ({ q: t.q, headline: t.answer?.headline })))
    const rules = preferenceRules(homeFeedback())
    let sections = [...prep.bundle.context.sections.slice(0, prior ? 11 : 12), ...(prior ? [prior] : [])]
    // D-730 기억은 어디서나 — "기억해 줘: …" 는 AI 비서 기억 창고에 바로 · 물음 · 물어본 업체에 맞는 기억만 같이(못 읽으면 그냥 묻는다)
    if (plan.memory) {
      try {
        const pm = await import('../assistant/panelMemory')
        const cid = plan.clientIds[0] ?? ''
        const saved = await pm.rememberForClient(plan.memory.ws, plan.memory.owner, q, cid).catch(() => null)
        if (saved) commit((cur) => cur.map((t) => (t.id === id ? { ...t, remembered: saved.text } : t)))
        const mem = await pm.memoryForClient(plan.memory.ws, plan.memory.owner, q, cid)
        sections = pm.withMemorySection(sections, mem.section)
      } catch {
        // 기억을 못 읽어도 묻기는 그대로
      }
    }
    const context = {
      ...prep.bundle.context,
      sections,
      rules: [...(prep.bundle.context.rules ?? []), ...rules],
    }
    // D-638 요청 번호 · 열 링크를 줄에 먼저 적어 둔다 — 답을 기다리다 화면이 닫혀도 다시 열면 이 번호로 받아 와 같은 링크로 보인다
    const rid = newRequestId()
    commit((cur) => cur.map((t) => (t.id === id ? { ...t, rid, links: prep.bundle.links } : t)))
    const run = await callAssist({ requestId: rid, assistId: 'home.chat', page: 'today', choice: readChoice(), context, ask: q, origin: 'panel', onText: (text) => liveOwner() === owner && set({ preview: text ? { id, text } : null }) })
    // D-638 모든 대화창이 같은 길로 읽는다 — JSON 껍데기 0 · 끝이 잘린 답은 한 줄
    const { cut, ...answer } = chatAnswerOf(run)
    finish({ status: 'ai', answer, cut: cut || undefined, links: prep.bundle.links, model: run.servedModel || run.model, ...(run.basis?.length ? { basis: run.basis } : {}) })
  } catch (e) {
    const why = e instanceof Error && e.message ? e.message : 'AI 연결을 확인해 주세요'
    finish({ status: 'rule', answer: rule ?? { headline: '답을 만들지 못했어요. 잠시 뒤 다시 물어봐 주세요.', items: [] }, links: rule?.links ?? {}, why }, rule !== null)
  } finally {
    set({ busy: false, preview: null })
  }
}

/**
 * D-638 화면이 닫혀 있던 사이에 온 답 받아 오기 — '다시 받아 오는 중' 줄마다 그 요청 번호로 서버에 묻는다.
 * 답 → AI 답으로 채움 · 아직 쓰는 중 → 다음에 다시(오늘로 돌아올 때 · 창으로 돌아올 때) · 서버에 없음 → '다시 물어봐 주세요'.
 */
export async function resumeHomeTurns(): Promise<void> {
  const owner = liveOwner()
  for (const t of state.turns.filter((x) => x.resume && x.rid)) {
    const got = await resumeOnce(t.rid as string)
    if (liveOwner() !== owner) return
    if (got === 'pending') continue
    commit((cur) =>
      cur.map((x) =>
        x.id !== t.id
          ? x
          : got
            ? (() => {
                const { cut, ...answer } = chatAnswerOf(got)
                return { ...x, status: 'ai' as const, resume: undefined, why: '', answer, cut: cut || undefined, model: got.servedModel || got.model }
              })()
            : { ...x, resume: undefined, why: '답을 받기 전에 화면을 닫았어요 — 다시 물어봐 주세요.', answer: { headline: '답을 받지 못했어요.', items: [] } },
      ),
    )
  }
}

if (typeof window !== 'undefined') {
  queueMicrotask(() => void resumeHomeTurns())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void resumeHomeTurns()
  })
}

/** 👍 · 👎 — 다음 답의 말하기 규칙으로 쌓인다 */
export function rateTurn(id: string, vote: { up: true } | { up: false; reason: DownReason }): void {
  const t = state.turns.find((x) => x.id === id)
  if (!t) return
  write(HOME_FB_KEY, withFeedback(homeFeedback(), vote.up ? { up: true, q: t.q, headline: t.answer?.headline ?? '' } : vote))
  write(HOME_LEARN_AT_KEY, { ...readLearnAt(), fb: new Date().toISOString() })
  learnCloud.push()
  commit((cur) => cur.map((x) => (x.id === id ? { ...x, rated: vote.up ? 'up' : 'down' } : x)))
}

/** D-502 말한 사정을 업체에 기록했다 */
export function markTalkSaved(id: string, memoLeft = false): void {
  commit((cur) => cur.map((t) => (t.id === id && t.talk ? { ...t, talk: { ...t.talk, saved: true, memoLeft: memoLeft || undefined } } : t)))
}

/** D-899 그 줄의 '시킬 말' 을 길잡이로 읽어 본 결과(한 번만 읽는다 — 새로 고쳐도 다시 실행하지 않게 적어 둔다) */
export function markDoSay(id: string, say: string, auto: boolean): void {
  commit((cur) => cur.map((t) => (t.id === id ? { ...t, doSay: say, ...(auto ? { doAuto: true } : {}) } : t)))
}

/** D-902 여러 걸음을 읽어 본 결과 — 바로 보여 준 말 · 한 번씩 누를 말(doSay 는 '' 로 — 다시 읽지 않게) */
export function markDoSteps(id: string, shown: readonly string[], steps: readonly string[]): void {
  commit((cur) => cur.map((t) => (t.id === id ? { ...t, doSay: '', ...(shown.length ? { doShown: [...shown] } : {}), ...(steps.length ? { doSteps: [...steps] } : {}) } : t)))
}

/** D-902 걸음 하나를 눌렀다 */
export function markDoStepDone(id: string, index: number): void {
  commit((cur) => cur.map((t) => (t.id === id && !(t.doDone ?? []).includes(index) ? { ...t, doDone: [...(t.doDone ?? []), index] } : t)))
}

/** D-499 '다음에 할 일' 한 줄을 할 일로 넣었다 */
export function markTodoDone(id: string, index: number): void {
  commit((cur) => cur.map((t) => (t.id === id ? { ...t, todoDone: [...new Set([...(t.todoDone ?? []), index])] } : t)))
}

export function clearHomeTurns(): HomeTurn[] {
  const prev = state.turns
  commit(() => [])
  return prev
}
export function restoreHomeTurns(turns: readonly HomeTurn[]): void {
  commit(() => [...turns])
}

/** 오늘로 돌아올 때 — 묻는 중이 아니면 저장된 대화를 다시 읽는다(다른 계정 · 다른 창에서 바뀐 것) */
export function syncHomeTurns(): void {
  if (state.busy) return
  const turns = read(HOME_ASK_KEY, parseTurns, [])
  if (JSON.stringify(turns) !== JSON.stringify(state.turns)) set({ turns })
  void resumeHomeTurns()
}

const subscribe = (f: () => void) => {
  subs.add(f)
  return () => {
    subs.delete(f)
  }
}
const snapshot = () => state
export function useHomeAsk(): HomeAskState {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
