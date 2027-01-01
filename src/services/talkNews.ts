/**
 * D-1087 올해 달라진 것 — 만나서 할 말. 미팅 준비 · 말하기 대본이 같이 쓴다.
 *
 * 보내는 글(D-1079 `tellLine`)에는 승계 · 자기주식 이야기를 쓰지 않는다 — 가족 · 대표 돈 이야기라 만나서 한다.
 * 그런데 만나는 자리에는 그 말이 없었다. 여기서는 그 회사에 해당되는 것만 골라, 소리 내 읽을 말로 준다.
 *
 *  - 사실은 `yearNews` 표에 있는 것만(새 숫자 0 · 그 회사가 받을 금액 0).
 *  - 모르는 것은 뺀다 — 대표 나이 · 업력을 모르면 승계 이야기를, 가지급금이 있는지 모르면 자기주식 이야기를 먼저 꺼내지 않는다.
 *  - 급한 것(기한이 있는 것)부터 · 많아도 넷.
 * 규칙 글이다(AI 아님) · 순수 함수.
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { fitContext } from './scenarioFit'
import { scenarioAnswer } from './scenarioAnswers'
import { newsForClient } from './fundNews'
import { newsInYear, newsTopicSeason, tellLine, type NewsId } from './yearNews'

export interface TalkNews {
  id: NewsId
  /** 화면 줄 이름 */
  name: string
  /** 대표님께 그대로 읽을 말 */
  say: string
}

export const TALK_NEWS_MAX = 4
/** 승계 특례가 바뀌기 전날까지만 '갈림길' 이라고 한다 */
const TURN = '2027-06-30'

export function talkNews(record: ClientOpsRecord, today: string): TalkNews[] {
  if (!newsInYear(today)) return []
  const out: TalkNews[] = []
  const c = fitContext(record, today)
  const corp = c.entity === 'corporation'
  const age = c.facts.representativeAge
  const years = c.facts.months === null ? null : Math.floor(c.facts.months / 12)

  // 만나서만 하는 이야기 — 그 회사에 해당될 때만
  const heir = scenarioAnswer(record, 'succession')
  // 7월부터는 20년 이상 경영한 회사만 — 10 ~ 20년 회사에는 꺼내지 않는다
  const turned = today > TURN
  if (corp && age !== null && age >= 60 && years !== null && years >= (turned ? 20 : 10) && heir !== 'no' && c.children !== 0) {
    const lead = heir === 'yes' || (c.children ?? 0) > 0 ? '자녀분께 회사를 물려주실 때' : '혹시 자녀분께 회사를 물려주실 생각이 있으시면'
    out.push({
      id: 'succession',
      name: '가업승계',
      say:
        turned
          ? `${lead} 7월 1일부터는 정부 심사로 기술 · 노하우를 인정받아야 증여세 특례를 쓸 수 있고, 지켜야 하는 기간도 10년으로 늘었어요. 준비할 것이 많아서 일찍 한 번 따져 보시는 게 좋아요.`
          : years < 20
          ? `${lead} 올해 6월 30일이 갈림길이에요. 7월 1일부터는 20년 이상 경영하고 정부 심사로 기술 · 노하우를 인정받은 회사만 증여세 특례를 쓸 수 있어서, 그 전에 한 번 따져 보시는 게 좋아요.`
          : `${lead} 7월 1일 전후로 조건이 달라져요. 지켜야 하는 기간이 5년에서 10년으로 늘고, 기술 · 노하우 심사가 생기고, 한도 계산도 바뀌어서, 언제가 나은지 비교해 보고 정하시죠.`,
    })
  }
  const loan = scenarioAnswer(record, 'loan') === 'yes' || c.p.loanBalance > 0
  if (corp && loan)
    out.push({
      id: 'treasury',
      name: '자기주식',
      say: '회사가 대표님 주식을 사 드려서 가지급금을 정리하는 방법을 들어 보셨으면, 올해부터 세금이 달라졌어요. 주식을 판 돈이 아니라 배당으로 보고 과세해서, 진행하시기 전에 다시 계산해 봐야 해요.',
    })
  if (!newsTopicSeason(today)) return out.slice(0, TALK_NEWS_MAX)

  const tell = new Set(newsForClient(record, today))
  // 보내는 글의 문장을 읽는 말로 — 사실 · 날짜는 그 글 그대로
  const spoken = (id: 'kosme' | 'semas' | 'aijob') =>
    tellLine(id, record, today)
      .replace(/^[^—]+— /, '')
      .replace(/받습니다\./g, '받아요.')
      .replace(/시작됐습니다\./g, '시작됐어요.')
      .replace(/있습니다\./g, '있어요.')
  if (tell.has('aijob')) out.push({ id: 'aijob', name: '청년 AI 채용', say: spoken('aijob') })
  if (tell.has('kosme')) out.push({ id: 'kosme', name: '정책자금', say: `중소기업 정책자금, ${spoken('kosme')}` })
  if (tell.has('semas')) out.push({ id: 'semas', name: '정책자금', say: `소상공인 정책자금, ${spoken('semas')}` })
  if (tell.has('minwage') && (c.facts.employeeCount ?? 0) > 0)
    out.push({ id: 'minwage', name: '급여', say: '올해 최저임금이 시급 10,700원, 주 40시간이면 월 2,236,300원이에요. 국민연금 · 고용보험도 올라서 떼는 금액이 달라지는데, 1월 급여부터 반영하셨어요?' })
  out.push({ id: 'freelance', name: '프리랜서', say: '프리랜서에게 주시는 돈이 있으시면, 올해부터는 3.3%가 아니라 2.2%만 떼시면 돼요. 보험 모집 · 방문판매 · 의료보건 · 음료 배달은 그대로 3.3%예요.' })
  return out.slice(0, TALK_NEWS_MAX)
}
