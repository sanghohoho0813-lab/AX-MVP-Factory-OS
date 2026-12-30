/**
 * D-239 업체 상세 머리줄의 AI 도우미 — 어느 탭에 있든 이 업체 한 장 요약 · 다음 할 일 · 미팅 질문 · 제안 순서.
 * (맞춤 추천 탭 위에도 같은 질문 띠가 있다 — 지난 답은 같은 자리에 모인다)
 */
import { Suspense, lazy, useCallback } from 'react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { buildClientSchedule } from '../../services/clientOpsSchedule'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { AiAssist } from './AiAssist'

// D-1055 판정 줄은 모듈을 물었을 때만 쓰인다 — 질문을 읽는 규칙까지 화면과 함께 받지 않는다
const AskVerdictPin = lazy(() => import('../ops/AskVerdictPin').then((m) => ({ default: m.AskVerdictPinLazy })))

export function ClientAssistButton({ record, today }: { record: ClientOpsRecord; today: string }) {
  const { ent } = useEntitlements()
  // D-479 판정 엔진(가장 큰 파일)은 AI 도우미 판을 열 때 받는다 — 업체 상세 첫 화면이 이것 때문에 무거웠다(판을 열어야 build 가 불린다)
  const build = useCallback(async () => {
    const [{ buildInsights }, { clientBundle }] = await Promise.all([import('../../services/clientInsights'), import('../../services/aiAssist/builders')])
    return clientBundle(record, today, buildInsights(record, today, [], (k) => featureUsable(ent, k)), buildClientSchedule(record, today))
  }, [record, today, ent])
  // D-618 모듈을 물으면 AI 답 위에 그 모듈 판정 줄(맞춤 추천 카드 · 모듈 화면과 같은 글)
  const pin = useCallback((ask: string) => <Suspense fallback={null}><AskVerdictPin ask={ask} record={record} today={today} /></Suspense>, [record, today])
  return <AiAssist variant="button" page="client" scope={`client:${record.id}`} title={record.companyName} presets={['client.brief', 'client.next', 'client.meeting', 'client.pitch']} build={build} defaultClientId={record.id} pin={pin} />
}
