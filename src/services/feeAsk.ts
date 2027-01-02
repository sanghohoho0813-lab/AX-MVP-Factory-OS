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

/** D-1133 두 번 넘게 여쭌 돈 — 차례마다 다른 말(통화 · 걸리는 점 · 언제로 적어 둘지) */
const NUDGES = [
  '글보다 잠깐 통화로 말씀 나누는 편이 나을 것 같습니다. 통화 편하신 때를 알려 주시면 그때 전화드리겠습니다. 이미 보내셨다면 바로 확인하겠습니다.',
  '혹시 금액이나 내용에 걸리시는 점이 있으시면 편하게 말씀해 주세요. 같이 확인해 보겠습니다. 이미 보내셨다면 바로 확인하겠습니다.',
  '언제쯤으로 적어 두면 좋을지 날짜만 답장 주시면 그때까지 기다리겠습니다. 이미 보내셨다면 바로 확인하겠습니다.',
]
export const feeNudge = (times: number): string => NUDGES[Math.max(0, times - 2) % NUDGES.length]

/** 여러 달 밀린 매달 돈은 날을 말하지 않는다 — '10월분 · 11월분' 을 '10월 25일 예정이었던' 이라고 하면 틀린 말이다(dueDate '') */
/** times: D-1133 몇 번 여쭈었나 — 한 번이면 언제쯤 될지만, 두 번이 넘으면 통화 · 걸리는 점을 돌아가며 여쭙는다(같은 글을 되풀이하지 않는다) */
export function lateFeeAsk(label: string, amount: number | null, dueDate: string, times = 0): string {
  const what = `${label}${amount ? ` ${wonShortText(amount)}` : ''}`
  if (times >= 2) return `${what} 건으로 연락드립니다${dueDate ? `(예정일은 ${friendlyDate(dueDate)}이었습니다)` : ''}. ${feeNudge(times)}`
  if (times === 1) return `${what} 건으로 다시 연락드립니다${dueDate ? `(예정일은 ${friendlyDate(dueDate)}이었습니다)` : ''}. 사정이 있으시면 언제쯤 가능하실지만 알려 주셔도 괜찮습니다. 이미 보내셨다면 바로 확인하겠습니다.`
  return `${dueDate ? `${friendlyDate(dueDate)} 입금 예정이었던 ` : ''}${what} 건이 아직 확인되지 않아 연락드립니다. 혹시 이미 보내셨다면 알려 주세요. 바로 확인해 보겠습니다.`
}
