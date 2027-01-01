/**
 * D-1112 계약한 고객 미팅 준비 › 꺼내기 좋은 이야기 — 올해 달라진 것 · 주주총회 · 인증 · 직원 수를 접힌 한 줄로 모은다.
 * 첫 화면에는 '만나서 여쭐 것' 이 먼저 보이게. 안의 네 칸은 계약 전 미팅 준비와 같은 부품 그대로(이야기할 것이 없으면 그리지 않는다).
 */
import type { ClientOpsRecord } from '../../types/clientOps'
import { agmTalk } from '../../services/agm'
import { keepTalk } from '../../services/keepRights'
import { staffDoors, staffTalk } from '../../services/staffSteps'
import { talkNews } from '../../services/talkNews'
import { Disclosure } from '../ui/primitives'
import MeetingAgm from './MeetingAgm'
import MeetingKeep from './MeetingKeep'
import MeetingStaff from './MeetingStaff'
import MeetingYearNews from './MeetingYearNews'

export default function MeetingStories({ record, today, onSave }: { record: ClientOpsRecord; today: string; onSave: (next: ClientOpsRecord, msg: string) => Promise<boolean> }) {
  const names = [
    talkNews(record, today).length > 0 ? '올해 달라진 것' : '',
    agmTalk(record, today).length > 0 ? '주주총회' : '',
    keepTalk(record, today).length > 0 ? '인증 · 특허' : '',
    staffTalk(record, today).length > 0 || staffDoors(record).length > 0 ? '직원 수' : '',
  ].filter(Boolean)
  if (!names.length) return null
  return (
    <div data-testid="care-stories">
      <Disclosure title="꺼내기 좋은 이야기" hint={names.length > 1 ? `${names[0]} 등 ${names.length}가지` : names[0]}>
        <div className="flex flex-col gap-3">
          <MeetingYearNews record={record} today={today} />
          <MeetingAgm record={record} today={today} />
          <MeetingKeep record={record} today={today} />
          <MeetingStaff record={record} today={today} onSave={onSave} />
        </div>
      </Disclosure>
    </div>
  )
}
