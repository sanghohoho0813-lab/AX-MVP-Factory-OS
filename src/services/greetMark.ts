/**
 * D-1044 새해 · 명절 인사를 보낸 표시 — 기록 열쇠 'greet:<해>-<무엇>' 와 활동 기록 글 한 곳.
 *
 * 인사는 상담이 아니다: 계약 고객을 챙긴 것으로는 세지만(안부 챙길 목록에서 빠진다),
 * 제안에 대한 답을 기다리던 잠재고객까지 '연락했다' 로 바꾸면 다시 연락할 때를 놓친다 — recontact 는 며칠만 쉰다.
 * 다른 서비스를 들여오지 않는 파일이다(recontact · clientCare · greeting 이 같이 쓴다).
 */
export const GREET_PREFIX = 'greet:'
/**
 * law — D-1079 올해 달라진 것 안내(글은 services/yearNews). 인사는 아니지만 한 분씩 넘기며 보내는 길 · 며칠 쉬는 규칙이 같다
 * docs — D-1082 지난해 서류 부탁(글은 services/yearDocs). 보낸 표시는 서류함의 요청 기록에만 남는다
 * tax — D-1101 세금 신고 전 확인(글은 services/filingCheck). 열쇠의 해는 그 신고서가 다루는 해다(2026년분 → greet:2026-tax)
 * agm — D-1109 정기 주주총회 준비(글은 services/agm). 열쇠의 해는 결산한 해다(2026년 결산 → greet:2026-agm)
 */
export const GREET_WORD = { year: '새해 인사', seol: '설 인사', chuseok: '추석 인사', law: '올해 달라진 것 안내', docs: '지난해 서류 부탁', tax: '세금 신고 전 확인', agm: '주주총회 준비 안내' } as const
export type GreetKind = keyof typeof GREET_WORD

export const isGreetKey = (key: string): boolean => key.startsWith(GREET_PREFIX)
const LOG = new RegExp(`— (?:${Object.values(GREET_WORD).join('|')})$`)
/** 활동 기록 '고객에게 안내 보냄 — 새해 인사' */
export const isGreetLog = (text: string): boolean => LOG.test(text)

/** 마지막으로 인사를 보낸 날 */
export function greetedOn(notices: Readonly<Record<string, string>> | undefined): string {
  let last = ''
  for (const [k, v] of Object.entries(notices ?? {})) if (isGreetKey(k) && v > last) last = v
  return last
}
/** 'greet:2027-seol' → '설 인사' */
export const greetWordOf = (key: string): string => GREET_WORD[key.split('-').at(-1) as GreetKind] ?? '인사'
