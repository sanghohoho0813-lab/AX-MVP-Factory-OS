/**
 * D-1097 공고의 심사 항목 붙여 넣기 — 표에 없는 사업(시 · 도 · 재단 · 새 공고)도 그 공고의 항목대로 여쭙는다.
 *
 * 공고 PDF · 한글 파일의 심사표를 복사하면 모양이 저마다 다르다(칸이 탭으로 · 칸마다 한 줄로 · 한 줄에 죽 이어서). 여기서 항목 · 배점 · 보는 것으로 가른다.
 *  - 글자 그대로만 옮긴다 — 항목을 지어내거나 이름을 바꾸지 않는다. 배점은 적힌 것만(작은 줄의 배점은 더해서 · 더한 값이 100 이 아니면 화면이 알린다).
 *  - 읽은 것은 사람이 보고 고친 뒤에 쓴다. 못 읽으면 빈 배열.
 * 물음은 항목 이름 · 보는 것의 낱말로 정해 둔 것에서 고른다(`topicOf`). 맞는 것이 없으면 그 항목 이름으로 여쭙는다.
 * 계산 · 글자만(저장 · 외부 호출 0).
 */
import type { PlanAsk, PlanFactKey, PlanForm, PlanItem } from './planForm'

/** 저장하는 한 줄 — 공고에서 읽은 항목 */
export interface OwnItem {
  title: string
  looks: string
  /** 배점(점) — 안 적혀 있으면 0 */
  points: number
  /** 처음 만든 물음의 열쇠 — 이름을 조금 고쳐도 받은 답이 떨어지지 않게 */
  askId?: string
}

/** 붙여 넣은 심사표의 이름 */
export const OWN_FORM = 'own'
export const OWN_MAX = 12
export const OWN_TITLE_MAX = 40
export const OWN_LOOKS_MAX = 160
export const OWN_PASTE_MAX = 8000

/* ------------------------------------------------------------------ */
/* 항목 → 갈래                                                            */
/* ------------------------------------------------------------------ */

export type PlanTopic = 'bonus' | 'job' | 'export' | 'money' | 'team' | 'effect' | 'need' | 'local' | 'place' | 'market' | 'plan' | 'tech'

interface TopicRule {
  key: PlanTopic
  re: RegExp
  asks: readonly PlanAsk[]
  facts?: readonly PlanFactKey[]
  cue?: RegExp
  /** 발표 · 현장 확인에서 흔히 나오는 질문 — 공고에 적힌 것이 아니다(화면 · 문구가 그렇게 밝힌다) */
  tough: readonly string[]
}

/** 위에서부터 — 좁은 것 먼저('고용 창출 효과' 는 기대효과가 아니라 고용으로) */
const TOPICS: readonly TopicRule[] = [
  {
    key: 'bonus',
    re: /가\s*산?\s*점|우대/,
    asks: [{ id: 'x-bonus', q: '가점을 받을 수 있는 확인서(벤처 · 여성기업 · 연구소 · 특허 · 상 받은 것)가 있으신가요? 유효기간도 같이 적어 주세요.' }],
    facts: ['cert'],
    tough: [],
  },
  {
    key: 'job',
    re: /고용|일자리|채용/,
    asks: [{ id: 'x-job', q: '지금 직원은 몇 분이고, 앞으로 1년 동안 언제 몇 분을 더 뽑으실 계획인가요? 어떤 일을 맡기실지도요.' }],
    facts: ['people'],
    cue: /고용|채용|일자리|직원/,
    tough: ['새로 뽑은 분께 어떤 일을 맡기시나요? 지원이 끝난 뒤 월급은 무엇으로 주시나요?'],
  },
  {
    key: 'export',
    re: /수출|해외|글로벌/,
    asks: [{ id: 'x-export', q: '해외에 파신 적이 있나요? 나라 · 금액 · 거래처를 적어 주세요. 아직이면 어느 나라에 왜 먼저 파시려는지 적어 주세요.' }],
    facts: ['sales', 'cert'],
    cue: /수출|해외|바이어|현지/,
    tough: ['왜 그 나라에 먼저 파시나요? 그 나라에서 꼭 있어야 하는 인증은 언제 나오나요?'],
  },
  {
    key: 'money',
    re: /사업비|예산|자금|자부담|재무|소요\s*비용|비용의|재정/,
    asks: [{ id: 'x-money', q: '어디에 얼마씩 쓰실 계획인가요? 회사가 내는 몫은 어떻게 마련하시나요?' }],
    facts: ['money'],
    cue: /원|견적|비용/,
    tough: ['이 금액은 어떻게 나온 숫자인가요? 견적서가 있나요?', '지원을 못 받아도 하실 건가요? 회사가 내는 돈은 지금 마련되어 있나요?'],
  },
  {
    key: 'team',
    re: /역량|대표|인력|조직|팀|전문성|수행\s*능력|경력|경영|의지|기업\s*일반|추진\s*체계/,
    asks: [
      { id: 'x-ceo', q: '대표님이 이 일을 잘 아시는 까닭이 무엇인가요?(해 오신 일 · 자격 · 경력 몇 년)' },
      { id: 'x-staff', q: '같이 일하는 분들은 무엇을 맡고 있나요? 새로 뽑을 분도 있으면 적어 주세요.' },
    ],
    facts: ['people'],
    cue: /대표|경력|경험|직원|인력|팀|기술자|자격|역량/,
    tough: ['대표님이 직접 하시는 일은 무엇인가요?', '이 일을 맡은 직원이 그만두면 어떻게 하시나요?'],
  },
  {
    key: 'effect',
    re: /효과|파급|성과|목표|성장\s*가능/,
    asks: [{ id: 'x-effect', q: '끝나고 나면 매출 · 비용 · 직원 수가 얼마나 달라질 것으로 보시나요?' }],
    facts: ['sales', 'customers'],
    cue: /시장|고객|판매|매출|가격|수익|줄|늘/,
    tough: ['그 매출은 어떤 손님이 얼마에 몇 번 사서 나오는 숫자인가요?', '지원이 끝난 1년 뒤에는 무엇이 남아 있나요?'],
  },
  {
    key: 'need',
    re: /필요성|문제|배경|목적|동기|시급/,
    asks: [{ id: 'x-need', q: '지금 가장 불편하거나 막히는 일은 무엇인가요? 얼마나 손해를 보고 계신가요?' }],
    facts: ['company'],
    cue: /문제|불편|필요|배경|계기|어려움|부족|원인/,
    tough: ['이 일을 올해 하지 않으면 회사에 어떤 일이 생기나요?'],
  },
  {
    key: 'local',
    re: /지역|상생|사회적|환경|ESG|탄소|안전|공공|정책/i,
    asks: [{ id: 'x-local', q: '지역 · 환경 · 안전을 위해 지금 하고 계신 일이 있나요? 이 일이 잘되면 지역에 무엇이 좋아지나요?' }],
    facts: ['people'],
    tough: ['이 지원이 왜 우리 회사에 필요한지, 지역에는 무엇이 좋아지는지 한 문장으로 말씀해 주시겠어요?'],
  },
  {
    key: 'place',
    re: /시설|장비|설비|공간|입지|현장/,
    asks: [{ id: 'x-place', q: '지금 쓰시는 공장 · 설비 · 공간은 어떤가요?(크기 · 기계 이름 · 몇 년 됐는지)' }],
    tough: ['현장에 오시면 어떤 것부터 보여 주시겠어요?'],
  },
  {
    key: 'market',
    re: /시장|판로|고객|수요|마케팅|판매|사업화|상용화|사업성|경쟁사/,
    asks: [
      { id: 'x-market', q: '누가 얼마에 사나요? 이미 사기로 했거나 써 본 곳이 있으면 이름과 숫자를 적어 주세요.' },
      { id: 'x-rival', q: '비슷한 제품(서비스)과 견주면 무엇이 다른가요? 가격 · 속도 · 품질 가운데 숫자로 말할 수 있는 것을 적어 주세요.' },
    ],
    facts: ['sales', 'customers'],
    cue: /시장|고객|판매|매출|경쟁|차별|가격|수익/,
    tough: ['이미 사겠다고 한 곳이 있나요? 얼마에 몇 개인가요?', '더 큰 회사가 똑같은 것을 내놓으면 어떻게 하시겠어요?'],
  },
  {
    key: 'plan',
    re: /계획|일정|추진|실현|구체성|방법|전략|적정성|타당성/,
    asks: [{ id: 'x-plan', q: '지원을 받으시면 언제까지 무엇을 하실 계획인가요?' }],
    cue: /개발|제작|구체화|시제품|완성|출시|일정|단계|계획/,
    tough: ['계획보다 늦어지면 무엇부터 줄이시겠어요?', '아직 안 된 부분은 무엇이고 언제 되나요?'],
  },
  {
    key: 'tech',
    re: /기술|제품|서비스|아이템|혁신|독창|차별|우수|품질|디자인|경쟁력/,
    asks: [{ id: 'x-tech', q: '우리만 할 수 있는 것은 무엇인가요? 특허 · 인증 · 시험 성적서처럼 보여 줄 것도 적어 주세요.' }],
    facts: ['cert'],
    cue: /기술|제품|서비스|특허|인증|성능|차별/,
    tough: ['그 기술이 우리 것이라는 것을 무엇으로 보여 주시나요?', '다른 회사가 따라 하지 못하는 까닭은 무엇인가요?'],
  },
]

/** 붙여 넣은 항목으로 여쭐 때 쓰는 물음 전부 — 심사표가 바뀐 뒤에도 앞서 받은 답이 무엇의 답인지 안다 */
export const TOPIC_ASKS: readonly PlanAsk[] = TOPICS.flatMap((t) => t.asks)

const TOPIC_BY = new Map<PlanTopic, TopicRule>(TOPICS.map((t) => [t.key, t]))

/** 항목 이름을 먼저 · 없으면 보는 것의 낱말로. 모르면 null */
export function topicOf(title: string, looks = ''): PlanTopic | null {
  const hit = (s: string) => TOPICS.find((t) => t.re.test(s))?.key ?? null
  return hit(title) ?? hit(looks)
}

/** 그 항목에 걸리는 이야기 모두 — 이름에서 먼저, 그다음 보는 것에서 */
export function topicsOf(title: string, looks = ''): PlanTopic[] {
  const all = (s: string) => TOPICS.filter((t) => t.re.test(s)).map((t) => t.key)
  return [...new Set([...all(title), ...all(looks)])]
}

export const toughOf = (topic: PlanTopic): readonly string[] => TOPIC_BY.get(topic)?.tough ?? []

/* ------------------------------------------------------------------ */
/* 글 → 항목                                                             */
/* ------------------------------------------------------------------ */

const HEAD_WORD = /^(?:구\s*분|평가\s*(?:항목|지표|내용|기준|요소|방법|분야)|심사\s*(?:항목|기준|내용|지표)|세\s*부|세부\s*(?:평가\s*)?(?:항목|지표|내용|기준)|배\s*점|점\s*수|비\s*고|주요\s*내용|항\s*목|내\s*용|지\s*표|평\s*가|평가표|심사표|연번|번호|No\.?)$/i
/** '합계 100' · '총 점 100' · '합 계 100(+3)' — 표의 끝 */
const SUM_WORD = /^(?:(?:총\s*)?합\s*계|총\s*합|합\s*산|총\s*점|총\s*계|소\s*계|계|총\s*배점|배점\s*합\s*계|total|sub\s*total)(?:\s*\([^)\d]{1,12}\))?(?:\s*[:=]?\s*\(?\s*\d{1,3}\s*점?\s*\)?)?(?:\s*\(\s*\+\s*\d+\s*점?\s*\))?$/i
/** 표 가운데의 작은 합 — 여기서 읽기를 멈추지 않는다(뒤 항목이 통째로 빠졌다) */
const SUB_SUM = /^(?:소\s*계|sub\s*total)/i
/** '□ 사업 운영일정' · '< 소공인 현장평가지표(안) >' — 표 밖의 제목 */
const SECTION = /^\s*(?:[□■]|[<〈《【[][^>〉》】\]]{2,40}[>〉》】\]]\s*$)/
const BULLET = /^\s*(?:[-–—•·∙\u2218ㆍ◦○●▪▫▶▷*o✓]|\(\d{1,2}\)|\d{1,2}\)(?!\s*\d))\s*/
const MID_BULLET = /^(.{2,24}?)\s*[\u2218◦○●▪•∙]\s*(.+)$/
const ORDER = /^\s*(?:\d{1,2}\s*[.)]\s*(?!\d)|[①-⑳]\s*|[가-하]\.\s*|[ⅠⅡⅢⅣⅤⅥⅦⅧⅨⅩ]\s*\.?\s*|제\s*\d{1,2}\s*[.)]?\s+)/
/** 줄 끝의 배점 — '(30점)' · '30점' · '(30)' · 칸이 갈려 혼자 남은 '30' */
const TAIL_POINT = /(?:\(\s*(?:배점\s*[:：]?\s*)?(\d{1,3})\s*점?\s*\)|(?:^|[\s:：])(\d{1,3})\s*점|\s(?:각\s*)?(\d{1,3}))\s*$/
/** '서류 35, 발표 25' — 두 번 보는 평가 */
const TWO_POINT = /\s*서류\s*(\d{1,3})\s*점?\s*[,/·ㆍ]\s*발표\s*(\d{1,3})\s*점?\s*$/
const ONLY_POINT = /^\(?\s*(\d{1,3})\s*점?\s*\)?$/

const tidy = (s: string): string => s.replace(/\s+/g, ' ').replace(/^[\s:：,·-]+|[\s:：,·-]+$/g, '').trim()

/** 표의 머리 줄('구 분 평가지표 배점')인가 */
const isHead = (t: string): boolean =>
  HEAD_WORD.test(t) ||
  t
    .replace(/(구)\s+(분)|(배)\s+(점)|(점)\s+(수)|(비)\s+(고)|(항)\s+(목)/g, (m) => m.replace(/\s/g, ''))
    .split(/\s+/)
    .every((w) => HEAD_WORD.test(w))

interface Cell {
  text: string
  points: number
  bullet: boolean
  order: boolean
}

function cellOf(raw: string): Cell {
  const order = ORDER.test(raw)
  let s = raw.replace(ORDER, '')
  const bullet = !order && BULLET.test(s)
  if (bullet) s = s.replace(BULLET, '')
  let points = 0
  const two = TWO_POINT.exec(s)
  const m = two ? null : TAIL_POINT.exec(s)
  if (two) {
    points = Number(two[1])
    s = `${s.slice(0, two.index)} (서류 ${two[1]} · 발표 ${two[2]})`
  } else if (m) {
    const n = Number(m[1] ?? m[2] ?? m[3])
    if (n > 0 && n <= 100 && tidy(s.slice(0, m.index)).length >= 2) {
      points = n
      s = s.slice(0, m.index)
    }
  }
  return { text: tidy(s), points, bullet, order }
}

/** 한 줄에 죽 이어 적은 것 — '기술성(40점) + 사업성(40점) …' · '① 추진의지(20점) ② 시장성(30점)' */
function splitInline(line: string): string[] {
  const marks = line.match(/\(\s*\d{1,3}\s*점?\s*\)|\d{1,3}\s*점/g) ?? []
  if (marks.length < 2) return [line]
  const eq = line.indexOf('=')
  const body = eq > 0 && eq < line.length - 4 ? line.slice(eq + 1) : line
  if (/[①-⑳]/.test(body)) return body.split(/(?=[①-⑳])/).filter((x) => x.trim())
  // 괄호 안 쉼표는 나누지 않는다
  const parts = body.split(/\s*[+,/·ㆍ]\s*(?![^()]*\))/).filter((x) => x.trim())
  return parts.filter((p) => /\d/.test(p)).length >= 2 && parts.every((p) => p.length <= 60) ? parts : [line]
}

/** 공백으로 벌어진 표 → 탭(줄 앞이 많이 비었으면 첫 칸이 빈 것) */
function spaced(line: string): string {
  if (line.includes('\t') || BULLET.test(line) || !/\S {2,}\S/.test(line)) return line
  return `${/^ {6,}/.test(line) ? '\t' : ''}${line.trim().replace(/ {2,}/g, '\t')}`
}

interface Draft extends OwnItem {
  /** 항목 이름에 배점이 적혀 있다 — 작은 줄의 배점은 더하지 않는다 */
  own: boolean
  sub: number
}

const BONUS = /^가\s*산?\s*점/

/** 점수를 주는 구간의 이름 */
const GRADE = /^(?:(?:매우|아주)\s*)?(?:우수|탁월|양호|보통|미흡|부족|불량)$|^[A-E]\+?$|^(?:상|중|하)$/
/** 차례만 적은 칸 — '연번 · 1 · 2 · 3' 이 맨 앞에 있는 표는 그 칸을 떼고 읽는다 */
function numbered(lines: readonly string[]): string[] {
  const first = (l: string) => l.split('\t')[0].trim()
  const no = (v: string) => (/^\d{1,2}$/.test(v) ? Number(v) : '①②③④⑤⑥⑦⑧⑨⑩⑪⑫'.indexOf(v) + 1 || 0)
  const rows = lines.filter((l) => l.includes('\t') && l.split('\t').length >= 3)
  const ns = rows.map((l) => no(first(l))).filter((n) => n > 0)
  // '합계⇥100' — 칸을 합친 마지막 줄은 첫 칸이 차례가 아니다(떼면 100 이 마지막 항목의 배점에 더해졌다)
  const kept = (v: string) => SUM_WORD.test(v)
  const serial = ns.length >= 2 && ns.every((n, i) => n === i + 1)
  const named = rows.some((l) => /^(?:연\s*번|순\s*번|번\s*호|No\.?)$/i.test(first(l)))
  return serial || (named && ns.length >= 2) ? lines.map((l) => (l.includes('\t') && !kept(first(l)) ? l.slice(l.indexOf('\t') + 1) : l)) : [...lines]
}

/** 붙여 넣은 심사표 → 항목. 두 개도 못 찾으면 빈 배열(사람이 직접 적는다). 표가 둘이면 첫 표만 */
export function readCriteria(text: string): OwnItem[] {
  const read = text
    .replace(/\r/g, '')
    .slice(0, OWN_PASTE_MAX)
    .split('\n')
    .map((l) => l.replace(/\u00a0/g, ' '))
    .filter((l) => l.trim() && !/^\s*(?:※|\*\s*(?!\S{2,12}\s*\())/.test(l) && !/^\s*(?:주\d?\)|참고)/.test(l))
    .flatMap(splitInline)
    .map(spaced)
  const out: Draft[] = []
  const last = (): Draft | undefined => out[out.length - 1]
  const start = (title: string, looks: string, points: number, own: boolean) => {
    // 갈래 이름이 줄마다 되풀이되는 표('기술성(40) 혁신성 / 기술성(40) 완성도') — 한 항목으로. 줄마다 적힌 갈래 배점은 한 번만
    const cur = last()
    if (cur && cur.title === title && looks) {
      const same = own && cur.own && cur.points === points
      more(looks, 0)
      if (!same) {
        if (cur.own) cur.points += points
        else cur.sub += points
      }
      return
    }
    out.push({ title, looks, points: own ? points : 0, own: own && points > 0, sub: own ? 0 : points })
  }
  const more = (looks: string, points: number) => {
    const cur = last()
    if (!cur) return
    // 잘린 글의 이어지는 줄은 가운뎃점 없이 붙인다
    if (looks) cur.looks = cur.looks ? `${cur.looks}${/(?:을|를|의|에|과|와|및|,|고|은|는|이|가|으로|로|해결하기에)$/.test(cur.looks) ? ' ' : ' · '}${looks}` : looks
    cur.sub += points
  }

  // 줄마다 글머리표만 있는 목록이면 그 줄이 항목이다 — 맨 앞 안내 한 줄('평가 항목은 다음과 같습니다')은 빼고 본다
  const marked = (l: string) => BULLET.test(l) || ORDER.test(l) || SECTION.test(l) || HEAD_WORD.test(l.trim())
  const lines = read.length > 2 && !marked(read[0]) && /다음과\s*같|(?:니다|이다|한다|된다|아래|다음)\s*[.:：]?\s*$/.test(read[0]) && !cellOf(read[0]).points && read.slice(1).every(marked) ? read.slice(1) : read
  const flat = lines.every(marked)
  const scored = lines.filter((l) => ONLY_POINT.test(l.trim()) || cellOf(l).points > 0).length >= 2
  let skipNext = false
  /** 머리 줄이 나오면 그 앞에 모은 것은 표 밖의 글(제목 · 쪽 번호)이다 — 이미 항목을 둘 넘게 읽었으면 쪽이 넘어가며 되풀이된 머리 줄이다 */
  const head = () => {
    if (out.length < 2 || !out.some((x) => x.own || x.sub)) out.length = 0
  }
  /** 머리 줄의 '배점' 칸 자리 — '배점 · 매우우수 · 우수 · 보통' 표는 맨 뒤 숫자가 배점이 아니다 */
  let pointAt: { at: number; of: number } | null = null
  /** '매우우수 … 매우미흡' 만 있고 배점 칸이 없는 표 — 가장 높은 점수가 그 항목의 배점이다 */
  let graded = false
  for (const line of numbered(lines)) {
    const t = line.trim()
    const skip = skipNext
    skipNext = false
    if (line.includes('\t')) {
      const cells = line.split('\t').map((c) => c.trim())
      const p = cells.findIndex((c) => /^배\s*점$/.test(c))
      if (p >= 0 && cells.every((c) => !c || isHead(c) || GRADE.test(c))) pointAt = { at: p, of: cells.length }
      const grades = cells.filter((c) => GRADE.test(c)).length >= 3
      if (p < 0 && grades && cells.every((c) => !c || isHead(c) || GRADE.test(c))) graded = true
      if (cells.every((c) => !c || isHead(c) || ((p >= 0 || grades) && GRADE.test(c)))) {
        head()
        continue
      }
      if (cells.some((c) => SUM_WORD.test(c) && !ONLY_POINT.test(c))) {
        if (out.length >= 2 && !cells.some((c) => SUB_SUM.test(c))) break
        continue
      }
      const nums = cells.filter((c) => ONLY_POINT.test(c)).map((c) => Number(ONLY_POINT.exec(c)?.[1]))
      const fixed = pointAt && cells.length === pointAt.of ? ONLY_POINT.exec(cells[pointAt.at] ?? '') : null
      const points = fixed ? Number(fixed[1]) : (graded && nums.length >= 3 ? Math.max(...nums) : (nums[nums.length - 1] ?? 0))
      const words = cells.filter((c) => c && !ONLY_POINT.test(c)).map(cellOf)
      if (!words.length) continue
      const looks = (from: number) => words.slice(from).map((w) => w.text).filter(Boolean).join(' · ')
      if (cells[0] && !ONLY_POINT.test(cells[0]) && !words[0].bullet && words[0].text) start(words[0].text, looks(1), words[0].points || points, words[0].points > 0)
      else more(looks(0), points)
      continue
    }
    if (SUM_WORD.test(t)) {
      if (out.length >= 2 && !SUB_SUM.test(t) && out.some((x) => x.own || x.sub)) break
      skipNext = true
      continue
    }
    const only = ONLY_POINT.exec(t)
    if (only) {
      // 칸마다 한 줄로 복사된 표 — 혼자 남은 숫자는 바로 앞 항목의 배점('합계' 다음 줄의 100 은 아니다)
      if (!skip) more('', Number(only[1]))
      continue
    }
    if (SECTION.test(line) && !cellOf(line.replace(/^\s*[□■]\s*/, '')).points) {
      if (out.length >= 2) break
      continue
    }
    const body = line.replace(/^\s*[□■]\s*/, '')
    if (isHead(t)) {
      head()
      continue
    }
    // '기술성 ◦ 기술의 차별성 및 우수성 20' — 항목과 작은 줄이 한 줄에
    const mid = BULLET.test(body) ? null : MID_BULLET.exec(body)
    if (mid) {
      const a = cellOf(mid[1])
      const b = cellOf(mid[2])
      if (a.text) {
        start(a.text, b.text, a.points || b.points, a.points > 0)
        continue
      }
    }
    const c = cellOf(body)
    if (!c.text) continue
    const cur = last()
    if (c.bullet && cur && !flat) {
      more(c.text, c.points)
      continue
    }
    // '시장성(30점): 시장 규모 …' — 콜론 뒤는 보는 것
    const colon = /^(.{2,30}?)\s*(?:\(\s*(\d{1,3})\s*점?\s*\))?\s*[:：]\s*(.{4,})$/.exec(body.trim().replace(ORDER, ''))
    if (colon && !(cur && !flat && c.bullet)) {
      // '기술의 혁신성 : 30점' — 콜론 뒤가 배점뿐이다
      const bare = ONLY_POINT.exec(colon[3].trim())
      const inner = bare ? { text: '', points: Number(bare[1]) } : cellOf(colon[3])
      start(tidy(colon[1]), inner.text, Number(colon[2] ?? 0) || inner.points, true)
      continue
    }
    if (cur && !flat && !c.order && !c.points) {
      // 배점이 있는 표 — 배점이 나오기 전의 줄은 아직 그 항목이다(이름이 두 줄로 갈렸거나 · 보는 것이 다음 줄로 넘어갔거나)
      if (scored && !cur.sub) {
        if (cur.own || cur.looks || c.text.length > 16) more(c.text, 0)
        else cur.title = tidy(`${cur.title} ${c.text}`)
        continue
      }
      if (c.text.length > 24 || /\?$/.test(c.text)) {
        more(c.text, 0)
        continue
      }
    }
    // 이름 다음 줄이 글머리표 없는 물음 + 배점('자부담금 의지' ↵ '현금 자부담을 낼 수 있는가? 50')
    if (cur && !flat && !c.order && c.points && !cur.own && !cur.sub && !cur.looks && (/\?$/.test(c.text) || c.text.length > 16)) {
      more(c.text, c.points)
      continue
    }
    start(c.text, '', c.points, true)
  }
  const items = out
    .map((x) => (BONUS.test(x.title) ? { title: x.title.replace(/^가\s+/, '가'), looks: x.looks, points: 0 } : { title: x.title, looks: x.looks, points: x.own ? x.points : x.sub }))
    .filter((x) => x.title.length >= 2 && !HEAD_WORD.test(x.title) && !SUM_WORD.test(x.title))
    .map((x) => ({ title: x.title.slice(0, OWN_TITLE_MAX), looks: x.looks.slice(0, OWN_LOOKS_MAX), points: x.points }))
  // 배점이 적힌 항목이 둘 넘으면 배점 없는 줄(머리말 · 안내 글)은 뺀다 — 가점은 배점이 없어도 남긴다
  const pointed = items.filter((x) => x.points > 0 || BONUS.test(x.title))
  const kept = pointed.filter((x) => x.points > 0).length >= 2 ? pointed : items.filter((x) => x.title.length <= 30 && (flat || x.looks || x.points))
  return kept.length >= 2 ? kept.slice(0, OWN_MAX) : []
}

export const ownTotal = (items: readonly OwnItem[]): number => items.reduce((n, x) => n + x.points, 0)

/** 읽은 것을 믿어도 되나 — 배점을 더해 본다(화면에만) */
export function ownDoubt(items: readonly OwnItem[]): string {
  const total = ownTotal(items)
  if (!total) return '배점은 적혀 있지 않았어요.'
  if (items.some((x) => !x.points && !BONUS.test(x.title))) return '배점이 없는 항목이 있어요 — 공고를 보고 적어 주세요.'
  return total === 100 ? '배점을 더하면 100점이에요.' : `배점을 더하면 ${total}점이에요 — 빠지거나 더 들어간 줄이 없는지 봐 주세요.`
}

/** 저장된 것 다듬기 — 모르는 꼴은 버린다 */
export function normalizeOwn(raw: unknown): OwnItem[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((x): x is Record<string, unknown> => !!x && typeof x === 'object')
    .map((x) => ({
      title: typeof x.title === 'string' ? tidy(x.title).slice(0, OWN_TITLE_MAX) : '',
      looks: typeof x.looks === 'string' ? tidy(x.looks).slice(0, OWN_LOOKS_MAX) : '',
      points: typeof x.points === 'number' && Number.isFinite(x.points) && x.points > 0 ? Math.min(100, Math.round(x.points)) : 0,
      ...(typeof x.askId === 'string' && /^own-[a-z]{4,12}$/.test(x.askId) ? { askId: x.askId } : {}),
    }))
    .filter((x) => x.title.length >= 2)
    .slice(0, OWN_MAX)
}

/* ------------------------------------------------------------------ */
/* 항목 → 여쭐 것                                                         */
/* ------------------------------------------------------------------ */

/** 항목 이름 → 답을 저장하는 열쇠(영문 소문자만 — normalizePlan 이 그것만 받는다). 이름이 같으면 언제나 같다 */
export function ownAskId(title: string): string {
  let h = 2166136261
  for (const ch of title.replace(/\s/g, '')) h = Math.imul(h ^ (ch.codePointAt(0) ?? 0), 16777619) >>> 0
  let s = ''
  for (let i = 0; i < 8; i++) {
    s += String.fromCharCode(97 + (h % 26))
    h = Math.floor(h / 26) + (i + 1) * 7919
  }
  return `own-${s}`
}

/** 항목마다 물음 열쇠를 정해 둔다 — 이름이 같은 항목이 둘이면 둘째부터 다른 열쇠로 */
export function withAskIds(items: readonly OwnItem[]): OwnItem[] {
  const used = new Set(items.map((x) => x.askId).filter(Boolean))
  return items.map((x) => {
    if (x.askId) return { ...x }
    let askId = ownAskId(x.title)
    for (let n = 2; used.has(askId); n++) askId = ownAskId(`${x.title}#${n}`)
    used.add(askId)
    return { ...x, askId }
  })
}

/** 붙여 넣은 항목 → 심사표. 같은 물음은 한 번만 — 갈래가 겹친 항목은 그 항목 이름으로 여쭙는다 */
export function ownForm(items: readonly OwnItem[]): PlanForm | null {
  if (items.length < 1) return null
  const used = new Set<string>()
  const list: PlanItem[] = withAskIds(items).map((x, i) => {
    const rule = TOPIC_BY.get(topicOf(x.title, x.looks) ?? ('' as PlanTopic))
    let asks = (rule?.asks ?? []).filter((a) => !used.has(a.id))
    if (!asks.length) asks = [{ id: x.askId ?? ownAskId(x.title), q: `'${x.title}'에 대해 꼭 말씀하시고 싶은 것을 적어 주세요.${x.looks ? `(공고가 보는 것: ${x.looks.slice(0, 70)}${x.looks.length > 70 ? '…' : ''})` : ''}` }]
    for (const a of asks) used.add(a.id)
    return {
      id: `own-${i}`,
      title: x.title,
      looks: x.looks || x.title,
      ...(x.points ? { points: `${x.points}점` } : {}),
      ...(rule?.facts ? { facts: rule.facts } : {}),
      asks,
      ...(rule?.cue ? { cue: rule.cue } : {}),
    }
  })
  return { key: OWN_FORM, doc: '붙여 넣은 이 공고의 심사 항목', items: list }
}
