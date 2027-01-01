/**
 * D-1110 미팅 준비 › 끊기기 전에 챙길 인증 · 특허 — 곧 다시 신청할 것 · 연차료 · 날짜를 모르는 것만, 만나서 그대로 읽을 말로. 접힌 한 줄(없으면 아무것도 그리지 않는다).
 */
import { Copy } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { ClientOpsRecord } from '../../types/clientOps'
import { keepTalk } from '../../services/keepRights'
import { copyText } from '../../lib/copyText'
import { Button } from '../ui/Button'
import { Disclosure } from '../ui/primitives'
import { useToast } from '../ui/toastContext'

export default function MeetingKeep({ record, today }: { record: ClientOpsRecord; today: string }) {
  const { showToast } = useToast()
  const say = keepTalk(record, today)
  if (!say.length) return null
  return (
    <div data-testid="prep-keep">
      <Disclosure title="끊기기 전에 챙길 인증 · 특허" hint="여쭤볼 말">
        <ul className="flex flex-col gap-2">
          {say.map((t) => (
            <li key={t} data-testid="prep-keep-line" className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" variant="secondary" data-testid="prep-keep-copy" onClick={async () => showToast((await copyText(say.map((t) => `· ${t}`).join('\n'))) ? '복사했어요 — 메모에 붙여 넣으세요' : '복사하지 못했어요 — 다시 눌러 주세요')}>
            <Copy aria-hidden="true" className="size-4" />
            할 말 복사
          </Button>
          <Link to={`/ops/clients/${encodeURIComponent(record.id)}?keep=1`} data-testid="prep-keep-open" className="tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 underline decoration-slate-300 underline-offset-4 hover:decoration-current">
            날짜 적기
          </Link>
        </div>
      </Disclosure>
    </div>
  )
}
