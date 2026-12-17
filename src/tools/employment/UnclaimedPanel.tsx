/**
 * 미청구 지원금 발굴 — 4대보험 명부 진단 결과 아래 한 판.
 *
 * 명부 진단(rosterCore)과 이미 등록한 고용지원금 직원을 견줘, 놓쳤거나 아직 신청하지 않은 지원금을 상태별로 보여 준다.
 * 계산은 lib/unclaimed.ts 한 곳 — 이 화면은 그리기만 한다. 가능성 검토이지 지급 확정이 아니다(금액을 크게 쓰지 않는다).
 * 확인 질문은 복사만 한다 — 보내지 않고, '보냈다' 고 적지도 않는다.
 */
import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Badge, Disclosure, Surface } from '../../components/ui/primitives'
import { fD } from './lib/dates'
import { CLAIM_RULES_CHECKED_ON } from './lib/claimRules'
import { UNCLAIMED_STATUS, UNCLAIMED_URGENT_DAYS, unclaimedAskText, unclaimedSummary, type UnclaimedItem } from './lib/unclaimed'

const FIRST = 5

function Row({ it }: { it: UnclaimedItem }) {
  const meta = UNCLAIMED_STATUS[it.status]
  return (
    <li className="flex flex-col gap-1 rounded-(--radius-control) border border-slate-200 bg-white p-3" data-testid="unclaimed-row" data-status={it.status} data-program={it.programId}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge tone={meta.tone}>{meta.label}</Badge>
        <b className="t-sub min-w-0 break-all text-slate-900">{it.name || '회사에 확인'}</b>
        <span className="t-sub break-keep text-slate-600">{it.programName}</span>
        {it.deadline && it.dday != null && it.dday >= 0 && (
          <span className={`t-meta font-semibold tabular-nums ${it.dday <= UNCLAIMED_URGENT_DAYS ? 'text-danger-700' : 'text-slate-600'}`} data-testid="unclaimed-dday">
            {it.deadlineLabel || '신청'} {fD(it.deadline)}까지 · D-{it.dday}
          </span>
        )}
      </div>
      <p className="t-sub break-keep text-slate-700">{it.why}</p>
      {it.asks.length > 0 && (
        <Disclosure title="확인할 것" hint={`${it.asks.length}가지`}>
          <ul className="flex flex-col gap-0.5 pt-1">
            {it.asks.map((a) => (
              <li key={a} className="t-sub break-keep text-slate-600">
                · {a}
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </li>
  )
}

/** 등록 직원과 견줬는가 — none 업체 안 고름 · loading 읽는 중 · ready 견줌 · failed 못 읽음 */
export type UnclaimedRegState = 'none' | 'loading' | 'ready' | 'failed'

const REG_NOTE: Record<UnclaimedRegState, (n: number) => string> = {
  none: () => ' 업체를 고르면 이미 신청한 직원을 빼고 봅니다.',
  loading: () => ' 등록한 직원을 읽는 중이에요.',
  ready: (n) => ` 등록한 직원 ${n}명과 견줬어요.`,
  failed: () => ' 등록한 직원을 읽지 못했어요 — 이미 신청한 직원이 섞여 있을 수 있어요.',
}

export function UnclaimedPanel({ items, company, regState, registeredCount }: { items: UnclaimedItem[]; company: string; regState: UnclaimedRegState; registeredCount: number }) {
  const [more, setMore] = useState(false)
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('')
  const sum = unclaimedSummary(items)
  const open = items.filter((it) => UNCLAIMED_STATUS[it.status].open)
  const closed = items.filter((it) => !UNCLAIMED_STATUS[it.status].open)
  const shown = more ? open : open.slice(0, FIRST)
  const askText = unclaimedAskText(company, items)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(askText)
      setCopied('ok')
    } catch {
      // 복사를 막아 둔 브라우저 — 조용히 넘어가지 않고 알린다
      setCopied('fail')
    }
    window.setTimeout(() => setCopied(''), 2500)
  }
  if (!items.length) return null
  return (
    <div data-testid="unclaimed-panel">
      <Surface className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="t-card font-bold break-keep text-slate-900">미청구 지원금 발굴</span>
            {sum.urgent > 0 && <Badge tone="danger">임박 {sum.urgent}</Badge>}
            {sum.byStatus.check > 0 && <Badge tone="brand">확인 필요 {sum.byStatus.check}</Badge>}
            {sum.byStatus.evidence > 0 && <Badge tone="warning">증빙 필요 {sum.byStatus.evidence}</Badge>}
            {sum.byStatus.preMissed > 0 && <Badge tone="warning">절차 누락 {sum.byStatus.preMissed}</Badge>}
          </div>
          <span className="t-sub break-keep text-slate-600">
            놓쳤거나 아직 신청하지 않은 지원금을 기한과 함께 봅니다. 가능성 검토이고 지급 확정이 아니에요.
            <span data-testid="unclaimed-reg" data-state={regState}>
              {REG_NOTE[regState](registeredCount)}
            </span>
          </span>
        </div>
        {open.length === 0 ? (
          <p className="t-sub break-keep text-slate-600" data-testid="unclaimed-empty">
            지금 챙길 것은 없어요.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {shown.map((it) => (
              <Row key={it.key} it={it} />
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {open.length > FIRST && !more && (
            <Button variant="secondary" size="sm" onClick={() => setMore(true)} data-testid="unclaimed-more">
              {open.length - FIRST}개 더 보기
            </Button>
          )}
          {askText && (
            <Button size="sm" onClick={() => void copy()} data-testid="unclaimed-copy-asks">
              {copied === 'ok' ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
              {copied === 'ok' ? '복사됨' : '고객 확인 질문 복사'}
            </Button>
          )}
          <span className="t-meta break-keep text-danger-700" role="status" aria-live="polite">
            {copied === 'fail' ? '복사하지 못했어요 — 브라우저의 복사 허용을 확인해 주세요' : ''}
          </span>
        </div>
        {closed.length > 0 && (
          <Disclosure title="끝났거나 이미 신청한 것" hint={`${closed.length}건`}>
            <ul className="flex flex-col gap-2 pt-1" data-testid="unclaimed-closed">
              {closed.map((it) => (
                <Row key={it.key} it={it} />
              ))}
            </ul>
          </Disclosure>
        )}
        <p className="t-meta break-keep text-slate-400">
          신청기한 · 감원 제한 기준은 {CLAIM_RULES_CHECKED_ON}에 공식 고시 · 지침으로 확인한 값입니다. 지원금마다 기준일이 다릅니다(채용일 · 계속고용 시작일 · 분기 말 · 휴직 종료일). 2027년 기준은 확정 전이라 넣지 않았어요.
        </p>
      </Surface>
    </div>
  )
}
