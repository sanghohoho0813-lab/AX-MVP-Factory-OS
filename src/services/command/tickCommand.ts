/**
 * D-797 말로 [보냈어요] — "한솔테크 미팅 안내 보냈어" · "한솔테크 서류 요청 문자 보낸 걸로 해 줘"
 * D-798 말로 서류 받음 — "한솔테크 사업자등록증 받았어" · "한솔테크 서류 다 받았어" · "한솔테크 재무제표 받음으로 해 줘"
 *
 * 대표(최종 목표): "음성 하나로 OS 안에서 할 수 있는 모든 것이 컨트롤되게 — 진짜 사소한 것까지."
 * 카톡으로 안내를 보내고 · 서류를 받는 일은 OS 밖에서 일어난다 — 끝나고 화면을 찾아 들어가 누르는 대신 말 한 마디로 적는다.
 *   - 보냈어요: 오늘 [보낼 안내] 판의 [보냈어요] 와 같은 한 번(noticeSend.markNoticeSent — 활동 기록 · 보낸 글 · 요청 끝내기까지).
 *   - 받음: 서류함 칸의 받음 표시 · 요청한 서류의 [받았어요] 와 같은 기록(withDocument · withItemDone).
 * '보냈어' · '받았어' 는 들은 말 · 묻는 말일 수도 있다(받아 적으면 물음표가 없다) — 분명히 시킨 말('보낸 걸로 해 줘' · '받음으로 해 줘')만 바로 적고,
 * 나머지는 지금 상태를 보여 주고 한 번 누르게 한다(D-771 수금 확인과 같은 원칙). 맞는 안내 · 서류가 없으면 가로채지 않는다.
 * 여기는 말 읽기만(가볍게) — 어느 안내 · 어느 서류인지는 그 업체 기록을 보고 tickRun 이 정한다. 규칙만 쓴다(AI 0).
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'
import { clientIsSubject } from '../homeAsk/todoEdit'
import type { NoticeKind } from '../outbound'
import { textKindsIn } from './clientCommand'
import { askish, negated } from './spoken'

export interface SentTick {
  clientId: string
  /** 말한 안내 종류 — 비면 그 업체에 보낼 것 전부에서 고른다 */
  kinds: NoticeKind[]
  /** 분명히 적으라고 시킨 말인가 — 아니면 한 번 누르게 한다 */
  sure: boolean
  heard: string
}

export interface DocTick {
  clientId: string
  /** 말 그대로 — 서류 이름은 그 업체의 칸 · 요청한 서류에서 찾는다 */
  spoken: string
  /** '서류 다 받았어' — 요청한 서류 전부 */
  all: boolean
  sure: boolean
  heard: string
}

const SENT_SURE = /(?:보냈다고|보낸\s*걸로|보낸\s*것으로|보냄으로|보냄\s*(?:처리|표시|체크)|발송\s*(?:처리|완료)|전달했다고|알렸다고|소개\s*(?:를\s*)?부탁(?:했다고|드렸다고|한\s*걸로|한\s*것으로))\s*(?:로|으로)?\s*(?:해|적어|처리|표시|체크|바꿔|기록)/
const SENT_CASUAL = /(?:보냈|전송했|발송했|전달했|알렸|알려\s*줬|알려\s*드렸|안내했|안내\s*드렸|말씀\s*드렸)(?:어요|어|다|음|습니다|네요)?\s*[.!~]*$|(?:보냄|발송함|전달함|안내함)\s*[.!~]*$|소개\s*(?:를\s*)?(?:좀\s*)?부탁\s*(?:했|드렸|함)(?:어요|어|다|음|습니다|네요)?\s*[.!~]*$/
/** 정해진 안내(약속 · 서류 · 입금 · 첫 인사 · 회신 부탁 D-997)를 가리키는 말 — 견적서 · 자료 · 메일을 보냈다는 말은 여기가 아니다 */
const SENT_WORD = /(안내|문자|카톡|문구|메시지|알림|독촉|인사|연락|서류\s*요청|요청\s*(?:문자|문구)|회신\s*(?:부탁|요청)|소개\s*(?:를\s*)?(?:좀\s*)?부탁)/
const SENT_NOT = /(\?|보냈나|보냈는지|보냈을까|보냈니|보낼\s|보내야|보내\s*줘|보내\s*주|안\s*보냈|못\s*보냈|아직|언제|뭐|얼마|써\s*줘|만들어|보여\s*줘|링크|메일|견적|제안서|계약서|자료|파일|보고서|일정에|할\s*일)/

export function sentTick(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): SentTick | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 60) return null
  const told = SENT_SURE.test(t)
  if (!told && !SENT_CASUAL.test(t)) return null
  // D-807 '보낸 걸로 해도 돼' 는 바로 적지 않는다(한 번 누르게)
  const sure = told && !askish(t)
  if ((!SENT_WORD.test(t) && !textKindsIn(t).some(([k]) => k.includes('met'))) || SENT_NOT.test(t.replace(SENT_SURE, ' '))) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const hit = textKindsIn(t)
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  return { clientId: ids[0], kinds: [...new Set(hit.flatMap(([k]) => k))], sure, heard: `${name} ${hit.length ? hit.map(([, , w]) => w).join(' · ') : '안내'} 보냄` }
}

const DOC_SURE = /(?:받았다고|받은\s*걸로|받은\s*것으로|받음으로|받음\s*(?:처리|표시|체크)|수령\s*(?:처리|완료)|도착했다고|들어왔다고)\s*(?:로|으로)?\s*(?:해|적어|처리|표시|체크|바꿔|기록)/
const DOC_CASUAL = /(?:받았|들어왔|도착했|왔|줬|보내\s*왔|보내\s*줬|수령했|챙겼)(?:어요|어|다|음|습니다|네요)?\s*[.!~]*$|(?:받음|수령|도착)\s*[.!~]*$/
/** 서류를 가리키는 말 — 이 가운데 하나는 있어야 한다(어느 칸인지는 그 업체 기록에서 찾는다) */
const DOC_WORD = /(서류|증명서?|확인서|등본|등기부|등기사항|명부|신분증|인증서|보고서|재무제표|통장|계약서|정관|규정|신고서|영수증|대장|사업자\s*등록|특허증|의사록|득실)/
/** 묻는 말 · 아직 안 받은 말 · 돈 · 고객이 올린 파일 · 다른 길잡이의 말 */
const DOC_NOT = /(\?|무슨|어떤|어느|받았나|받았는지|받았을까|받았니|왔나|왔는지|왔니|안\s*받|못\s*받|안\s*왔|아직|받으면|오면|받아야|받을\s|받기로|주기로|보내\s*줘|요청|부탁|문구|문자|카톡|링크|언제|뭐|몇|어디|잔금|잔액|계약금|착수금|선금|중도금|성공\s*보수|수수료|대금|돈|입금|수금|송금|\d\s*(?:만|억|천)?\s*원(?![천가-힣])|올린|올려|올라|넣어|일정에|할\s*일)/

export function docTick(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}): DocTick | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 6 || t.length > 60) return null
  const told = DOC_SURE.test(t)
  const ids = findClients(t, clients, aliases)
  // D-841 '○○가 사업자등록증 보냈어 · ○○에서 등기부등본 보냈어' — 업체가 보냈다는 말은 받았다는 말이다(전에는 할 일 끝내기로 읽혔다)
  const theySent = !told && /보냈(?:어요|어|다|음|네|습니다)?\s*[.!~]*$/.test(t) && !/(?:내|제|우리|저희)가\s/.test(t) && (clientIsSubject(t, clients, ids) || /[가-힣A-Za-z0-9)](?:측에서|쪽에서|에서)\s/.test(t))
  if (!told && !DOC_CASUAL.test(t) && !theySent) return null
  const sure = told && !askish(t)
  // D-950 '재무제표 안 받은 걸로 바꿔 줘 · 못 받은 걸로 해 줘' — 거꾸로 받음으로 표시하던 것(DOC_SURE 를 뗀 뒤에 보면 '안' 만 남아 못 걸렀다) · 받음을 푸는 일은 말로 하지 않는다(D-896 — 서류함 칸에서)
  if (/(?:안|못|미)\s*받(?:은|음|았|았다고)|미수령|안\s*(?:왔|들어왔)(?:다고)?\s*(?:로|으로)?\s*(?:해|적어|처리|표시|바꿔)/.test(t)) return null
  if (!DOC_WORD.test(t) || DOC_NOT.test(t.replace(DOC_SURE, ' '))) return null
  if (ids.length !== 1) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  const all = /(?:서류|자료)\s*(?:는|은|를|을)?\s*(?:다|전부|모두|싹|전체)\s*(?:받|들어|왔|도착|줬|보내|수령|챙)/.test(t)
  return { clientId: ids[0], spoken: t, all, sure, heard: `${name} 서류 받음` }
}

/*
 * D-891 말로 서류 날짜 적기 — "한솔테크 벤처확인서 유효기간 2029년 12월 9일로 적어 줘" · "한솔테크 사업자등록증 발급일 2026-12-01로 바꿔 줘".
 * 전에는 이 말이 할 일 넣기로 읽혀 **엉뚱한 날(그 달 · 그 날의 다음 해)에 깨진 글의 할 일**이 생겼다(쓰는 일이라 묻지도 않고).
 * 서류함 칸의 날짜를 그 화면이 쓰는 함수(withDocument)로 고친다 — 발급일을 고치면 읽어 둔 유효기간은 지운다(서류함 칸에서 손으로 고칠 때와 같다).
 * 해를 말하지 않은 날짜('12월 9일')는 짐작한 해라 바로 적지 않고 한 번 누르게 한다. 어느 칸인지는 그 업체 기록에서 찾는다(tickRun).
 */
export interface DocDate {
  clientId: string
  spoken: string
  /** validUntil 유효기간(끝나는 날) · issuedAt 발급일 */
  field: 'validUntil' | 'issuedAt'
  /** YYYY-MM-DD */
  date: string
  /** 해까지 말했고 분명히 시킨 말인가 — 아니면 한 번 누르게 */
  sure: boolean
  heard: string
}

const DD_VALID = /(유효\s*기간|유효\s*기한|유효\s*일|만료\s*일(?:자)?|만료\s*날짜|만료|끝나는\s*날)/
/** '발급' 만으로는 받지 않는다 — '납세증명서 발급 12월 15일로 넣어 줘' 는 떼러 갈 날(할 일)일 수 있다 */
const DD_ISSUED = /(발급\s*일(?:자)?|발급\s*날짜|발행\s*일(?:자)?|발급한\s*날|뗀\s*날)/
const DD_DO = /(?:적어|바꿔|고쳐|수정해|변경해|넣어|입력해|맞춰|기록해|저장해|해)\s*(?:줘|주세요|줘요|놔|둬|줄래)\s*[.!~]*$/
/** 서류가 아닌 것의 날짜(계약 · 보험 · 구독 · 할 일 · 약속)는 여기가 아니다 */
const DD_NOT = /(계약|보험|임대|구독|결제|회원|멤버십|도메인|할\s*일|일정|알림|미팅|약속|통화)/
const realDate = (y: number, m: number, d: number): string => {
  const dt = new Date(Date.UTC(y, m - 1, d))
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : ''
}

/**
 * 서류 날짜를 적으라는 말의 꼴인가(서류 이름 + 유효기간 · 발급일 + 적어 줘) — 업체 · 날짜를 못 읽어 적지 못해도 **할 일로는 넣지 않는다**
 * (없는 날짜 '2월 30일' · 업체 이름이 빠진 말이 엉뚱한 날의 할 일이 되지 않게 — 대화가 받는다).
 */
export function docDateLike(text: string): boolean {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  return t.length >= 10 && t.length <= 70 && !askish(t) && !negated(t) && DD_DO.test(t) && DOC_WORD.test(t) && !DD_NOT.test(t) && (DD_VALID.test(t) || DD_ISSUED.test(t)) && /\d/.test(t)
}

export function docDate(text: string, clients: readonly NamedClient[] = [], aliases: Readonly<Record<string, string>> = {}, today = ''): DocDate | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 10 || t.length > 70 || askish(t) || negated(t)) return null
  if (!DD_DO.test(t) || !DOC_WORD.test(t) || DD_NOT.test(t)) return null
  const field = DD_VALID.test(t) ? 'validUntil' : DD_ISSUED.test(t) ? 'issuedAt' : null
  if (!field) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length !== 1) return null
  const full = /(\d{4})\s*(?:년|[-./])\s*(\d{1,2})\s*(?:월|[-./])\s*(\d{1,2})\s*일?/.exec(t)
  const short = full ? null : /(?<![\d.-])(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(t)
  let date = ''
  if (full) date = realDate(Number(full[1]), Number(full[2]), Number(full[3]))
  else if (short && /^\d{4}-\d{2}-\d{2}$/.test(today)) {
    // 해를 말하지 않았다 — 유효기간은 다가오는 그날 · 발급일은 지난 그날(짐작이라 한 번 누르게 한다)
    const y0 = Number(today.slice(0, 4))
    const same = realDate(y0, Number(short[1]), Number(short[2]))
    if (same) date = field === 'validUntil' ? (same >= today ? same : realDate(y0 + 1, Number(short[1]), Number(short[2]))) : same <= today ? same : realDate(y0 - 1, Number(short[1]), Number(short[2]))
  }
  if (!date) return null
  const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
  return { clientId: ids[0], spoken: t, field, date, sure: !!full, heard: `${name} 서류 ${field === 'validUntil' ? '유효기간' : '발급일'} 적기` }
}

