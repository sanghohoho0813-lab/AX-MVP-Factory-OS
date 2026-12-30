/**
 * D-1015 말로 넣은 미팅 할 일 → 그 업체의 '다음 약속'.
 *
 * 예전에는 '새봄푸드 화요일 오후 2시 첫 미팅 잡아 줘' 라고 하면 할 일 한 줄만 생겼다. 업체 화면의 다음 약속은 '상담 신청 — 연락드리기' 그대로라
 * 약속 전날 안내 문구 · 미팅 준비 단추 · 지난 뒤 [결과 남기기] · 보드의 '1차 미팅 예정' 이 하나도 따라오지 않았다.
 *  - 저절로 바꾸지 않는다 — 넣은 판에서 [다음 약속으로] 한 번(할 일을 다음 약속으로 옮긴다 · 두 벌 남기지 않는다)
 *  - 업체에 이미 적어 둔 다음 약속 · 다음 할 일이 있으면 묻지 않는다(비었거나 상담 신청의 첫 연락일 때만)
 *  - 하루 한 번 하는 약속만(매일 · 매주 반복 · 지난 날 · 혼자 하는 일은 아니다)
 *  - 약속 글은 전날 안내 문구로 고객에게 나간다 — 만남 이름만으로 떨어지는 글('첫 미팅 · 본사 방문')만 옮긴다.
 *    '방문 (퇴직금 얘기 꺼내기) · 방문해서 정책자금 제안하기' 처럼 내 메모가 섞인 할 일은 그대로 할 일로 둔다
 *  - 알려 달라고 한 할 일('1시간 전에 알려 줘')은 옮기지 않는다(그 알림이 할 일에 달려 있다)
 * 순수 함수.
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import type { TodoCommandItem } from './todoCommand'
import { NOT_VISIT, isPlainMeet, suggestsFirstMeeting } from '../apptKind'
import { companyKey } from '../clientMatch'
import { joinNextTime, withNextAction } from '../clientOpsNextAction'
import { isFirstCall } from '../leftWords'

/** 글 맨 앞 시각 — '오후 2시 반 …' · '오후 2시~3시 …' 는 시작 시각만 */
const LEAD_TIME = /^((?:오전|오후|아침|저녁|낮|밤|새벽)\s*)?(\d{1,2})\s*시(?:\s*(반|\d{1,2}\s*분))?(?:\s*[~∼–-]\s*(?:(?:오전|오후|저녁|낮|밤)\s*)?\d{1,2}\s*시(?:\s*(?:반|\d{1,2}\s*분))?)?\s+/

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** 누구와 · 얼마 동안 — 약속 이름이 아니다('강하람 대표님과 · 대표님이랑 · 1시간 동안') */
const TITLE = '(?:대표(?:이사)?|사장|이사|부장|과장|차장|실장|팀장|담당자?)'
const WITH = '(?:과|와|이랑|랑|하고|의)?(?=\\s|$)'
const WITH_WHO = new RegExp(`(?:^|\\s)${TITLE}님?\\s*${WITH}`, 'g')
/** 그 업체 사람의 이름만 뗀다 — '박철수 이사 미팅' 이 다른 회사 사람일 수 있으니 모르는 이름이 앞에 있으면 옮기지 않는다 */
const nameOf = (v: string | undefined): string => (/^[가-힣]{2,4}/.exec((v ?? '').replace(/\s+/g, ' ').trim())?.[0] ?? '').replace(/(?:대표|사장|이사|부장|과장|차장|실장|팀장)$/, '')
const HOW_LONG = /(?:^|\s)(?:약\s*)?(?:\d{1,2}|한|두|세)\s*(?:시간(?:\s*반)?|분)(?:\s*동안|\s*정도)?(?=\s|$)/g
/** 장소 — '성수동에서 · 강남역 카페 · 공장 · 3층 사무실'. '김동 · 홍길동 미팅' 처럼 이름일 수 있는 말만으로는 장소로 보지 않는다 */
const PLACE = '(?:(?:[가-힣A-Za-z0-9]{1,8}(?:동|구|시|군|역|점|층|호|로|길)\\s*)?[가-힣A-Za-z0-9]{0,8}(?:공장|사무실|사무소|본사|지사|현장|카페|센터|빌딩|타워|본점|지점)|\\d+\\s*(?:층|호))(?:에서)?|[가-힣A-Za-z0-9]{1,8}(?:동|구|시|군|역|점)에서'
/** 만남 이름 앞에 올 수 있는 말 — 차수 · 갈래 · 장소 */
const LABEL = new RegExp(`^(?:(?:첫|\\d\\s*차|두\\s*번째|세\\s*번째|정기|중간|추가|재|클로징|계약|제안|점검|현장|화상|줌|온라인|대면|오찬|점심|저녁|${PLACE})\\s*){0,3}(?:미팅|방문|상담|면담|만남|회의)(?:\\s*(?:미팅|방문|상담|면담|회의))?$`)

/** 할 일 글 → 다음 약속 글('오후 2시 새봄푸드 첫 미팅' → '첫 미팅 · 오후 2시') — 만남 이름으로 떨어지지 않으면 '' */
export function apptTextOf(content: string, companyName: string, people: readonly (string | undefined)[] = []): string {
  const t = content.replace(/\s+/g, ' ').trim()
  const m = LEAD_TIME.exec(t)
  const time = m ? `${m[1] ? `${m[1].trim()} ` : ''}${m[2]}시${m[3] ? ` ${m[3].replace(/\s/g, '')}` : ''}` : ''
  let base = m ? t.slice(m[0].length) : t
  for (const name of [companyName.trim(), companyKey(companyName)].filter((n) => n.length > 1))
    base = base.replace(new RegExp(`(?:\\(주\\)|㈜|주식회사)?\\s*${escape(name)}\\s*(?:\\(주\\)|㈜)?(?:에서|에|이랑|랑|과|와|의)?(?=\\s|$)`, 'i'), ' ')
  // 남의 약속('세무사님과 미팅 · 거래처 방문')은 이름을 떼기 전에 본다
  if (NOT_VISIT.test(base)) return ''
  for (const who of [...new Set(people.map(nameOf))].filter((n) => n.length > 1)) base = base.replace(new RegExp(`(?:^|\\s)${escape(who)}(?=\\s*(?:${TITLE}|님|씨))(?:\\s*(?:님|씨)\\s*${WITH})?`, 'g'), ' ')
  base = base.replace(WITH_WHO, ' ').replace(HOW_LONG, ' ').replace(/\s+/g, ' ').trim()
  return LABEL.test(base) ? joinNextTime(base, time) : ''
}

/** 넣은 할 일을 그 업체의 다음 약속으로 옮길 수 있나 — 옮길 글 · 날(아니면 null) */
export function apptOfTodo(
  item: Pick<TodoCommandItem, 'content' | 'date' | 'daily' | 'kind' | 'clientId' | 'repeat' | 'remind'>,
  record: (Pick<ClientOpsRecord, 'companyName' | 'nextAction' | 'archivedAt'> & Partial<Pick<ClientOpsRecord, 'representativeName' | 'contactName'>>) | undefined | null,
  today: string,
): { text: string; date: string } | null {
  if (!record || record.archivedAt || item.kind !== 'work' || !item.clientId || item.daily || item.repeat || item.remind) return null
  if (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || item.date < today) return null
  const had = (record.nextAction ?? '').trim()
  if (had && !isFirstCall(had)) return null
  const text = apptTextOf(item.content, record.companyName, [record.representativeName, record.contactName])
  return text && isPlainMeet(text.split(' · ')[0]) ? { text, date: item.date } : null
}

/** D-1063 만나는 약속인데 업체에 이미 다른 다음 약속이 있어 못 옮기는 줄 — 그 약속(글 · 날). 아니면 null */
export function apptInTheWay(
  item: Parameters<typeof apptOfTodo>[0],
  record: Parameters<typeof apptOfTodo>[1] & Partial<Pick<ClientOpsRecord, 'nextActionDueDate'>> | undefined | null,
  today: string,
): { text: string; date: string } | null {
  const had = (record?.nextAction ?? '').trim()
  if (!record || !had || isFirstCall(had)) return null
  return apptOfTodo(item, { ...record, nextAction: '' }, today) ? { text: had, date: record.nextActionDueDate ?? '' } : null
}

/** 다음 약속으로 — 잠재 고객이면 '1차 미팅 예정' 으로(업체 화면에서 적을 때와 같은 규칙) · 그 사이 약속이 생겼으면 null */
export function withTodoAppt(record: ClientOpsRecord, appt: { text: string; date: string }, at: string): ClientOpsRecord | null {
  const had = (record.nextAction ?? '').trim()
  if (had && !isFirstCall(had)) return null
  return withNextAction(record, appt.text, appt.date, { moveToM1: suggestsFirstMeeting(record, appt.text, appt.date), at })
}
