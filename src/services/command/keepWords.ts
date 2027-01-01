/**
 * D-1110 '인증 갱신 언제까지야 · 연차료 낼 업체 어디야' — 무엇을 묻는 말인가.
 *
 *  - 이름을 말했으면(벤처 · 특허 …) 그것만 답한다. 다른 인증의 날을 그 답처럼 내지 않는다.
 *  - 이름 없이 '인증 · 확인서' 라고만 했으면 우리가 챙기는 것 + 서류함에 유효기간이 있는 다른 인증 · 확인서까지(rest).
 *  - 우리 표에 없는 이름(HACCP · 소상공인확인서 …)이면 null — 서류 유효기간을 답하는 예전 길이 받는다.
 */
import type { KeepKind } from '../keepRights'

export interface KeepTopic {
  kinds: KeepKind[]
  /** 이름을 말하지 않았다 — 서류함의 다른 인증 · 확인서도 같이 */
  rest: boolean
}
const RIGHTS: KeepKind[] = ['patent', 'utility', 'design', 'trademark']
const NAMES: readonly [RegExp, KeepKind[]][] = [
  [/벤처/, ['venture']],
  [/이노비즈/, ['innobiz']],
  [/메인비즈/, ['mainbiz']],
  [/여성\s*기업/, ['women']],
  [/직접\s*생산/, ['direct']],
  [/9001/, ['iso9001']],
  [/14001/, ['iso14001']],
  [/45001/, ['iso45001']],
  [/(?:ISO|아이에스오)(?!\s*\d)/i, ['iso9001', 'iso14001', 'iso45001']],
  [/특허/, ['patent']],
  [/실용\s*신안/, ['utility']],
  [/디자인/, ['design']],
  [/상표/, ['trademark']],
]
/** 다른 길이 답할 말 — 계약 · 돈 · 업무 · 미팅 · 서류 · 지난 일 */
const OFF = /(공동|금융|범용)\s*인증|계약|서류|미팅|약속|회의|통화|방문|잔금|보수|비용|얼마|입금|받을\s*돈|할\s*일|업무|세금|감면|출원|제안|상담|기로\s*(?:했|한)|언제\s*(?:했|받았)|(?:신청|갱신|연장|재확인)\s*(?:했|한(?!\s*번))|받은|받았|끝났|끝난|냈/
/** '인증 · 확인서' 앞에 와도 이름이 아닌 말 */
const PLAIN = /^(?:|보유|기업|우리|그|이|저|모든|전체|다른|지금|이제|곧|올해|다시|챙길|챙겨야|할|고객|업체|회사|거래처|가진|갖고|있는)$/

export function keepTopic(text: string, withClient: boolean): KeepTopic | null {
  const t = text.replace(/\s+/g, ' ').trim()
  if (OFF.test(t)) return null
  const kinds = NAMES.filter(([re]) => re.test(t)).flatMap(([, k]) => k)
  if (kinds.length) return { kinds, rest: false }
  if (/연차료|등록료/.test(t)) return { kinds: RIGHTS, rest: false }
  const m = /(?:^|\s)(\S*?)(?:\s+)?(?:인증서?|확인서)/.exec(t)
  if (!m) return null
  const attached = m[1]
  const words = t.slice(0, m.index + (m[0].startsWith(' ') ? 1 : 0)).trim().split(' ')
  // 붙여 적은 이름('소상공인확인서') · 앞 낱말('HACCP 인증'). 업체를 말한 물음의 맨 앞 낱말은 업체 이름이다
  const before = attached || words[words.length - 1]
  const first = withClient && (attached ? words.join('') === '' : words.length === 1)
  return first || PLAIN.test(before) ? { kinds: [], rest: true } : null
}
