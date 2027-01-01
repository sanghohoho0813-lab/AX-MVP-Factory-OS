/**
 * D-1108 미팅 준비 › 직원 수에 따라 챙길 것 — 곧 넘는 문턱과 지금 해당되는 것만, 만나서 그대로 읽을 말로. 접힌 한 줄(없으면 아무것도 그리지 않는다).
 * [이미 챙기고 계세요] 를 누르면 그 이야기는 다시 꺼내지 않는다(대본 · 보낼 안내도 같이).
 */
import { useState } from 'react'
import { Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { staffDoors, staffKey, staffTalk, withStaffKnown, type StaffLine } from '../../services/staffSteps'
import { nowIso } from '../../lib/appClock'
import { copyText } from '../../lib/copyText'
import { Button } from '../ui/Button'
import { Disclosure } from '../ui/primitives'
import { useToast } from '../ui/toastContext'

export default function MeetingStaff({ record, today, onSave }: { record: ClientOpsRecord; today: string; onSave: (next: ClientOpsRecord, msg: string) => Promise<boolean> }) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState<StaffLine | null>(null)
  const talk = staffTalk(record, today)
  const doors = staffDoors(record)
  if (!talk.length && !doors.length) return null
  const say = [...new Set(talk.map((t) => t.name))].join(' · ')
  return (
    <div data-testid="prep-staff">
      <Disclosure title="직원 수에 따라 챙길 것" hint={say || '나만 보기'}>
        <ul className="flex flex-col gap-3">
          {talk.map((t) => (
            <li key={t.at} data-testid="prep-staff-line" data-at={t.at} className="flex flex-col items-start gap-1">
              <p className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">{t.say}</p>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() =>
                  void (async () => {
                    setBusy(t.at)
                    try {
                      await onSave(withStaffKnown(record, t.at, nowIso()), `${t.name} — 이미 챙기고 계신 것으로 적었어요`)
                    } finally {
                      setBusy(null)
                    }
                  })()
                }
                className="tap t-sub min-h-10 font-semibold text-brand-700 underline decoration-slate-300 underline-offset-4 hover:decoration-current"
                data-testid="prep-staff-known"
                data-key={staffKey(t.at)}
              >
                이미 챙기고 계세요
              </button>
            </li>
          ))}
        </ul>
        {doors.map((d) => (
          <p key={d} className="t-sub mt-2 break-keep text-slate-700" data-testid="prep-staff-door">
            <span className="font-semibold text-slate-500">나만 보기</span> {d}
          </p>
        ))}
        {talk.length > 0 && (
          <Button size="sm" variant="secondary" className="mt-3" data-testid="prep-staff-copy" onClick={async () => showToast((await copyText(talk.map((t) => `· ${t.say}`).join('\n'))) ? '복사했어요 — 메모에 붙여 넣으세요' : '복사하지 못했어요 — 다시 눌러 주세요')}>
            <Copy aria-hidden="true" className="size-4" />
            할 말 복사
          </Button>
        )}
      </Disclosure>
    </div>
  )
}
