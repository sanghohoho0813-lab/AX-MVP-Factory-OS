/**
 * D-1135 내 소개 한 장 — 처음 만나는 분께 보낼 그림 · 카톡 글(무엇을 하는 사람인지 · 누구를 도와 봤는지 · 어떻게 연락하는지).
 *
 * 상담을 신청한 분, 소개받은 분은 컨설턴트를 모른다. 그런데 보낼 것이 명함 사진뿐이라 첫 통화가 '어떤 회사세요?' 로 시작했다.
 *   - 처음 글은 내 정보(하는 일 · 전문분야 · 주요 고객 · 확인된 사실)에서 가져오고, 사람이 고친 것을 기억한다(작업공간에 한 줄).
 *   - 결과 숫자는 업체 기록에서 센 것만(services/trackRecord), 후기는 허락하신 것만(services/clientReviews) — 열쇠만 기억하고 볼 때마다 지금 기록으로 다시 읽는다.
 *   - 적힌 것만 쓴다 — 경력 · 자격 · 가능성을 지어내지 않는다. 비운 칸은 종이에 없다.
 *   - 받을 계좌 · 사업자등록번호 · 주소는 넣지 않는다.
 */
import { qrPath } from '../lib/qr'
import { NOTO_SANS } from '../lib/notoFont'
import { textWidth, wrapText } from './billPaper'
import type { BrandProfile } from './brandProfile'
import { VOICES_MAX, type Voice } from './clientReviews'
import { listRows, saveRowChecked } from './moduleData'
import { RESULTS_MAX } from './trackRecord'

export const INTRO_LINE_MAX = 60
export const INTRO_ITEM_MAX = 40
export const INTRO_DOES_MAX = 6
export const INTRO_CAREER_MAX = 4
export const INTRO_WHO_MAX = 80

/** 기억하는 것 — 사람이 고친 글과 고른 열쇠 */
export interface IntroDraft {
  /** 한 줄 소개 */
  line: string
  /** 도와드리는 일 */
  does: string[]
  /** 이런 분께 */
  who: string
  /** 경력 · 자격 */
  career: string[]
  track: string[]
  voices: string[]
  phone: boolean
  link: boolean
}

/** 이름을 아직 안 적은 계정이 받는 임시 이름 — 소개에 나가지 않게 */
const NO_NAME = new Set(['사용자', '팀장님', 'Pilot'])
/** 소개 맨 위의 이름 — 내 정보에 적은 이름이 먼저, 없으면 로그인한 사람의 이름 · 직함 */
export const introName = (profileName: string, me: { name: string; title?: string }): string => profileName.trim() || (NO_NAME.has(me.name.trim()) ? '' : [me.name, me.title].filter(Boolean).join(' '))

/** 그림 문자(이모지)를 반으로 자르지 않게 글자 단위로 */
const clip = (s: unknown, max: number): string => (typeof s === 'string' ? [...s.replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim() : '')
const list = (v: unknown, count: number, max: number): string[] => (Array.isArray(v) ? [...new Set(v.map((x) => clip(x, max)).filter(Boolean))].slice(0, count) : [])

export function normalizeIntro(raw: unknown): IntroDraft | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  return {
    line: clip(r.line, INTRO_LINE_MAX),
    does: list(r.does, INTRO_DOES_MAX, INTRO_ITEM_MAX),
    who: clip(r.who, INTRO_WHO_MAX),
    career: list(r.career, INTRO_CAREER_MAX, INTRO_WHO_MAX),
    track: list(r.track, RESULTS_MAX, 120),
    voices: list(r.voices, VOICES_MAX, 160),
    phone: r.phone !== false,
    link: r.link !== false,
  }
}

/** 한 칸에 이어 적은 것을 나누기 — 괄호 안의 쉼표 · 점은 나누지 않는다 */
export function splitItems(s: string): string[] {
  const out: string[] = []
  let cur = ''
  let deep = 0
  for (const ch of s) {
    if (ch === '(' || ch === '[') deep += 1
    if (ch === ')' || ch === ']') deep = Math.max(0, deep - 1)
    if (!deep && /[·ㆍ•,/\n;]/.test(ch)) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return [...new Set(out.map((x) => x.replace(/\s+/g, ' ').replace(/^(?:및|그리고)\s+|\s*(?:등|등등)\.?$/g, '').trim()).filter((x) => x.length >= 2))]
}

/** 처음 여는 분께 — 내 정보에 적힌 것만 옮겨 온다 */
export function introFrom(b: BrandProfile): IntroDraft {
  // 인사말('안녕하세요')이 한 줄 소개가 되지 않게
  const intro = b.intro.split(/[.!?]\s|\n/).find((x) => x.trim() && !/^\s*안녕/.test(x)) ?? ''
  const does = splitItems(b.specialties)
  return {
    line: clip(intro.replace(/[.\s]+$/, ''), INTRO_LINE_MAX) === clip(intro.replace(/[.\s]+$/, ''), 400) ? clip(intro.replace(/[.\s]+$/, ''), INTRO_LINE_MAX) : '',
    does: list(does.length ? does : splitItems(b.industry), INTRO_DOES_MAX, INTRO_ITEM_MAX),
    who: clip(b.audience, INTRO_WHO_MAX),
    // '업체 기록에서 센 결과' 로 넣은 줄은 여기서 따로 고르므로 두 번 적지 않는다
    career: list(
      b.facts
        .split(/\n/)
        .filter((l) => !/^\d{4}년 \d{1,2}월까지 기록 기준 — /.test(l.trim()))
        .flatMap((l) => l.split(/\s[·•]\s/))
        .map((l) => l.replace(/^[-·•\s]+/, ''))
        // '확인된 사실' 칸에 적어 둔 나만 볼 것은 옮기지 않는다
        .filter((l) => !/대외비|비밀(?!번호)|비공개|내부(?!\s*(?:감사|통제|회계))|말하지|말하면|적지\s*(?:말|않)|쓰지\s*(?:말|않)|수수료|마진|원가(?!\s*(?:관리|회계|분석|계산|절감))|계약금/.test(l)),
      INTRO_CAREER_MAX,
      INTRO_WHO_MAX,
    ),
    track: [],
    voices: [],
    phone: true,
    link: true,
  }
}

/** 고객에게 보이기 전에 한 번 더 볼 말 — 심사하는 일의 결과를 약속하거나 대신 해 준다고 읽히는 말(마디마다 본다) */
const PROMISE: readonly RegExp[] = [
  // 결과를 약속하는 말
  /(?:승인|성공|선정|합격|통과|환급)\s*(?:률|율|보장|확률|확정)|(?:승인|선정|합격|통과|성공|환급|결과)\S{0,2}\s*(?:100|99|보장|책임)|(?:100|99)\s*(?:%|퍼센트|프로)\s*(?:승인|성공|선정|합격|통과|환급|보장|가능|받)/,
  /책임지고\s*(?:받|승인|통과|선정|등록)|무조건\s*(?:등록|인증)|(?:무조건|반드시|꼭|확실(?:히|하게))\s*(?:받(?!아야)|되[는도]|돼|됩|나오|나옵|승인|선정|통과|가능|해결|올려)|(?:받게|되게|나오게)\s*해\s*(?:드|줘|준)|전액\s*(?:환급|환불)/,
  /(?:\d[\d,.]*\s*(?:억|천만|백만|만)\s*원?|자금|지원금|보조금|대출|환급금?)\S{0,3}(?:\s*(?:이상|넘게|까지))?\s*(?:확보|받아|유치|조달|마련)\s*(?:해)?\s*(?:드리|드립|드려|드림|드렸|줍니|줘요|준다)/,
  /\d+\s*(?:%|퍼센트|프로|배)\S{0,2}\s*(?:절감|절세|보장)/,
  /(?:\d{2}\s*(?:%|퍼센트|프로)|열에\s*(?:아홉|여덟)|열\s*(?:곳|분|번)\s*(?:중|가운데)\s*(?:아홉|여덟)|거의\s*(?:다|모두)).{0,8}(?:승인|선정|합격|통과|성공|환급|받)/,
  /한\s*번에\s*(?:통과|승인|선정|합격)|(?:탈락|실패|거절|부결)\S{0,2}\s*없[는이]|(?:합격|선정|통과|승인)\s*(?:하|되|받)는\s|불가능.{0,10}가능|누구나\s*(?:받|가능|되|승인)/,
  /(?:벤처|이노비즈|메인비즈|인증|연구소|특허|취득|등록|인정).{0,5}보장|(?:등록|승인|선정|인정|인증|통과|환급)까지\s*책임/,
  /(?:벤처|이노비즈|메인비즈|인증|연구소|특허|상표)\S{0,3}\s*(?:(?:인정|확인|등록)\S{0,2}\s*)?(?:받아|따|취득해)\s*(?:드|줘|줍|준)/,
  /세금\S{0,2}\s*(?:확|절반으로|대폭|크게|많이)?\s*(?:줄여|깎아|낮춰)\s*(?:드|줘|준)|신용\s*(?:등급|점수)\S{0,2}\s*(?:올려|높여)\s*(?:드|줘|준)/,
  /100\s*(?:%|퍼센트|프로)|(?:승인|선정|합격|통과|취득|환급|성공)\s*[률율]|(?:합격|통과|승인|선정)\s*시켜|(?:설립|등록|승인|선정|인증|환급)\s*(?:확정|확실)|(?:떨어질|거절될|탈락할|안\s*될)\s*걱정|반드시\s*(?:결과|성과)/,
  /\d+\s*(?:일|주|주일|달|개월)\s*(?:안에|만에|이면|내에).{0,12}(?:입금|완성|승인|발급|등록|인증|해결|받)|일주일(?:이면|\s*(?:만에|안에))/,
  /(?:최대(?:한도|한)?|한도)\S{0,3}\s*.{0,6}(?:받아|늘려|높여|올려)\s*(?:드|줘|준)|(?:자금|대출|억|만\s*원?)\S{0,3}\s*(?:바로|즉시|당장)|(?:싼|낮은)\s*(?:이자|금리).{0,10}(?:가능|드립|해\s*드)/,
  /세금\s*(?:0|영)\s*원|(?:세금|법인세|소득세|종소세|부가세)\S{0,2}\s*(?:절반|반으로|안\s*내)|환급금?\S{0,2}\s*(?:찾아|돌려)|세무\s*조사.{0,8}(?:막|피하|안\s*받)/,
  /(?:기관|심사|공단|은행)\S{0,3}\s*(?:담당자?|위원|직원|사람).{0,10}(?:잘\s*아|친|인맥)|(?:성공했을|나왔을|받았을)\s*때만|완벽\S{0,2}\s*(?:작성|해결|대비)/,
  /최저가/,
  // 자격이 있는 사람 · 대표님이 직접 하셔야 하는 일을 대신한다고 읽히는 말
  /대필|대출\S{0,2}\s*(?:알선|중개|연결|소개)|대신\s*(?:써|쓰|씁|작성|신청|신고|출원|등기|청구|접수|준비|제출|처리|합니다|해요|해\s*(?:드|줘|줍|준))/,
  /알아서\s*(?:다\s*)?(?:신청|신고|접수|처리|제출|청구)/,
  /대행|(?:보험|세무|노무|신고|신청|등기)\s*(?:업무|일)?\S{0,2}\s*(?:모두|다|전부)?\s*맡아\s*(?:드|줘|준)|서류만\s*(?:주|보내)|(?:신고|신청|출원|등기|접수)\S{0,2}.{0,6}원스톱|(?:노무|세무|법무|특허|등기|행정)\s*(?:업무)?\s*(?:대행|대리(?!점|인))/,
  /(?:취업\s*규칙|근로\s*계약서|정관)\S{0,2}\s*(?:작성|만들|써|개정)\S{0,2}\s*(?:해\s*)?(?:드|줘|준)/,
  /(?:정책\s*자금|정부\s*지원|지원\s*사업|지원금|보조금|사업\s*계획서|신청서|경정\s*청구|벤처|이노비즈|메인비즈|인증|연구소|특허|상표|신청|신고|출원|등기|작성|접수|청구).{0,10}(?:대행|대리(?!점))/,
  /(?:사업\s*계획서|신청서)\S{0,2}\s*(?:작성\s*대행|써\s*드|작성해\s*드)/,
]
/** '신청 · 신고해 드립니다' — 다만 그 절차를 안내 · 설명 · 정리해 드린다는 말은 괜찮다 */
const DO_IT = /(?:신청|신고|출원|등기|접수|청구)(?:\s*(?:을|를|까지|도|부터))?.{0,10}?\s*(?:모두|다|전부|직접)?\s*(?:해|맡아|처리해)\s*(?:드|줘|준)/
const GUIDE = /(?:안내|설명|정리|확인|점검|검토|상담|공유|비교|도움말|연습)\S{0,2}\s*(?:해\s*)?(?:드|줘|준)/
/** 안 되는 경우를 들어 약속하는 말 — '없습니다 · 받지 않습니다' 로 끝나도 약속이다 */
const ALWAYS: readonly RegExp[] = [
  /(?:안\s*되|안\s*나오|못\s*받으|못\s*하|없으)\S{0,2}면.*(?:환불|전액|무료|0\s*원|비용|수수료|받지|안\s*받)/,
  /(?:떨어진|실패한|거절된|탈락한|안\s*된|안\s*되는|못\s*받은|못\s*받는)\s*(?:적|일|경우|자금|대출|회사|곳|분|대표님|사람)\S{0,2}\s*(?:없|0)/,
  /(?:거절|탈락|부결)\S{0,2}\s*(?:회사|곳|분|업체|기업|대표님|건)\S{0,2}도\s*(?:가능|됩|되|받)/,
]
/** 회사 자랑 — '국내 최대 회계법인 근무' 는 다닌 곳 이야기다 */
const BOAST = /(?:업계|국내|전국|지역)\s*(?:1위|최고|유일|최대|최다)/
const WORKED = /근무|출신|재직|경력|수료|졸업|근속|다녔/
/** '신청 대행은 하지 않습니다 · 결과를 보장하지 않습니다' — 안 한다는 말은 괜찮다 */
const DENIED = /(?:하지|드리지|되지|맡지)\s*(?:않|못)|안\s*(?:합니다|해요|드립)|할\s*수\s*(?:는\s*)?없|아닙니다/
/** 결과 약속이 아닌 말 — '광고 대행 · 고객 만족도 100%' */
const SAFE = /(?:광고|마케팅|홈페이지|수출입?|구매|배송|물류|행사)\s*대행|만족도\s*100\s*(?:%|퍼센트|프로)/g
/**
 * 낱말로 다 막을 수는 없다(처음 보는 말로 재면 많이 놓친다 · D-1135 네 번째 검토) — 그래서 고치는 칸에 늘 보이는 한 줄 안내(components/ops/IntroSheet)가 먼저고,
 * 이것은 또렷한 말을 한 번 더 짚어 주는 것이다.
 */
const promises = (line: string): boolean =>
  ALWAYS.some((re) => re.test(line)) ||
  line.replace(SAFE, ' ').split(/[·,.\n/;]|\s-\s/).some((c) => !DENIED.test(c) && (PROMISE.some((re) => re.test(c)) || (DO_IT.test(c) && !GUIDE.test(c)) || (BOAST.test(c) && !WORKED.test(c))))
export function introDoubts(d: IntroDraft): string[] {
  return [d.line, ...d.does, d.who, ...d.career].filter(promises)
}

export interface IntroDoc {
  name: string
  company: string
  line: string
  does: string[]
  who: string
  career: string[]
  track: string[]
  voices: Pick<Voice, 'text' | 'who'>[]
  phone: string
  link: string
}

export function buildIntro(d: IntroDraft, me: { name: string; company: string; phone: string; link: string }, picked: { track: readonly string[]; voices: readonly Pick<Voice, 'text' | 'who'>[] }): IntroDoc {
  const name = clip(me.name, 40)
  const company = clip(me.company, 60)
  return {
    name: name || company,
    company: name ? company : '',
    line: d.line,
    does: d.does,
    who: d.who,
    career: d.career,
    track: [...picked.track],
    voices: picked.voices.map((v) => ({ text: v.text, who: v.who })),
    phone: d.phone ? clip(me.phone, 40) : '',
    link: d.link ? me.link : '',
  }
}

/** 보낼 만한가 — 누구인지와 하는 일은 있어야 한다 */
export const introReady = (d: IntroDoc): boolean => d.name !== '' && (d.does.length > 0 || d.line !== '')

/** 그림과 같이 보낼 카톡 글 — 그림 속 주소는 눌리지 않으므로 주소는 글에도 */
export function introText(d: IntroDoc, o: { to?: string; sender: string; /** 첫 인사 글 바로 뒤에 보낼 때 — 인사를 되풀이하지 않는다 */ after?: boolean }): string {
  const out = [...(o.after ? [] : [o.to ? `안녕하세요, ${o.to}. ${o.sender}입니다.` : `안녕하세요. ${o.sender}입니다.`]), '제가 하는 일을 한 장으로 정리해 보내 드립니다.']
  if (d.line) out.push('', d.line)
  if (d.does.length) out.push('', '[도와드리는 일]', ...d.does.map((x) => `· ${x}`))
  if (d.who) out.push('', '[이런 분께]', d.who)
  if (d.career.length) out.push('', '[지나온 길]', ...d.career.map((x) => `· ${x}`))
  if (d.track.length) out.push('', '[함께한 결과]', ...d.track.map((x) => `· ${x}`))
  if (d.voices.length) out.push('', '[함께한 분의 말씀]', ...d.voices.map((v) => `"${v.text}" - ${v.who}`))
  const reach = [d.phone && `전화 ${d.phone}`, d.link && `상담 신청 ${d.link}`].filter(Boolean)
  out.push('', '궁금하신 점은 편하게 물어봐 주세요.')
  if (reach.length) out.push('', ...(reach as string[]))
  return out.join('\n')
}

/* ------------------------------------------------------------------ */
/* 그림 — 휴대폰에서 눌러 보지 않아도 읽히는 글자 크기(폭 1080 · 본문 38)            */
/* ------------------------------------------------------------------ */

export const INTRO_W = 1080
const M = 76
const INK = '#0f172a'
const SUB = '#475569'
const LINE = '#cbd5e1'
const ACCENT = '#1e3a5f'

const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 그림 글(SVG)과 높이 — 적은 만큼만 길어진다 */
export function introSvg(d: IntroDoc): { svg: string; height: number } {
  const el: string[] = []
  const full = INTRO_W - M * 2
  let y = 0
  const text = (x: number, at: number, s: string, size: number, o: { bold?: boolean; fill?: string } = {}) => {
    if (s) el.push(`<text x="${x}" y="${at}" font-size="${size}" font-weight="${o.bold ? 700 : 400}" fill="${o.fill ?? INK}">${esc(s)}</text>`)
  }
  const para = (s: string, size: number, gap: number, o: { x?: number; width?: number; max?: number; bold?: boolean; fill?: string } = {}) => {
    for (const l of wrapText(s, size, o.width ?? full, o.max ?? 6)) {
      y += gap
      text(o.x ?? M, y, l, size, o)
    }
  }
  const head = (s: string) => {
    y += 52
    el.push(`<line x1="${M}" y1="${y}" x2="${INTRO_W - M}" y2="${y}" stroke="${LINE}" stroke-width="2"/>`)
    y += 62
    text(M, y, s, 32, { bold: true, fill: ACCENT })
    y += 8
  }
  const bullets = (items: readonly string[]) => {
    for (const it of items) {
      const top = y
      para(it, 38, 56, { x: M + 40, width: full - 40, max: 3 })
      el.push(`<circle cx="${M + 11}" cy="${top + 43}" r="7" fill="${ACCENT}"/>`)
      y += 4
    }
  }

  y = 78
  if (d.company) para(d.company, 36, 46, { fill: SUB, max: 2 })
  para(d.name, 68, 84, { bold: true, max: 2 })
  if (d.line) {
    y += 12
    para(d.line, 42, 60, { max: 3 })
  }
  if (d.does.length) {
    head('도와드리는 일')
    bullets(d.does)
  }
  if (d.who) {
    head('이런 분께')
    para(d.who, 38, 56, { max: 3 })
  }
  if (d.career.length) {
    head('지나온 길')
    bullets(d.career)
  }
  if (d.track.length) {
    head('함께한 결과')
    bullets(d.track)
  }
  if (d.voices.length) {
    head('함께한 분의 말씀')
    for (const v of d.voices) {
      para(`“${v.text}”`, 36, 54, { max: 6 })
      para(`- ${v.who}`, 30, 46, { fill: SUB, max: 2 })
      y += 14
    }
  }
  if (d.phone || d.link) {
    head('편하게 연락 주세요')
    const qr = d.link ? 210 : 0
    const top = y + 24
    const path = d.link ? qrPath(d.link, INTRO_W - M - qr, top, qr) : ''
    const room = path ? full - qr - 40 : full
    if (d.phone) para(d.phone, textWidth(d.phone, 46) > room ? 34 : 46, 66, { bold: true, width: room, max: 2 })
    if (d.link) {
      if (path) {
        y += 6
        para('오른쪽 네모를 휴대폰 카메라로 비추시면', 30, 46, { fill: SUB, width: room })
        para('상담 신청 화면이 열립니다.', 30, 42, { fill: SUB, width: room })
        el.push(`<path d="${path}" fill="${INK}"/>`)
        y = Math.max(y, top + qr)
      } else para(`상담 신청 ${d.link}`, 28, 44, { fill: SUB, max: 3 })
    }
  }
  const height = Math.round(y + 84)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${INTRO_W}" height="${height}" viewBox="0 0 ${INTRO_W} ${height}" font-family="${esc(NOTO_SANS)}"><rect width="${INTRO_W}" height="${height}" fill="#ffffff"/><rect x="0" y="0" width="${INTRO_W}" height="18" fill="${ACCENT}"/>${el.join('')}</svg>`
  return { svg, height }
}

/* ------------------------------------------------------------------ */
/* 저장 — 작업공간마다 한 줄(내 브랜드와 같은 창고 · 다른 작업공간에서는 안 보인다)          */
/* ------------------------------------------------------------------ */

const MODULE = 'brand'
const BUCKET = 'intro'
const rowId = (workspaceId: string | null) => `intro_${workspaceId ?? 'local'}`

/** 저장해 둔 소개 — 없으면 null. 못 읽으면 던진다(빈 것으로 여기지 않게) */
export async function loadIntro(workspaceId: string | null): Promise<IntroDraft | null> {
  const rows = await listRows(workspaceId, MODULE, BUCKET)
  return normalizeIntro((rows.find((r) => r.id === rowId(workspaceId)) ?? rows[0])?.data)
}

/**
 * before — 창이 읽은 판. 그 사이 다른 기기에서 고친 칸은 덮지 않고 합친다(D-1022).
 * 저장하기 바로 전에 지금 저장된 것을 다시 읽어 견준다 — 적다 만 창을 닫았다 다시 열면 그때 새로 읽어서, 저장 길은 다른 기기 글을 '이미 본 것' 으로 알고 덮었다.
 */
export async function saveIntro(workspaceId: string | null, d: IntroDraft, before: IntroDraft | null = null): Promise<IntroDraft> {
  const next = normalizeIntro(d) as IntroDraft
  const now = before ? await loadIntro(workspaceId) : null
  const other = before && now && JSON.stringify(now) !== JSON.stringify(before)
  const data = other ? (await import('./clientMerge')).mergeRow({ ...before }, { ...next }, { ...now }).data : { ...next }
  const row = await saveRowChecked(workspaceId, MODULE, BUCKET, { id: rowId(workspaceId), data, ...(before ? { before: { ...(now ?? before) } } : {}) })
  return normalizeIntro(row.data) ?? next
}
