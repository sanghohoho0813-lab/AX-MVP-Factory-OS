/**
 * D-984 '관심 있음' 을 남긴 뒤 — 이어서 할 것을 한 창에서.
 *
 * 예전에는 반응을 남기면 창이 닫히고 '… 진행 준비' 할 일만 남았다 — 업무를 시작하려면 업무 탭으로, 서류를 받으려면 맞춤 추천으로 따로 가야 했다.
 *  - 계약 중인 업체: 업무로 시작(계약 완료 창과 같은 '시작할 업무' 목록 · 이름이 그대로 맞는 칸만 미리 고름 · 고른 것만 '진행 중').
 *  - 계약 전(잠재고객): 업무는 계약할 때 — 영업 관리 '계약 완료' 창에서 시작한다고만 · 계약이 끝난 업체: 다시 계약하면 그때(계약 없이 업무를 열지 않는다).
 *    이런 업체에 받을 서류도 없으면 창을 열지 않는다(부르는 쪽 — 할 것이 없는 창을 띄우지 않게).
 *  - 서류 요청 문구: 맞춤 추천의 '아직 받을 서류' 문구 창 그대로(복사만 · 보내지 않음).
 * 새 칸 · 새 표 0 · 금액 0. 고르지 않고 닫아도 아무것도 바뀌지 않는다.
 */
import { useState } from 'react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import type { ContractStage } from '../../types/clientOps'

export interface PitchYesRequest {
  label: string
  open: () => void
}

export function PitchYesSheet({
  companyName,
  stage,
  services,
  preselect,
  requests,
  onOpenClient,
  onStart,
  onClose,
}: {
  companyName: string
  /** 계약 단계 — 계약 중(signed)일 때만 업무를 연다 */
  stage: ContractStage
  /** 시작 전인 업무 칸(계약 완료 창과 같은 목록) */
  services: readonly { key: string; shortLabel: string }[]
  /** 미리 골라 둘 칸(이름이 그대로 맞는 것만) */
  preselect: readonly string[]
  /** 서류 요청 문구를 열 제안(받을 서류가 있는 것만) */
  requests: readonly PitchYesRequest[]
  /** D-987 오늘 · 일정에서 연 창 — 맞춤 추천(받을 서류 문구)이 여기 없으니 업체 화면으로 가는 단추 하나 */
  onOpenClient?: () => void
  /** 고른 칸을 '진행 중' 으로 — 됐으면 true(창을 닫는다) */
  onStart: (keys: string[]) => Promise<boolean>
  onClose: () => void
}) {
  // 연 때의 목록을 그대로 — 저장하는 동안(화면이 먼저 '진행 중' 으로 바뀐다) · 실패해 다시 읽는 동안 칸이 사라지거나 바뀌지 않게
  const [list] = useState(() => services)
  const [chosen, setChosen] = useState<string[]>(() => preselect.filter((k) => services.some((s) => s.key === k)))
  const [busy, setBusy] = useState(false)
  const canStart = stage === 'signed' && list.length > 0
  const start = async () => {
    if (busy || chosen.length === 0) return
    setBusy(true)
    try {
      if (await onStart(chosen)) onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      size="md"
      title={`${companyName} — 이어서 하기`}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={busy} data-testid="pitch-yes-close">
            닫기
          </Button>
          {canStart && (
            <Button variant="primary" onClick={start} disabled={busy || chosen.length === 0} data-testid="pitch-yes-start">
              {chosen.length > 0 ? `업무 ${chosen.length}개 시작` : '업무를 고르세요'}
            </Button>
          )}
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="pitch-yes-sheet">
        <p className="t-sub break-keep text-slate-600">관심 있다고 기록했어요. 이어서 할 것을 고르세요.</p>
        {canStart ? (
          <fieldset>
            <legend className="t-sub font-semibold text-slate-700">업무로 시작</legend>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {list.map((s) => {
                const on = chosen.includes(s.key)
                return (
                  <button
                    key={s.key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setChosen((cur) => (on ? cur.filter((k) => k !== s.key) : [...cur, s.key]))}
                    data-testid="pitch-yes-service"
                    data-key={s.key}
                    className={`tap t-sub min-h-10 rounded-full border px-3 font-semibold break-keep ${on ? 'border-brand-600 text-brand-700' : 'border-slate-300 text-slate-600 hover:border-slate-400'}`}
                  >
                    {s.shortLabel}
                  </button>
                )
              })}
            </div>
            <p className="t-meta mt-1 break-keep text-slate-500">고른 업무는 업무 탭에 '진행 중' 으로 올라가요.</p>
          </fieldset>
        ) : (
          <p className="t-sub break-keep text-slate-600" data-testid="pitch-yes-note">
            {stage === 'signed'
              ? '시작 전인 업무 항목이 없어요 — 업무 탭에서 항목을 더해 시작하세요.'
              : stage === 'closed'
                ? '계약이 끝난 업체예요 — 다시 계약하면 그때 업무를 시작해요.'
                : '업무는 계약하면 영업 관리 [계약 완료] 창에서 시작해요.'}
          </p>
        )}
        {onOpenClient && (
          <div className="flex flex-wrap items-center gap-2" data-testid="pitch-yes-open-client">
            <span className="t-sub break-keep text-slate-600">받을 서류 요청 문구는 업체 화면 맞춤 추천에서</span>
            <Button
              variant="secondary"
              onClick={() => {
                onClose()
                onOpenClient()
              }}
              data-testid="pitch-yes-open-client-btn"
            >
              업체 화면 열기
            </Button>
          </div>
        )}
        {requests.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="t-sub font-semibold text-slate-700">받을 서류</span>
            <div className="flex flex-wrap gap-1.5">
              {requests.map((r) => (
                <Button
                  key={r.label}
                  variant="secondary"
                  onClick={() => {
                    onClose()
                    r.open()
                  }}
                  data-testid="pitch-yes-request"
                >
                  {r.label} 서류 요청 문구
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  )
}
