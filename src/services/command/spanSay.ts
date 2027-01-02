/**
 * D-1126 '벤처인증 보통 얼마나 걸렸어 · 우리 정책자금 며칠 걸려 · 벤처인증 얼마에 계약했어' — 내 기록에서 세어 답한다.
 *
 * 내 기록을 묻는 말만 받는다(지난 일로 물었거나 '우리 · 내가' 를 붙였을 때). 제도가 며칠 걸리는지 묻는 '벤처인증 얼마나 걸려' 는 대화로 보낸다.
 * 내 업무 항목에 있는 이름일 때만 — 모르는 이름이면 받지 않는다.
 */
import { allServiceMetas } from '../../content/clientOpsCatalog'
import { workNameKey } from '../contractWork'

const MINE = '(?:우리는?|내가|저희는?|나는?)'
const NAME = '(.{2,20}?)'
const TAIL = '(?:은|는|이|가|을|를)?'
const DAYS = new RegExp(`^(${MINE}\\s*)?(?:지금까지|그동안|앞서|보통|평균)?\\s*${NAME}${TAIL}\\s*(?:끝내는\\s*데|하는\\s*데|마치는\\s*데)?\\s*(?:보통|평균)?\\s*(?:며칠|몇\\s*(?:일|주|달|개월)|얼마나)(?:이나|쯤|정도)?\\s*걸(?:(렸(?:어|지|나|더라|었지|었어|나요|어요|습니까|는지(?:\\s*알려\\s*(?:줘|주세요))?))|려|리지|리나|리더라)\\s*[?.!~]*$`)
const FEES = new RegExp(`^(?:${MINE}\\s*)?(?:지금까지|그동안|앞서|보통|평균)?\\s*${NAME}${TAIL}\\s*(?:보통|평균)?\\s*얼마에\\s*(?:계약|했|받)(?:했|았)?(?:어|지|나|더라|었지|었어)\\s*[?.!~]*$`)

export interface SpanAsk {
  of: 'days' | 'fee'
  /** 업무 항목 이름(짧은 이름) */
  name: string
}

export function spanOfWorkAsk(text: string): SpanAsk | null {
  const t = text.replace(/\s+/g, ' ').trim()
  const d = DAYS.exec(t)
  const f = d ? null : FEES.exec(t)
  if (d && !d[1] && !d[3]) return null
  const raw = (d ? d[2] : f?.[1])?.trim() ?? ''
  const key = workNameKey(raw.replace(/\s*(?:업무|일)$/, ''))
  if (key.length < 2) return null
  const m = allServiceMetas().find((x) => workNameKey(x.label) === key || workNameKey(x.shortLabel) === key)
  return m ? { of: d ? 'days' : 'fee', name: m.shortLabel || m.label } : null
}
