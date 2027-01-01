/**
 * 미팅 준비 — '이야기할 지원사업' (D-143).
 * 이 회사 지역 · 업력 · 업종에 맞는 접수 중 공고를 미팅에서 꺼낼 거리로. 계약 전 잠재고객에게 연락할 이유가 된다.
 * 공고는 같은 저장소(기업마당 하루 한 번 + 직접 넣은 공고)를 쓴다.
 * D-1095 아직 접수 전인 사업(미리 준비할 사업)도 그 아래에.
 */
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Disclosure } from '../ui/primitives'
import { useToast } from '../ui/toastContext'
import { matchesFor } from '../../services/grants/grantMatch'
import { sentAt } from '../../services/grants/grantStore'
import { grantClients } from '../../services/grants/grantView'
import type { ClientOpsRecord } from '../../types/clientOps'
import { ClientGrantPanel } from './GrantSheets'
import { SeasonForClient } from './SeasonGrants'
import { seasonBeside } from '../../services/grants/season'
import { useCustomerAudience } from '../../config/customerAudience'
import { useGrantActions, useGrantData } from './useGrants'

export function MeetingGrantTalk({ workspaceId, record, today }: { workspaceId: string | null; record: ClientOpsRecord; today: string }) {
  const navigate = useNavigate()
  const { showToast } = useToast()
  const { notices, sent, setSent, linkOf } = useGrantData(workspaceId)
  const actions = useGrantActions({ workspaceId, setSent, linkOf, toast: showToast })
  const client = useMemo(() => grantClients([record], today)[0] ?? null, [record, today])
  const targeted = useMemo(() => (client ? matchesFor(notices, client.profile, today).filter((m) => m.verdict !== 'general') : []), [client, notices, today])
  // D-1095 아직 접수 전인 사업도 이야깃거리다 — 받아 온 공고에 맞는 것이 없어도
  const soon = useMemo(() => (client ? seasonBeside(record, notices, targeted, today).length : 0), [client, record, notices, targeted, today])
  // 지원사업은 구독 고객에게 닫힌 기능이다 — 받아 온 공고가 비어도 표의 사업이 새어 나오지 않게
  const closed = useCustomerAudience()
  if (closed || !client || (targeted.length === 0 && soon === 0)) return null
  const fit = targeted.filter((m) => m.verdict === 'fit').length
  return (
    <div data-testid="meeting-grants">
      <Disclosure title="이야기할 지원사업" hint={`${targeted.length ? `이 회사 조건에 맞음 ${fit}건${targeted.length > fit ? ` · 확인 필요 ${targeted.length - fit}건` : ''}` : `미리 준비할 사업 ${soon}개`} — 미팅에서 꺼낼 거리`}>
        {targeted.length > 0 && <ClientGrantPanel
          client={client}
          matches={targeted}
          compact={5}
          sentOf={(nid) => sentAt(sent, record.id, nid)}
          linked={linkOf(record.id) !== null}
          onCopyAll={() => void actions.copyAll(client, targeted)}
          onCopyLink={actions.copyLink ? () => void actions.copyLink?.(client) : undefined}
          onPortal={() => void actions.toPortal(client, targeted)}
          onPick={() => navigate(`/grants?view=clients&client=${record.id}`)}
        />}
        <SeasonForClient client={client} notices={notices} skip={targeted} today={today} sentOf={(nid) => sentAt(sent, record.id, nid)} onCopy={(m) => void actions.copyNotice(client, m)} />
      </Disclosure>
    </div>
  )
}
