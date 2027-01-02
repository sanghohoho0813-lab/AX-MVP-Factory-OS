/**
 * D-1127 물으시면 하던 답 — 고객이 자주 묻는 것에 내가 늘 하던 답을 모아 두고, 다음 고객에게 바로 꺼내 쓴다.
 *
 * '비용이 얼마예요 · 얼마나 걸려요 · 안 되면요 · 세무사님이 다 해 주시는데요' 를 고객마다 받는데, 답은 지난 카톡을 거슬러 찾거나 그때마다 새로 썼다.
 *  - 글은 내가 적은 그대로. 부르는 말 · 회사 이름 · 내 이름 자리(`[대표님] · [회사] · [나]`)만 그 고객으로 바뀐다.
 *  - 아직 내 답이 없는 물음에는 처음 글(STARTERS)을 내민다 — 나만 아는 것(기간 · 안 됐을 때 비용 · 내가 하는 일)은 `[ ]` 로 비워 두고, 남아 있으면 보내기 전에 알린다.
 *  - 금액 · 기간 · 될지 안 될지를 대신 적지 않는다(내 자리). 법률 말투의 약속(환불 · 보장)도 적지 않는다.
 *  - 무엇을 묻는 말인지는 `answerTopics` · 이름을 자리 표시로 바꾸고 남은 이름을 찾는 것은 `answerNames` 한 곳.
 *  - 저장은 모듈 기록(answers · mine) 한 줄에 답 하나 — 업체 기록 · AI 자료에는 싣지 않는다.
 */
import { particle } from '../lib/josa'
import { generateId } from '../storage/localStore'
import type { ClientOpsRecord } from '../types/clientOps'
import { customerWho } from './customerWho'
import { leftFacts, nameIn, withoutNames } from './answerNames'
import { isWorkAsk, topicOf, topicsOf, workAsks } from './answerTopics'
import { deleteRow, listRows, saveRow, saveRowChecked, type ModuleRow } from './moduleData'

export const ANSWER_Q_MAX = 60
export const ANSWER_A_MAX = 2000
const MODULE = 'answers'
const BUCKET = 'mine'

export interface MyAnswer {
  id: string
  /** 고객이 묻는 말 */
  q: string
  /** 내 답 — 자리 표시([대표님] · [회사] · [나])는 그대로 둔다 */
  a: string
  /** 처음 글에서 시작했으면 그 이름 — 같은 처음 글을 또 내밀지 않게 */
  from: string
  /** 마지막으로 고친 때 */
  at: string
}

export interface Starter {
  id: string
  q: string
  a: string
}

export { isWorkAsk, leftFacts, topicOf, workAsks }

/* ------------------------------------------------------------------ */
/* 맞는 답 찾기                                                          */
/* ------------------------------------------------------------------ */

/** '되나요 · 어떻게 해요' 같은 말끝은 어느 물음에나 있다 — 겹침을 셀 때 뺀다 */
const ENDINGS = /(?:되나요|될까요|되는지요?|돼요|되요|하나요|할까요|해야\s*하나요|해야\s*돼요|인가요|있나요|있어요|있을까요|없나요|가능한가요|어떻게|해요|합니까|예요|이에요|에요|주세요|나요|까요|요)(?=\s|[?？.!~]|$)/g
const grams = (t: string): Set<string> => {
  const s = t.replace(ENDINGS, ' ').replace(/[^가-힣A-Za-z0-9]/g, '')
  const out = new Set<string>()
  for (let i = 0; i < s.length - 1; i++) out.add(s.slice(i, i + 2))
  return out
}
/** 두 글이 얼마나 겹치나(0 ~ 1) — 짧은 쪽을 기준으로 */
function overlap(a: string, b: string): number {
  const x = grams(a)
  const y = grams(b)
  if (!x.size || !y.size) return 0
  let n = 0
  for (const g of x) if (y.has(g)) n++
  // 두 글자 한 번 겹친 것('인증')만으로는 같은 물음이 아니다 — 낱말 하나로 찾을 때는 아래 inside 가 본다
  return n >= 2 || x.size === 1 ? n / Math.min(x.size, y.size) : 0
}

/** 물음에 맞는 답 차례 — 같은 갈래가 먼저(여러 가지를 물었으면 물은 차례), 그 안에서는 글자가 많이 겹치는 것. 아무것도 안 맞으면 빈 목록 */
export function matchAnswers<T extends { q: string; a?: string }>(query: string, list: readonly T[]): T[] {
  const q = query.trim()
  if (!q) return [...list]
  const topics = topicsOf(q)
  return list
    .map((x, i) => {
      const at = topics.indexOf(topicOf(x.q) || '-')
      const same = at >= 0 ? 1 + (topics.length - at) : 0
      const near = overlap(q, x.q)
      // 찾기 칸에 낱말 하나('벤처')만 적어도 답 글 속에서 찾는다
      const inside = q.length >= 2 && `${x.q} ${x.a ?? ''}`.replace(/\s/g, '').includes(q.replace(/\s/g, '')) ? 0.5 : 0
      return { x, i, score: same + near + inside }
    })
    .filter((r) => r.score >= 0.5)
    .sort((p, r) => r.score - p.score || p.i - r.i)
    .map((r) => r.x)
}

/* ------------------------------------------------------------------ */
/* 자리 채우기                                                          */
/* ------------------------------------------------------------------ */

const SPOT = { who: '[대표님]', company: '[회사]', me: '[나]' } as const
export const ANSWER_SPOTS: readonly { spot: string; word: string }[] = [
  { spot: SPOT.who, word: '부르는 말' },
  { spot: SPOT.company, word: '회사 이름' },
  { spot: SPOT.me, word: '내 이름' },
]

/** 자리 바로 뒤에 올 수 있는 조사 — 긴 것부터. [받침 있을 때, 없을 때, 고르는 법] */
const PAIRS = [
  ['이라고', '라고', '을/를'],
  ['이라면', '라면', '을/를'],
  ['이랑', '랑', '을/를'],
  ['과의', '와의', '과/와'],
  ['으로', '로', '으로/로'],
  ['은', '는', '은/는'],
  ['이', '가', '이/가'],
  ['을', '를', '을/를'],
  ['과', '와', '과/와'],
] as const
/** 자리 바로 뒤의 조사를 들어갈 낱말에 맞춘다 — '[회사]는' 이 '다움정밀는' 이 되지 않게 */
function put(text: string, spot: string, word: string): string {
  return text.split(spot).reduce((out, rest) => {
    const pair = PAIRS.find((p) => [p[0], p[1]].some((j) => rest.startsWith(j) && !/^[가-힣A-Za-z0-9]/.test(rest.slice(j.length))))
    if (!pair) return `${out}${word}${rest}`
    const had = rest.startsWith(pair[0]) ? pair[0] : pair[1]
    const first = particle(word, pair[2]) === pair[2].split('/')[0]
    return `${out}${word}${first ? pair[0] : pair[1]}${rest.slice(had.length)}`
  })
}

/** 이 고객에게 갈 글 — 업체 없이 열었으면 부르는 말은 '대표님', 회사 이름은 '귀사' */
export function fillAnswer(a: string, record: ClientOpsRecord | null, me: string): string {
  let t = put(a, SPOT.who, record ? customerWho(record) : '대표님')
  t = put(t, SPOT.company, record?.companyName?.trim() || '귀사')
  return me.trim() ? put(t, SPOT.me, me.trim()) : t
}

/** 이 글에 다른 고객의 회사 · 대표 · 담당자 이름이 들어 있나 — 보내기 전에 알린다 */
export function strangersIn(text: string, record: ClientOpsRecord | null, all: readonly ClientOpsRecord[]): string[] {
  const out: string[] = []
  const mine = record ? [record.companyName, record.representativeName ?? '', record.contactName ?? ''].join(' ').replace(/\s+/g, '') : ''
  for (const r of all) {
    if (r.id === record?.id) continue
    const hit = nameIn(text, r)
    // 이름이 같은 분이 이 업체에도 있으면 그분이다
    if (!hit || (mine && mine.includes(hit.replace(/\s+/g, ''))) || out.includes(hit)) continue
    out.push(hit)
    if (out.length >= 3) break
  }
  return out
}

/** 내가 채울 자리가 남았나 — '[기간] · [하는 일]' */
export function emptySpots(text: string): string[] {
  return [...new Set((text.match(/\[[^[\]\n]{1,30}\]/g) ?? []).filter((s) => !/^\[\s*(?:[xXvV✓✔]?|Web발신|웹발신|안내|공지|알림|광고|필독)\s*\]$/.test(s)))]
}

/** 글 속의 그 고객을 자리 표시로 되돌린다 — 다음 고객에게 앞 고객 이름이 나가지 않게. 길이는 자르지 않는다(넘으면 창이 알린다) */
export function toAnswerText(text: string, record: ClientOpsRecord | null, me = ''): string {
  let t = text.replace(/\r/g, '').trim()
  if (record) t = withoutNames(t, record, SPOT.who, SPOT.company)
  // 이름을 모르는 분께는 '대표님, …' 으로 나갔다 — 글 머리의 부르는 말만 되돌린다('대표님이 직접' 은 그대로)
  t = t.replace(/(^|\n|네\s)대표님(?=,)/g, `$1${SPOT.who}`)
  if (!record) t = t.replace(/귀사(?=[은는이가을를의에\s])/g, SPOT.company)
  const who = me.trim()
  if (who.length >= 3) t = t.split(who).join(SPOT.me)
  return t
}

/* ------------------------------------------------------------------ */
/* 처음 글 — 내 답이 없을 때                                              */
/* ------------------------------------------------------------------ */

export const STARTERS: readonly Starter[] = [
  { id: 'cost', q: '비용이 얼마예요?', a: '[대표님], 비용은 어떤 일을 맡기시는지에 따라 다릅니다. 먼저 상황을 여쭙고, 하는 일과 금액을 한 장으로 적어 드리고 있습니다. 보시고 편하게 정하시면 됩니다.\n잠깐 통화 가능하신 때를 알려 주시면 제가 전화드리겠습니다.' },
  { id: 'span', q: '얼마나 걸려요?', a: '[대표님], 자료가 모인 뒤 [걸리는 기간] 정도로 보고 있습니다. 심사가 있는 일은 기관 사정에 따라 달라질 수 있습니다.\n단계마다 어디까지 왔는지 먼저 알려 드리겠습니다.' },
  { id: 'expensive', q: '조금 비싼 것 같아요', a: '[대표님], 부담되실 수 있습니다. 한꺼번에 다 하지 않으셔도 됩니다. 지금 꼭 필요한 일부터 시작하시고, 급하지 않은 일은 나중에 정하셔도 괜찮습니다.\n꼭 필요한 것만 추려서 다시 적어 드릴까요?' },
  { id: 'fail', q: '안 되면 어떻게 돼요?', a: '[대표님], 심사가 있는 일은 결과를 미리 약속드리지 않습니다. 대신 시작하기 전에 될 만한지부터 보고, 어려워 보이면 그때 솔직하게 말씀드립니다.\n안 됐을 때 비용은 이렇게 합니다 — [안 됐을 때 비용]' },
  { id: 'sure', q: '정말 받을 수 있어요?', a: '[대표님], 확정은 기관의 심사로 정해집니다. 자료를 보고 될 만한 것과 어려운 것을 나눠서 말씀드리겠습니다. 어려운 것을 된다고 말씀드리지는 않습니다.' },
  { id: 'think', q: '생각 좀 해 볼게요', a: '네 [대표님], 천천히 정하셔도 됩니다. 걸리시는 점이 있으면 편하게 말씀해 주세요.\n[다시 연락드릴 때]쯤 한 번 안부 여쭙겠습니다.' },
  { id: 'tax', q: '세무사님이 다 해 주시는데요', a: '[대표님], 지금 맡고 계신 분이 잘 챙겨 주시면 그대로 두시면 됩니다. 저는 [내가 하는 일]을 챙겨 드립니다.\n세금 · 신고와 관련된 것은 그분께 먼저 확인하실 수 있게 정리해서 드리겠습니다.' },
  { id: 'self', q: '직접 해도 되지 않나요?', a: '네 [대표님], 직접 하셔도 됩니다. 저는 [서류 목록 · 일정 챙기기처럼 내가 돕는 것]을 맡아 바쁘신 시간을 줄여 드립니다.\n먼저 해 보시다가 막히는 곳만 물어보셔도 괜찮습니다.' },
  { id: 'tried', q: '전에 해 봤는데 안 됐어요', a: '[대표님], 그때 어떤 이유로 안 됐는지 알려 주시면 그 부분부터 보겠습니다. 해마다 조건과 예산이 바뀌기도 해서, 지금은 다를 수 있습니다.' },
  { id: 'busy', q: '서류 챙길 시간이 없어요', a: '[대표님], 어디서 떼는지까지 적은 목록을 보내 드리겠습니다. 먼저 확인하는 데는 휴대폰으로 찍은 사진도 괜찮습니다. 급한 것부터 [몇 가지]만 먼저 주시면 시작할 수 있습니다.' },
  { id: 'cert', q: '인증서 비밀번호를 드려도 되나요?', a: '[대표님], 비밀번호는 보내지 않으셔도 됩니다. 필요한 때에 대표님이 직접 로그인하시고, 저는 옆에서 어디를 누르시면 되는지 알려 드리겠습니다.' },
  { id: 'proof', q: '이런 일 많이 해 보셨어요?', a: '[대표님], [비슷한 회사의 일]을 맡아서 했습니다. 어떤 회사였는지는 이름을 가리고 말씀드릴 수 있습니다.' },
  { id: 'monthly', q: '매달 내면 무엇을 해 주시나요?', a: '[대표님], 달마다 [챙겨 드리는 것]을 맡고, 그달에 한 일은 한 장으로 정리해서 알려 드립니다. 급하게 물어보실 일이 있으면 언제든 연락 주시면 됩니다.' },
  { id: 'what', q: '무슨 일을 해 주시는 거예요?', a: '[대표님], 저는 [내가 하는 일]을 하고 있습니다. 회사 상황을 먼저 여쭙고, 지금 챙기면 좋을 것과 안 하셔도 되는 것을 나눠서 말씀드립니다.\n회사에서 요즘 가장 신경 쓰이는 것이 무엇인지 알려 주시면 거기서부터 말씀드리겠습니다.' },
  { id: 'privacy', q: '개인정보를 드려도 괜찮나요?', a: '[대표님], 주신 자료는 [쓰는 일]에만 씁니다. 주민등록번호 뒷자리는 가리고 보내 주셔도 됩니다. 꼭 필요한 때가 있으면 어디에 내는지까지 먼저 말씀드리겠습니다.' },
]

/** 아직 내 답이 없는 물음만 */
export function startersLeft(mine: readonly MyAnswer[]): Starter[] {
  const used = new Set(mine.map((m) => m.from).filter(Boolean))
  return STARTERS.filter((s) => !used.has(s.id) && !mine.some((m) => topicOf(m.q) === topicOf(s.q)))
}

/* ------------------------------------------------------------------ */
/* 저장                                                                */
/* ------------------------------------------------------------------ */

const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')
export function toAnswer(row: Pick<ModuleRow, 'id' | 'data'> & { updatedAt?: string }): MyAnswer | null {
  const q = str(row.data.q, ANSWER_Q_MAX).trim()
  const a = str(row.data.a, ANSWER_A_MAX)
  if (!q || !a.trim()) return null
  return { id: row.id, q, a, from: str(row.data.from, 20), at: row.updatedAt ?? '' }
}

export async function listAnswers(workspaceId: string | null): Promise<MyAnswer[]> {
  return (await listRows(workspaceId, MODULE, BUCKET))
    .map(toAnswer)
    .filter((x): x is MyAnswer => x !== null)
    .sort((x, y) => y.at.localeCompare(x.at))
}

/** 새로 적거나 고친다 — 고칠 때는 고치기 전 글(before)을 같이 넘겨 다른 기기의 고침을 말없이 지우지 않는다 */
export const newAnswerId = (): string => `ans_${generateId()}`
export async function saveAnswer(workspaceId: string | null, input: { /** 새 답의 번호 — 저장이 안 된 줄 알고 다시 눌러도 한 줄 */ id?: string; q: string; a: string; from?: string }, before?: MyAnswer | null): Promise<MyAnswer> {
  const data = { q: input.q.replace(/\s+/g, ' ').trim().slice(0, ANSWER_Q_MAX), a: input.a.replace(/\r/g, '').trim().slice(0, ANSWER_A_MAX), from: input.from ?? before?.from ?? '' }
  if (!data.q || !data.a) throw new Error('물음과 답을 모두 적어 주세요.')
  const row = before
    ? await saveRowChecked(workspaceId, MODULE, BUCKET, { id: before.id, clientId: '', data, before: { q: before.q, a: before.a, from: before.from } })
    : await saveRow(workspaceId, MODULE, BUCKET, { id: input.id ?? newAnswerId(), clientId: '', data })
  return toAnswer(row) ?? { id: row.id, ...data, at: new Date().toISOString() }
}

/** 지운다 — 그 사이 다른 기기에서 고친 답이면 지우지 않고 그 답을 돌려준다(보고 다시 지우게) */
export async function removeAnswer(workspaceId: string | null, seen: MyAnswer): Promise<MyAnswer | null> {
  const now = (await listAnswers(workspaceId)).find((x) => x.id === seen.id)
  if (now && (now.q !== seen.q || now.a !== seen.a)) return now
  await deleteRow(workspaceId, MODULE, BUCKET, seen.id)
  return null
}

/* ------------------------------------------------------------------ */
/* 카톡 대화에서                                                         */
/* ------------------------------------------------------------------ */

export interface TalkAsk {
  /** 고객이 물은 말 */
  q: string
  /** 그 뒤 내가 한 답 — 아직 안 했으면 '' */
  a: string
}
/** 답을 미룬 말('확인해 보고 말씀드릴게요') — 아직 답한 것이 아니다 */
const LATER = /(?:확인|알아|검토|여쭤|물어|정리)\S{0,3}\s*(?:보고|하고|해서|한\s*뒤|한\s*다음)?\s*.{0,12}(?:말씀|연락|알려|회신|답|드릴|보낼)\S*/
/** 그때 한 번뿐인 이야기 — 약속 · 보낸 파일 · 시각이 든 글은 다음에 쓸 답이 아니다 */
const ONCE = /^파일\s*:|^사진|보내\s*드렸|보냈습니다|\d{1,2}\s*시(?!간)|(?:오늘|내일|모레|어제)|[월화수목금토일]요일|\d{1,2}\s*월\s*\d{1,2}\s*일|뵙겠|만나\s*뵙|링크/m
/** 그 물음의 답이라면 들어 있을 말 — 없으면 다른 이야기를 한 것이다 */
const ABOUT: Readonly<Record<string, RegExp>> = {
  cost: /비용|금액|원(?![가-힣])|만\s*원|견적|수수료|무료|착수|보수|프로|%|결제/,
  span: /주(?![가-힣])|주일|달|개월|일\s*(?:정도|쯤|안|이면)|걸|기간|빠르|늦|결과/,
  fail: /비용|환불|안\s*되|안\s*돼|결과|심사|떨어|돌려|조건/,
  sure: /되|가능|심사|결과|조건|자격|받/,
  monthly: /매달|달마다|매월|비용|금액|원|챙/,
  docs: /서류|자료|증명|등록증|명부|등본|발급/,
}
/** '전화드릴게요 · 뵙고 말씀드릴게요' — 글로 답할 물음은 아니게 됐다 */
const VOICE = /전화|통화|뵙|뵐|만나/
const answers = (topic: string, a: string): boolean => !LATER.test(a) && (ABOUT[topic]?.test(a) ?? !ONCE.test(a))
const handled = (topic: string, a: string): boolean => VOICE.test(a) || answers(topic, a)

/**
 * 대화에서 고객이 물은 것 → 내가 한 답. 아직 답하지 않은 마지막 물음(now)과, 앞서 길게 답한 것(past · 가장 최근 하나).
 * lines 는 시간 차례 · mine 은 그 줄이 내가 한 말인지 · day 는 그날(없으면 모름).
 *  - 다음에 쓸 답으로 권하는 것은 또렷한 것만: 한 번에 한 가지를 물었고 · 같은 날 답했고 · 그 물음의 이야기이고 · 약속 · 파일 이야기가 아닌 긴 글.
 */
export function asksInTalk(lines: readonly { text: string; mine: boolean; day?: string }[]): { now: TalkAsk | null; past: TalkAsk | null } {
  let now: (TalkAsk & { asking: boolean }) | null = null
  let past: TalkAsk | null = null
  for (let i = 0; i < lines.length; ) {
    if (lines[i].mine) {
      i++
      continue
    }
    // 고객이 이어서 한 말 한 묶음 → 그 뒤 내가 이어서 한 말
    const asks: { q: string; topic: string; asking: boolean }[] = []
    let last = i
    while (i < lines.length && !lines[i].mine) {
      for (const k of workAsks(lines[i].text)) {
        if (!asks.some((o) => o.topic === k.topic)) asks.push(k)
        last = i
      }
      i++
    }
    const mine: string[] = []
    const day = lines[i]?.day ?? ''
    while (i < lines.length && lines[i].mine) mine.push(lines[i++].text.trim())
    const a = mine.filter(Boolean).join('\n')
    // 앞서 물으셨는데 그때는 답하지 못한 것을 지금 답했을 수도 있다
    if (now && a && handled(topicOf(now.q), a)) now = null
    if (!asks.length) continue
    const open = asks.filter((k) => !a || !handled(k.topic, a))
    // 한꺼번에 여러 가지를 물었으면 모두('비용이 얼마예요? · 얼마나 걸려요?')
    const real = open.filter((k) => k.asking)
    const ask = open.length ? { q: (real.length ? real : open.slice(0, 1)).map((k) => k.q).join(' · '), asking: real.length > 0 } : null
    // '비싸네요 · 바쁘네요' 같은 말이 앞선 또렷한 물음을 가리지 않는다
    if (ask && !(now?.asking && !ask.asking)) now = { q: ask.q.slice(0, ANSWER_Q_MAX), a: '', asking: ask.asking }
    if (asks.length === 1 && a.length >= 30 && !ONCE.test(a) && answers(asks[0].topic, a) && (!day || !lines[last].day || day === lines[last].day)) past = { q: asks[0].q.slice(0, ANSWER_Q_MAX), a }
  }
  return { now: now && { q: now.q, a: '' }, past }
}
