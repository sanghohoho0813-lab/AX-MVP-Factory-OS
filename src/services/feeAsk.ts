/** D-1059 받을 날이 지난 돈을 여쭙는 글 — 오늘 '보낼 안내' 와 '확인할 것' 이 같은 말로 묻는다(두 곳의 글이 달랐다). */
import { friendlyDate } from './clientOpsNextAction'

const won = (n: number): string => `${Math.round(n).toLocaleString('ko-KR')}원`

/** '3,300,000원' 대신 읽기 쉬운 '330만원'(만 단위로 딱 떨어질 때만) */
export function wonShortText(n: number): string {
  if (n >= 10_000 && n % 10_000 === 0) {
    const man = n / 10_000
    if (man >= 10_000) {
      const eok = Math.floor(man / 10_000)
      const rest = man % 10_000
      return rest ? `${eok.toLocaleString('ko-KR')}억 ${rest.toLocaleString('ko-KR')}만원` : `${eok.toLocaleString('ko-KR')}억원`
    }
    return `${man.toLocaleString('ko-KR')}만원`
  }
  return won(n)
}

/** 여러 달 밀린 매달 돈은 날을 말하지 않는다 — '10월분 · 11월분' 을 '10월 25일 예정이었던' 이라고 하면 틀린 말이다(dueDate '') */
export function lateFeeAsk(label: string, amount: number | null, dueDate: string): string {
  const what = `${label}${amount ? ` ${wonShortText(amount)}` : ''}`
  return `${dueDate ? `${friendlyDate(dueDate)} 입금 예정이었던 ` : ''}${what} 건이 아직 확인되지 않아 연락드립니다. 혹시 이미 보내셨다면 알려 주세요. 바로 확인해 보겠습니다.`
}
