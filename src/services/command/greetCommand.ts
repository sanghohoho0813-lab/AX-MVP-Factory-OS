/**
 * D-1044 '새해 인사 보내 줘 · 고객들한테 설 인사 문자 돌리자 · 추석 인사 문구 보여 줘' — 인사 창(오늘 ?greet=)을 연다.
 *
 * 말로는 보내지 않는다 — 창에서 한 분씩 사람이 보낸다. 그 말만 있을 때만 받는다:
 * '새해 인사 릴스 대본 써 줘'(콘텐츠) · '내일 새해 인사 보내기 넣어 줘'(할 일) · '한솔테크 새해 인사 문구'(한 곳 — 대화로)는 예전 그대로.
 */
import type { GreetKind } from '../greetMark'

const WHO = '(?:(?:우리\\s*)?(?:모든\\s*|전체\\s*)?(?:고객|거래처|업체|대표)(?:님)?(?:들)?\\s*(?:전부|모두|다)?\\s*(?:한테|에게|께|께도)?\\s*)?'
const WORD = '(새해|신년|신정|연말연시|연말|설날|설|구정|추석|한가위|명절)'
const KIND_OF = (w: string): GreetKind | 'holiday' => (/설|구정/.test(w) ? 'seol' : /추석|한가위/.test(w) ? 'chuseok' : /명절/.test(w) ? 'holiday' : 'year')
const DO = '(?:보내\\s*(?:줘|자|볼래|볼까|야겠(?:다|어)|기|ㄹ래)|보낼(?:래|게|까)|돌려\\s*줘|돌리(?:자|기)|돌릴(?:래|게|까)|열어\\s*줘|보여\\s*줘|띄워\\s*줘|써\\s*줘|쓰자|만들어\\s*줘|준비해\\s*줘|준비하자|드리자|드릴래|드려야겠(?:다|어)|하자|할래|할까|줘)'
const RE = new RegExp(`^${WHO}${WORD}\\s*(?:명절\\s*)?(?:안부\\s*)?인사\\s*(?:말|글|문자|카톡|문구|메시지)?\\s*(?:를|을|도|좀|한번|한\\s*번)?\\s*(?:문자|카톡|문구|글)?(?:로|를)?\\s*(?:좀\\s*)?${WHO}(?:전부|모두|다)?\\s*(?:${DO}\\s*(?:요)?)?$`)

export function greetAsk(text: string): GreetKind | 'holiday' | null {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~?]+$/, '')
  if (t.length < 4 || t.length > 40) return null
  const m = RE.exec(t)
  return m ? KIND_OF(m[1]) : null
}
/**
 * D-1082 '고객들한테 작년 서류 부탁하자 · 지난해 자료 요청 보내자 · 새해 서류 부탁할 곳 어디야' — 지난해 서류 부탁 창(오늘 ?greet=docs).
 * 업체를 말한 것('한솔테크 작년 재무제표 부탁해 줘')은 그 업체 길이 받는다.
 */
const DOCS = new RegExp(`^${WHO}(?:지난\\s*해|작년|새해|20\\d{2}\\s*년)\\s*(?:것\\s*)?(?:새\\s*)?(?:서류|자료|결산\\s*(?:서류|자료))(?:를|을|도|좀)?\\s*${WHO}(?:새로\\s*)?(?:부탁|요청|달라고)`)
const DOCS_ASK = /(?:하자|할래|할게|할까|해\s*줘|해\s*보자|보내\s*줘|보내자|보낼래|돌리자|돌려\s*줘|열어\s*줘|보여\s*줘|만들어\s*줘|써\s*줘|(?:업체|고객|곳|분)\s*(?:어디|누구|뭐|몇\s*(?:곳|분|명))?\s*(?:야|있어|이야|지)?)$/
export function yearDocsAsk(text: string): boolean {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~?]+$/, '')
  if (t.length < 6 || t.length > 40) return false
  if (DOCS.test(t) && DOCS_ASK.test(t)) return true
  // '작년 서류 안 받은 업체 어디야 · 지난해 자료 새로 받을 곳'
  return /^(?:지난\s*해|작년)\s*(?:것\s*)?(?:서류|자료)(?:를|을)?\s*(?:아직\s*)?(?:안\s*받은|못\s*받은|없는|새로\s*받을|받을|부탁할|요청할)\s*(?:업체|고객|곳|분)/.test(t)
}
/**
 * D-1101 '세금 신고 전에 확인할 고객 누구야 · 법인세 신고 전 확인 보내자' — 세금 신고 전 확인 창(오늘 ?greet=tax).
 * '신고 전에 뭐 확인해야 돼' 처럼 방법을 묻는 말은 받지 않는다(대화로).
 */
const TAX = new RegExp(`^${WHO}(?:세금|법인세|종합\\s*소득세|종소세|소득세)\\s*신고\\s*(?:하기\\s*)?(?:전|앞두고|앞둔)(?:에|으로)?\\s*(?:세무사(?:님)?(?:한테|에게|께)?\\s*)?(?:미리\\s*)?(?:확인|점검|챙길|챙겨|전할|알려\\s*줄|알릴|물어볼|여쭤볼|보낼)`)
/** 글감 · 서류 부탁 이야기 — '법인세 신고 전 확인 블로그 글 · 신고 전에 확인할 서류 요청 문구 · 챙길 공제 안내' */
const NOT_FILING = /릴스|쇼츠|숏츠|틱톡|스레드|쓰레드|블로그|포스팅|대본|콘텐츠|컨텐츠|카드\s*뉴스|게시물|인스타|유튜브|영상|캡션|글감|올릴\s*글|홍보|서류|공제|감면/
export function filingAsk(text: string): boolean {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~?]+$/, '')
  return t.length >= 8 && t.length <= 44 && TAX.test(t) && !/(?:해야|하는\s*법|어떻게|뭐|뭘|무엇)/.test(t) && !NOT_FILING.test(t) && (DOCS_ASK.test(t) || /(?:확인|점검|거|것)$|(?:글|문구|문자|쪽지|안내|카톡)(?:을|를|좀|도)?\s*(?:좀\s*)?(?:줘|줄래|주세요|보여\s*줘|만들어\s*줘|써\s*줘)?$/.test(t))
}
/**
 * D-1109 '주주총회 준비할 고객 누구야 · 주총 안내 보내자 · 한솔테크 주주총회 안내 써 줘' — 주주총회 준비 안내 창(오늘 ?greet=agm).
 * '주주총회에서 뭐 정해야 돼' 처럼 무엇인지 묻는 말은 표 한 장(agmAsk).
 */
const AGM = /(?:정기\s*)?(?:주주\s*총회|주총)/
const NOT_AGM = /릴스|쇼츠|숏츠|틱톡|스레드|블로그|포스팅|콘텐츠|컨텐츠|카드\s*뉴스|인스타|유튜브|영상|캡션|글감|홍보|의사록\s*(?:써|만들|작성)|일정|할\s*일|메모|기록|적어|넣어/
export function agmTellAsk(text: string): boolean {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~?]+$/, '')
  if (t.length < 5 || t.length > 44 || !AGM.test(t) || NOT_AGM.test(t) || /어떻게|하는\s*법/.test(t)) return false
  return /(?:안내|문구|글|문자|카톡|준비)(?:를|을|도|좀|할|해야\s*할|하는)?\s*(?:글|문구)?\s*(?:(?:고객|거래처|업체|대표님|분)(?:들)?(?:한테|에게|께)?\s*)?(?:보내\s*(?:줘|자)|보낼|돌리자|돌려\s*줘|열어\s*줘|보여\s*줘|써\s*줘|만들어\s*줘|알려\s*줘|누구|어디|몇)/.test(t) || /(?:주주\s*총회|주총)\s*(?:여는|하는|있는|앞둔|준비할|챙길)\s*(?:고객|업체|곳|분)/.test(t)
}
/** '정기 주주총회에서 뭐 정해야 돼 · 주총 때 챙길 거 뭐야 · 주주총회 언제까지 해야 돼 · 한솔테크 임원 임기 언제 끝나' */
export function agmAsk(text: string): boolean {
  const t = String(text ?? '').replace(/\s+/g, ' ').trim().replace(/[.!~?]+$/, '')
  if (t.length < 5 || t.length > 44 || NOT_AGM.test(t)) return false
  if (AGM.test(t)) return /(?:뭐|뭘|무엇|무슨|언제까지|어떤)/.test(t) && !/어떻게|왜|얼마/.test(t)
  return /(?:임원|이사|감사|대표이사|대표님)\s*(?:의\s*)?임기(?:가|는|은)?\s*(?:언제|며칠|얼마나|몇|끝나|만료)/.test(t)
}
export const greetPath = (kind: GreetKind | 'holiday', clientId = ''): string => `/?greet=${kind}${clientId ? `&only=${encodeURIComponent(clientId)}` : ''}`
