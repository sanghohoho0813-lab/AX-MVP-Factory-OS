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
export const greetPath = (kind: GreetKind | 'holiday'): string => `/?greet=${kind}`
