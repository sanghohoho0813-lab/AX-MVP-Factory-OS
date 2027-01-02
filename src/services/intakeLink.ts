/**
 * L-9 · D-609 고객(컨설턴트)마다 상담 신청 링크 — 서버 0027(intake_link_* · public_intake_*).
 *
 *  - 문은 DB 가 지킨다(주인만 만들기 · 공개 화면은 제목 · 소개만 · 신청은 그 작업공간 잠재고객으로) — 이 파일은 부르고 모양을 맞출 뿐이다.
 *  - 0027 전(함수 없음) · 되돌린 뒤(실행 권한 없음) · 로컬 모드 → 'missing' — 링크 칸은 그리지 않는다(지금과 같다).
 *  - 공개 신청 화면(/ask/<주소>)은 로그인 없이 — 여기 공개 함수 둘만 부른다.
 */
import { getDataModeConfig } from '../data/dataMode'
import { getSupabaseClient } from '../lib/supabase/client'
import { INTAKE_DEFAULT_SOURCE, NOT_TAG, referTag } from '../lib/referTag'
import { postTag } from '../lib/postTag'
import { NO_PICKS, cleanPicks, pickTag, type AskPicks } from '../lib/askPicks'

/** 공개 화면 '어디서 보고 오셨어요?' — 서버가 받는 값(그 밖은 '상담 링크'). 영업 관리 유입 경로 목록 · 글 보고 온 곳 세기(D-574)와 같은 말 */
export const INTAKE_SOURCES = ['스레드', '인스타', '유튜브', '블로그'] as const
export type IntakeSource = (typeof INTAKE_SOURCES)[number]
/** 경로를 안 고르면 서버가 적는 유입 경로 */
export { INTAKE_DEFAULT_SOURCE }
/** 링크로 들어온 잠재고객의 다음 할 일(서버가 적는 글 그대로) */
export const INTAKE_NEXT_ACTION = '상담 신청 — 연락드리기'

/** ?from= 에 올 수 있는 영어 이름 → 경로 */
const FROM_ALIAS: Record<string, IntakeSource> = {
  threads: '스레드', thread: '스레드', instagram: '인스타', insta: '인스타', ig: '인스타',
  youtube: '유튜브', yt: '유튜브', shorts: '유튜브', blog: '블로그', naver: '블로그',
}

export interface IntakeLink {
  slug: string
  title: string
  intro: string
  createdAt: string
  received: number
  lastAt: string
}

export type IntakeState = { role: 'none' } | { role: 'owner'; link: IntakeLink | null; closed: number }

export const INTAKE_CHANGED = 'axmvp:intake-link-changed'

// ---------------------------------------------------------------- 규칙(순수)

const str = (v: unknown): string => (typeof v === 'string' ? v : '')

export function parseIntakeState(raw: unknown): IntakeState {
  if (!raw || typeof raw !== 'object') return { role: 'none' }
  const o = raw as Record<string, unknown>
  if (o.role !== 'owner') return { role: 'none' }
  const l = o.link && typeof o.link === 'object' ? (o.link as Record<string, unknown>) : null
  const slug = l ? str(l.slug) : ''
  return {
    role: 'owner',
    link: l && /^[0-9a-f]{12}$/.test(slug)
      ? { slug, title: str(l.title), intro: str(l.intro), createdAt: str(l.createdAt), received: Number(l.received) || 0, lastAt: str(l.lastAt) }
      : null,
    closed: Number(o.closed) || 0,
  }
}

/** 공개 주소 — 지금 열린 주소(운영 · 미리 보기 모두 같은 곳) */
export function intakeUrl(slug: string, origin: string = typeof window !== 'undefined' ? window.location.origin : ''): string {
  return `${origin.replace(/\/+$/, '')}/ask/${slug}`
}

/** 글 끝 · 프로필에 붙일 한 줄 */
export function intakeLine(slug: string, origin?: string): string {
  return `상담 신청은 여기로 → ${intakeUrl(slug, origin)}`
}

/** 내 브랜드 '끝인사 · 바라는 행동' 칸 한도(brandProfile BRAND_FIELDS 의 ending 과 같은 값) */
export const ENDING_MAX = 200

/**
 * D-664 끝인사(짧은 글은 본인 댓글 · 긴 영상은 설명란에 들어가는 한 줄 — endingUse)에 상담 신청 주소 넣기 — 마케팅 글 → 상담 신청 → 잠재고객이 한 줄로.
 *   same     이미 이 주소가 들어 있다(그대로)
 *   replaced 예전 상담 신청 주소(/ask/…)가 있었다 → 새 주소로 바꿈(주소를 새로 만든 뒤)
 *   added    끝인사 뒤에 한 줄 붙임(비어 있으면 그 한 줄이 끝인사)
 *   long     붙이면 한도를 넘는다 → 바꾸지 않음(사람이 끝인사를 줄인다)
 */
export function endingWithIntake(ending: string, slug: string, origin?: string): { text: string; state: 'same' | 'replaced' | 'added' | 'long' } {
  const cur = (ending ?? '').trim()
  const url = intakeUrl(slug, origin)
  if (cur.includes(url)) return { text: cur, state: 'same' }
  const OLD = /\S*\/ask\/[0-9a-z]{6,40}/i
  if (OLD.test(cur)) {
    const next = cur.replace(OLD, url)
    return next.length <= ENDING_MAX ? { text: next, state: 'replaced' } : { text: cur, state: 'long' }
  }
  const next = cur ? `${cur} ${intakeLine(slug, origin)}` : intakeLine(slug, origin)
  return next.length <= ENDING_MAX ? { text: next, state: 'added' } : { text: cur, state: 'long' }
}

/** 처음 만들 때 제목 — '김은혜 상담 신청'. 이름이 비었거나 기본 이름이면 '상담 신청' */
export function defaultIntakeTitle(name: string, company = ''): string {
  const n = name.trim()
  const who = n && !['사용자', '팀장님', 'Pilot'].includes(n) ? n : company.trim()
  return who ? `${who} 상담 신청`.slice(0, 40) : '상담 신청'
}

/** 주소 /ask/<12자리> 에서 주소 조각을 꺼낸다 — 아니면 ''(App.tsx 첫 조각용 작은 파일과 같은 것) */
export { slugFromPath } from '../lib/askPath'

/** ?from=threads 같은 꼬리 → 경로(모르면 '') */
export function sourceFromQuery(search: string): IntakeSource | '' {
  const raw = new URLSearchParams(search).get('from')?.trim() ?? ''
  if (!raw) return ''
  if ((INTAKE_SOURCES as readonly string[]).includes(raw)) return raw as IntakeSource
  return FROM_ALIAS[raw.toLowerCase()] ?? ''
}

export interface IntakeForm {
  name: string
  companyName: string
  phone: string
  email: string
  message: string
  /** '소개' 는 서버가 받는 유입 경로 값이 아니다 — 하고 싶은 말 맨 앞 표시로 보낸다(lib/referTag) */
  source: IntakeSource | '소개' | ''
  /** D-1023 소개해 주신 분(적었으면) */
  referrer: string
  /** D-1023 소개 주소의 7자리(?by=) — 없으면 '' */
  by: string
  /** D-1047 어느 글의 주소로 왔는지 7자리(?p=) — 없으면 '' */
  post: string
  /** D-1116 눌러서 답한 것 — 무엇이 궁금한지 · 어떤 회사인지 · 언제 전화가 좋은지(모두 안 골라도 된다) */
  picks: AskPicks
  consent: boolean
  /** 사람 눈에 안 보이는 칸 — 로봇이 채운다 */
  website: string
}

export const EMPTY_INTAKE_FORM: IntakeForm = { name: '', companyName: '', phone: '', email: '', message: '', source: '', referrer: '', by: '', post: '', picks: NO_PICKS, consent: false, website: '' }

/** 신청 글 맨 앞에 실려 가는 표시 — 소개 · 어느 글 → 눌러서 답한 것 → (적은 글이 표시처럼 시작하면) 보이지 않는 글자 하나 */
export const introOf = (f: IntakeForm): string => {
  const from = referTag({ by: f.by, name: f.source === '소개' ? f.referrer : '', on: f.source === '소개' }) || postTag(f.post)
  const picked = pickTag(f.picks)
  // 누른 답을 떼고 나면 적은 글이 맨 앞이 된다 — 그때 소개 표시로 읽히지 않게
  const guard = (!from || picked) && /^\((?:소개|글 )/.test(f.message.trim()) ? NOT_TAG : ''
  return `${from}${picked}${guard}`
}
/** 하고 싶은 말 글자 수 — 서버는 표시까지 더해 500자에서 자른다 */
export const messageMax = (f: IntakeForm): number => 500 - introOf(f).length

/**
 * D-1062 적은 번호를 걸 수 있는 꼴로 — 전각 숫자 · 점은 고치고, 자릿수가 모자라면 '' 대신 그대로 돌려준다(아래 확인이 말한다).
 * 예전에는 '--------' · '010-1234' 도 '곧 연락드릴게요' 로 접수돼 컨설턴트가 연락할 길이 없었다.
 */
export const cleanPhone = (raw: string): string => raw.normalize('NFKC').replace(/[.·∙•‐-―−~]/g, '-').replace(/\s+/g, ' ').trim()
export function phoneProblem(raw: string): string {
  const p = cleanPhone(raw)
  if (!p) return ''
  const n = p.replace(/[^0-9]/g, '')
  if (!/^[0-9+() -]{8,20}$/.test(p) && n.length >= 8) return '휴대폰 번호는 숫자로 적어 주세요. 예: 010-1234-5678'
  if (/[^0-9+() -]/.test(p)) return '휴대폰 번호는 숫자로 적어 주세요. 예: 010-1234-5678'
  const local = /^\+?82/.test(p.replace(/[() -]/g, '')) ? `0${n.slice(2).replace(/^0/, '')}` : n
  const ok = p.startsWith('+') && !/^\+82/.test(p.replace(/[() -]/g, ''))
    ? n.length >= 8 && n.length <= 15
    : /^010/.test(local) ? local.length === 11
      : /^01[16789]/.test(local) ? local.length === 10 || local.length === 11
        : /^02/.test(local) ? local.length === 9 || local.length === 10
          : /^0/.test(local) ? local.length === 10 || local.length === 11 || local.length === 12
            : /^1[5-9]\d\d/.test(local) && local.length === 8
  return ok ? '' : '전화번호가 한두 자리 다른 것 같아요. 다시 확인해 주세요. 예: 010-1234-5678'
}

/** 보내기 전 확인(서버와 같은 규칙) — 문제 있으면 사람 말로 한 줄, 없으면 '' */
export function validateIntake(f: IntakeForm): string {
  if (!f.name.trim() && !f.companyName.trim()) return '이름이나 회사 이름을 적어 주세요.'
  const phone = f.phone.trim()
  const email = f.email.trim()
  if (!phone && !email) return '연락받을 휴대폰 번호(또는 이메일)를 적어 주세요.'
  const wrong = phoneProblem(phone)
  if (wrong) return wrong
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return '이메일 모양이 맞지 않아요. 예: name@example.com'
  if (f.message.trim().length > messageMax(f)) return `하고 싶은 말은 ${messageMax(f)}자까지 적을 수 있어요.`
  if (!f.consent) return '연락을 위해 적은 내용을 보내는 데 동의해 주세요.'
  return ''
}

/** 서버 오류 → 사람 말 */
export function intakeErrorText(error: unknown): string {
  const msg = String((error as { message?: string })?.message ?? '')
  if (/too many requests/i.test(msg)) return '지금 신청이 몰렸어요. 10분쯤 뒤에 다시 보내 주세요 — 적은 글은 그대로 있어요.'
  if (/consent/i.test(msg)) return '연락을 위해 적은 내용을 보내는 데 동의해 주세요.'
  if (/name required/i.test(msg)) return '이름이나 회사 이름을 적어 주세요.'
  if (/contact required/i.test(msg)) return '연락받을 휴대폰 번호(또는 이메일)를 적어 주세요.'
  if (/invalid phone/i.test(msg)) return '휴대폰 번호는 숫자로 적어 주세요. 예: 010-1234-5678'
  if (/invalid email/i.test(msg)) return '이메일 모양이 맞지 않아요. 예: name@example.com'
  if (/[가-힣]/.test(msg)) return msg
  return '잠깐 연결이 안 됐어요. 잠시 뒤 다시 보내 주세요.'
}

/** 함수가 없거나(0027 전) 실행 권한이 없으면(되돌림) 'missing' 으로 본다 */
export function isIntakeMissing(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false
  const code = String(error.code ?? '')
  return (
    code === '42883' || code === 'PGRST202' || code === '42501' ||
    /could not find the function|does not exist|schema cache|permission denied for function/i.test(String(error.message ?? ''))
  )
}

/** '11월 14일' — 한국 날짜 */
export function koDay(iso: string): string {
  const t = Date.parse(iso)
  if (!Number.isFinite(t)) return ''
  const d = new Date(t + 9 * 60 * 60 * 1000)
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`
}

// ---------------------------------------------------------------- 서버 — 주인 화면

export type IntakeLoad = { status: 'ready'; state: IntakeState } | { status: 'missing' } | { status: 'off' }

const inflight = new Map<string, Promise<IntakeLoad>>()
/** 0027 전이면 한 시간 동안 다시 묻지 않는다(화면을 열 때마다 404 를 쌓지 않게 · 새로 고치면 다시 묻는다) */
let missingUntil = 0
const MISSING_MS = 60 * 60 * 1000

export function loadIntakeLink(workspaceId: string | null | undefined): Promise<IntakeLoad> {
  if (!workspaceId || getDataModeConfig().mode !== 'supabase') return Promise.resolve({ status: 'missing' })
  if (Date.now() < missingUntil) return Promise.resolve({ status: 'missing' })
  const hit = inflight.get(workspaceId)
  if (hit) return hit
  const run = (async (): Promise<IntakeLoad> => {
    try {
      const { data, error } = await getSupabaseClient().rpc('intake_link_state', { p_ws: workspaceId })
      if (error) {
        if (!isIntakeMissing(error)) return { status: 'off' }
        missingUntil = Date.now() + MISSING_MS
        return { status: 'missing' }
      }
      return { status: 'ready', state: parseIntakeState(data) }
    } catch {
      return { status: 'off' }
    } finally {
      setTimeout(() => inflight.delete(workspaceId), 0)
    }
  })()
  inflight.set(workspaceId, run)
  return run
}

async function call(fn: string, args: Record<string, unknown>): Promise<IntakeState> {
  const { data, error } = await getSupabaseClient().rpc(fn, args)
  if (error) throw error
  const state = parseIntakeState(data)
  try {
    window.dispatchEvent(new CustomEvent(INTAKE_CHANGED))
  } catch {
    // 듣는 쪽이 없어도 된다
  }
  return state
}

export const saveIntakeLink = (workspaceId: string, title: string, intro: string) => call('intake_link_save', { p_ws: workspaceId, p_title: title, p_intro: intro })
export const rotateIntakeLink = (workspaceId: string) => call('intake_link_rotate', { p_ws: workspaceId })
export const offIntakeLink = (workspaceId: string) => call('intake_link_off', { p_ws: workspaceId })

// ---------------------------------------------------------------- 서버 — 공개 화면(로그인 없음)

/** appends — 서버가 하루 안에 다시 보낸 글도 이어 적는다(0042 적용 뒤). 아니면 처음 것만 남는다 */
export type PublicFormLoad = { status: 'open'; title: string; intro: string; appends: boolean } | { status: 'closed' } | { status: 'error' }

export async function loadPublicIntakeForm(slug: string): Promise<PublicFormLoad> {
  if (!slug || getDataModeConfig().mode !== 'supabase') return { status: 'closed' }
  try {
    const { data, error } = await getSupabaseClient().rpc('public_intake_form', { p_slug: slug })
    if (error) return isIntakeMissing(error) ? { status: 'closed' } : { status: 'error' }
    if (!data || typeof data !== 'object') return { status: 'closed' }
    const o = data as Record<string, unknown>
    return { status: 'open', title: str(o.title) || '상담 신청', intro: str(o.intro), appends: o.again === true }
  } catch {
    return { status: 'error' }
  }
}

/**
 * D-1035 이 기기에서 보낸 신청 — 하루 안에 같은 연락처로 다시 보내면 서버(0027)는 'ok' 만 돌려주고 새로 적은 글을 적지 않는다.
 * 그때 '전달됐어요' 라고 하지 않으려고 주소마다 '언제 보냈나' 만 이 브라우저에 남긴다(번호는 그대로 두지 않고 알아볼 수 없는 숫자로).
 */
const SENT_KEY = (slug: string): string => `axmvp.asked.${slug}`
const DAY_MS = 24 * 60 * 60 * 1000
const markOf = (text: string): string => {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(36)
}
type SentStore = Pick<Storage, 'getItem' | 'setItem'>
type SentForm = Pick<IntakeForm, 'phone' | 'email' | 'message'> & { picks?: AskPicks }
/** m 누구(연락처) · w 무슨 글 · at 처음 보낸 때 */
interface SentMark { m: string; w: string; at: number; /** 보냈는데 답을 못 받았다 — 들어갔는지 모른다 */ u?: 1 }
const whoOf = (f: SentForm): string => markOf(f.phone.replace(/[^0-9]/g, '') || f.email.trim().toLowerCase())
/** 적은 글 + 누른 답 — 하나도 없으면 '' */
const saidIn = (f: SentForm): string => `${pickTag(f.picks ?? NO_PICKS)}${f.message}`.replace(/\s+/g, ' ').trim()
const wordsOf = (f: SentForm): string => markOf(saidIn(f))
const sentOf = (store: SentStore, slug: string, now: number): SentMark[] => {
  try {
    const list = JSON.parse(store.getItem(SENT_KEY(slug)) ?? '[]') as unknown
    return Array.isArray(list) ? (list as SentMark[]).filter((x) => x && typeof x.m === 'string' && typeof x.at === 'number' && now - x.at >= 0 && now - x.at < DAY_MS) : []
  } catch {
    return []
  }
}
/** 저장 공간을 막아 둔 브라우저(사생활 보호 모드)에서는 읽기만 해도 오류가 난다 — 신청 결과가 '안 됐어요' 로 바뀌지 않게 */
const browserStore = (): SentStore | null => {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}
/**
 * 방금 보낸 것을 적어 두고, 새로 적은 글이 버려졌는지 돌려준다 — 하루 안에 같은 연락처로 '다른 글' 을 또 보냈을 때만 참.
 * 처음 보낸 때는 그대로 둔다(다시 보냈다고 하루를 새로 세지 않는다 · 서버와 같은 셈).
 */
export function noteSent(slug: string, f: SentForm, now = Date.now(), store: SentStore | null = browserStore()): boolean {
  if (!store) return false
  const list = sentOf(store, slug, now)
  const before = list.find((x) => x.m === whoOf(f))
  if (before) return saidIn(f) !== '' && before.w !== wordsOf(f)
  try {
    store.setItem(SENT_KEY(slug), JSON.stringify([...list, { m: whoOf(f), w: wordsOf(f), at: now }].slice(-10)))
  } catch {
    // 못 남겨도 신청은 그대로 간다
  }
  return false
}

/**
 * D-1062 답을 못 받은 신청도 적어 둔다 — 실제로는 들어갔는데 '연결이 안 됐어요' 를 보고 글을 고쳐 다시 보내면,
 * 서버에는 처음 글만 남고 화면은 '잘 전달됐어요' 라고 했다. 들어갔는지 모르므로 단정하지 않고 'maybe' 로 말한다.
 */
export function noteUnsure(slug: string, f: SentForm, now = Date.now(), store: SentStore | null = browserStore()): void {
  if (!store) return
  const list = sentOf(store, slug, now)
  if (list.some((x) => x.m === whoOf(f))) return
  try {
    store.setItem(SENT_KEY(slug), JSON.stringify([...list, { m: whoOf(f), w: wordsOf(f), at: now, u: 1 }].slice(-10)))
  } catch {
    // 못 남겨도 신청은 그대로 간다
  }
}
/** 이번에 받은 'ok' 를 뭐라고 말할까 — sent 전달됨 · again 새 글은 버려짐 · maybe 처음 글과 고친 글 가운데 어느 것이 들어갔는지 모름 */
export function sentKind(slug: string, f: SentForm, now = Date.now(), store: SentStore | null = browserStore()): 'sent' | 'again' | 'maybe' {
  const before = store ? sentOf(store, slug, now).find((x) => x.m === whoOf(f)) : undefined
  if (before?.u) return saidIn(f) !== '' && before.w !== wordsOf(f) ? 'maybe' : 'sent'
  return noteSent(slug, f, now, store) ? 'again' : 'sent'
}
/** 서버가 까닭을 말한 거절(적은 것이 틀림 · 몰림)인지, 답을 못 받은 것인지 */
export const unanswered = (cause: unknown): boolean => !/too many requests|consent|required|invalid|[가-힣]/i.test(String((cause as { message?: string })?.message ?? ''))

/** 이 탭에서 적던 글 — 카카오톡에 다녀오는 사이 화면이 다시 열려도 처음부터 적지 않게(동의는 다시 누른다 · 보내면 지운다) */
const DRAFT_KEY = (slug: string): string => `axmvp.ask.${slug}`
const DRAFT_FIELDS = ['name', 'companyName', 'phone', 'email', 'message', 'referrer'] as const
export function keptAsk(slug: string): Partial<IntakeForm> {
  try {
    const o = JSON.parse(window.sessionStorage.getItem(DRAFT_KEY(slug)) ?? '{}') as Record<string, unknown>
    const out: Partial<IntakeForm> = {}
    for (const k of DRAFT_FIELDS) if (typeof o[k] === 'string') out[k] = o[k] as string
    if (o.source === '소개' || (INTAKE_SOURCES as readonly unknown[]).includes(o.source)) out.source = o.source as IntakeForm['source']
    const picks = cleanPicks(o.picks)
    if (picks) out.picks = picks
    return out
  } catch {
    return {}
  }
}
export function keepAsk(slug: string, f: IntakeForm | null): void {
  try {
    if (!f || (!DRAFT_FIELDS.some((k) => f[k].trim()) && !cleanPicks(f.picks))) window.sessionStorage.removeItem(DRAFT_KEY(slug))
    else window.sessionStorage.setItem(DRAFT_KEY(slug), JSON.stringify({ ...Object.fromEntries(DRAFT_FIELDS.map((k) => [k, f[k]])), source: f.source, picks: f.picks }))
  } catch {
    // 저장 공간을 막아 둔 브라우저 — 적던 글은 이 화면에만
  }
}

/** 'ok' = 접수됨(같은 연락처 다시 · 로봇 칸도 ok) · 'closed' = 그 사이 주소가 닫힘 */
export async function submitPublicIntake(slug: string, f: IntakeForm): Promise<'ok' | 'closed'> {
  const { data, error } = await getSupabaseClient().rpc('public_intake_submit', {
    p_slug: slug,
    p_payload: {
      name: f.name.trim(),
      company_name: f.companyName.trim(),
      phone: cleanPhone(f.phone),
      email: f.email.trim(),
      message: `${introOf(f)}${f.message.trim()}`.trim(),
      source: f.source === '소개' ? '' : f.source,
      consent: f.consent,
      website: f.website,
    },
  })
  if (error) {
    if (isIntakeMissing(error)) return 'closed'
    throw error
  }
  return data === 'closed' ? 'closed' : 'ok'
}
