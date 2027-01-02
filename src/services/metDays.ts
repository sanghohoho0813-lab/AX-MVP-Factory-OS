/**
 * 이 고객과 만난 날 — 업무 일기 · 약속 결과 · 끝낸 '정기 방문' 할 일을 한 기준으로 읽는다(D-1112 · D-1113).
 * 안부 줄('석 달마다 뵙기로 했어요') · 만나기 전 한 장('지난 만남 뒤 한 일')이 같이 쓴다 — 한쪽에서는 만났다 하고 한쪽에서는 안 만났다 하지 않게.
 * 세무사 · 은행 · 기관과 만난 것, 우리끼리 한 회의는 이 고객을 만난 것이 아니다. 규칙 글이다(AI 아님).
 */
import type { ClientOpsRecord } from '../types/clientOps'
import type { JournalEntry } from '../types/bridge'
import { localDateOf } from '../lib/appClock'
import { APPT_DONE_KEY } from './apptDue'
import { isCallAppt, isMeetingAppt } from './apptKind'
import { contactRead } from './contactLine'

const DAY = /^\d{4}-\d{2}-\d{2}$/
const dayOf = (v: string | null | undefined): string => (!v ? '' : DAY.test(v) ? v : localDateOf(v))

/** 이 고객이 아닌 상대 · 자리 */
const OTHERS =
  /세무사|세무서|세무\s*법인|회계사|회계\s*법인|노무사|법무사|변호사|변리사|관세사|(?:노무|법무|특허|관세)\s*법인|(?:법률|특허|노무|법무)\s*사무소|감정\s*평가|은행|보증\s*재단|공단|관공서|신보|기보|소진공|중진공|센터|구청|시청|군청|도청|협회|진흥원|진흥공단|재단|주무관|심사역|심사관|건물주|소개자|영업자|박람회|경쟁사|협력사|거래처|내부|사내|팀\s*회의|우리\s*팀|직원\s*(?:회의|미팅|면담)/
const MEET_WORD = /미팅|상담|방문|만남|만나|만났|회의|뵙|뵀|뵈|면담|실사|찾아/

/** 대표님과 같이 있었다 — '대표님 모시고 신보 방문 · 대표님과 은행 미팅' 은 다른 상대가 적혀 있어도 이 고객을 만난 것이다 */
const HIM = '(?<other>거래처|협력사|협력\\s*업체|타사|소개받은|다른\\s*(?:회사|업체))?\\s*대표(?:님|자님)'
const WITH_HIM = new RegExp(`${HIM}(?:(?:과|와|이랑|랑|하고)\\s|(?:을|를)?\\s*(?:같이|함께|모시고|만나|만났|만남|뵙|뵀|뵈|뵘|미팅|방문|면담|상담))`)
const MEAL = new RegExp(`${HIM}.{0,8}(?:식사|밥|커피|(?:점심|저녁)\\s*(?:먹|함|같이))`)
const withHim = (re: RegExp, text: string): boolean => {
  const m = re.exec(text)
  return !!m && !m.groups?.other
}
/** 만난 것을 지난 말로 적은 글 — 만나서 할 일을 적은 것('만나서 드릴 자료')은 아니다 */
const SEEN = /만나(?:서(?!\s*(?:드릴|할|여쭐|말씀드릴|보여\s*드릴))|고|뵙고|뵈)|만났|뵀|뵙고|뵘|뵈었/
/** 앞으로 만나기로 한 말 — 이것만 있으면 아직 안 만났다('다음 주 미팅하기로 함') */
const AHEAD = /(?:다음\s*(?:주|달)|내일|모레|[월화수목금토일]요일|\d{1,2}\s*[/월]\s*\d{1,2}일?)?(?:에)?\s*(?:다시|또)?\s*(?:미팅|방문|상담|면담|회의|만나|뵙|찾아뵙|찾아가)(?:을|를)?\s*(?:하|드리|가|보)?기로\s*(?:함|했\S*|하심|하셨\S*|약속\S*)?/g
const CALLED = /(?:상담|미팅|회의|면담)\s*(?:통화|전화)/
/** 만나는 약속 · 만난 기록의 글인가 */
const isVisit = (text: string): boolean => (isMeetingAppt(text) || withHim(MEAL, text)) && !isCallAppt(text) && !CALLED.test(text)

/** 만난 상대가 이 고객인가 — 만남 말 앞에 다른 상대가 적혀 있으면 아니다('세무사 미팅 · 신보 방문'). '대표님 미팅 — 은행 이야기' 는 만난 것이다 */
export function metThem(name: string): boolean {
  if (withHim(WITH_HIM, name) || withHim(MEAL, name)) return true
  const at = name.search(MEET_WORD)
  return !OTHERS.test(at > 0 ? name.slice(0, at + 2) : name)
}

/** 이 줄이 만난 기록이면 만난 날 · 적은 이름, 아니면 null */
export function metOf(e: Pick<JournalEntry, 'content' | 'serviceKey' | 'entryType' | 'entryDate' | 'completed' | 'completedAt'>): { on: string; name: string } | null {
  if (e.serviceKey === 'personal') return null
  const head = e.content.split('\n')[0].trim()
  if (e.serviceKey === APPT_DONE_KEY) {
    const name = head.replace(/\s*—\s*했어요.*$/, '').trim()
    return isVisit(name) ? { on: dayOf(e.entryDate), name } : null
  }
  if ((e.serviceKey ?? '').startsWith('pitch:') || e.entryType === 'call') return null
  const todo = e.entryType === 'follow_up'
  if (todo && !e.completed) return null
  if (todo) return isVisit(head) && contactRead(head, { todo }) === 'talked' ? { on: dayOf(e.completedAt) || dayOf(e.entryDate), name: head } : null
  const said = head.replace(AHEAD, ' ')
  const seen = (SEEN.test(said) && !CALLED.test(said) && !isCallAppt(said)) || withHim(MEAL, said)
  const read = contactRead(said)
  if (read === 'tried' || (!seen && !(isVisit(said) && read === 'talked'))) return null
  return { on: dayOf(e.entryDate), name: head }
}

/** 마지막으로 만난 날(오늘까지) — 미팅 기록 · '했어요' 로 닫은 만나는 약속 · 업무 일기. meets 는 업무 일기에서 읽은 만난 날들 */
export function lastMetOn(record: Pick<ClientOpsRecord, 'sales' | 'activity'>, today: string, meets: readonly { on: string; name: string }[] = []): string {
  const days = (record.sales?.meetings ?? []).filter((m) => !m.name || (isVisit(m.name) && metThem(m.name))).map((m) => dayOf(m.at))
  for (const a of record.activity) {
    const m = a.kind === 'appt' ? /^약속 · (\d{1,2})\/(\d{1,2}) (.+) — 했어요$/.exec(a.text) : null
    const at = m ? dayOf(a.at) : ''
    if (!m || !at || !isVisit(m[3]) || !metThem(m[3])) continue
    const day = `${at.slice(0, 4)}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
    // 해가 바뀐 뒤에 적은 지난해 약속
    days.push(day > at ? `${Number(at.slice(0, 4)) - 1}${day.slice(4)}` : day)
  }
  for (const m of meets) if (metThem(m.name)) days.push(m.on)
  return days.filter((d) => DAY.test(d) && d <= today).sort().at(-1) ?? ''
}
