/**
 * D-769 말로 쓰기 — 메모 · 비용 · 매출 적기 · '방금 거 취소' · 설정 말(규칙 · AI 아님).
 *
 *  메모        "한빛푸드 메모해 줘 대표님이 내년에 공장 옮긴대" · "…라고 기록해 줘" → 업무 일기 메모(그 업체에) · [되돌리기]
 *  비용 · 매출  "주유비 6만 원 비용으로 적어 줘" · "어제 점심 만 이천 원 비용 처리해 줘" · "강의료 50만 원 매출로 적어 줘"
 *              → 매출 · 비용 화면의 '쓴 돈' · '직접 적은 매출' 한 줄(분류는 낱말로 짐작 · 화면에서 고칠 수 있다) · [되돌리기]
 *  취소        "방금 거 취소해 줘" · "되돌려 줘" → 마지막으로 말로 한 일 되돌리기(5분 안)
 *  설정        "글자 크게 해 줘" · "글자 기본으로" · "할 일은 확인하고 넣어 줘" · "답은 소리로 읽어 줘"
 *
 * 쓰는 일은 묻지 않고 바로 하고 되돌리기를 준다(D-763 대표: "물어보지 말고 바로"). 지우기 · 외부 발송은 말로 하지 않는다.
 */
import { koreanWon } from '../../lib/format'
import type { CostCategory, IncomeCategory } from '../finance/financeCore'
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller, dropWordParticle } from '../homeAsk/todoCommand'

const QUESTION = /(\?|어떻게|방법|되나요|될까|뭐야|어디서|왜)/

/* ------------------------------------------------------------------ */
/* 메모                                                                  */
/* ------------------------------------------------------------------ */

export interface MemoCommand {
  content: string
  clientId: string | null
}

const MEMO_VERB = /(?:(?:이라고|라고|고)\s*)?(?:메모|기록)\s*(?:해\s*(?:줘요|줘|주세요|줄래|둬|놔|놓아)?|(?:로\s*)?(?:남겨|적어)\s*(?:줘요|줘|주세요|줄래|둬|놔)?|해$)/
const MEMO_NOT = /(일정|할\s*일|할일|달력|스케줄|비용|매출|지출)/

export function memoCommand(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): MemoCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 400) return null
  const m = MEMO_VERB.exec(t)
  if (!m || MEMO_NOT.test(t.slice(0, m.index + m[0].length + 4))) return null
  const before = t.slice(0, m.index).trim()
  const after = t.slice(m.index + m[0].length).trim().replace(/^[:,\-—·]\s*/, '')
  // 물음('메모 어떻게 해?')은 아님 — 메모 글 안의 물음표는 괜찮다
  if (!after && QUESTION.test(before) && before.length < 12) return null
  const ids = findClients(t, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : null
  // 내용 — 동사 뒤 글이 있으면 그것(앞은 업체 이름), 없으면 앞 글에서 업체 이름 · 토씨를 뗀 것
  let content = after
  if (!content) {
    content = before
    if (clientId) {
      // 맨 앞 낱말이 그 업체를 가리키면(이름 · 별명) 뗀다 — '한솔테크 대표님이 …' → '대표님이 …'
      const first = content.split(' ')[0] ?? ''
      if (first && content.includes(' ') && findClients(first, clients, aliases).includes(clientId)) content = content.slice(first.length).trim()
    }
  }
  content = content.replace(/\s*(?:이라고|라고)$/, '').replace(/^['"‘“]|['"’”]$/g, '').trim()
  if (content.replace(/\s/g, '').length < 2) return null
  return { content: content.slice(0, 500), clientId }
}

/* ------------------------------------------------------------------ */
/* 비용 · 매출 적기                                                       */
/* ------------------------------------------------------------------ */

export interface MoneyWrite {
  kind: 'expense' | 'income'
  name: string
  amount: number
  /** YYYY-MM-DD */
  date: string
  category: CostCategory | IncomeCategory
  clientId: string | null
}

const COST_WORD = /(비용|지출|경비)/
const INCOME_WORD = /(매출|수입)/
const WRITE_VERB = /(적어|넣어|추가|기록|처리|올려|등록|잡아)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)?|(?:비용|지출|경비|매출|수입)\s*(?:으로|로)?\s*$/
const COST_CAT: readonly [CostCategory, RegExp][] = [
  ['travel', /(주유|기름|택시|교통|주차|톨비|통행료|기차|KTX|ktx|버스|지하철|항공|비행기|숙박|출장)/],
  ['meal', /(점심|저녁|아침|식대|식비|밥|커피|카페|회식|간식|다과)/],
  ['marketing', /(광고|홍보|마케팅|전단|명함|현수막)/],
  ['telecom', /(통신|인터넷|휴대폰\s*요금|전화\s*요금)/],
  ['office', /(사무|문구|프린터|토너|복사|용지|택배|우편|등기)/],
  ['outsourcing', /(외주|용역|디자인\s*비|번역)/],
  ['tax', /(세금|부가세|원천세|지방세|면허세)/],
  ['fee', /(수수료|이체\s*수수료|중개)/],
  ['ai', /(GPT|지피티|클로드|제미나이|AI\s*구독|챗지피티)/i],
  ['software', /(구독|프로그램|소프트웨어|라이선스|도메인|호스팅|서버)/],
]
const INCOME_CAT: readonly [IncomeCategory, RegExp][] = [
  ['lecture', /(강의|교육|특강|세미나)/],
  ['commission', /(수수료|중개|소개비)/],
  ['grant', /(지원금|보조금|장려금)/],
  ['consulting', /(컨설팅|자문|상담료|착수금|성공\s*보수)/],
]

const minus = (date: string, days: number): string => {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() - days)
  return d.toISOString().slice(0, 10)
}

/**
 * 말한 돈 한 조각 — '6만 원' · '23,000원' · '9천 원' · '만 2000 원'(만 이천 원) · '1억 2천'.
 * 숫자 · 단위(억 만 천 백 십)가 이어진 덩어리 + '원', 또는 '원' 없이 큰 단위(만 · 억)로 끝나는 덩어리.
 * '점심만 2000원' 의 '만' 처럼 낱말에 붙은 토씨는 단위로 읽지 않는다(앞이 한글이면 거기서 시작하지 않는다).
 */
export function spokenWon(text: string): { won: number; raw: string } | null {
  const UNIT = '(?:\\d[\\d,.]*|[억만천백십])'
  const re = new RegExp(`(?<![가-힣\\d,.])(${UNIT}(?:\\s*${UNIT})*)\\s*원|(?<![가-힣\\d,.])(\\d[\\d,.]*\\s*(?:억|만)(?:\\s*\\d[\\d,.]*\\s*(?:만|천))?)(?![가-힣]*원)`, 'g')
  for (const m of text.matchAll(re)) {
    const body = (m[1] ?? m[2] ?? '').replace(/\s/g, '')
    if (!/\d|[억만천백]/.test(body)) continue
    const won = koreanWon(body)
    if (won && won > 0) return { won, raw: m[0].trim() }
  }
  return null
}

export function moneyWrite(text: string, today: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): MoneyWrite | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 120 || QUESTION.test(t)) return null
  const cost = COST_WORD.test(t)
  const income = !cost && INCOME_WORD.test(t)
  if ((!cost && !income) || !WRITE_VERB.test(t)) return null
  if (/(일정|할\s*일|할일|달력|얼마야|얼마\s*(?:썼|들|나갔)|알려|보여|정리)/.test(t)) return null
  const found = spokenWon(t)
  if (!found) return null
  const amount = found.won
  if (!(amount > 0) || amount > 10_000_000_000) return null
  const date = /그저께|그제/.test(t) ? minus(today, 2) : /어제/.test(t) ? minus(today, 1) : today
  const ids = findClients(t, clients, aliases)
  const clientId = ids.length === 1 ? ids[0] : null
  // 이름 — 금액 · 날짜 말 · 시키는 말 · '비용으로' 를 뗀 나머지
  let name = t.replace(found.raw, ' ')
  name = name
    .replace(/(오늘|어제|그저께|그제|방금|아까)(?:에|는|은)?/g, ' ')
    .replace(/(?:비용|지출|경비|매출|수입)\s*(?:으로|로|에|처리)?/g, ' ')
    .replace(/(?:적어|넣어|추가|기록|처리|올려|등록|잡아)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|둬|놔)?/g, ' ')
    .replace(/(?:썼어|썼음|썼다|냈어|냈음|결제했어|긁었어|들어왔어|받았어|입금됐어)(?:요)?/g, ' ')
    .replace(/(?:^|\s)(?:좀|그거|이거|해\s*줘|해줘|줘|으로|로)(?=\s|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  name = name.split(' ').map(dropWordParticle).join(' ').replace(/(?:으로|로|을|를|이|가|은|는)$/, '').trim()
  if (name.replace(/\s/g, '').length < 1) name = cost ? '쓴 돈' : '들어온 돈'
  const category = cost ? (COST_CAT.find(([, re]) => re.test(t))?.[0] ?? 'etc') : (INCOME_CAT.find(([, re]) => re.test(t))?.[0] ?? 'etc')
  return { kind: cost ? 'expense' : 'income', name: name.slice(0, 60), amount, date, category, clientId }
}

/* ------------------------------------------------------------------ */
/* 방금 거 취소                                                           */
/* ------------------------------------------------------------------ */

const UNDO = /^(?:방금|아까|좀\s*전|조금\s*전|마지막)?\s*(?:한\s*)?(?:거|것|건|일|넣은\s*거|적은\s*거|그거)?\s*(?:을|를)?\s*(?:다시\s*)?(?:취소|되돌려|되돌리|원래대로|무르|물러)\s*(?:해\s*)?(?:줘요|줘|주세요|줄래|놔|$)/

export function undoCommand(text: string): boolean {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '')
  return t.length >= 2 && t.length <= 24 && UNDO.test(t)
}

/* ------------------------------------------------------------------ */
/* 설정 말                                                               */
/* ------------------------------------------------------------------ */

export type SettingCommand =
  | { key: 'text-scale'; value: 'up' | 'down' | 'default' | 'large' | 'extra_large'; heard: string }
  | { key: 'voice-todo'; value: 'auto' | 'confirm'; heard: string }
  | { key: 'speak'; value: 'on' | 'off'; heard: string }

const DO = /(해\s*줘|해줘|바꿔|해\s*주세요|줘|켜|꺼|으로$|로$|하게$|해$|크게$|작게$|키워$|줄여$)/

export function settingCommand(text: string): SettingCommand | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim()).replace(/[.!~]+$/, '')
  if (t.length < 4 || t.length > 40 || QUESTION.test(t)) return null
  if (/(글자|글씨|폰트)/.test(t) && DO.test(t)) {
    if (/(매우|아주|제일|가장|엄청|최대)\s*(크게|키워)/.test(t)) return { key: 'text-scale', value: 'extra_large', heard: "글자 '매우 크게'" }
    if (/(기본|원래|보통|표준)/.test(t)) return { key: 'text-scale', value: 'default', heard: "글자 '기본'" }
    if (/(크게|키워|크기\s*(?:올려|늘려)|더\s*크)/.test(t)) return { key: 'text-scale', value: 'up', heard: '글자 한 단계 크게' }
    if (/(작게|줄여|더\s*작)/.test(t)) return { key: 'text-scale', value: 'down', heard: '글자 한 단계 작게' }
    return null
  }
  if (/(할\s*일|할일|일정)/.test(t) && /(확인\s*(?:하고|후|받고)|물어\s*보고|묻고)\s*(?:넣|올|등록)/.test(t)) return { key: 'voice-todo', value: 'confirm', heard: "말로 할 일 넣기 '확인 후'" }
  if (/(할\s*일|할일|일정)/.test(t) && /(바로|묻지\s*말고|물어보지\s*말고|확인\s*없이)\s*(?:넣|올|등록)/.test(t)) return { key: 'voice-todo', value: 'auto', heard: "말로 할 일 넣기 '바로'" }
  if (/(소리|음성|목소리|읽어)/.test(t) && /(답|결과|대답)/.test(t)) {
    if (/(꺼|끄|하지\s*마|읽지\s*마|그만|안\s*읽|조용)/.test(t)) return { key: 'speak', value: 'off', heard: '답 소리로 읽기 끔' }
    if (/(켜|읽어\s*줘|들려|말해\s*줘|소리로)/.test(t)) return { key: 'speak', value: 'on', heard: '답 소리로 읽기 켬' }
  }
  return null
}
