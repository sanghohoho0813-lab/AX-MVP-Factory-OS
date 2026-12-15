/**
 * AI 도우미 서버 함수(D-239) — 화면마다 미리 만든 질문 단추를 누르면 여기로 온다. 브라우저는 AI 공급자를 직접 부르지 않는다.
 *
 *   GET  /api/ai-assist?status=1[&models=1]   공급자 · 모델 목록 · 기본 선택(키 · 주소 값은 빼고). models=1 이면 키로 모델 목록을 물어 '확인됨' 표시
 *   POST /api/ai-assist                       { requestId, assistId, page, choice:{provider, model}, context, ask?, skill? } → 결과(JSON · 토큰 · 비용)
 *     skill = D-263 대표가 정의한 /자체점검(자체점검 · 명세서/사업계획서 쓰기 단추에만 붙인다)
 *
 * 문지기는 AI 작업실과 같다(_ai/gate.js): 로그인 → 대표 권한 → 속도(도우미 몫 따로) → 같은 요청 번호는 한 번만 → 개인정보 한 번 더 지움.
 * 오류 응답에는 공급자 원문 · 키 · 주소를 넣지 않는다.
 * D-257 팀장(Pilot)도 연다 — 대표 지시 "일단은 Gemini 만": 모델 목록에 Gemini 만 · 다른 회사를 보내면 403(provider_not_allowed) ·
 *   대표 전용 화면(마케팅 radar · content) 단추는 403 · 지시문의 '대표' 는 이 화면을 쓰는 팀장으로 읽게 한 줄 더.
 * D-614(2026-11-15 대표 지시 "팀장 화면에 LLM 단추가 있어야 해 · 기본으로 제미나이 · 지피티(출력) · 클로드 각각 가장 싼 모델만") —
 *   내부 팀장(audience internal)은 세 회사 · 회사마다 가장 싼 모델 하나(tier cheap)만. 다른 모델을 보내도 서버가 가장 싼 모델로 바꿔 부른다.
 *   외부 구독 고객 · 누구인지 모를 때는 예전 그대로 Gemini 만(개인정보처리방침 초안의 국외 이전 회사가 Google 하나 — 늘리려면 방침부터).
 * D-260 영상 단추(radar.transcript) — { video: { id, start, end } } 만 받아 서버가 YouTube 주소를 만들고 Gemini 에 영상 그대로 붙인다(구간 15분까지).
 * D-654 녹음 단추(meeting.transcribe · 대표만) — { audio: { mime, data(base64), index, start } } 녹음 조각 하나를 Gemini 에 바로 붙인다.
 * D-717 AI 비서 녹음 파일(assistant.transcribe · 대표만)도 같은 길 — 화면이 파일을 80초 WAV 조각으로 잘라 보낸다.
 *   이 단추만 큰 요청(AUDIO_BODY_MAX)을 받는다 — 다른 단추는 예전 한도(256KB) 그대로. 녹음은 서버 어디에도 남기지 않는다(받아 적은 글만 답으로).
 */
import { ASSISTS, ASSIST_OUTPUT_SCHEMA, ASSIST_RULES, AUDIO_RULES, FREEDOM_RULES, PACKS, RADAR_RULES, SAFE_AX_OWNER, SAFE_RULES, SHORTS_RULES, THREADS_RULES, VIDEO_RULES, assistOf, assistSystem, buildAssistPrompt, topicPacks } from './_ai/assists.js'
import { CONFIDENTIAL_RULES, guardOutput, scrubBrand, scrubBrandDeep, secretIndex } from './_ai/guard.js'
import { IDEA_JUDGE, PATENT_JUDGE, VENTURE_JUDGE } from './_ai/judge.js'
import { ProviderError, extractJson, scrubDeep, scrubText, validate } from './_ai/core.js'
import { SKILL_MAX } from './_ai/judge.js'
import { BODY_MAX, __resetGateState, assistLimits, fail, failBody, rateCheck, readBody, send, whoCan } from './_ai/gate.js'
import { cleanBrand } from './_ai/brand.js'
import { customerLabel, customerOutput, stripOwnerContext } from './_ai/customerMarketing.js'
import { __resetUsageState, legacyAudience, myAccess, releaseUsage, reserveUsage, settleUsage, usageReady, usageUnits } from './_ai/usage.js'
import { loadResult, saveResult } from './_ai/results.js'
import { PROVIDERS, __resetProviderCache, callModel, catalogOf, cleanChoice, defaultChoice, priceOf, probeProvider, providerBase, providerKey, publicCatalog, streamModel, tierModel, tierOf } from './_ai/providers.js'
import { makeItemsPreview, makePreview } from './_ai/stream.js'

const IDEM_TTL = 15 * 60_000
/** D-638 답 다시 받기 — 이 서버가 아직 쓰는 중이면 이만큼 기다린다(그 뒤엔 '아직 쓰는 중' 으로 답하고 화면이 다시 묻는다) */
const RESULT_WAIT_MS = 25_000
/** 팀장 등급 중 외부 구독 고객(· 누구인지 모를 때)이 쓸 수 있는 AI 회사 */
export const PILOT_PROVIDERS = new Set(['gemini'])
/** D-614 내부 팀장이 쓸 수 있는 AI 회사 — 회사마다 가장 싼 모델 하나만(pilotModel) */
export const INTERNAL_PILOT_PROVIDERS = new Set(['gemini', 'openai', 'anthropic'])
/** 팀장 등급 계정이 쓸 수 있는 회사 — internal 이면 셋, 아니면 Gemini 하나 */
export const pilotProviders = (internal) => (internal ? INTERNAL_PILOT_PROVIDERS : PILOT_PROVIDERS)
/** D-614 내부 팀장은 회사마다 가장 싼 모델로 고정 — 다른 모델을 보내도 이것으로 */
export const pilotModel = (provider) => tierModel(provider, 'cheap')
/** 팀장 등급 계정이 내부 팀장인가 — 장부(0022)가 있으면 그 답 · 없으면 자기 os_access 의 audience(0024 전이면 내부). 모르면 아님 */
async function isInternal(acc, token) {
  if (acc && acc.state === 'ok') return acc.kind === 'internal'
  if (acc && acc.state === 'missing') return (await legacyAudience(token)) === 'internal'
  return false
}
// SAAS-1 특허 명세서(대표 전용 화면 · 대표 회사 기준)는 늘 막는다 — 벤처 사업계획서(기업인증 안)는 팀장도 쓴다(D-257)
// D-300 홈페이지 만들기(site)도 대표 전용 화면이라 팀장 · 고객은 늘 막는다
export const CUSTOMER_ALWAYS_BLOCKED = new Set(['patent', 'site'])
// SAAS-2 마케팅(레이더 · 홍보 글 · 스레드 · 숏폼)은 사용량 장부(0022 + AI_USAGE_SECRET)가 켜졌을 때만 고객에게 연다
export const MARKETING_PAGES = new Set(['radar', 'content', 'threads', 'shorts'])
/** 장부가 꺼진 지금 고객에게 닫힌 화면(예전 이름 — 시험이 쓴다) */
export const PILOT_BLOCKED_PAGES = new Set([...MARKETING_PAGES, ...CUSTOMER_ALWAYS_BLOCKED])
export function pilotBlocked(page, marketingOpen) {
  return CUSTOMER_ALWAYS_BLOCKED.has(page) || (!marketingOpen && MARKETING_PAGES.has(page))
}
/*
 * D-958 외부 구독 고객에게 닫힌 화면의 단추는 서버도 막는다 — 예전엔 화면만 닫혀 있어(customerAudience '화면 정리일 뿐')
 *   고객 계정이 요청을 직접 만들어 전문 모듈 · 지원사업 · 기업인증 · 벤처 단추와 AI 비서(기준 문서를 싣는 대화)를 부를 수 있었다.
 *   화면 쪽 닫는 표: config/moduleRegistry isCustomerHiddenPath(전문 모듈 묶음 · /assistant) — 새로 닫으면 여기에도.
 *   영업자 정산(agents)은 대표 전용 줄 — 팀장 등급 모두에게 닫힌 화면이라 팀장 · 고객 모두 막는다.
 */
export const CUSTOMER_CLOSED_PAGES = new Set(['module', 'grants', 'venture', 'cert'])
export const CUSTOMER_CLOSED_ASSISTS = new Set(['assistant.chat', 'assistant.transcribe'])
export const PILOT_CLOSED_PAGES = new Set(['agents'])
export function customerClosed(assist) {
  return CUSTOMER_CLOSED_PAGES.has(assist.page) || CUSTOMER_CLOSED_ASSISTS.has(assist.id)
}
const bearerOf = (req) => {
  const m = /^Bearer\s+([\w.-]{20,4096})$/.exec(String((req.headers && (req.headers.authorization || req.headers.Authorization)) || ''))
  return m ? m[1] : ''
}

/** 서버 목록에 있는 모델인가(D-958 — 목록 밖 모델은 단계를 몰라 가장 싸게 세어졌다) */
const listedModel = (provider, model) => catalogOf(provider).some((m) => m.id === model)
/** 부를 모델 — 내부 팀장은 회사마다 가장 싼 모델(D-614) · 구독 고객은 목록에 있는 모델만(목록 밖이면 가장 싼 모델 · D-958) · 대표는 고른 그대로 */
export function modelFor({ pilot, internal, provider, picked }) {
  if (pilot && internal) return pilotModel(provider)
  if (pilot && !listedModel(provider, picked)) return tierModel(provider, 'cheap')
  return picked
}
/** 팀장에게 보여 줄 모델 목록 — 허용된 회사만 · 기본도 그 안에서. D-614 내부 팀장은 회사마다 가장 싼 모델 하나만 보인다 */
function pilotCatalog(catalog, internal = false) {
  const allowed = pilotProviders(internal)
  const providers = catalog.providers
    .filter((p) => allowed.has(p.id))
    // D-958 구독 고객에게는 목록에 있는 모델만(이 키로 열리는 다른 모델 · 단계를 모르는 모델은 보이지 않는다)
    .map((p) => (internal ? { ...p, models: p.models.filter((m) => m.id === pilotModel(p.id)) } : { ...p, models: p.models.filter((m) => listedModel(p.id, m.id)) }))
  // D-958 구독 고객의 기본도 목록에 있는 모델만(목록 밖 기본 모델을 보이지 않게)
  const def = internal
    ? { provider: 'gemini', model: pilotModel('gemini') }
    : allowed.has(catalog.defaultChoice.provider) && listedModel(catalog.defaultChoice.provider, catalog.defaultChoice.model)
      ? catalog.defaultChoice
      : { provider: 'gemini', model: tierModel('gemini', 'cheap') }
  return { providers, defaultChoice: def }
}
/** D-353 [연결 점검] 누른 때(사람마다 20초에 한 번) */
const probeAt = new Map()
const inflight = new Map()
const ID_RE = /^[A-Za-z0-9_-]{8,80}$/
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/
/** D-260 한 번에 받아 적는 구간 끝 길이(초) — 60초 안에 답하도록 화면은 10분씩 나눠 보낸다 */
export const VIDEO_SEGMENT_MAX = 900

/**
 * D-260 영상 단추 — 화면이 보낸 영상 번호 · 구간만 받는다. 주소는 서버가 YouTube 주소로만 만든다(다른 주소 · 파일은 못 보냄).
 * 틀리면 null(부른 쪽이 400).
 */
/** D-654 녹음 조각 한 개의 크기(풀어 놓은 바이트) — 화면은 2분씩(24kbps ≈ 360KB) 끊어 보낸다 */
export const AUDIO_MAX_BYTES = 1_500_000
/** 녹음 단추가 받는 요청 한도(base64 는 4/3 배 + 자료 글) — Vercel 함수 한도(4.5MB)보다 넉넉히 아래 */
export const AUDIO_BODY_MAX = 2_300_000
/** 받는 소리 형식(브라우저 녹음 · 휴대폰 녹음 파일) — 뒤의 ';codecs=…' 는 떼고 본다 */
export const AUDIO_MIMES = new Set(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/flac', 'audio/x-m4a'])
const B64_RE = /^[A-Za-z0-9+/]+={0,2}$/

/**
 * D-654 녹음 조각 — 형식 · 크기 · 순번 · 시작 시각(초)이 맞아야. 틀리면 null(부른 쪽이 400).
 * x-m4a 는 mp4 로 맞춘다(같은 그릇). 너무 작은 조각(1KB 아래)은 소리가 아니다.
 */
export function cleanAudio(a) {
  if (!a || typeof a !== 'object') return null
  const raw = typeof a.mime === 'string' ? a.mime.split(';')[0].trim().toLowerCase() : ''
  if (!AUDIO_MIMES.has(raw)) return null
  const mime = raw === 'audio/x-m4a' ? 'audio/mp4' : raw === 'audio/x-wav' ? 'audio/wav' : raw === 'audio/mp3' ? 'audio/mpeg' : raw
  const data = typeof a.data === 'string' ? a.data : ''
  if (!data || data.length % 4 !== 0 || !B64_RE.test(data)) return null
  const bytes = (data.length / 4) * 3 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0)
  if (bytes < 1000 || bytes > AUDIO_MAX_BYTES) return null
  const index = Number(a.index ?? 0)
  const start = Number(a.start ?? 0)
  if (!Number.isInteger(index) || index < 0 || index > 200 || !Number.isInteger(start) || start < 0 || start > 6 * 3600) return null
  return { mime, data, index, start, bytes }
}

export function cleanVideo(v) {
  if (!v || typeof v !== 'object') return null
  const id = typeof v.id === 'string' ? v.id : ''
  const start = Number(v.start)
  const end = Number(v.end)
  if (!VIDEO_ID_RE.test(id) || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end - start > VIDEO_SEGMENT_MAX || end > 6 * 3600) return null
  return { uri: `https://www.youtube.com/watch?v=${id}`, start, end }
}

const clock = (sec) => {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = String(sec % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`
}

/** 시험용 — 기억한 것 비우기 */
export function __resetAiAssistState() {
  __resetGateState()
  __resetUsageState()
  __resetProviderCache()
  inflight.clear()
  probeAt.clear()
}

function timeoutMs() {
  const v = Number(process.env.AI_TIMEOUT_MS)
  return Math.min(Math.max(Number.isFinite(v) && v > 0 ? v : 55000, 5000), 295000)
}

/**
 * D-638 함수 한 번의 끝(vercel.json maxDuration 60초 · 바꾸면 AI_MAX_DURATION_MS 도) — AI 를 부를 수 있는 마지막 때.
 * 끝나기 8초 전까지만 AI 를 기다린다: 그 뒤의 정산 · 되돌림 · 답 보관이 함수가 잘리기 전에 끝나게
 * (예전: 조사 단추가 검색 55초 + 다시 55초를 기다리다 함수가 잘리면 '센 채 답 없음' 이 될 수 있었다).
 */
/** D-638 물음 글자 수 — 대화 · 직접 묻기는 2,000자(붙여 넣은 글 · 긴 질문), 나머지 단추는 500자 */
export const ASK_MAX_CHAT = 2000
export const ASK_MAX = 500
export function askLimit(id) {
  return /\.(?:chat|ask)$/.test(String(id || '')) ? ASK_MAX_CHAT : ASK_MAX
}
export const AFTER_AI_MS = 8000
function maxDurationMs() {
  const v = Number(process.env.AI_MAX_DURATION_MS)
  return Number.isFinite(v) && v >= 20000 ? Math.min(v, 300000) : 60000
}
/** 남은 시간 안에서 AI 를 기다릴 수 있는 만큼(최소 1초) */
export function aiBudget(deadline, now = Date.now()) {
  return Math.max(1000, Math.min(timeoutMs(), deadline - now))
}

/** D-264 서버만 가진 글(지시 · 기준 문서 · 점검 기준) — 답에 통째로 나오면 막는다 */
let SECRETS = null
const secrets = () =>
  (SECRETS ??= secretIndex([
    ...Object.values(PACKS),
    ...CONFIDENTIAL_RULES,
    ...ASSIST_RULES,
    ...RADAR_RULES,
    // D-633 마케팅 지시문(성공 공식 먼저 · 꼭 지킬 것)
    ...FREEDOM_RULES,
    ...SAFE_RULES,
    SAFE_AX_OWNER,
    ...THREADS_RULES,
    ...SHORTS_RULES,
    ...VIDEO_RULES,
    ...AUDIO_RULES,
    ...VENTURE_JUDGE,
    ...PATENT_JUDGE,
    ...IDEA_JUDGE.patent,
    ...IDEA_JUDGE.venture,
    ...Object.values(ASSISTS).flatMap((a) => a.instruction),
  ]))

/** SAAS-2 장부가 막은 요청(한도 · 같은 요청 · 장부 끊김) — AI 를 부르지 않고 이 상태 · 갈래로 답한다 */
class UsageError extends Error {
  constructor(status, code, extra = {}) {
    super(code)
    this.status = status
    this.code = code
    this.extra = extra
  }
}

async function runOnce(assist, choice, body, role, video = null, deadline = Date.now() + maxDurationMs() - AFTER_AI_MS, audio = null, onPreview = null, previewMode = 'head', basic = false) {
  const key = providerKey(choice.provider)
  const base = providerBase(choice.provider)
  // D-264 화면 자료 · 물음 · 대표 기준에서도 쓰지 않는 이름 · 출처 이름을 지우고 보낸다
  const scrubbed = scrubBrandDeep(scrubDeep(body.context || {}))
  // SAAS-2 고객 마케팅 — 화면 자료에 대표 이름 · 대표 사실이 섞여 오면(옛 화면 · 기본값) 그 줄을 빼고 보낸다(바꿔 쓰지 않는다)
  const brand = role === 'pilot' ? cleanBrand(body.brand) : null
  const customerMk = role === 'pilot' && MARKETING_PAGES.has(assist.page)
  const context = customerMk ? stripOwnerContext(scrubbed, brand).context : scrubbed
  const ask = typeof body.ask === 'string' ? scrubBrand(scrubText(body.ask)).slice(0, askLimit(assist.id)) : ''
  // D-263 대표가 붙여 넣은 점검 기준 — 자체점검 · 명세서/사업계획서 쓰기 단추에만(다른 단추는 버림)
  // D-958 '대표 점검 기준' 은 지시문 맨 위 기준보다 앞선다 — 대표 · 내부 팀장만(구독 고객이 보낸 것은 버린다)
  const skill = !basic && (assist.judge || assist.final || assist.ideaJudge) && typeof body.skill === 'string' ? scrubBrand(scrubText(body.skill)).slice(0, SKILL_MAX) : ''
  // D-263 대화 단추 — 물어본 말로 기준 문서 장 고르기(물어본 말에 주제가 없으면 앞선 대화 끝부분으로 · 화면 제목은 늘 '특허 · 벤처' 라 쓰지 않음)
  const prev = Array.isArray(context.sections) ? context.sections.find((x) => /앞선\s*대화/.test(String(x?.name ?? ''))) : null
  // D-958 기준 문서(특허 · 벤처 · 인증 장)는 대표 · 내부 팀장에게만 싣는다 — 구독 고객은 이 단추부터 막혀 있지만 한 번 더
  const topicText = !assist.topicKb || basic ? '' : topicPacks(ask).length ? ask : JSON.stringify(prev?.rows ?? '').slice(-2000)
  // SAAS-1 대표가 아닌 계정은 그 사람 브랜드 · AI 설정으로(대표 개인 정보 없이) — 예전 '팀장이 보냈다' 한 줄도 이 안에
  // D-754 대표 계정도 내 정보 화면에 적은 것을 [내 정보] 로 더한다(지금 지시문은 그대로)
  const system = assistSystem(assist, { skill, topicText, customer: role === 'pilot' ? { brand, basic } : null, owner: role === 'owner' ? { brand: cleanBrand(body.brand) } : null })
  // SAAS-2 고객 마케팅 — [요청] 줄의 단추 이름도 고객판('미래AI랩 맞춤' → '내 채널 맞춤')
  const built = buildAssistPrompt(customerMk ? { ...assist, label: customerLabel(assist.label, brand) } : assist, context, ask)
  const { sent } = built
  // D-260 영상 단추 — 맨 앞에 붙인 영상의 어느 구간인지(시각은 영상 처음부터)
  const user = video
    ? `${built.user}\n[영상] 맨 앞에 붙인 YouTube 영상\n[구간] ${clock(video.start)} ~ ${clock(video.end)} — 이 구간만(시각은 영상 처음부터 센 것)`
    : audio
      ? `${built.user}\n[녹음] 맨 앞에 붙인 소리 — ${assist.id === 'meeting.transcribe' ? '이 미팅 녹음' : '이 녹음 파일'}의 ${audio.index + 1}번째 조각(녹음 처음부터 ${clock(audio.start)} 에 시작 · 항목 시각은 이 조각 처음부터 센 것)`
      : built.user
  const started = Date.now()
  // '생각' 토큰까지 세는 공급자가 있어 글 몫의 두 배를 상한으로
  const call = { provider: choice.provider, key, base, model: choice.model, system, user, maxOut: assist.maxOut * 2, ...(video ? { video } : {}), ...(audio ? { audio: { mime: audio.mime, data: audio.data } } : {}) }
  // D-638 부를 때마다 남은 시간만큼만 기다린다 · 다시 부를 시간이 6초도 안 남았으면 다시 부르지 않는다(시간 초과로 끝 — 센 것은 돌려준다)
  const timed = () => ({ ...call, timeoutMs: aiBudget(deadline) })
  const roomForRetry = () => deadline - Date.now() >= 6000
  // D-252 조사 단추는 웹 검색을 붙여 본다 — 공급자 · 모델이 검색을 거절(400)하면 검색 없이 한 번 더(화면에 '검색 근거 없음')
  // D-260 영상은 화면을 낮은 해상도로 먼저(토큰 · 시간 ↓ — 받아 적기는 말이 중요) · 모델이 거절하면 기본 해상도로 한 번 더
  let out = null
  if (assist.research) {
    try {
      out = await callModel({ ...timed(), search: true })
    } catch (e) {
      if (!(e instanceof ProviderError) || e.code !== 'provider_rejected' || !roomForRetry()) throw e
    }
  }
  if (!out && video) {
    try {
      out = await callModel({ ...timed(), lowRes: true })
    } catch (e) {
      if (!(e instanceof ProviderError) || e.code !== 'provider_rejected' || !roomForRetry()) throw e
    }
  }
  // D-264 답 지키기에 쓰는 것 — 화면이 보낸 자료 · 물음(그 안의 글은 원래 화면이 아는 글) · 이번 부름에만 있는 대표 기준
  const known = `${JSON.stringify(context)}\n${ask}`
  const own = skill ? secretIndex([skill]) : null
  // D-740 답이 흐른다 — 화면이 원하고 · 흘려 보낼 수 있는 길이고 · 검색 · 영상 · 녹음 · 고객 마케팅(고객 이름 바꾸기가 끝에만 있음)이 아닐 때만.
  //   미리 보기도 지킴이를 지난 글만(stream.js) · 흘려 받기를 공급자가 거절하면 예전처럼 한 번에
  if (!out && onPreview && !assist.research && !customerMk) {
    // D-741 'items' — 글 쓰기 단추(안 여러 개)는 안마다 본문을 · 그 밖은 답 본문(headline) 하나
    const preview = (previewMode === 'items' ? makeItemsPreview : makePreview)({ index: secrets(), extra: own, known, emit: onPreview })
    try {
      out = await streamModel(timed(), (t) => preview.push(t))
    } catch (e) {
      if (!(e instanceof ProviderError) || e.code !== 'provider_rejected' || !roomForRetry()) throw e
      if (preview.shown) onPreview({ t: 'x' })
    }
  }
  if (!out) out = await callModel(timed())
  const parsed = extractJson(out.content)
  const checked = parsed ? validate(ASSIST_OUTPUT_SCHEMA, parsed) : { ok: false, value: null, errors: ['JSON 아님'] }
  const price = priceOf(choice.provider, choice.model)
  // D-264 답 지키기 — 쓰지 않는 이름 · 출처 이름 바꾸기 + 지시 · 기준 문서 · 대표 기준을 통째로 옮긴 칸 막기(화면이 보낸 글은 세지 않음)
  const guarded = checked.ok ? guardOutput(checked.value, secrets(), known, own) : { value: null, blocked: 0 }
  const guardedRaw = checked.ok ? { value: '', blocked: 0 } : guardOutput(String(out.content || '').slice(0, 20000), secrets(), known, own)
  // SAAS-2 고객 마케팅 답에 대표 이름이 나오면 그 사람 이름 · 회사로(마지막 그물)
  const safe = customerMk && guarded.value ? { ...guarded, value: customerOutput(guarded.value, brand) } : guarded
  const safeRaw = customerMk && guardedRaw.value ? { ...guardedRaw, value: customerOutput(guardedRaw.value, brand) } : guardedRaw
  return {
    requestId: body.requestId,
    assistId: assist.id,
    assistVersion: assist.version,
    page: assist.page,
    provider: choice.provider,
    model: choice.model,
    servedModel: out.model,
    status: checked.ok ? 'succeeded' : 'parse_fallback',
    structured: safe.value,
    raw: safeRaw.value,
    guarded: safe.blocked + safeRaw.blocked,
    usage: { input: out.usage.input, output: out.usage.output, total: out.usage.input + out.usage.output },
    estimatedCostUsd: price ? Math.round(((out.usage.input * price.in + out.usage.output * price.out) / 1e6) * 1e6) / 1e6 : null,
    finish: out.finish,
    grounded: !!out.searched && Array.isArray(out.sources) && out.sources.length > 0,
    sources: Array.isArray(out.sources) ? out.sources : [],
    ms: Date.now() - started,
    sent,
    createdAt: new Date().toISOString(),
  }
}

export default async function handler(req, res) {
  const method = String(req.method || 'GET').toUpperCase()
  const url = new URL(req.url || '/', 'http://local')

  if (method === 'GET' && url.searchParams.get('status') === '1') {
    const who = await whoCan(req, { allowPilot: true })
    if (!who.ok) return fail(res, who.status, who.code, who.missing ? { missing: who.missing } : {})
    const full = await publicCatalog({ withLive: url.searchParams.get('models') === '1' })
    // SAAS-2 고객 — 이용 권한 · 이번 달 사용량. 마케팅 AI 는 권한(marketing)이 있고 장부로 셀 수 있을 때만(고객은 이용 기한도)
    // D-564 장부(0022)가 아직 없는 운영 — 내부 팀장은 마케팅 AI 도 일반 AI 처럼 연다(외부 고객 · 누구인지 모를 때는 닫힌 채)
    const acc = who.role === 'pilot' ? await myAccess(bearerOf(req)) : null
    const internal = who.role === 'pilot' && (await isInternal(acc, bearerOf(req)))
    const catalog = who.role === 'pilot' ? pilotCatalog(full, internal) : full
    // D-353 [연결 점검] — 공급자마다 아주 짧게 한 번 불러 본다(팀장은 쓸 수 있는 회사만 · 20초에 한 번)
    let probe
    if (url.searchParams.get('probe') === '1') {
      const last = probeAt.get(who.userId) ?? 0
      if (Date.now() - last < 20_000) return fail(res, 429, 'rate_limited', { retryAfter: 20 })
      probeAt.set(who.userId, Date.now())
      const ids = catalog.providers.map((p) => p.id).filter((id) => who.role !== 'pilot' || pilotProviders(internal).has(id))
      probe = await Promise.all(ids.map((id) => probeProvider(id)))
    }
    const meterable = !!acc && acc.state === 'ok' && acc.configured && usageReady()
    const legacyInternal = !!acc && acc.state === 'missing' && (await legacyAudience(bearerOf(req))) === 'internal'
    const marketing = who.role !== 'pilot' || legacyInternal || (meterable && acc.marketing && (acc.kind === 'internal' || acc.active))
    // D-654 대표만 쓰는 단추(미팅 녹음)는 팀장 등급 목록에 없다
    const assists = Object.values(ASSISTS).filter((a) => who.role !== 'pilot' || (!pilotBlocked(a.page, marketing) && !a.ownerOnly && !PILOT_CLOSED_PAGES.has(a.page) && (internal || !customerClosed(a))))
    const usage = acc && acc.state === 'ok' && acc.configured ? { used: acc.used, limit: acc.limit, month: acc.month, kind: acc.kind, plan: acc.plan, active: acc.active } : null
    return send(res, 200, { ok: true, role: who.role, ...(who.role === 'pilot' ? { cheapOnly: internal } : {}), ...catalog, ...(probe ? { probe } : {}), limits: assistLimits(), marketing, usage, assists: assists.map((a) => ({ id: a.id, page: a.page, version: a.version })) })
  }
  // D-638 답 다시 받기 — 화면이 끊겼다 돌아왔을 때(휴대폰이 다른 앱으로 갔다 옴 · 다른 화면으로 갔다 옴) 같은 요청 번호의 답을 묻는다.
  //   이 서버가 아직 쓰는 중이면 기다렸다가 · 다 썼으면 그대로 · 보관(0030)에 있으면 그것 — AI 를 다시 부르지 않는다(사용량도 안 셈)
  if (method === 'GET' && url.searchParams.has('result')) {
    const id = String(url.searchParams.get('result') || '')
    if (!ID_RE.test(id)) return fail(res, 400, 'bad_request')
    const who = await whoCan(req, { allowPilot: true })
    if (!who.ok) return fail(res, who.status, who.code, who.missing ? { missing: who.missing } : {})
    const prev = inflight.get(`${who.userId}:${id}`)
    if (prev) {
      try {
        const run = await Promise.race([prev.promise, new Promise((ok) => setTimeout(() => ok(null), RESULT_WAIT_MS))])
        if (run) return send(res, 200, { ok: true, replayed: true, run })
        return fail(res, 202, 'request_in_progress')
      } catch (e) {
        if (e instanceof UsageError) return fail(res, e.status, e.code, e.extra)
        return fail(res, e instanceof ProviderError ? e.status : 502, e instanceof ProviderError ? e.code : 'provider_error', providerExtra(e))
      }
    }
    const kept = await loadResult(bearerOf(req), id)
    if (kept) return send(res, 200, { ok: true, replayed: true, run: kept.run })
    return fail(res, 404, 'result_not_found')
  }
  if (method !== 'POST') return fail(res, 405, 'bad_request')

  const began = Date.now()
  const who = await whoCan(req, { allowPilot: true })
  if (!who.ok) return fail(res, who.status, who.code, who.missing ? { missing: who.missing } : {})
  const pilot = who.role === 'pilot'

  // D-654 녹음 단추만 큰 요청을 받는다 — 어느 단추인지는 읽은 뒤에 알므로 큰 한도로 읽고, 녹음 단추가 아니면 예전 한도로 다시 잰다
  const { value: body, tooLarge, size } = await readBody(req, AUDIO_BODY_MAX)
  if (tooLarge) return fail(res, 413, 'too_large')
  if (!body || typeof body !== 'object') return fail(res, 400, 'bad_request')
  const assist = assistOf(body.assistId)
  if (!assist || body.page !== assist.page || typeof body.requestId !== 'string' || !ID_RE.test(body.requestId)) return fail(res, 400, 'bad_request')
  if (!assist.audio && (size ?? 0) > BODY_MAX) return fail(res, 413, 'too_large')

  if (pilot && (CUSTOMER_ALWAYS_BLOCKED.has(assist.page) || PILOT_CLOSED_PAGES.has(assist.page))) return fail(res, 403, 'forbidden')
  // D-654 대표만 쓰는 단추(미팅 녹음 받아 적기 · 정리) — 팀장 · 고객 · 대표가 팀장 화면으로 볼 때도 막는다
  if (pilot && assist.ownerOnly) return fail(res, 403, 'forbidden')
  // D-260 영상 단추는 영상 번호 · 구간이 맞아야
  const video = assist.video ? cleanVideo(body.video) : null
  if (assist.video && !video) return fail(res, 400, 'bad_request')
  // D-654 녹음 단추는 소리 조각이 맞아야(형식 · 크기 · 순번)
  const audio = assist.audio ? cleanAudio(body.audio) : null
  if (assist.audio && !audio) return fail(res, 400, 'bad_request')

  // 고른 것이 없으면 기본(Gemini 가장 싼 모델) · 공급자만 골랐으면 그 공급자의 가장 싼 모델
  // D-614 팀장 등급 — 내부 팀장인지 먼저 본다(쓸 수 있는 회사 · 모델이 다르다). 이 답은 아래 장부 예약에도 그대로 쓴다
  const token = pilot ? bearerOf(req) : ''
  const pilotAcc = pilot ? await myAccess(token) : null
  const internal = pilot && (await isInternal(pilotAcc, token))
  // D-958 구독 고객(내부 팀장이 아닌 팀장 등급)에게 닫힌 화면의 단추 — 서버도 막는다
  //   누구인지 잠깐 못 물었으면(권한 조회 오류) '못 쓰는 기능' 이 아니라 '잠시 뒤 다시'(내부 팀장이 잘못 막혔다고 보지 않게)
  if (pilot && !internal && customerClosed(assist)) {
    const unsure = !pilotAcc || pilotAcc.state === 'error' || (pilotAcc.state === 'missing' && (await legacyAudience(token)) === 'unknown')
    return unsure ? fail(res, 503, 'usage_unreachable') : fail(res, 403, 'forbidden')
  }
  const sent = cleanChoice(body.choice)
  if (pilot && sent && !pilotProviders(internal).has(sent.provider)) return fail(res, 403, 'provider_not_allowed')
  // 내부 팀장의 기본은 늘 Gemini 가장 싼 모델(서버 기본 회사를 Claude 로 바꿔 둬도) — 상태 화면의 기본(pilotCatalog)과 같게
  const def = pilot && (internal || !pilotProviders(internal).has(defaultChoice().provider)) ? { provider: 'gemini', model: tierModel('gemini', 'cheap') } : defaultChoice()
  // D-260 영상을 직접 보는 것은 Gemini 만 된다 — 다른 회사를 골라 둬도 이 단추는 Gemini(고른 Gemini 모델이 있으면 그것)
  // D-654 녹음을 직접 듣는 것도 Gemini 만(개인정보처리방침 초안의 국외 이전 회사도 Google 하나)
  const gemOnly = assist.video || assist.audio
  const provider = gemOnly ? 'gemini' : sent ? sent.provider : def.provider
  const picked = gemOnly
    ? (sent && sent.provider === 'gemini' && sent.model) || (def.provider === 'gemini' ? def.model : tierModel('gemini', 'cheap'))
    : (sent && sent.model) || (provider === def.provider ? def.model : tierModel(provider, 'cheap'))
  // D-614 내부 팀장은 회사마다 가장 싼 모델 하나 — 더 비싼 모델을 보내도 가장 싼 모델로 부른다
  // D-958 구독 고객이 목록 밖 모델 이름을 보내면 그 회사 가장 싼 모델(목록 밖은 단계를 몰라 가장 싸게 세어졌다)
  const model = modelFor({ pilot, internal, provider, picked })
  const choice = { provider, model }
  if (!providerKey(choice.provider) || !providerBase(choice.provider)) {
    return fail(res, 503, 'setup_needed', { missing: [PROVIDERS[choice.provider].keyNames[0]], provider: choice.provider })
  }

  const now = Date.now()
  for (const [k, v] of inflight) if (now - v.at > IDEM_TTL) inflight.delete(k)
  const idemKey = `${who.userId}:${body.requestId}`
  const prev = inflight.get(idemKey)
  if (prev) {
    if (prev.assistId !== assist.id) return fail(res, 409, 'request_conflict')
    try {
      return send(res, 200, { ok: true, replayed: true, run: await prev.promise })
    } catch (e) {
      if (e instanceof UsageError) return fail(res, e.status, e.code, e.extra)
      logFail(body.requestId, assist.id, e)
      return fail(res, e instanceof ProviderError ? e.status : 502, e instanceof ProviderError ? e.code : 'provider_error', providerExtra(e))
    }
  }

  // D-638 같은 요청을 다시 보낸 것(화면이 끊겼다 돌아옴) — 보관된 답이 있으면 AI · 장부 없이 그대로(첫 요청은 묻지 않는다 — 빠르게)
  const bearer = bearerOf(req)
  if (body.resume === true) {
    const kept = await loadResult(bearer, body.requestId)
    if (kept) {
      if (kept.assistId && kept.assistId !== assist.id) return fail(res, 409, 'request_conflict')
      return send(res, 200, { ok: true, replayed: true, run: kept.run })
    }
  }

  // D-244: 고른 모델의 단계로 센다 — 예전엔 모두 cheap 이라 깊게 하루 한도가 걸리지 않았다
  const rate = rateCheck(`${who.userId}:assist`, tierOf(choice.provider, choice.model), now, assistLimits())
  if (!rate.ok) {
    res.setHeader('Retry-After', String(rate.retryAfter))
    return fail(res, 429, 'rate_limited', { retryAfter: rate.retryAfter })
  }

  // SAAS-2 대표가 아닌 계정 — 이용 권한을 묻고 장부에 예약한 뒤 AI 를 부른다(대표는 세지 않음).
  // 권한 조회 · 예약까지 한 약속(promise)으로 묶어 먼저 기억해 둔다 — 같은 서버에서 같은 요청이 동시에 오면 예약 · AI 를 한 번만.
  //   고객(customer) · 마케팅: 예약이 성공해야만 AI(비밀값 없음 · DB 설정 오류 · 장부 끊김 · 권한 조회 실패 → 막음)
  //   내부 팀장(internal)의 일반 AI: 장부가 고장 나도 예전처럼(기록이 빠진 것은 서버 기록에 남김)
  //   0022 적용 전(권한 함수 없음 · 지금 운영): 내부 팀장은 예전처럼 — D-564 마케팅 AI 도 세지 않고 연다(Gemini 만 · 분/시간 제한).
  //     0024(고객 구분)만 먼저 들어온 운영의 외부 고객은 장부 없이 어떤 AI 도 못 쓴다 · 누구인지 모르면 마케팅은 막는다
  //   0022 가 있으면: 마케팅은 누구든(내부 팀장 포함) 권한(marketing) + 장부 예약이 되어야만
  const tier = tierOf(choice.provider, choice.model)
  const mk = MARKETING_PAGES.has(assist.page)
  const deadline = began + maxDurationMs() - AFTER_AI_MS

  // D-740 화면이 흘려 받기를 원하면(stream) — 지킴이를 지난 첫 글이 나올 때 머리를 보내고 한 줄에 한 덩이(NDJSON).
  //   그 전에 막히면(권한 · 한도 · 장부 · 공급자 오류) 예전과 같은 상태 번호 · JSON. 머리를 보낸 뒤 끝은 마지막 줄 { t: 'end', status, body } —
  //   몸통은 예전 JSON 답과 같다(화면이 같은 길로 읽는다). 흘려 보낼 수 없는 곳(시험 흉내 등)은 예전 그대로.
  // D-741 stream: 'items' 면 안마다 본문(스레드 · 릴스 대본처럼 안이 여러 개인 글 쓰기 단추)
  const previewMode = body.stream === 'items' ? 'items' : 'head'
  const wantStream = (body.stream === true || body.stream === 'items') && typeof res.write === 'function' && !video && !audio
  let streaming = false
  const onPreview = wantStream
    ? (ev) => {
        if (res.writableEnded || res.destroyed) return
        if (!streaming) {
          streaming = true
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store, no-transform')
          res.setHeader('X-Accel-Buffering', 'no')
          if (typeof res.flushHeaders === 'function') res.flushHeaders()
        }
        try {
          res.write(`${JSON.stringify(ev)}\n`)
        } catch {
          /* 화면이 끊음 — 서버는 끝까지 쓰고 보관한다(D-638) */
        }
      }
    : null
  const reply = (status, payload) => {
    if (!streaming) return send(res, status, payload)
    if (res.writableEnded || res.destroyed) return
    try {
      res.end(`${JSON.stringify({ t: 'end', status, body: payload })}\n`)
    } catch {
      /* 화면이 끊음 */
    }
  }
  const promise = (async () => {
    let charged = false
    if (pilot) {
      const acc = pilotAcc
      if (acc.state === 'error') throw new UsageError(503, 'usage_unreachable')
      const legacy = acc.state === 'missing'
      if (legacy) {
        const aud = await legacyAudience(token)
        if (aud === 'customer') throw new UsageError(503, 'usage_setup_needed')
        if (mk && aud !== 'internal') throw new UsageError(503, 'usage_unreachable')
      }
      const customer = !legacy && acc.kind === 'customer'
      // 비밀값이 없으면(장부로 셀 수 없음) 장부가 있는 운영의 마케팅은 누구에게도 열지 않는다
      if (mk && !legacy && !usageReady()) throw new UsageError(403, 'usage_setup_needed')
      if (mk && !legacy && !acc.marketing) throw new UsageError(403, 'marketing_not_included')
      if (customer && !acc.active) throw new UsageError(403, 'subscription_inactive')
      const mustMeter = customer || (mk && !legacy)
      const canMeter = !legacy && acc.configured && usageReady()
      if (mustMeter && !canMeter) throw new UsageError(503, 'usage_setup_needed')
      if (!canMeter && !legacy) console.warn(`[ai-assist] 장부 기록 못 함(내부 팀장 · 일반) 문의번호=${String(body.requestId).slice(-6)} 이유=usage_setup_needed`)
      if (canMeter) {
        const r = await reserveUsage(token, { requestId: body.requestId, assistId: assist.id, tier, units: usageUnits(assist, tier), workspaceId: null, feature: mk ? 'marketing' : 'general' })
        if (r.ok) charged = true
        else if (r.code === 'usage_setup_needed' || r.code === 'usage_unreachable') {
          if (mustMeter) throw new UsageError(503, r.code)
          // 내부 팀장 일반 AI — 지금 쓰는 업무가 멈추지 않게 예전처럼(기록 빠짐은 함수 기록에)
          console.warn(`[ai-assist] 장부 기록 못 함(내부 팀장 · 일반) 문의번호=${String(body.requestId).slice(-6)} 이유=${r.code}`)
        } else if (r.code === 'quota_exceeded') throw new UsageError(429, 'quota_exceeded', { used: r.used, limit: r.limit })
        else if (r.code === 'subscription_inactive' || r.code === 'marketing_not_included') throw new UsageError(403, r.code)
        else throw new UsageError(409, r.code)
      }
    }
    let run
    try {
      // D-821 외부 구독 고객(팀장 등급인데 내부 팀장이 아님)에게는 '이 계정에서 되는 일' 안내를 지시문에 더한다
      run = await runOnce(assist, choice, body, who.role, video, deadline, audio, onPreview, previewMode, pilot && !internal)
    } catch (e) {
      // AI 가 실패하면 센 것을 돌려준다 — 같은 요청 번호로 다시 해도 한 번만 센다
      if (charged) await releaseUsage(token, body.requestId)
      throw e
    }
    // D-638 답 보관(0030) — 화면이 끊겨도 같은 요청 번호로 다시 받는다(정산과 같이 · 둘 다 몇 초 안)
    const keep = saveResult(bearer, { requestId: body.requestId, assistId: assist.id, run })
    if (!charged) {
      await keep
      return run
    }
    const [s] = await Promise.all([settleUsage(token, body.requestId, run), keep])
    // 정산이 끝내 실패해도 장부에서 빠지지 않는다(예약 줄 = 센 기록 · 15분 뒤 자동 정산) — 답은 그대로 준다
    if (!s) console.warn(`[ai-assist] 정산 못 함(예약으로 센 채 · 15분 뒤 자동 정산) 문의번호=${String(body.requestId).slice(-6)}`)
    return { ...run, quota: s ? { used: Number(s.used) || 0, limit: s.limit === null || s.limit === undefined ? null : Number(s.limit) } : null }
  })()
  inflight.set(idemKey, { at: now, promise, assistId: assist.id })
  if (inflight.size > 500) inflight.delete(inflight.keys().next().value)
  try {
    return reply(200, { ok: true, replayed: false, run: await promise })
  } catch (e) {
    inflight.delete(idemKey)
    if (e instanceof UsageError) return reply(e.status, failBody(e.code, e.extra))
    logFail(body.requestId, assist.id, e)
    return reply(e instanceof ProviderError ? e.status : 502, failBody(e instanceof ProviderError ? e.code : 'provider_error', providerExtra(e)))
  }
}

/**
 * D-353 어느 회사의 문제인지만 — 화면이 '키 틀림 · 잔액 부족 · 모델 이름' 을 회사 이름과 함께 보여 준다.
 * 공급자가 준 오류 원문은 보내지 않는다(회사에 따라 키 일부를 섞어 돌려준다 — S15).
 */
function providerExtra(e) {
  return e instanceof ProviderError && e.provider ? { provider: e.provider } : {}
}

/**
 * NX-2 실패 한 줄 — 화면의 '문의 번호'(요청 번호 끝 6자리)로 Vercel 함수 기록에서 찾는다.
 * 보낸 글 · 답 · 사용자 · 키는 남기지 않는다(번호 · 작업 · 오류 갈래만).
 */
function logFail(requestId, assistId, e) {
  const code = e instanceof ProviderError ? e.code : 'provider_error'
  console.warn(`[ai-assist] 실패 문의번호=${String(requestId).slice(-6)} 작업=${assistId} 오류=${code}`)
}
