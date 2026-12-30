/**
 * D-1072 [AI로 …] 단추 — 누르면(두 번 확인) AI 비서로 가서 그 일을 바로 시작한다.
 * AI 비서가 열린 계정(대표 · 내부 팀장)에만 그린다 — 구독 고객 · 대표가 팀장 화면을 볼 때는 화면에 없다.
 */
import { Sparkles } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { assistOn, useAiAssistAccess } from '../../auth/ownerAiAccess'
import { useViewingPilot } from '../../auth/osAccess'
import { useCustomerAudience } from '../../config/customerAudience'
import { handToAssistant, type AssistantHand } from '../../services/assistant/handTo'
import { AiConfirm } from '../ai/AiConfirm'

export function HandToAssistant({ label, make, instead, testId }: { label: string; make: () => AssistantHand; /** 아직 맡길 수 없을 때(업체를 안 고름) 대신 할 일 */ instead?: () => void; testId: string }) {
  const navigate = useNavigate()
  const access = useAiAssistAccess()
  const viewing = useViewingPilot() !== null
  const customer = useCustomerAudience()
  if (customer || viewing || !assistOn(access)) return null
  const button = (
    <button
      type="button"
      data-testid={testId}
      onClick={() => (instead ? instead() : navigate(handToAssistant(make())))}
      className="tap t-sub inline-flex min-h-10 max-w-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-(--radius-control) border border-violet-200 bg-white px-3 py-1.5 text-center font-semibold break-keep text-violet-700 hover:bg-violet-50"
    >
      <Sparkles aria-hidden="true" className="size-4 shrink-0" />
      {label}
    </button>
  )
  return instead ? button : <AiConfirm confirmLabel="이대로 맡기기">{button}</AiConfirm>
}
