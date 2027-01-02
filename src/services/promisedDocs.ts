/**
 * D-1009 '재무제표랑 주주명부 보내 주신대' → 고객이 보내 주기로 한 서류 이름.
 *
 * 미팅에서 받기로 한 서류가 메모 글로만 남아 '요청한 서류' 에 없었다 — 3일째 다시 부탁할 때도, 받았는지 볼 때도 빠졌다.
 *  - 그쪽이 준다는 말만 — '보내 달래 · 보내 드리기로'(내가 줄 것) · '보내 주셨어'(이미 받음) · '안 보내 준대' · '보내 주면'(가정)은 아니다
 *  - '보내기로 했어' 는 누가 보내는지 모르니 읽지 않는다
 *  - 이름은 서류 요청 문구가 쓰는 이름으로(서류함 칸과 이어지게) · 모르는 서류는 지어내지 않는다
 *  - 아는 낱말로만 이루어진 말이 아니면 `sure: false` — 창은 체크를 끈 채 보여 준다(잘못 읽은 서류를 고객에게 다시 부탁하지 않게 · 사람이 켜야 적힌다)
 * 규칙으로 읽는다(AI 아님).
 */
import type { ClientOpsRecord, DocRequestItem } from '../types/clientOps'
import { localDateOf } from '../lib/appClock'
import { awaitedNames, hasDocNamed, itemView, newDocRequest, requestsWaiting, withDocRequest, withRequestDue } from './docRequests'
import { generateId } from '../storage/localStore'
import { dateOfTalk } from './homeAsk/homeTalk'
import { withActivity } from './clientOpsActivity'

/** 말한 이름 → 요청 이름(위에서부터 · 한 낱말은 한 번만) */
const NAMES: readonly [RegExp, string][] = [
  [/재무\s*제표|결산서|재무\s*자료/g, '최근 재무제표'],
  [/주주\s*명부/g, '주주명부'],
  [/사업자\s*등록증/g, '사업자등록증'],
  [/(?:부동산|건물|토지)\s*등기(?:부\s*등본|부)?/g, '부동산 등기부등본'],
  [/(?:법인\s*)?등기(?:부\s*등본|부|\s*등본|사항\s*전부\s*증명서?)/g, '법인등기부등본'],
  [/(?:4대\s*보험|사대\s*보험)\s*완납\s*증명서?/g, '4대보험 완납증명서'],
  [/(?:4대\s*보험|사대\s*보험)?\s*(?:가입자|피보험자|직원)\s*명부|(?:4대\s*보험|사대\s*보험)\s*명부/g, '4대보험 가입자 명부'],
  [/지방세\s*(?:납세\s*증명서?|완납\s*증명서?)/g, '지방세 납세증명서'],
  [/(?:국세\s*)?(?:납세|완납)\s*증명서?/g, '국세 납세증명서'],
  [/급여\s*대장/g, '급여대장'],
  [/원천(?:세|징수(?:\s*이행\s*상황)?)\s*신고서?/g, '원천징수이행상황신고서'],
  [/부가(?:가치)?세\s*(?:신고서?|과세\s*표준(?:\s*증명원?)?)|과세\s*표준\s*증명원?/g, '부가세 과세표준증명'],
  [/세무\s*조정\s*계산서|법인세\s*신고서?/g, '법인세 세무조정계산서'],
  [/크레탑(?:\s*보고서)?|기업\s*종합\s*보고서/g, '크레탑 기업종합보고서'],
  [/중소기업\s*확인서/g, '중소기업 확인서'],
  [/(?:건강보험\s*)?득실\s*확인서?/g, '대표자 건강보험 득실확인서'],
  [/임대차\s*계약서?/g, '임대차계약서'],
  [/(?:임원\s*)?퇴직금\s*(?:지급\s*)?규정/g, '퇴직금 규정'],
  [/취업\s*규칙/g, '취업규칙'],
  [/(?<![가-힣])정관/g, '정관'],
  [/신분증(?:\s*사본)?/g, '대표자 신분증 사본'],
  [/통장\s*사본/g, '통장 사본'],
  [/특허증|특허\s*등록증/g, '특허증'],
  [/(?:설비|기계|장비|공사|인테리어)\s*견적서?/g, '설비 견적서'],
  [/(?:법인\s*)?인감\s*증명서?/g, '인감증명서'],
  [/주민\s*등록\s*(?:등본|초본|등초본)/g, '주민등록등본'],
  [/가족\s*관계\s*증명서?/g, '가족관계증명서'],
  [/소득\s*금액\s*증명원?/g, '소득금액증명'],
]

const HAND = '(?:보내|넘겨|전달해|전해|올려|챙겨|준비해|떼어?|뽑아|가져다|정리해|찾아|공유해)'
/** 그쪽이 준다는 말끝 — '주면 · 준다면'(가정) · '주셨'(이미) · '달라 · 드리' 는 없다 */
const GIVES = '(?:주시기로|주기로|주신대|준대|주신다(?!면)|준다(?!면)|주신답|준답|주시겠(?:대|다)|주겠(?:대|다)|주실\\s*(?:거|예정)|줄\\s*(?:거|예정))'
const PROMISE = new RegExp(`${HAND}\\s*(?:다\\s*)?${GIVES}|(?:보내시기로|보내신대|보낸대|보내신다(?!면)|보내겠대|보내겠다고\\s*(?:했|하|함))|(?<![가-힣])${GIVES}|(?<![가-힣])받기로\\s*(?:했(?!대|다)|하(?!신|래)|함)`, 'g')
/** 마디를 끊는 말 — 앞 마디의 서류 이름을 끌고 오지 않게('이미 받았고 · 정관은 없고 · 못 주고 · 말고'). '받아서 · 뽑아서 보내 준대' 는 한 마디다 */
const CUT = /[.!?\n]|(?:는데|지만|하고\s*나서|니까|(?<!받|뽑|떼|떼어|찍|찾|모|만들|담|써|챙겨)(?:어서|아서)|(?:받았|받아\s*뒀|있|없|말|빼|됐|되|줬|줬다|주셨|왔|보냈|않|했|봤|넘겼|아니|하시|하셨)고|기로\s*하고|(?:없|맞|됐|많|보냈|보내셨|줬|주셨)대요?|보냈다고\s*하고|(?:받음|수령(?:\s*완료)?|받았음)[,\s]|대신|(?:있|없)으니|(?<![가-힣])안\s*[가-힣]{1,4}서|(?<![가-힣])(?:못|안)\s*[가-힣]{1,4}고|(?<!찾아)(?<!알아)\s보고)(?=\s|$)/g
/** 서류에 적힌 이야기 · 서류를 고치는 이야기 — '재무제표에 가지급금이 있대 · 주주명부상 배우자 · 정관을 바꿔야 해서 · 정관 변경 비용' */
const MENTION = /^\s*(?:에(?!게)|상(?=\s)|(?:을|를)?\s*(?:바꿔야|바꾸|고쳐야|고치|변경|개정))/
/** 서류를 가리킨 것이 아니라 그걸로 할 일('재무제표 기준으로 … · 재무제표 분석 결과 · 보고 연락 주신대') */
const ABOUT = /기준|토대|바탕|참고|가지고|결과|분석|검토|금액|한도|계산|연락|전화|답변|답장|회신|의견|피드백|설명|계약금|잔금|착수금|중도금|보증금|수수료|수임료|비용|대금|입금|\d\s*(?:만|천|억)/
/** 낱말로 '주신대 · 주기로' 만 — '해 준대 · 알려 준대 · 바꿔 주기로' 는 서류를 준다는 말이 아니다 */
const DOING = /[아어해려켜와워꿔겨쳐춰봐둬써져러혀여]\s*$/

/** D-1031 글에 나온 서류 이름(요청 이름으로) — '사업자등록증이랑 재무제표 부탁드려요' */
export function docNamesIn(text: string): string[] {
  let t = String(text ?? '').replace(/국세\s*(?:[·,/]|와|랑|이랑|하고|및)?\s*지방세\s*((?:납세|완납)\s*증명서?)/g, '국세 $1 지방세 $1')
  const out: { at: number; name: string }[] = []
  for (const [re, name] of NAMES)
    t = t.replace(re, (hit, ...a) => {
      out.push({ at: a[a.length - 2] as number, name })
      return ' '.repeat(hit.length)
    })
  return [...new Set(out.sort((x, y) => x.at - y.at).map((x) => x.name))]
}

export interface PromisedDoc {
  name: string
  /** 언제까지 주시기로 — 말한 날(모르면 '') */
  due: string
  /** 아는 말로만 된 약속인가 — 모르는 말이 섞였으면 창에서 체크를 끈 채 보여 준다 */
  sure: boolean
  /** D-1031 내가 부탁만 한 것(고객이 언제 주겠다고 하지는 않았다) */
  asked?: boolean
}

const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)

const lastDay = (y: number, m0: number): string => new Date(Date.UTC(y, m0 + 1, 0)).toISOString().slice(0, 10)
const WD = '월화수목금토일'

/** 때 말 하나 — '다음 주에 · 다음 주 화요일까지 · 1월 20일 · 2월에 · 월말 · 열흘 뒤' */
const WHEN =
  /(?:(?:다다음|다담|다음|담|이번)\s*주(?:\s*(?:[월화수목금토일]요일|초|중|말))?|(?:다음|이번|담)\s*달(?:\s*(?:\d{1,2}일|초|중순?|말|[첫둘셋넷]째\s*주))?|(?:내년\s*)?\d{1,2}월(?:\s*(?:\d{1,2}일|초|중순?|말|[첫둘셋넷]째\s*주))?|\d{1,2}\/\d{1,2}|(?<!\d)\d{1,2}일(?!\s*(?:뒤|후|안|이내|치|분))|(?:\d{1,2}일|하루|이틀|사흘|나흘|일주일|열흘|보름)\s*(?:뒤|후|안|이내)|내일\s*모레|오늘|내일|모레|글피|[월화수목금토일]요일|월말|이달\s*말|연말)(?:쯤|경)?(?:까지는|까지|에는|에|엔|\s*(?:안에|안으로|내로|중에|중으로)|은|는)?/g

/**
 * 때 말 → 기다리기 시작할 날. 주 · 달만 말했으면 그 주 금요일 · 그 달 말일(말한 때가 지난 뒤부터 기다린다) · 석 달 밖 · 모르는 꼴은 ''.
 */
function dueOf(when: string, met: string, today = met): string {
  // D-1016 만난 날부터 센다 · 그렇게 센 날이 이미 지났으면(1/8 미팅을 1/13 에 '다음 주 화요일까지') 적는 오늘부터 — 다음 약속 읽기와 같은 규칙
  if (today > met && !/\d\s*월|\d\s*\/|(?<!\d)\d{1,2}일(?!\s*(?:뒤|후|안|이내))/.test(when)) {
    const byMet = dueFrom(when, met)
    return byMet > today ? byMet : dueFrom(when, today)
  }
  return dueFrom(when, met)
}

function dueFrom(when: string, met: string): string {
  if (!when || !/^\d{4}-\d{2}-\d{2}$/.test(met)) return ''
  const [y, m0, d0] = [Number(met.slice(0, 4)), Number(met.slice(5, 7)) - 1, Number(met.slice(8, 10))]
  let d = ''
  const wk = /^(다다음|다담|다음|담|이번)\s*주(?:\s*([월화수목금토일])요일|\s*(초|중|말))?/.exec(when)
  const mon = /^(다음|이번|담)\s*달(?:\s*(?:(\d{1,2})일|(초|중순?|말|[첫둘셋넷]째)))?/.exec(when)
  const abs = /^(?:내년\s*)?(\d{1,2})월(?:\s*(?:(\d{1,2})일|(초|중순?|말|[첫둘셋넷]째)))?/.exec(when)
  const slash = /^(\d{1,2})\/(\d{1,2})/.exec(when)
  const inMonth = (yy: number, mm: number, day: string | undefined, part: string | undefined) => {
    const end = lastDay(yy, mm)
    if (day) return Number(day) >= 1 && Number(day) <= Number(end.slice(8)) ? `${end.slice(0, 8)}${day.padStart(2, '0')}` : ''
    if (part?.endsWith('째')) return `${end.slice(0, 8)}${String(('첫둘셋넷'.indexOf(part[0]) + 1) * 7).padStart(2, '0')}`
    return part === '초' ? `${end.slice(0, 8)}10` : part?.startsWith('중') ? `${end.slice(0, 8)}20` : end
  }
  const nextOf = (mm: number, day?: number) => (mm < m0 || (mm === m0 && !!day && day < d0) ? y + 1 : y)
  if (wk) {
    const at = (new Date(`${met}T00:00:00Z`).getUTCDay() + 6) % 7
    const to = wk[2] ? WD.indexOf(wk[2]) : wk[3] === '초' ? 1 : wk[3] === '중' ? 3 : 4
    d = addDays(met, to - at + (/^다(?:다음|담)/.test(wk[1]) ? 14 : wk[1] === '이번' ? 0 : 7))
  } else if (mon) d = inMonth(y, m0 + (mon[1] === '이번' ? 0 : 1), mon[2], mon[3])
  else if (abs) d = Number(abs[1]) >= 1 && Number(abs[1]) <= 12 ? inMonth(nextOf(Number(abs[1]) - 1, Number(abs[2] ?? 0)), Number(abs[1]) - 1, abs[2], abs[3]) : ''
  else if (slash) d = Number(slash[1]) >= 1 && Number(slash[1]) <= 12 ? inMonth(nextOf(Number(slash[1]) - 1, Number(slash[2])), Number(slash[1]) - 1, slash[2], undefined) : ''
  else if (/^(?:월말|이달\s*말)/.test(when)) d = lastDay(y, m0)
  else if (/^연말/.test(when)) d = `${y}-12-31`
  else {
    const n = /^(하루|이틀|사흘|나흘|일주일|열흘|보름|\d{1,2}일)\s*(?:뒤|후|안|이내)/.exec(when)?.[1]
    const days = n ? ({ 하루: 1, 이틀: 2, 사흘: 3, 나흘: 4, 일주일: 7, 열흘: 10, 보름: 15 } as Record<string, number>)[n] ?? Number(n.replace('일', '')) : 0
    d = days ? addDays(met, days) : dateOfTalk(when, met)
  }
  return d > met && d <= addDays(met, 92) ? d : ''
}

/** 약속하는 말에 흔히 섞이는 아는 낱말 — 이 밖의 낱말이 남으면 확실하지 않은 것으로 본다 */
const KNOWN =
  /대표님?|사장님?|담당자?|이사님?|부장님?|과장님?|대리님?|실장님?|팀장님?|경리|직원분?|회계사?|세무사(?:님|\s*사무실)?|노무사님?|법무사님?|세무서|은행|사모님|그쪽|본인|거기|한테|에게|에서|께서|측|쪽|새로|최신|최근|올해|작년|재작년|\d{2,4}\s*년(?:도|치|분)?|\d+\s*(?:개년|개월|년|달|부|장)(?:치|분)?|메일|이메일|카톡|카카오톡|문자|팩스|우편|등기|직접|사진|파일|스캔|원본|사본|바로|빨리|먼저|우선|모두|전부|다시|같이|함께|한\s*번에|한번에|하나|두\s*개|세\s*개|필요한|서류|자료|일단|아마|꼭|만|등|및|또|다|좀|것|거|각각|추가로|이미|필요|부탁(?:드렸|했)?(?:더니|고|는데)?|요청(?:드렸|했)?(?:더니|고|는데)?|달라고|했더니|하니까|하니|말해서|얘기해서|이야기해서|챙겨서|받아서|찍어서|뽑아서|떼어서|떼서|찾아서|모아서|만들어서|정리해서|준비해서|보고/g
const JOSA = /(?:이랑|하고|까지는|까지|에는|으로|로|랑|과|와|도|은|는|이|가|을|를|의|에|엔|요|님|서)/g
const known = (rest: string): boolean => rest.replace(KNOWN, ' ').replace(/[\s·,/()~:'"-]+/g, ' ').trim().split(' ').every((w) => w.replace(JOSA, '') === '')
/** 약속한 말 바로 뒤 — '보내 주기로 한 거 취소 · 보내 주실 거냐고 물어봤어' */
const CALLED_OFF = /^[가-힣]{0,3}\s*(?:한\s*)?(?:거|것|건)?\s*(?:은|는)?\s*(?:취소|없던|말았|무산)|^[가-힣]{0,2}냐|^\s*(?:했다가|했는데\s*(?:안|못))/

export function readPromised(memo: string, met = '', today = met): PromisedDoc[] {
  const t = String(memo ?? '')
    .replace(/[ \t]+/g, ' ')
    // '국세 · 지방세 납세증명서' — 둘 다
    .replace(/국세\s*(?:[·,/]|와|랑|이랑|하고|및)?\s*지방세\s*((?:납세|완납)\s*증명서?)/g, '국세 $1 지방세 $1')
  const out: PromisedDoc[] = []
  let from = 0
  for (const m of t.matchAll(PROMISE)) {
    const all = t.slice(from, m.index)
    from = m.index + m[0].length
    let at = 0
    for (const c of all.matchAll(CUT)) at = c.index + c[0].length
    const clause = all.slice(at)
    // '안 보내 준대 · 못 준대' · 내가 주는 말 · 없던 일
    if (/(?<![가-힣])(?:안|못)\s*$/.test(clause) || /(?<![가-힣])(?:내가|제가|우리가|저희가)(?![가-힣])/.test(clause) || CALLED_OFF.test(t.slice(from))) continue
    if (!/^(?:보내|넘겨|전달|전해|올려|챙겨|준비|떼|뽑|가져|정리|찾아|공유|받기)/.test(m[0]) && DOING.test(clause)) continue
    let rest = clause
    const found: { at: number; end: number; name: string }[] = []
    let mention = false
    for (const [re, name] of NAMES)
      rest = rest.replace(re, (hit, ...a) => {
        const start = a[a.length - 2] as number
        if (MENTION.test(clause.slice(start + hit.length))) mention = true
        else found.push({ at: start, end: start + hit.length, name })
        return ' '.repeat(hit.length)
      })
    if (!found.length || ABOUT.test(clause.slice(Math.max(...found.map((f) => f.end))))) continue
    found.sort((x, y) => x.at - y.at)
    // 때 말 — '12월 31일 기준' 은 서류의 날짜라 뺀다
    const whens: { at: number; text: string }[] = []
    rest = rest.replace(/(?:\d{2,4}\s*년\s*)?(?:\d{1,2}월(?:\s*\d{1,2}일|\s*말)?|작년\s*말|연말)\s*기준/g, (h) => ' '.repeat(h.length))
    rest = rest.replace(WHEN, (h, ...a) => {
      whens.push({ at: a[a.length - 2] as number, text: h })
      return ' '.repeat(h.length)
    })
    const sure = !mention && known(rest)
    found.forEach((f, i) => {
      if (out.some((x) => x.name === f.name)) return
      // 서류마다 자기 뒤에 붙은 때 말이 먼저('재무제표는 다음 주에, 주주명부는 다음 달에') · 없으면 그 마디의 마지막 때 말
      const own = whens.find((w) => w.at >= f.end && w.at < (found[i + 1]?.at ?? Infinity)) ?? whens.at(-1)
      const due = dueOf(own?.text ?? '', met, today)
      // 때를 말했는데 읽지 못했으면(석 달 밖 · 지난 날) 확실하지 않다
      out.push({ name: f.name, due, sure: sure && (!own || !met || !!due || /^오늘/.test(own.text)) })
    })
  }
  return out.slice(0, 8)
}

export const promisedDocs = (memo: string): string[] => readPromised(memo).map((d) => d.name)

/** 받아 둔 것이 있어도 새로 받기로 한 말 — '재무제표 새로 뽑아 준대' */
const RENEW = /새로|다시|최신|수정|바뀐|올해\s*(?:것|거|꺼)|작년\s*(?:것|거|꺼)|\d{2,4}\s*년/
/** 새로 적을 것만 — 이미 부탁해 두고 기다리는 서류 · 서류함에 쓸 수 있는 것이 있는 서류는 뺀다 */
export function newPromisedDocs(memo: string, record: ClientOpsRecord, met: string, today = met): PromisedDoc[] {
  const docs = readPromised(memo, met, today)
  const asked = awaitedNames(record, docs.map((d) => d.name))
  const held = (name: string) => !RENEW.test(memo) && hasDocNamed(record, name, met)
  return docs.filter((d) => !asked.includes(d.name) && !held(d.name))
}

/** D-1016 이미 부탁해 둔 서류 가운데 언제까지 주시겠다고 새로 말한 것 — 그 요청의 '주시기로 한 날' 을 고친다(안 고치면 약속한 날 전에 독촉한다) */
export function datedPromises(memo: string, record: ClientOpsRecord, met: string, today = met): PromisedDoc[] {
  const docs = readPromised(memo, met, today).filter((d) => d.due)
  const asked = awaitedNames(record, docs.map((d) => d.name))
  return docs.filter((d) => asked.includes(d.name) && requestsWaiting(record, [d.name]).some((r) => r.dueOn !== d.due || !!r.resentAt))
}

/**
 * 부탁해 둔 요청에 새로 말한 날. 한 요청의 서류를 모두 같은 날로 말했으면 그 요청의 날로 ·
 * 일부만 말했거나 날이 다르면 **줄을 나눈다** — '정관은 2월 말에' 한마디로 같이 부탁한 재무제표 · 주주명부까지 2월 말로 미뤄지지 않게.
 */
export function withDatedPromises(record: ClientOpsRecord, docs: readonly PromisedDoc[], at: string, newId: () => string = generateId): ClientOpsRecord {
  let next = record
  const saidOn = localDateOf(at)
  const names: string[] = []
  for (const r of requestsWaiting(record, docs.map((d) => d.name))) {
    const dueOfItem = (item: DocRequestItem) => docs.find((d) => awaitedNames({ ...record, docRequests: [{ ...r, items: [item] }] }, [d.name]).length > 0)?.due ?? ''
    const waiting = r.items.filter((it) => !itemView(record, r, it).got)
    const byDue = new Map<string, DocRequestItem[]>()
    for (const it of waiting) byDue.set(dueOfItem(it), [...(byDue.get(dueOfItem(it)) ?? []), it])
    const dues = [...byDue.keys()].filter(Boolean).sort()
    if (!dues.length) continue
    // 남는 줄(날을 말하지 않은 서류) — 없으면 가장 이른 날의 줄이 처음 요청을 이어받는다
    const stay = byDue.has('') ? '' : dues[0]
    if (stay) next = withRequestDue(next, r.id, stay, saidOn)
    const moved = dues.filter((d) => d !== stay)
    if (moved.length) {
      const gone = new Set(moved.flatMap((d) => byDue.get(d) ?? []))
      // '받았는지 확인' 할 일은 나뉜 줄이 같이 쓴다 — 마지막 서류까지 받아야 끝난다
      // 새로 날을 말씀하셨으니 다시 부탁한 날 · 횟수는 처음부터
      const { resentAt: _at, again: _n, ...base } = r
      void _at
      void _n
      next = {
        ...next,
        docRequests: (next.docRequests ?? []).flatMap((x) =>
          x.id !== r.id ? [x] : [{ ...x, items: x.items.filter((it) => !gone.has(it)) }, ...moved.map((d) => ({ ...base, id: newId(), items: byDue.get(d) ?? [], dueOn: d, dueSaidOn: saidOn }))],
        ),
      }
    }
    names.push(...docs.filter((d) => d.due && waiting.some((it) => dueOfItem(it) === d.due && awaitedNames({ ...record, docRequests: [{ ...r, items: [it] }] }, [d.name]).length > 0)).map((d) => `${d.name}(${Number(d.due.slice(5, 7))}/${Number(d.due.slice(8))}까지)`))
  }
  return names.length ? withActivity(next, 'notice', `부탁한 서류 — 주시기로 한 날 ${[...new Set(names)].slice(0, 3).join(' · ')}`, null, at) : record
}

/** '요청한 서류' 에 — 만난 날 부탁한 것으로(다시 부탁 · 받으면 저절로 줄어듦은 있던 길 그대로). 말한 날이 다르면 줄을 나눈다 */
export function withPromisedDocs(record: ClientOpsRecord, docs: readonly PromisedDoc[], a: { id: string; from: string; met: string; at: string }): ClientOpsRecord {
  let next = record
  const dues = [...new Set(docs.map((d) => d.due))]
  dues.forEach((due, i) => {
    const req = newDocRequest(next, {
      id: i ? `${a.id}-${i}` : a.id,
      // 약속 이름이 길어도 꼬리(만난 뒤 글이 알아보는 말)는 잘리지 않게
      title: `${a.from.slice(0, 40)}에서 보내 주시기로 한 서류`,
      text: docs.filter((d) => d.due === due).map((d, n) => `${n + 1}. ${d.name}`).join('\n'),
      today: a.met,
      // 만난 날 0시부터 — 뒤늦게 적어도, 그날 먼저 올라온 파일도 '받음' 으로 읽히게
      nowIso: new Date(`${a.met}T00:00:00`).toISOString(),
      dueOn: due,
    })
    if (req) next = withDocRequest(next, req)
  })
  if (next === record) return record
  return withActivity(next, 'notice', `보내 주시기로 한 서류 — ${docs.slice(0, 3).map((d) => d.name).join(' · ')}${docs.length > 3 ? ` 외 ${docs.length - 3}가지` : ''}`, null, a.at)
}
