/** D-1007 약속 글 읽기 — 이름(시각을 뗀 글) · 대표님을 뵙는 약속인지 · 통화 약속인지(결과 창 · 말로 하는 길이 같이 쓴다) */
import type { ClientOpsRecord } from '../types/clientOps'
import { splitNextTime } from './clientOpsNextAction'
import { apptDue } from './apptDue'
import { HELLO_NEXT_ACTION, isFirstCall } from './leftWords'
import { MEET_NOTICE_SKIP, MEET_NOTICE_WORDS } from './noticeShape'
import { salesStageOf } from './salesPipeline'

/**
 * 약속 이름 — 시각을 뗀 글('중간 점검 방문 · 오후 2시' → '중간 점검 방문').
 * D-1014 상담 신청의 첫 할 일('상담 신청 — 연락드리기')은 '첫 통화' — 결과 글 · 옮긴 약속이 '연락드리기를 했다고' 로 남지 않게.
 */
export const apptName = (text: string): string => {
  const base = splitNextTime(text).base.trim() || text.trim()
  return base === HELLO_NEXT_ACTION ? '첫 통화' : base || '약속'
}
/** 대표님을 뵙는 약속인가(혼자 하는 일 '견적서 보내기 · 미팅 준비' 는 아니다) — 보낼 안내의 미팅 안내와 같은 낱말 */
export const isMeetingAppt = (text: string): boolean => MEET_NOTICE_WORDS.test(text) && !MEET_NOTICE_SKIP.test(text)
/** 통화 약속인가 — '전화 상담 · 통화 미팅' 도 통화다('통화했어' 로 닫힌다) */
export const isCallAppt = (text: string): boolean => /통화|전화(?!\s*번호)|(?:^|\s)콜(?:백)?(?=\s|$)/.test(text) && (!isMeetingAppt(text) || /(?:통화|전화)(?:로)?\s*(?:상담|미팅|회의|면담)/.test(text))
/** D-1043 무엇을 하러 가는 약속인가 — visit 찾아감 · mine 고객이 오심 · remote 화상 · 통화 · task 혼자 하는 일 */
/** D-1112 만나는 약속이면 그 업체 미팅 준비로(계약한 고객도) — 아니면 '' */
export const meetPrepPath = (clientId: string, title: string, /** 끝난 고객이면 계약 전 미팅 화면이 열린다 — 업체 화면으로 */ closed = false): string => (!closed && isMeetingAppt(title) ? `/sales/meeting?client=${encodeURIComponent(clientId)}` : '')

export type GoKind = 'visit' | 'mine' | 'remote' | 'task'
const REMOTE = /화상|온라인|비대면|줌\s*(?:미팅|회의|상담)|구글\s*미트|팀즈|\b(?:zoom|meet)\b/i
const COMES = /내방|(?:저희|우리|제)\s*사무실|사무실(?:로|에)\s*(?:오|방문)/
export function goKindOf(text: string): GoKind {
  if (isCallAppt(text) || REMOTE.test(text)) return 'remote'
  if (!isMeetingAppt(text)) return 'task'
  return COMES.test(text) ? 'mine' : 'visit'
}
/** 이 약속에만 적은 만나는 곳 — 날이 바뀌었거나, 같은 날이어도 꼴이 바뀌었으면(방문 → 전화 상담) 그 약속의 곳이 아니다 */
export const typedPlaceOf = (r: Pick<ClientOpsRecord, 'nextAction' | 'nextActionDueDate' | 'apptGo'>): string =>
  r.apptGo?.place && r.apptGo.date === r.nextActionDueDate && (!r.apptGo.kind || r.apptGo.kind === goKindOf(r.nextAction)) ? r.apptGo.place : ''

/**
 * D-1015 그 업체를 만나는 약속이라고 한 말인가 — 만남 낱말로 끝나고('첫 미팅 · 본사 방문') 다른 일이 섞이지 않은 글만.
 * '상담 전화 · 제안서 검토 · 방문 일정 확인 · 상담료 입금 확인 · 세무사 미팅' 도 만남 낱말이 들어 있지만 대표님을 뵙는 약속이 아니다.
 */
export const NOT_VISIT =
  /통화|전화|콜|문자|확인|검토|공유|입금|취소|고민|준비|자료|정리|연락|세무|은행|노무|법무|회계|보험사|공단|관공서|내부|팀\s*회의|직원|보증|기금|기보|신보|재단|소진공|중진공|진흥원|경쟁사|거래처|협력사|납품처|건물주|변호사|변리사|관세사|세관|구청|시청|군청|주민\s*센터|행정\s*복지|투자사|투자자|바이어|가족|병원|경쟁\s*업체/
export const isPlainMeet = (name: string): boolean => /(?:미팅|방문|상담|면담|만남|회의)\s*(?:예정|약속|일정|하기)?$/.test(name.trim()) && !NOT_VISIT.test(name) && isMeetingAppt(name)

/** 방금 기록한 n차 미팅이 바로 그 '다음 약속' 인가 — 다른 차수 · 아직 안 온 날 · 오늘이지만 그 시각 전 · 만나는 약속이 아닌 것은 그대로 둔다 */
export function closesByMeeting(record: { nextAction: string; nextActionDueDate: string }, roundNo: number, today: string, nowMin = 24 * 60): boolean {
  const nth = Number(/([1-9])\s*차/.exec(record.nextAction)?.[1] ?? roundNo)
  return !!apptDue(record.nextActionDueDate, record.nextAction, today, nowMin) && nth === roundNo && isMeetingAppt(record.nextAction)
}

/**
 * D-1014 잠재 고객과 만날 날을 잡았나 — 그러면 영업 단계를 '1차 미팅 예정' 으로 옮길지 묻는다.
 * 예전에는 글이 '1차 미팅' 일 때만 물어, 통화에서 '화요일 2시에 찾아뵙기로'(→ '방문') 라고 적으면 보드에는 여전히 '잠재 고객' 이었다.
 * 통화 약속 · 혼자 하는 일('제안서 보내기') · 2차 미팅은 아니다.
 */
export function suggestsFirstMeeting(record: ClientOpsRecord, text: string, date: string): boolean {
  if (salesStageOf(record) !== 'lead' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const name = apptName(text)
  return !isFirstCall(name) && !/[2-9]\s*차/.test(name) && isPlainMeet(name)
}
