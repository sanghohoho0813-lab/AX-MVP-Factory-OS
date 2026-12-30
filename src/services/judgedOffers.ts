/**
 * D-1010 맞춤 추천 판정 → 영업 화면(상품 · 제안 · 미팅 준비)의 추천.
 *
 * 예전에는 상품 추천이 관심사 낱말만 보고, 빈자리는 상품표 앞줄로 채웠다 — 업체 화면은 '고용지원금 · 연구소 · 절세' 를
 * 먼저 제안하라는데 제안 화면은 연구소가 없는 회사에 '연구소 사후관리' 를 골라 두었다. 이제 같은 판정(buildInsights)을 읽는다.
 *  - 차례: 대표님이 직접 말씀하신 것(관심사 · 들은 사정) → 서류로 판정이 난 것 → 검토해 볼 것
 *  - 판정을 새로 만들지 않는다 — 맞춤 추천의 머리글을 까닭으로 그대로 보여 준다
 *  - 열려 있는 모듈만(구독 고객에게 닫힌 모듈은 부르는 쪽이 usable 로 거른다)
 * 규칙 계산이다(AI 아님).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { buildInsights, isOffer, type Insight } from './clientInsights'
import { talkTopic } from './consultTalk'
import { heardTax } from './heardNeeds'
import { wonOf } from './customerFacts'
import type { JudgedOffer } from './salesEngine'

/** 들은 말 · 판정이 난 것 · 검토해 볼 것 — 관심사(낱말마다 15점 · 글에 나오면 10점)와 한 줄에 세우는 점수 */
export const JUDGED_SCORE = { heard: 25, good: 22, maybe: 9 } as const

/** 전략 하나 + (전략에 딸린 상품이 없거나 따로 정해 줄 때) 상품 이름 */
type Target = { strat: string; pkg?: string }

const TAX_TARGETS: [RegExp, Target][] = [
  [/가지급금/, { strat: 'suspense' }],
  [/퇴직금/, { strat: 'execretire' }],
  [/지분|승계|증여/, { strat: 'succession' }],
  [/—\s*배당\s*쪽/, { strat: '', pkg: '차등배당/배당정책 검토' }],
  [/—\s*급여\s*쪽/, { strat: '', pkg: '임원보수 규정 정비' }],
]

function targetOf(ins: Insight): Target | null {
  switch (talkTopic(ins)) {
    case 'policy':
      return { strat: 'policyfund' }
    case 'employment':
      return { strat: 'employ' }
    case 'employment-refund':
      // 상품표에 이 일의 상품이 없다 — 전략 줄에만 보인다(상품 · 가격을 지어내지 않는다)
      return { strat: 'integemploy' }
    case 'lab-refund':
      return { strat: 'rndtax' }
    case 'lab':
      return { strat: /^연구소(?:\(전담부서\))?가 있/.test(ins.headline) ? 'rndtax' : 'rd' }
    case 'convert':
      return { strat: '', pkg: '법인전환 검토' }
    case 'cert':
      return /벤처/.test(ins.headline) ? { strat: 'venture' } : /이노비즈|메인비즈/.test(ins.headline) ? { strat: 'mainbiz' } : null
    case 'loan':
    case 'retire':
    case 'pay':
    case 'tax':
      return TAX_TARGETS.find(([re]) => re.test(ins.headline))?.[1] ?? null
    default:
      return null
  }
}

/** 맞춤 추천(먼저 제안할 것) → 영업 화면이 읽는 줄. 같은 것이 겹치면 점수가 큰 까닭 하나만 */
export function offersFrom(insights: readonly Insight[], record: Pick<ClientOpsRecord, 'decided' | 'taxProfile'>): JudgedOffer[] {
  const out: JudgedOffer[] = []
  const add = (t: Target | null, why: string, score: number) => {
    if (!t) return
    const same = out.find((x) => x.strat === t.strat && x.pkg === t.pkg)
    if (!same) out.push({ ...t, why, score })
    else if (score > same.score) Object.assign(same, { why, score })
  }
  for (const ins of insights) if (isOffer(ins)) add(targetOf(ins), ins.headline, ins.heard ? JUDGED_SCORE.heard : ins.tone === 'good' ? JUDGED_SCORE.good : JUDGED_SCORE.maybe)
  // 절세 카드는 머리글 하나만 보인다 — 말씀하신 것이 둘이면(가지급금 · 퇴직금) 둘 다
  // 서류로 0원이 확인된 가지급금은 뺀다
  const noLoan = wonOf(String(record.taxProfile?.loanBalance ?? '')) === 0
  if (insights.some((i) => i.key === 'tax'))
    for (const h of heardTax(record, { loan: noLoan, shares: false, salary: false, ceoStart: false, statements: false })) {
      const t = TAX_TARGETS.find(([re]) => re.test(h.label))?.[1] ?? null
      const same = t && out.find((x) => x.strat === t.strat && x.pkg === t.pkg)
      // 서류로 금액까지 나온 판정이 있으면 그 까닭을 두고 점수만 올린다(말씀도 하셨으니 앞으로)
      if (same) same.score = Math.max(same.score, JUDGED_SCORE.heard)
      else add(t, h.headline, JUDGED_SCORE.heard)
    }
  return out
}

/** 업체 한 곳 — 맞춤 추천과 같은 엔진으로(맞는 공고는 오늘 '먼저 제안할 것' 처럼 뺀다 — 상품이 아니라 그때그때의 공고) */
export function judgedOffersOf(record: ClientOpsRecord, today: string, usable: (key: string) => boolean): JudgedOffer[] {
  return offersFrom(buildInsights(record, today, [], (k) => k !== 'grants' && usable(k)), record)
}
