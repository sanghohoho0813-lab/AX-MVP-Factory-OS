/**
 * D-1097 발표 · 현장 확인(정책자금은 상담 · 현장 실사) 준비 — 신청한 뒤에도 같은 심사 항목으로.
 *
 * 심사 항목마다 흔히 나오는 까다로운 질문 하나둘 · 먼저 맞춰 둘 숫자(쓰신 글과 우리 기록이 다른 것) · 기억해 두실 숫자.
 * 질문은 **공고에 적힌 것이 아니라 흔히 나오는 것**이다 — 화면 · 문구에 그렇게 적는다. 답을 대신 지어 주지 않고, 선정 가능성도 말하지 않는다.
 */
import type { ClientOpsRecord, FundingApplication } from '../../types/clientOps'
import { josa } from '../../lib/josa'
import { customerWho } from '../customerWho'
import { topicOf, topicsOf, toughOf } from './planPaste'
import { planFacts, type PlanFact, type PlanKit, type PlanRecord } from './planKit'
import { numberFindings, type NumberFinding } from './planNumbers'
import type { PlanFactKey } from './planForm'

/** 정책자금 — 상담 · 현장 실사에서 */
const FUND: Record<string, readonly string[]> = {
  what: ['어떤 제품을 누구에게 파시나요? 매출이 가장 큰 거래처 세 곳은 어디이고, 매출의 얼마쯤인가요?'],
  why: ['왜 지금 이 돈이 필요하신가요? 은행 대출이 아니라 정책자금을 찾으신 까닭은 무엇인가요?'],
  use: ['이 금액은 어떻게 나온 숫자인가요? 견적서나 계약서가 있나요?'],
  after: ['이 돈을 쓰고 나면 매출과 직원이 얼마나 달라지나요? 그 숫자는 어떻게 나왔나요?'],
  pay: ['지금 있는 대출은 모두 얼마이고, 달마다 얼마씩 갚고 계신가요?', '매출이 줄어드는 달에는 무엇으로 갚으시나요?'],
}

export interface PlanTalkGroup {
  title: string
  points: string
  asks: string[]
}

export interface PlanTalk {
  /** '발표 · 현장 확인' · '상담 · 현장 실사' */
  name: string
  groups: PlanTalkGroup[]
  /** 먼저 맞춰 둘 것 — 쓰신 글의 숫자가 우리 기록과 다르다(붙여 넣은 글이 있을 때만) */
  fix: NumberFinding[]
  /** 기억해 두실 숫자 — 확인된 것만 */
  numbers: PlanFact[]
  /** 붙여 넣은 글이 있나 — 없으면 숫자를 견주지 못했다 */
  read: boolean
}

const KEYS: readonly PlanFactKey[] = ['company', 'sales', 'people', 'money', 'cert']

/**
 * 항목 하나의 질문 — 그 항목의 이야기부터. 앞 항목에서 이미 나온 질문뿐이면 보는 것에 적힌 다른 이야기에서 하나씩 셋까지
 * ('성장전략 — 차별성 · 수익모델 · 자금조달' 이 '계획' 질문을 앞에서 써 버려 통째로 빠지지 않게). 그래도 없으면 스스로 말해 보시게.
 */
function asksFor(title: string, looks: string, fresh: (list: readonly string[]) => string[]): string[] {
  const main = topicOf(title, looks)
  if (main === 'bonus') return []
  const first = main ? fresh(toughOf(main)) : []
  if (first.length) return first
  const rest = topicsOf(title, looks).filter((t) => t !== main).map((t) => fresh(toughOf(t))[0]).filter((q): q is string => !!q)
  return rest.length ? rest.slice(0, 3) : [`'${title}'에서 가장 자신 있는 것 하나와 걱정되는 것 하나는 무엇인가요?`]
}

export function planTalk(record: ClientOpsRecord, app: Pick<FundingApplication, 'fund'>, kit: PlanKit, plan: PlanRecord, today: string): PlanTalk {
  const used = new Set<string>()
  const fund = kit.form.key === 'fund'
  const groups = kit.items
    .map((it) => {
      const fresh = (list: readonly string[]) => list.filter((q) => !used.has(q))
      const asks = fund ? fresh(FUND[it.id] ?? []) : asksFor(it.title, it.looks, fresh)
      for (const q of asks) used.add(q)
      return { title: it.title, points: it.points ?? '', asks }
    })
    .filter((g) => g.asks.length > 0)
  const read = plan.draft.trim().length >= 60
  return {
    name: fund || app.fund ? '상담 · 현장 실사' : '발표 · 현장 확인',
    groups,
    fix: read ? numberFindings(plan.draft, record) : [],
    numbers: planFacts(record, KEYS, today).filter((f) => f.sure && f.label !== '종목'),
    read,
  }
}

/** 대표님께 미리 보내는 연습 문구 */
export function planTalkMessage(record: ClientOpsRecord, app: Pick<FundingApplication, 'programName'>, talk: PlanTalk): string {
  if (!talk.groups.length) return ''
  const lines = [
    `안녕하세요, ${customerWho(record)}.`,
    '',
    `'${app.programName.trim() || '이번 신청'}' ${josa(talk.name, '을/를')} 앞두고 흔히 나오는 질문을 모았습니다. 짧게 소리 내어 한 번씩 답해 보시면 도움이 됩니다.`,
    '',
    ...talk.groups.flatMap((g) => [`■ ${g.title}`, ...g.asks.map((q) => `- ${q}`), '']),
  ]
  if (talk.numbers.length) lines.push('■ 기억해 두실 숫자(신청서와 같아야 합니다)', ...talk.numbers.map((f) => `- ${f.label} ${f.value}`), '')
  if (talk.fix.length) lines.push('■ 먼저 맞춰 볼 것', ...talk.fix.map((f) => `- ${f.say}`), '')
  lines.push('실제 질문은 다를 수 있습니다. 막히는 질문이 있으면 편하게 말씀 주세요. 감사합니다.')
  return lines.join('\n')
}
