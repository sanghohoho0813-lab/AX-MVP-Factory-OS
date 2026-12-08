/**
 * D-791 말로 한 일 돌아보기 — "이번 주 한 일 정리해 줘" · "지난주 뭐 했지" · "이번 달 한 일 알려 줘"
 *
 * AI 비서는 이 물음에 그 주 기록을 같이 보고 답했다(D-736 · D-737). 그릇 먼저 — AI 가 꺼져도 기록 한 장은 나오게.
 * 기간 · 고르는 기록 · 이름 가리기는 AI 에 보내는 칸(assistant/turn weekSection)과 같은 함수 — 따로 만들지 않는다(weekRun.ts).
 * 여기는 말 읽기만(가볍게).
 */
import { dropLeadFiller } from '../homeAsk/todoCommand'

export interface WeekAsk {
  /** 기간을 읽을 말 그대로(periodOf 가 읽는다) */
  text: string
  heard: string
  /** D-801 하루 — '오늘 뭐 했지' · '어제 뭐 했어'(며칠 전인가 · 0 = 오늘). 있으면 그 하루만 */
  dayBack?: number
}

const PERIOD = /(이번\s*주|금주|지난\s*주|저번\s*주|이번\s*달|금월|지난\s*달|저번\s*달)/
/** D-801 하루를 가리키는 말 */
const DAY = /(오늘|어제|그저께|그제)/
const DID = /(한\s*일|한\s*거|한\s*것|뭐\s*했|뭘\s*했|무엇을\s*했|무슨\s*일\s*했|기록|돌아보|회고|업무\s*(?:정리|요약))/
const WHAT = /(정리|알려|보여|뭐\s*했|뭘\s*했|요약|돌아보|회고|몇\s*(?:건|개))/
/** 앞으로 할 일 · 돈 · 글 쓰기 · 보고서 만들기 · 업체 한 곳의 일('이 업체 지난달에 뭐 했어?' — 그 화면의 대화창이 답한다)은 여기가 아니다 */
const NOT = /(할\s*일|할일|일정|매출|비용|수금|돈|콘텐츠|글\s*써|보고서|월간\s*보고|연간\s*보고|넣어|적어|등록|계획|목표|업체|고객|거래처|회사)/

export function weekAsk(text: string): WeekAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 40 || !DID.test(t) || !WHAT.test(t) || NOT.test(t)) return null
  if (!PERIOD.test(t)) {
    // D-801 하루 돌아보기 — '오늘 뭐 했지' · '어제 한 일 알려 줘'('오늘 통화 기록해 줘' 처럼 적으라는 말은 WHAT 에서 걸러진다)
    if (!DAY.test(t)) return null
    const dayBack = /그저께|그제/.test(t) ? 2 : /어제/.test(t) ? 1 : 0
    return { text: t, heard: `${dayBack === 2 ? '그저께' : dayBack === 1 ? '어제' : '오늘'} 한 일`, dayBack }
  }
  const label = /지난\s*주|저번\s*주/.test(t) ? '지난 주' : /이번\s*달|금월/.test(t) ? '이번 달' : /지난\s*달|저번\s*달/.test(t) ? '지난달' : '이번 주'
  return { text: t, heard: `${label} 한 일` }
}
