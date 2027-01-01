/**
 * D-1109 미팅 준비 › 이번 주주총회에서 정하실 것 — 총회 석 달 전부터, 만나서 그대로 읽을 말로. 접힌 한 줄(주식회사가 아니거나 철이 아니면 아무것도 그리지 않는다).
 */
import { Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useCustomerAudience } from '../../config/customerAudience'
import { agmInner, agmPlanOf, agmTalk } from '../../services/agm'
import { copyText } from '../../lib/copyText'
import { Button } from '../ui/Button'
import { Disclosure } from '../ui/primitives'
import { useToast } from '../ui/toastContext'

export default function MeetingAgm({ record, today }: { record: ClientOpsRecord; today: string }) {
  const { showToast } = useToast()
  const customer = useCustomerAudience()
  const say = agmTalk(record, today)
  const plan = say.length ? agmPlanOf(record, today) : null
  if (!plan) return null
  const inner = customer ? [] : agmInner(plan)
  return (
    <div data-testid="prep-agm">
      <Disclosure title={`${Number(plan.by.slice(5, 7))}월 주주총회에서 정하실 것`} hint={plan.officers?.some((o) => o.when !== 'after') ? '임원 임기 · 보수 · 배당' : '보수 · 배당'}>
        <ul className="flex flex-col gap-2">
          {say.map((t) => (
            <li key={t} data-testid="prep-agm-line" className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">
              {t}
            </li>
          ))}
        </ul>
        {inner.map((t) => (
          <p key={t} className="t-sub mt-2 break-keep text-slate-700" data-testid="prep-agm-inner">
            <span className="font-semibold text-slate-500">나만 보기</span> {t}
          </p>
        ))}
        <Button size="sm" variant="secondary" className="mt-3" data-testid="prep-agm-copy" onClick={async () => showToast((await copyText(say.map((t) => `· ${t}`).join('\n'))) ? '복사했어요 — 메모에 붙여 넣으세요' : '복사하지 못했어요 — 다시 눌러 주세요')}>
          <Copy aria-hidden="true" className="size-4" />
          할 말 복사
        </Button>
      </Disclosure>
    </div>
  )
}
