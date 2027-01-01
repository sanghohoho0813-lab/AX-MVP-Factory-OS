/**
 * 업력 · 대표 나이를 **신청서를 내는 날**로 센다(공고 12쪽 — '사업개시일로부터 융자 신청서 제출일까지').
 *
 * 올해 첫 신청 날이 아직 앞이면 그날로 센다 — 1/2 에는 '업력 7년 미만' 이지만 1/6 에 내면 7년이 되는 회사에 '1/6 ~ 1/7 에 신청하세요' 라고 하지 않게.
 * 첫 신청이 시작된 뒤에는 오늘로(다음 접수는 '매월 초' 라고만 나와 있다 — 그 뒤 문턱은 `policyCliff` 가 따로 알린다).
 * 진단 화면 채우기 · 맞춤 추천 카드 · 맞는 업체 목록이 같이 쓴다. 순수 함수.
 */
import { ageOf, yearsInBusiness, type ClientFacts } from '../../shared/clientPrefill'
import { kosmeInYear, kosmeRoundOf } from '../kosme/judge'

export function factsOnApply(facts: ClientFacts, today: string): ClientFacts {
  const round = kosmeInYear(today) ? kosmeRoundOf(facts.address) : null
  if (!round || today >= round.from) return facts
  const at = new Date(`${round.from}T00:00:00`)
  return { ...facts, years: yearsInBusiness(facts.establishedAt, at), representativeAge: ageOf(facts.representativeBirth, at) }
}
