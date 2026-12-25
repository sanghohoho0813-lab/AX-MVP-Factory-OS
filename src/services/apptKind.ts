/** D-1007 약속 글 읽기 — 이름(시각을 뗀 글) · 대표님을 뵙는 약속인지 · 통화 약속인지(결과 창 · 말로 하는 길이 같이 쓴다) */
import { splitNextTime } from './clientOpsNextAction'
import { apptDue } from './apptDue'
import { MEET_NOTICE_SKIP, MEET_NOTICE_WORDS } from './outbound'

/** 약속 이름 — 시각을 뗀 글('중간 점검 방문 · 오후 2시' → '중간 점검 방문') */
export const apptName = (text: string): string => splitNextTime(text).base.trim() || text.trim() || '약속'
/** 대표님을 뵙는 약속인가(혼자 하는 일 '견적서 보내기 · 미팅 준비' 는 아니다) — 보낼 안내의 미팅 안내와 같은 낱말 */
export const isMeetingAppt = (text: string): boolean => MEET_NOTICE_WORDS.test(text) && !MEET_NOTICE_SKIP.test(text)
/** 통화 약속인가 — '전화 상담 · 통화 미팅' 도 통화다('통화했어' 로 닫힌다) */
export const isCallAppt = (text: string): boolean => /통화|전화|콜/.test(text) && (!isMeetingAppt(text) || /(?:통화|전화)(?:로)?\s*(?:상담|미팅|회의|면담)/.test(text))

/** 방금 기록한 n차 미팅이 바로 그 '다음 약속' 인가 — 다른 차수 · 아직 안 온 날 · 오늘이지만 그 시각 전 · 만나는 약속이 아닌 것은 그대로 둔다 */
export function closesByMeeting(record: { nextAction: string; nextActionDueDate: string }, roundNo: number, today: string, nowMin = 24 * 60): boolean {
  const nth = Number(/([1-9])\s*차/.exec(record.nextAction)?.[1] ?? roundNo)
  return !!apptDue(record.nextActionDueDate, record.nextAction, today, nowMin) && nth === roundNo && isMeetingAppt(record.nextAction)
}
