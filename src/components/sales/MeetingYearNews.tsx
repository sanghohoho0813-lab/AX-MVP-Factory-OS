/**
 * D-1087 미팅 준비 › 올해 달라진 것 — 이 회사에 해당되는 것만, 만나서 그대로 읽을 말로. 접힌 한 줄(없으면 아무것도 그리지 않는다).
 */
import { Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { talkNews } from '../../services/talkNews'
import { copyText } from '../../lib/copyText'
import { Button } from '../ui/Button'
import { Disclosure } from '../ui/primitives'
import { useToast } from '../ui/toastContext'

export default function MeetingYearNews({ record, today }: { record: ClientOpsRecord; today: string }) {
  const { showToast } = useToast()
  const news = talkNews(record, today)
  if (!news.length) return null
  return (
    <div data-testid="prep-news">
      <Disclosure title={`올해 달라진 것 ${news.length}가지`} hint={[...new Set(news.map((n) => n.name))].join(' · ')}>
        <ul className="flex flex-col gap-2">
          {news.map((n) => (
            <li key={n.id} data-testid="prep-news-line" data-id={n.id} className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">
              <span className="t-sub mr-1.5 font-semibold text-slate-500">{n.name}</span>
              {n.say}
            </li>
          ))}
        </ul>
        <Button
          size="sm"
          variant="secondary"
          className="mt-3"
          data-testid="prep-news-copy"
          onClick={async () => showToast((await copyText(news.map((n) => `· ${n.say}`).join('\n'))) ? '복사했어요 — 메모에 붙여 넣으세요' : '복사하지 못했어요 — 다시 눌러 주세요')}
        >
          <Copy aria-hidden="true" className="size-4" />
          할 말 복사
        </Button>
      </Disclosure>
    </div>
  )
}
