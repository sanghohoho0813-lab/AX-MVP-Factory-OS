/**
 * D-1127 물으시면 하던 답 — 고객이 자주 묻는 것에 내가 늘 하던 답을 모아 두고, 다음 고객에게 바로 꺼내 쓴다.
 *
 * '비용이 얼마예요 · 얼마나 걸려요 · 안 되면요 · 세무사님이 다 해 주시는데요' 를 고객마다 받는데, 답은 지난 카톡을 거슬러 찾거나 그때마다 새로 썼다.
 *  - 글은 내가 적은 그대로. 부르는 말 · 회사 이름 · 내 이름 자리(`[대표님] · [회사] · [나]`)만 그 고객으로 바뀐다.
 *  - 아직 내 답이 없는 물음에는 처음 글(STARTERS)을 내민다 — 그대로 나가지 않게 내가 채울 자리는 `[ ]` 로 비워 두고, 남아 있으면 보내기 전에 알린다.
 *  - 금액 · 기간 · 될지 안 될지를 대신 적지 않는다(내 자리). 법률 말투의 약속(환불 · 보장)도 적지 않는다.
 *  - 저장은 모듈 기록(answers · mine) 한 줄에 답 하나 — 업체 기록 · AI 자료에는 싣지 않는다.
 */
import { particle } from '../lib/josa'
import type { ClientOpsRecord } from '../types/clientOps'
import { customerWho } from './customerWho'
import { deleteRow, listRows, saveNewRow, saveRowChecked, type ModuleRow } from './moduleData'

export const ANSWER_Q_MAX = 60
export const ANSWER_A_MAX = 1000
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

/* ------------------------------------------------------------------ */
/* 무엇을 묻는 말인가                                                    */
/* ------------------------------------------------------------------ */

/**
 * 물음의 갈래 — 같은 것을 다르게 물어도('수수료 어떻게 돼요 · 얼마 받으세요') 같은 답이 나오게. 앞에 있는 것이 먼저다.
 * 여기에 없는 물음은 글자가 얼마나 겹치는지로만 찾는다.
 */
const TOPICS: readonly [id: string, re: RegExp][] = [
  ['cert', /인증서|비밀\s*번호|비번|개인\s*정보/],
  ['fail', /환불|(?:안|못)\s*(?:되|돼|받으|나오)(?:면|거나)|(?:떨어|실패|탈락)(?:지|하)면|결과가\s*안|돌려\s*주/],
  ['tried', /(?:전에|예전에|저번에|작년에|재작년에|지난번에|이전에)\s*.{0,14}(?:했|해\s*봤|봤|신청|알아봤|떨어졌)|해\s*봤는데/],
  ['tax', /(?:세무사|회계사|노무사|기장)/],
  ['self', /직접\s*.{0,6}(?:하|해|신청|할)|혼자|저희가\s*(?:그냥\s*)?하면|스스로/],
  ['sure', /(?:정말|진짜|확실히|무조건|꼭)\s*(?:받|되|돼|나와|나오)|(?:저희|우리|제|저도|회사).{0,8}(?:될까|되나요|되는지|해당|대상)|받을\s*수\s*있(?:어|나|을까|는)|가능(?:할까|한가|한지|해요|합니까|하나|성)|확률|(?:해당|대상)이?\s*(?:되|돼|인가|일까)/],
  ['expensive', /비싸|비싼|비쌈|(?:비용|금액|가격|돈)이?\s*(?:좀\s*|너무\s*|많이\s*)?(?:부담|크|세|쎄)|부담(?:되|돼|스)|깎|할인|더?\s*(?:싸|저렴)|네고|분할|나눠서?\s*(?:내|드)|할부/],
  ['monthly', /매달|매월|다달이|월\s*(?:비용|자문|마다|회비)|자문료/],
  ['span', /얼마나\s*(?:걸|오래)|(?:언제|며칠|몇\s*(?:주|달|개월|일))\s*.{0,8}(?:되|돼|끝|나오|나와|완료|걸|이면)|기간|오래\s*(?:걸|되|돼)|빨리\s*(?:되|돼|안\s*되|할)|(?:안에|까지)\s*(?:되|돼|가능|끝)/],
  ['proof', /많이\s*해\s*보|경험|경력|실적|사례|해\s*보(?:신|셨)|믿을/],
  ['cost', /비용|얼마(?:예|에|나?\s*(?:받|드|들|하|내|정도|인가|입니까)|면)|수수료|가격|견적|금액|요금|단가|착수금|성공\s*보수|무료|유료|공짜/],
  ['think', /생각\s*(?:좀|해|이\s*없|중)|고민|상의|의논|나중에|다음에\s*(?:할|하|연락)|검토해\s*(?:볼|보)|(?:다시|먼저|따로)\s*연락\s*(?:드릴|할)게|(?:지금은|아직은?)\s*(?:괜찮|필요\s*없|됐)/],
  ['busy', /시간이?\s*(?:없|안\s*나)|바빠|바쁘|바쁜|정신이?\s*없|귀찮/],
  ['docs', /(?:서류|자료).{0,8}(?:뭐|뭘|무엇|어떤|필요|드리면|준비)|(?:뭐|뭘|무엇|어떤\s*(?:서류|자료)).{0,8}(?:필요|준비|보내|드리)|준비물/],
  ['what', /(?:뭐|무엇|무슨\s*일|어떤\s*일)을?\s*(?:하시는|해\s*주시|하는\s*(?:곳|분|데))|하시는\s*일/],
]
export function topicOf(text: string): string {
  return TOPICS.find(([, re]) => re.test(text))?.[0] ?? ''
}

const grams = (t: string): Set<string> => {
  const s = t.replace(/[^가-힣A-Za-z0-9]/g, '')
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
  return n / Math.min(x.size, y.size)
}

/** 물음에 맞는 답 차례 — 같은 갈래가 먼저, 그 안에서는 글자가 많이 겹치는 것. 아무것도 안 맞으면 빈 목록 */
export function matchAnswers<T extends { q: string; a?: string }>(query: string, list: readonly T[]): T[] {
  const q = query.trim()
  if (!q) return [...list]
  const topic = topicOf(q)
  return list
    .map((x, i) => {
      const same = topic !== '' && topicOf(x.q) === topic
      const near = overlap(q, x.q)
      // 찾기 칸에 낱말 하나('벤처')만 적어도 답 글 속에서 찾는다
      const inside = q.length >= 2 && `${x.q} ${x.a ?? ''}`.replace(/\s/g, '').includes(q.replace(/\s/g, '')) ? 0.5 : 0
      return { x, i, score: (same ? 1 : 0) + near + inside }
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

const PAIRS = [['은', '는', '은/는'], ['이', '가', '이/가'], ['을', '를', '을/를'], ['과', '와', '과/와']] as const
/** 자리 바로 뒤의 조사를 들어갈 낱말에 맞춘다 — '[회사]는' 이 '다움정밀는' 이 되지 않게 */
function put(text: string, spot: string, word: string): string {
  return text.split(spot).reduce((out, rest) => {
    const first = rest[0] ?? ''
    const pair = PAIRS.find((p) => p[0] === first || p[1] === first)
    const alone = pair && !/^.[가-힣A-Za-z0-9]/.test(rest)
    return `${out}${word}${alone ? `${particle(word, pair[2])}${rest.slice(1)}` : rest}`
  })
}

/** 이 고객에게 갈 글 — 업체 없이 열었으면 부르는 말은 '대표님', 회사 이름은 '귀사' */
export function fillAnswer(a: string, record: ClientOpsRecord | null, me: string): string {
  let t = put(a, SPOT.who, record ? customerWho(record) : '대표님')
  t = put(t, SPOT.company, record?.companyName?.trim() || '귀사')
  return me.trim() ? put(t, SPOT.me, me.trim()) : t
}

/** 이 글에 다른 고객의 회사 · 대표 이름이 들어 있나 — 보내기 전에 알린다 */
export function strangersIn(text: string, record: ClientOpsRecord | null, all: readonly ClientOpsRecord[]): string[] {
  const flat = (v: string) => v.replace(/\(주\)|㈜|주식회사|유한회사|\(유\)/g, '').replace(/\s+/g, '')
  const t = flat(text)
  const mine = record ? [flat(record.companyName), flat(record.representativeName ?? '')].filter((n) => n.length >= 2) : []
  const out: string[] = []
  for (const r of all) {
    if (r.id === record?.id) continue
    for (const n of [r.companyName, r.representativeName ?? '']) {
      const k = flat(n)
      // 두 글자 이름은 보통 낱말과 겹친다('미래 · 이상') — 세 글자부터, 사람 이름은 그대로
      if (k.length < 3 || mine.some((m) => m.includes(k)) || !t.includes(k)) continue
      if (!out.includes(n.trim())) out.push(n.trim())
    }
  }
  return out.slice(0, 3)
}

/** 내가 채울 자리가 남았나 — '[기간] · [하는 일]' */
export function emptySpots(text: string): string[] {
  return [...new Set((text.match(/\[[^[\]\n]{1,30}\]/g) ?? []).filter((s) => !/^\[\s*[xXvV✓✔]?\s*\]$/.test(s)))]
}

/** 글 속의 그 고객을 자리 표시로 되돌린다 — 다음 고객에게 앞 고객 이름이 나가지 않게 */
export function toAnswerText(text: string, record: ClientOpsRecord | null): string {
  let t = text.replace(/\r/g, '').trim()
  if (record) {
    const swap = (from: string, to: string) => {
      const f = from.trim()
      if (f.length >= 2) t = t.split(f).join(to)
    }
    const who = customerWho(record)
    if (who !== '대표님') swap(who, SPOT.who)
    const company = record.companyName?.trim() ?? ''
    swap(company, SPOT.company)
    // '(주)한솔테크 · 주식회사 한솔테크' 를 '한솔테크' 로 적은 것까지
    swap(company.replace(/\(주\)|㈜|주식회사|\(유\)|유한회사/g, '').trim(), SPOT.company)
    for (const n of [record.representativeName, record.contactName]) {
      const name = (n ?? '').replace(/\s*(?:대표|이사|과장|부장|차장|팀장|실장|사장)?님?$/, '').trim()
      if (/^[가-힣]{2,4}$/.test(name)) t = t.replace(new RegExp(`${name}\\s*(?:대표이사|대표|이사|과장|부장|차장|팀장|실장|사장)?\\s*님`, 'g'), SPOT.who)
    }
  }
  return t.slice(0, ANSWER_A_MAX)
}

/* ------------------------------------------------------------------ */
/* 처음 글 — 내 답이 없을 때                                              */
/* ------------------------------------------------------------------ */

export const STARTERS: readonly Starter[] = [
  { id: 'cost', q: '비용이 얼마예요?', a: '[대표님], 비용은 어떤 일을 맡기시는지에 따라 다릅니다. 먼저 상황을 여쭙고, 하는 일과 금액을 한 장으로 적어 드리고 있습니다. 보시고 편하게 정하시면 됩니다.\n잠깐 통화 가능하신 때를 알려 주시면 제가 전화드리겠습니다.' },
  { id: 'span', q: '얼마나 걸려요?', a: '[대표님], 자료가 모인 뒤 [걸리는 기간] 정도로 보고 있습니다. 심사가 있는 일은 기관 사정에 따라 달라질 수 있습니다.\n단계마다 어디까지 왔는지 먼저 알려 드리겠습니다.' },
  { id: 'expensive', q: '조금 비싼 것 같아요', a: '[대표님], 부담되실 수 있습니다. 한꺼번에 다 하지 않으셔도 됩니다. 지금 꼭 필요한 일부터 시작하시고, 급하지 않은 일은 나중에 정하셔도 괜찮습니다.\n꼭 필요한 것만 추려서 다시 적어 드릴까요?' },
  { id: 'fail', q: '안 되면 어떻게 돼요?', a: '[대표님], 심사가 있는 일은 결과를 미리 약속드리지 않습니다. 대신 시작하기 전에 될 만한지부터 보고, 어려워 보이면 그때 솔직하게 말씀드립니다.\n비용은 [안 됐을 때 비용을 어떻게 하는지]로 적어 드립니다.' },
  { id: 'sure', q: '정말 받을 수 있어요?', a: '[대표님], 확정은 기관의 심사로 정해집니다. 주신 자료로 될 만한 것과 어려운 것을 나눠서 말씀드리겠습니다. 어려운 것을 된다고 말씀드리지는 않습니다.' },
  { id: 'think', q: '생각 좀 해 볼게요', a: '네 [대표님], 천천히 정하셔도 됩니다. 걸리시는 점이 있으면 편하게 말씀해 주세요.\n[다시 연락드릴 때]쯤 한 번 안부 여쭙겠습니다.' },
  { id: 'tax', q: '세무사님이 다 해 주시는데요', a: '[대표님], 세무사님이 신고를 잘 맡아 주고 계시면 그대로 두시면 됩니다. 저는 [내가 하는 일]을 챙겨 드리고, 세금과 관련된 것은 세무사님과 함께 확인하면서 진행합니다.' },
  { id: 'self', q: '직접 해도 되지 않나요?', a: '네 [대표님], 직접 하셔도 됩니다. 저는 [대신 챙겨 드리는 것]을 맡아서 대표님 시간을 줄여 드립니다.\n먼저 해 보시다가 막히는 곳만 물어보셔도 괜찮습니다.' },
  { id: 'tried', q: '전에 해 봤는데 안 됐어요', a: '[대표님], 그때 어떤 이유로 안 됐는지 알려 주시면 그 부분부터 보겠습니다. 해마다 조건과 예산이 바뀌기도 해서, 지금은 다를 수 있습니다.' },
  { id: 'busy', q: '서류 챙길 시간이 없어요', a: '[대표님], 어디서 떼는지까지 적은 목록을 보내 드리겠습니다. 종이 서류는 휴대폰으로 찍어 보내 주셔도 됩니다. 급한 것부터 [몇 가지]만 먼저 주시면 시작할 수 있습니다.' },
  { id: 'cert', q: '인증서 비밀번호를 드려도 되나요?', a: '[대표님], 비밀번호는 보내지 않으셔도 됩니다. 필요한 때에 대표님이 직접 로그인하시고, 저는 옆에서 어디를 누르시면 되는지 알려 드리겠습니다.' },
  { id: 'proof', q: '이런 일 많이 해 보셨어요?', a: '[대표님], [비슷한 일을 한 이야기]를 함께했습니다. 어떤 회사였는지는 이름을 가리고 말씀드릴 수 있습니다.' },
  { id: 'monthly', q: '매달 내면 무엇을 해 주시나요?', a: '[대표님], 달마다 [챙겨 드리는 것]을 맡고, 그달에 한 일은 한 장으로 정리해서 알려 드립니다. 급하게 여쭤보실 일이 있으면 언제든 연락 주시면 됩니다.' },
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
  return { id: row.id, q, a, from: str(row.data.from, 20), at: str(row.data.at, 40) || (row.updatedAt ?? '') }
}

export async function listAnswers(workspaceId: string | null): Promise<MyAnswer[]> {
  return (await listRows(workspaceId, MODULE, BUCKET))
    .map(toAnswer)
    .filter((x): x is MyAnswer => x !== null)
    .sort((x, y) => y.at.localeCompare(x.at))
}

/** 새로 적거나 고친다 — 고칠 때는 고치기 전 글(before)을 같이 넘겨 다른 기기의 고침을 말없이 지우지 않는다 */
export async function saveAnswer(workspaceId: string | null, input: { q: string; a: string; from?: string }, before?: MyAnswer | null, now = new Date()): Promise<MyAnswer> {
  const data = { q: input.q.replace(/\s+/g, ' ').trim().slice(0, ANSWER_Q_MAX), a: input.a.replace(/\r/g, '').trim().slice(0, ANSWER_A_MAX), from: input.from ?? before?.from ?? '', at: now.toISOString() }
  if (!data.q || !data.a) throw new Error('물음과 답을 모두 적어 주세요.')
  const row = before
    ? await saveRowChecked(workspaceId, MODULE, BUCKET, { id: before.id, clientId: '', data, before: { q: before.q, a: before.a, from: before.from, at: before.at } })
    : await saveNewRow(workspaceId, MODULE, BUCKET, { clientId: '', data }, 'ans_')
  return toAnswer(row) ?? { id: row.id, ...data }
}

export async function removeAnswer(workspaceId: string | null, id: string): Promise<void> {
  await deleteRow(workspaceId, MODULE, BUCKET, id)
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
const ASKING = /\?|(?:나요|까요|가요|는지요|은지요|을까|ㄹ까|죠|지요)\s*[.~ㅎㅋ!]*$|궁금|문의|부탁|(?:얼마|언제|며칠|뭐|뭘|무엇|어떻게|어떤|어떨).*(?:요|까|나|지)\s*[.~ㅎㅋ!]*$/
/** 안부 · 약속 · 받았는지 묻는 말 */
const IDLE_ASK = /통화\s*(?:가능|괜찮|되)|언제\s*(?:오|뵐|볼|시간)|(?:메일|문자|카톡|톡|글|파일|자료|서류|견적서|제안서)\S{0,2}\s*(?:잘\s*)?(?:보셨|받으셨|도착|왔)|확인하셨|식사|잘\s*지내/
/** 일을 전하는 말 — '오늘 바빠서 저녁에 드릴게요 · 세무사님께 말씀드렸어요' */
const TELLING = /(?:드릴|보낼|갈|할|넣을)게요?\s*[.~!]*$|(?:드렸|보냈|했|받았|넣었)(?:어요|습니다|네요)\s*[.~!]*$/
/** 묻는 꼴이 아니어도 답이 필요한 말('비싸네요 · 생각해 볼게요') */
const TOLD = ['expensive', 'think', 'busy', 'tax', 'tried']
/** 이 말이 일 · 비용을 묻는 말인가 — 안부 · 약속 잡는 물음은 뺀다 */
export const isWorkAsk = (t: string): boolean => {
  const s = t.trim()
  if (s.length < 4 || s.length > 200 || IDLE_ASK.test(s)) return false
  const topic = topicOf(s)
  if (!topic) return false
  return ASKING.test(s) || (TOLD.includes(topic) && (topic === 'think' || topic === 'tried' || !TELLING.test(s)))
}

/**
 * 대화에서 고객이 물은 것 → 내가 한 답. 아직 답하지 않은 마지막 물음(now)과, 앞서 길게 답한 것(past · 가장 최근 하나).
 * lines 는 시간 차례 · mine 은 그 줄이 내가 한 말인지.
 */
export function asksInTalk(lines: readonly { text: string; mine: boolean }[]): { now: TalkAsk | null; past: TalkAsk | null } {
  let now: TalkAsk | null = null
  let past: TalkAsk | null = null
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]
    if (l.mine || !isWorkAsk(l.text)) continue
    // 바로 뒤 고객의 말은 건너뛰고, 내가 이어서 한 말을 모은다(다음 고객 말 앞까지)
    let j = i + 1
    while (j < lines.length && !lines[j].mine) j++
    const mine: string[] = []
    while (j < lines.length && lines[j].mine) mine.push(lines[j++].text.trim())
    const a = mine.filter(Boolean).join('\n')
    const ask = { q: l.text.replace(/\s+/g, ' ').trim().slice(0, ANSWER_Q_MAX), a }
    if (!a) now = ask
    else {
      now = null
      if (a.length >= 30) past = ask
    }
  }
  return { now, past }
}
