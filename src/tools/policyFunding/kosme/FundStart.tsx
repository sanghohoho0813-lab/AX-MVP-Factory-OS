/**
 * D-1080 맞는 자금 → [신청 준비] — 누르면 그 업체에 신청 건 하나(신청하는 날 · 낼 서류)가 생기고, 그 뒤는 업체 화면 '신청' 탭이 잇는다.
 * 같은 기관에 이미 진행 중인 건이 있으면 단추 대신 지금 어디까지인지 한 줄. 업체 없이 연 화면에는 아무것도 그리지 않는다.
 */
import { Fragment, useState } from 'react'
import { Link } from 'react-router-dom'
import { useToolClient } from '../../shared/toolClientContext'
import { useToast } from '../../../components/ui/toastContext'
import { Button } from '../../../components/ui/Button'
import { todayLocalDate } from '../../../lib/appClock'
import { errorText } from '../../../lib/errorText'
import { josa } from '../../../lib/josa'
import type { ClientOpsRecord } from '../../../types/clientOps'
import { editClient } from '../../../services/clientOpsService'
import { fundSayName } from '../../../services/fundDay'
import { runningFund, withFundApplication, withoutFundApplication, type FundOrg, type FundPick } from '../../../services/fundApply'
import { applyRunText } from '../../../services/grants/grantApply'

export const fundTabPath = (clientId: string): string => `/ops/clients/${encodeURIComponent(clientId)}?tab=funding`

export function useFundStart(onSaved?: (record: ClientOpsRecord) => void) {
  const { workspaceId, replaceClient } = useToolClient()
  const { showToast } = useToast()
  const [busy, setBusy] = useState('')
  const keep = (record: ClientOpsRecord) => {
    replaceClient(record)
    onSaved?.(record)
  }
  const start = async (client: ClientOpsRecord, pick: FundPick) => {
    if (busy) return
    setBusy(client.id)
    try {
      let made: ReturnType<typeof withFundApplication> = null
      const saved = await editClient(workspaceId, client.id, (fresh) => {
        made = withFundApplication(fresh, pick, todayLocalDate())
        return made && made.record !== fresh ? made.record : null
      })
      keep(saved)
      const got = made as ReturnType<typeof withFundApplication>
      if (!got) return showToast('올해 공고로는 신청 준비를 만들 수 없어요')
      const name = fundSayName(got.app)
      if (!got.created) return showToast(`이미 ${name} 신청 건이 있어요`)
      showToast(`${client.companyName} — ${josa(name, '을/를')} 신청 준비에 넣었어요`, {
        label: '되돌리기',
        onClick: () =>
          void editClient(workspaceId, client.id, (fresh) => {
            const back = withoutFundApplication(fresh, got.app.id)
            return back === fresh ? null : back
          }).then(
            (r) => {
              keep(r)
              showToast(r.fundingApplications.some((a) => a.id === got.app.id) ? '그 사이 진행한 것이 있어 그대로 두었어요' : '되돌렸어요')
            },
            (cause: unknown) => showToast(errorText(cause, '되돌리지 못했어요 — 잠시 뒤 다시 눌러 주세요')),
          ),
      })
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했어요 — 잠시 뒤 다시 눌러 주세요'))
    } finally {
      setBusy('')
    }
  }
  return { start, busy }
}

/** 카드 안의 주 단추 또는 지금 상태 한 줄 — first = 먼저 말할 자금(없으면 단추 0) */
export function FundStartRow({ org, client, first }: { org: FundOrg; client: ClientOpsRecord | null; first: { key: string; name: string } | null }) {
  const { start, busy } = useFundStart()
  if (!client) return null
  const today = todayLocalDate()
  const now = runningFund(client, org)
  if (now?.docs || now?.status === 'submitted' || now?.status === 'reviewing')
    return (
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5" data-testid={`${org}-running`}>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-keep text-slate-900">{fundSayName(now)}</span>
          <span className="block text-sm break-keep text-slate-600" data-testid={`${org}-running-text`}>
            {applyRunText(client, now, today)
              .split(' · ')
              .map((x, i) => (
                <Fragment key={x}>
                  {i ? ' · ' : ''}
                  <span className="whitespace-nowrap">{x}</span>
                </Fragment>
              ))}
          </span>
        </span>
        <Link to={fundTabPath(client.id)} className="tap inline-flex min-h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800" data-testid={`${org}-running-open`}>
          신청 건 보기
        </Link>
      </div>
    )
  if (!first) return null
  return (
    <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <Button onClick={() => void start(client, { org, key: first.key })} disabled={!!busy} data-testid={`${org}-start`}>
        {busy ? '넣는 중…' : '신청 준비 시작'}
      </Button>
      <span className="text-sm break-keep text-slate-600">{first.name} — 신청하는 날과 낼 서류를 챙겨요</span>
    </div>
  )
}
