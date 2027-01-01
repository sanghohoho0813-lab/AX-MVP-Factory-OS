/**
 * D-791 말로 한 일 돌아보기 — "이번 주 한 일 정리해 줘" · "지난주 뭐 했지" · "이번 달 한 일 알려 줘"
 *
 * AI 비서는 이 물음에 그 주 기록을 같이 보고 답했다(D-736 · D-737). 그릇 먼저 — AI 가 꺼져도 기록 한 장은 나오게.
 * 기간 · 고르는 기록 · 이름 가리기는 AI 에 보내는 칸(assistant/turn weekSection)과 같은 함수 — 따로 만들지 않는다(weekRun.ts).
 * 여기는 말 읽기만(가볍게).
 */
import { DID_LOOKBACK, dropLeadFiller } from '../homeAsk/todoCommand'

export interface WeekAsk {
  /** 기간을 읽을 말 그대로(periodOf 가 읽는다) */
  text: string
  heard: string
  /** D-801 하루 — '오늘 뭐 했지' · '어제 뭐 했어'(며칠 전인가 · 0 = 오늘). 있으면 그 하루만 */
  dayBack?: number
  /** D-1081 날을 집어 물은 것 — '지난주 금요일에 뭐 했어 · 12월 30일에 뭐 했지'(부르는 쪽이 지난 날 읽기로 정해 준다) */
  day?: { date: string; said: string }
  /** D-879 그 기간의 통화 · 미팅 기록만('이번 주 통화 몇 번 했어') */
  word?: 'call' | 'meet'
}

const PERIOD = /(이번\s*주|금주|지난\s*주|저번\s*주|이번\s*달|금월|지난\s*달|저번\s*달|(?:작년\s*|지난해\s*|올해\s*)?(?<!\d)(?:1[0-2]|[1-9])\s*월(?!\s*\d)|(?:작년|지난해|올해)(?!\s*\d))/
const labelOf = (t: string): string => (/지난\s*주|저번\s*주/.test(t) ? '지난 주' : /이번\s*주|금주/.test(t) ? '이번 주' : /이번\s*달|금월/.test(t) ? '이번 달' : /지난\s*달|저번\s*달/.test(t) ? '지난달' : (PERIOD.exec(t)?.[1] ?? '이번 주').replace(/\s+/g, ' ').trim())
/** D-801 하루를 가리키는 말 */
const DAY = /(오늘|어제|그저께|그제)/
const DID = /(한\s*일|한\s*거|한\s*것|뭐\s*했|뭘\s*했|무엇을\s*했|무슨\s*일\s*했|기록|돌아보|회고|업무\s*(?:정리|요약))/
const WHAT = /(정리|알려|보여|뭐\s*했|뭘\s*했|요약|돌아보|회고|몇\s*(?:건|개))/
/** 앞으로 할 일 · 돈 · 글 쓰기 · 보고서 만들기 · 업체 한 곳의 일('이 업체 지난달에 뭐 했어?' — 그 화면의 대화창이 답한다)은 여기가 아니다 */
const NOT = /(할\s*일|할일|일정|매출|비용|수금|돈|콘텐츠|글\s*써|보고서|월간\s*보고|연간\s*보고|넣어|적어|등록|계획|목표|업체|고객|거래처|회사)/

const DONE_SAY = /(?:끝난|끝낸|마친|완료한|다\s*한|해치운)\s*(?:할\s*)?(?:일|거|것|업무)/

/** D-1081 날을 집은 말이 있는가('지난주 금요일 · 12월 30일 · 3일 전') — 부르는 쪽이 pastDateOf 로 읽어 넘긴다 */
export const weekDayWord = (text: string): boolean => /[월화수목금토일]요일|\d+\s*월\s*\d+\s*일|\d+\s*일\s*전|(?:사흘|나흘|열흘|보름)\s*전/.test(text)

export function weekAsk(text: string, day: { date: string; said: string } | null = null): WeekAsk | null {
  const t0 = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (day) {
    // '지난주 금요일에 뭐 했어 · 12월 30일에 한 일 알려 줘' — 그날 하루만(전에는 그 주 · 그 달 전체로 답했다)
    const rest = t0.replace(day.said, ' ').replace(/^[\s에은는]+/, '').trim()
    return t0.length <= 40 && DID.test(rest) && WHAT.test(rest) && !NOT.test(rest) ? { text: t0, heard: `${day.said} 한 일`, day } : null
  }
  // D-879 '이번 주 통화 몇 번 했어 · 이번 달 미팅 몇 번 했어 · 오늘 통화 몇 건 했어' — 그 기간 기록 가운데 통화 · 미팅만 세는 한 장(전에는 규칙 답 없음 · 때를 안 말했으면 받지 않는다)
  const act = /(통화|전화|미팅|상담|방문|회의)\s*(?:를|은|는)?\s*(?:몇\s*(?:번|건|회|통)|얼마나)\s*(?:이나\s*)?(?:했|나눴|가졌|다녀왔|있었)/.exec(t0)
  if (act && t0.length <= 30 && (PERIOD.test(t0) || DAY.test(t0)) && !/(업체|고객|거래처|회사|왜|어떻게)/.test(t0)) {
    const word = /통화|전화/.test(act[1]) ? 'call' : 'meet'
    const name = word === 'call' ? '통화' : '미팅'
    if (!PERIOD.test(t0)) {
      const dayBack = /그저께|그제/.test(t0) ? 2 : /어제/.test(t0) ? 1 : 0
      return { text: t0, heard: `${dayBack === 2 ? '그저께' : dayBack === 1 ? '어제' : '오늘'} ${name} 기록`, dayBack, word }
    }
    return { text: t0, heard: `${labelOf(t0)} ${name} 기록`, word }
  }
  // D-832 '오늘 한 일 적어 줘 · 써 줘' — 적어 달라는 말이지만 뜻은 '한 일 정리해 줘' 다
  const t = DID_LOOKBACK.test(t0) ? t0.replace(/(?:정리해서\s*)?(?:적어|써|올려)\s*(?:줘요?|주세요|줄래)\s*[.!~]*$/, '정리해 줘') : t0
  // D-828 '끝난 일 보여 줘 · 오늘 끝낸 일 뭐야 · 오늘 몇 개 했어 · 어제 끝낸 거 알려 줘' — 하루 돌아보기와 같은 한 장('한 일' 이라는 낱말이 없어도)
  if (t.length <= 24 && /^(?:(?:오늘|어제|그저께|그제)\s*)?(?:(?:끝난|끝낸|마친|완료한|다\s*한)\s*(?:할\s*)?(?:일|거|것|업무)\s*(?:은|는|이|가)?\s*(?:뭐|뭐야|뭐\s*있어|보여\s*줘|알려\s*줘|몇\s*개)|(?:몇\s*개|몇\s*건|얼마나)\s*(?:했|끝냈|끝났)(?:어|지|나|니)?)\s*\??$/.test(t) && (DAY.test(t) || /^(?:끝난|끝낸|마친|완료한)/.test(t))) {
    const dayBack = /그저께|그제/.test(t) ? 2 : /어제/.test(t) ? 1 : 0
    return { text: t, heard: `${dayBack === 2 ? '그저께' : dayBack === 1 ? '어제' : '오늘'} 한 일`, dayBack }
  }
  // D-871 '이번 주에 끝낸 일 뭐야 · 지난주 끝낸 일 몇 개야 · 오늘 끝낸 일 몇 개야' — '끝낸 일' 도 한 일이다(전에는 때 없이 맨 앞에 올 때만 알았다)
  // D-873 '이번 주 할 일 몇 개 끝냈어 · 오늘 몇 건 끝냈어' — 끝낸 수를 묻는 말도 한 일 돌아보기(전에는 남은 일정을 냈다)
  const doneCount = /(?:몇\s*(?:개|건)|얼마나)\s*(?:나\s*)?(?:끝냈|마쳤|끝났|완료했|해치웠)/.test(t)
  const doneSay = doneCount || (DONE_SAY.test(t) && /(뭐|몇|알려|보여|정리|있어|있나)/.test(t))
  if (t.length < 5 || t.length > 40 || !(DID.test(t) || doneSay) || !(WHAT.test(t) || doneSay) || NOT.test(doneSay ? t.replace(DONE_SAY, '끝낸 것').replace(doneCount ? /할\s*일|할일/ : /^$/, '') : t)) return null
  if (!PERIOD.test(t)) {
    // D-801 하루 돌아보기 — '오늘 뭐 했지' · '어제 한 일 알려 줘'('오늘 통화 기록해 줘' 처럼 적으라는 말은 WHAT 에서 걸러진다)
    if (!DAY.test(t)) return null
    const dayBack = /그저께|그제/.test(t) ? 2 : /어제/.test(t) ? 1 : 0
    return { text: t, heard: `${dayBack === 2 ? '그저께' : dayBack === 1 ? '어제' : '오늘'} 한 일`, dayBack }
  }
  return { text: t, heard: `${labelOf(t)} 한 일` }
}
