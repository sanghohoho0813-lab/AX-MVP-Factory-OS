/**
 * D-765 말로 업체 등록 — "새 업체 한빛푸드 등록해 줘 · 대표는 홍길동 · 전화 010-1234-5678"
 *   → 고객 관리 '새 업체 등록' 창이 이름 · 대표 · 전화 · 사업자번호가 채워진 채로 열린다(저장은 사람이 [등록] 한 번 — 처음 보는 업체는 한 번 보고 넣는다).
 *   이미 있는 업체 이름이면 새로 만들지 않고 그 업체 화면을 연다(두 벌 금지).
 * 규칙(AI 아님) · 고객 계정(기본 OS)도 된다 — 고객사는 네 영역 안.
 */
import { forbids } from './spoken'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'

export interface RegisterCommand {
  name: string
  ceo: string
  phone: string
  bizNo: string
  /** 이미 있는 업체(이름이 같은 곳) */
  existingId: string | null
  /** D-952 말한 유입 경로('스레드 보고 문의 온 …' — 영업 관리 유입 경로 값) · 있으면 영업 관리 잠재고객 등록 창(유입 경로 칸이 있는 창)으로 */
  source?: string
  /** D-952 '김철수 대표 소개로 온 …' — 소개한 사람(등록 창 '소개한 사람' 칸 · 머리 글 · 소리에는 안 씀) */
  referrer?: string
}

/** D-952 유입 경로 낱말 → 영업 관리 '유입 경로' 값(content/salesCatalog SALES_SOURCES 와 같은 글) */
const SOURCE_WORDS: readonly [RegExp, string][] = [
  [/스레드/, '스레드'],
  [/인스타(?:그램)?/, '인스타'],
  [/유튜브|쇼츠/, '유튜브'],
  [/블로그/, '블로그'],
  [/상담\s*(?:신청\s*)?링크/, '상담 링크'],
  [/홈페이지/, '홈페이지 상담신청'],
  [/소개/, '소개'],
  [/광고/, '광고'],
  [/세미나|교육|강의/, '교육/세미나'],
  [/모임|명함|포럼|행사/, '모임/명함'],
]
/** '스레드 보고 · 소개로 · 광고 보고 (문의 · 연락) 온' — 어디서 왔는지 말한 대목 */
const VIA = /(스레드|인스타(?:그램)?|유튜브|쇼츠|블로그|상담\s*(?:신청\s*)?링크|홈페이지|광고|세미나|교육|강의|(?:[가-힣]{2,4}\s*(?:님|씨|대표님?)?\s*)?소개)\s*(?:을|를)?\s*(?:보고|통해(?:서)?|타고|으로|로|받고|받아서)\s*(?:문의|연락|상담\s*신청|전화)?\s*(?:(?:이|가)\s*)?(?:온|옴|왔|한|해\s*온|준|들어온)|(모임|포럼|행사|세미나|교육|강의)\s*에서\s*(?:만난|뵌|알게\s*된|인사한|인사\s*나눈|명함\s*(?:받은|나눈|교환한))/
export function sourceOf(t: string): string {
  const v = VIA.exec(t)
  if (!v) return ''
  const hit = SOURCE_WORDS.find(([re]) => re.test(v[1] ?? v[2]))
  return hit ? hit[1] : ''
}

/** 업체를 새로 등록하라는 말 — '업체 · 고객 · 거래처 · 고객사 · 잠재고객' + '등록 · 추가 · 만들어 · 넣어' */
/** '주식회사 한솔테크 제안서 만들어 줘' 의 '회사' 는 등록할 업체를 이르는 말이 아니다(D-839 — 회사 이름의 일부 · '우리 회사 · 내 회사') */
/** D-1054 '고객에게 보낼 문구 만들어 줘' 는 새 고객을 만들라는 말이 아니다('에게 보낼 문구' 라는 업체 등록 창이 열렸다) */
const WHO = /(새\s*)?(업체|고객사|고객|거래처|잠재\s*고객|(?<!주식|유한|합자|합명|우리\s?|내\s?|저희\s?)회사)(?!\s*(?:님\s*)?(?:에게|한테|께))/
/** D-903 서류 · 번호 이름 속 '등록'('사업자등록증 · 법인등록번호 · 등록증')은 등록하라는 말이 아니다 — '그 업체 사업자등록증 받았어' 가 '사업자' 라는 새 업체 등록 창을 열었다 */
const DO = /((?<!사업자|법인|주민|특허|상표|디자인|차량|공장|부동산|벤처|연구소)등록(?!증|번호|원부|부\s?등본|사항|말소|일자|서류)|추가|만들어|넣어|올려)\s*(?:해\s*줘요|해\s*줘|해줘|해\s*주세요|해\s*줄래|해|하자|할래|줘|주세요|줘요|좀)?/
const QUESTION = /(\?|어떻게|방법|되나요|될까|할까|뭐야|어디서|몇\s*곳)/
const PHONE = /(01[016789])[-\s.]?(\d{3,4})[-\s.]?(\d{4})/
const BIZ = /(\d{3})[-\s]?(\d{2})[-\s]?(\d{5})/
const CEO = /(?:대표(?:님|자|이사)?|사장(?:님)?|담당(?:자)?(?:님)?)\s*(?:은|는|이름은|이름|이)?\s*([가-힣]{2,4})(?:\s*(?:님|씨|대표|사장))?(?=\s|$|[,.이고야요])/
/** 이름 뒤에 붙는 말 */
const NAME_TAIL = /(?:이라는|라는|이란|란|이라고|라고)$/

function cleanName(s: string): string {
  return s
    .replace(/^(?:새로|새|신규|이번에|오늘|방금|어제)\s*/, '')
    .replace(NAME_TAIL, '')
    .replace(/(?:을|를|은|는|이|가|도|으로|로)$/, '')
    .replace(/^['"‘“]|['"’”]$/g, '')
    .trim()
}

/** D-1037 '명함 등록할게 · 오늘 받은 명함 등록해 줘 · 명함 찍을게 · 명함으로 업체 등록' — 명함으로 등록 창을 연다(만들기 · 주문 · 하는 법은 아니다) */
export function cardAsk(text: string): boolean {
  const t = text.replace(/\s+/g, ' ').trim().replace(/[.!~]+$/, '')
  if (t.length < 5 || t.length > 40 || /\?$|어떻게|방법|어디|얼마|언제|몇|디자인|주문|제작|인쇄|만들|파\s*줘|새로\s*파|문구|인사/.test(t) || forbids(t)) return false
  return /명함(?:\s*(?:\d+|한|두|세|네|다섯|여러)\s*(?:장|개))?\s*(?:을|를|으로|로|이|도|좀|사진(?:을|으로)?)*\s*(?:새\s*)?(?:(?:업체|고객|잠재\s*고객|연락처)(?:으로|로|를|을)?\s*)?(?:등록|추가|저장|입력|스캔|찍|읽|넣)/.test(t)
}

/** D-1071 '영수증 찍을게 · 영수증 3장 비용으로 적어 줘 · 영수증 사진 넣을래' — 영수증으로 적기 창을 연다(하는 법 · 발행 · 보내기 · 할 일은 아니다) */
export function receiptAsk(text: string): boolean {
  const t = text.replace(/\s+/g, ' ').trim().replace(/[.!~]+$/, '')
  if (t.length < 5 || t.length > 40 || /\?$|어떻게|방법|어디|얼마|언제|몇\s*(?:장|개)(?:야|이)|발행|발급|끊|보내|부탁|요청|달라|주기로|받기|받아야|챙기|하기|알려|일정|할\s*일|내일|모레|다음\s*주|까지|요일|세금\s*계산서|서류\s*함/.test(t) || forbids(t)) return false
  return /^(?:(?:오늘|어제|이번\s*달|지난\s*달|밀린|모은|모아\s*둔|받은|쓴|이)\s*)*(?:카드\s*)?영수증(?:\s*(?:\d+|한|두|세|네|다섯|여러)\s*(?:장|개))?\s*(?:을|를|으로|로|도|좀|사진(?:을|으로)?)*\s*(?:비용(?:으로|에)?\s*)?(?:적|등록|추가|저장|입력|스캔|찍|읽|넣|올리|올려|정리)/.test(t)
}

export function registerCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): RegisterCommand | null {
  const said = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  // D-839 '주식회사 미래상사 등록해 줘' — 회사 이름으로 시작해 '등록 · 추가' 라고 한 말은 새 업체 등록('업체' 낱말이 없어도)
  const corp = /^(?:(?:주식회사|유한회사|\(주\)|㈜)\s*[^\s,]{2,20}|[^\s,]{2,20}\s*(?:주식회사|\(주\)|㈜))\s*(?:을|를)?\s*(?:새로\s*)?(?:등록|추가)\s*(?:해|좀|$)/.test(said)
  // D-952 '스레드 보고 문의 온 미래상사 등록해 줘 · 소개로 연락 온 한빛 등록해 줘' — '업체' 낱말 없이도(어디서 왔는지 말한 새 손님) · 전에는 '스레드' 만 보고 스레드 글을 만들었다
  const viaReg = /^(.{2,30}?)\s+([^\s,]{2,20}?)\s*(?:을|를)?\s*(?:잠재\s*고객(?:으로)?\s*)?(?:등록|추가)\s*(?:해|좀|$)/.exec(said)
  const via = !corp && viaReg && VIA.test(viaReg[1]) && !WHO.test(said) ? `새 잠재고객 ${viaReg[2]} 등록해 줘 ${viaReg[1]}` : ''
  const t = corp ? `새 업체 ${said}` : via || said
  // D-804 '새 업체 등록하지 마' 는 등록 창을 열라는 말이 아니다
  // D-824 '고객 추가' · '업체 등록' 처럼 다섯 글자 말도 받는다
  if (t.length < 5 || t.length > 160 || QUESTION.test(t) || forbids(t)) return null
  // D-1018 '업체가 두 번 등록됐어 · 중복 등록' 은 새로 등록하라는 말이 아니다 — 하나로 모으는 법으로
  if (/(?:중복|(?:두|세|2|3)\s*(?:번|개|곳)(?:이|가|으로|로)?)\s*(?:등록|추가)/.test(t)) return null
  const who = WHO.exec(t)
  const act = DO.exec(t)
  if (!who || !act || act.index < who.index) return null
  // D-839 '회사 소개서 만들어 줘 · 회사 자료 올려 줘' 는 업체 등록이 아니다 — '회사' 는 '새 회사' 이거나 '등록 · 추가' 라고 말했을 때만
  if (who[2] === '회사' && !who[1] && !/등록|추가/.test(act[1])) return null
  // '업체' 와 '등록' 사이가 멀면(다른 말) 아님 — '업체 서류 받고 일정에 넣어 줘'
  const between = t.slice(who.index + who[0].length, act.index).trim()
  if (/(일정|할\s*일|할일|서류|메모|달력|미팅|통화)/.test(between) || /(일정|할\s*일|할일|달력)/.test(t)) return null
  // 이름 — ① '업체(를) X 로 등록' / '새 업체 X 등록' ② 'X(이라는|라는) 업체 등록' ③ '이름은 X'
  let name = ''
  const named = /(?:이름|상호|회사\s*이름|업체\s*이름)\s*(?:은|는|이)?\s*['"‘“]?([^\s,.'"’”]{2,30}(?:\s*[^\s,.'"’”]{1,10})?)/.exec(t)
  if (named) name = cleanName(named[1].split(/\s+/)[0])
  if (!name && between) name = cleanName(between.split(/\s+(?:하나|좀)\s*|,/)[0].split(/\s+/).filter((w) => !/^(?:하나|좀|으로|로)$/.test(w)).join(' '))
  if (!name) {
    const before = t.slice(0, who.index).trim().split(/\s+/)
    const last = before[before.length - 1] ?? ''
    if (last && NAME_TAIL.test(last)) name = cleanName(last)
    else if (last && !/^(?:새|새로|신규|우리|내|이|그|저|좀)$/.test(last)) name = cleanName(last)
  }
  name = name.replace(/\s+(?:대표|사장|담당|전화|번호).*$/, '').trim()
  if (name.replace(/\s/g, '').length < 2 || /^(?:하나|좀|새로|신규|업체|고객|회사)$/.test(name)) name = ''
  const ph = PHONE.exec(t)
  const biz = BIZ.exec(t.replace(PHONE, ' '))
  // D-952 어디서 왔는지 말한 대목('김철수 대표 소개로 온')은 대표 이름이 아니다 — 지우고 읽는다
  const noVia = (x: string) => x.replace(VIA, ' ')
  const ceo = CEO.exec(noVia(t.slice(act.index)).concat(' ', noVia(t.slice(0, who.index))))
  const ref = /([가-힣]{2,4})\s*(님|씨|대표님?|사장님?)?\s*소개/.exec(VIA.exec(t)?.[0] ?? '')
  const ids = name ? findClients(name, clients, aliases) : []
  const existing = ids.length === 1 && clients.find((c) => c.id === ids[0] && c.companyName.replace(/\s|㈜|\(주\)|주식회사/g, '') === name.replace(/\s|㈜|\(주\)|주식회사/g, ''))
  return {
    name,
    ceo: ceo ? ceo[1].replace(/(?:님|씨)$/, '') : '',
    phone: ph ? `${ph[1]}-${ph[2]}-${ph[3]}` : '',
    bizNo: biz ? `${biz[1]}-${biz[2]}-${biz[3]}` : '',
    existingId: existing ? existing.id : null,
    ...(sourceOf(t) ? { source: sourceOf(t) } : {}),
    ...(ref && !/^(?:지인|친구|고객|거래처|업체|회사|우리|누가|아는)$/.test(ref[1]) ? { referrer: `${ref[1]}${ref[2] ? ` ${ref[2].replace(/님$/, '')}` : ''}`.slice(0, 20) } : {}),
  }
}

/** 등록 창 주소 — /ops/clients?new=1&name=… (창이 한 번 읽고 주소에서 지운다) */
export function registerPath(c: RegisterCommand): string {
  const q = new URLSearchParams({ new: '1' })
  // D-952 유입 경로를 말했으면 영업 관리 잠재고객 등록 창(유입 경로 칸이 그 값으로) — 글 · 영상 · 링크로 왔으면 그 경로를 앞에(from=content)
  if (c.source) {
    if (c.name) q.set('name', c.name.slice(0, 60))
    if (c.ceo) q.set('ceo', c.ceo.slice(0, 20))
    if (c.phone) q.set('phone', c.phone)
    q.set('source', c.source)
    if (c.referrer) q.set('ref', c.referrer.slice(0, 20))
    if (['블로그', '유튜브', '인스타', '스레드', '상담 링크'].includes(c.source)) q.set('from', 'content')
    return `/sales/board?${q.toString()}`
  }
  if (c.name) q.set('name', c.name.slice(0, 60))
  if (c.ceo) q.set('ceo', c.ceo.slice(0, 20))
  if (c.phone) q.set('phone', c.phone)
  if (c.bizNo) q.set('bn', c.bizNo)
  return `/ops/clients?${q.toString()}`
}

export { registerPrefill } from './registerPrefill'
