import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, ChevronDown, ChevronUp, FileCheck2, Link2, MessageSquareReply, Plus, RotateCcw } from 'lucide-react'
import type { CustomerEvent, CustomerEventStatus } from '../../types/bridge'
import {
  EVENT_STATUS_LABEL,
  EVENT_TYPE_LABEL,
  eventSummary,
  isOpenEvent,
  waitingDays,
  waitingLevel,
} from '../../services/customerBridgeService'
import { todayLocalDate } from '../../lib/appClock'
import { activityTimeText } from '../../services/clientOpsActivity'
import { Badge, type Tone } from '../ui/primitives'
import { suggestServiceForProduct } from '../../config/serviceCatalog'
import { useFold } from '../ui/fold'

/**
 * 상태 색 — 분류색(cat-*)을 쓰지 않는다. 이벤트함은 '새로 왔다/처리했다' 두 가지가
 * 핵심이라 나머지는 전부 무채색으로 둔다.
 */
const STATUS_TONE: Record<CustomerEventStatus, Tone> = {
  new: 'brand',
  linked: 'neutral',
  in_progress: 'neutral',
  resolved: 'success',
  ignored: 'neutral',
}

/** payload 키 → 사람이 읽는 이름 (고객이 제출한 값만 표시) */
const FIELD_LABEL: Record<string, string> = {
  company_name: '회사명',
  company: '회사명',
  representative_name: '대표자',
  buyer_name: '구매자',
  name: '이름',
  phone: '연락처',
  buyer_phone: '연락처',
  contact: '연락처',
  email: '이메일',
  buyer_email: '이메일',
  industry: '업종',
  business_type: '사업자 형태',
  lead_grade: '진단 등급',
  contact_method: '희망 연락 방법',
  preferred_contact_time: '희망 연락 시간',
  order_number: '주문번호',
  product_slug: '상품',
  option_id: '옵션',
  status: '주문 상태',
  program: '진행 방식',
  message: '문의 내용',
  request_type: '요청 종류',
  title: '제목',
  body: '내용',
  document_type: '서류 종류',
  file_name: '파일',
  source: '유입 경로',
  // D-106 회원가입
  signup_source: '가입한 곳',
  signed_up_at: '가입 시각',
}

/**
 * D-976 고객 문의 카드에만 넘긴다 — 답변 칸으로 가는 길 · 아직 답이 없는지.
 *   pending — 고객 화면에 아직 답변이 없는 것으로 읽혔다(주 단추가 [답변하러 가기] 가 된다 · 아직 못 읽었으면 false)
 *   verify — [처리 완료] 를 누른 그 순간 다시 읽는다: true = 아직 답 없음(한 번 더 묻는다 — 카드만 닫으면 고객은 답을 못 받는다) ·
 *            false = 답했거나 닫힌 문의(바로 닫는다) · null = 못 읽음(아무것도 하지 않는다 — 부른 쪽이 알렸다)
 *   busy — [답변 없이 완료] 가 도는 중(이 카드의 단추를 잠근다)
 *   onCloseWithout — [답변 없이 완료]: 그 문의를 '해결' 로 닫고 카드도 닫는다(없으면 그 단추를 그리지 않는다)
 */
export interface EventAnswer {
  to: string
  pending: boolean
  verify: () => Promise<boolean | null>
  busy?: boolean
  onCloseWithout?: () => void
  /**
   * D-977 고객이 올린 서류 카드도 같은 길 — 글만 다르다(없으면 문의 카드의 글).
   *   go = 주 단추 · ask = 한 번 더 묻는 줄 · close = 처리 없이 닫는 단추
   */
  labels?: { go: string; ask: string; close: string; icon?: 'reply' | 'doc' }
}

const ASK_LABELS = { go: '답변하러 가기', ask: '고객 화면에는 아직 답변이 없어요.', close: '답변 없이 완료' }

/**
 * 고객 이벤트 한 장 — 누가·무엇을·언제·연결된 고객·다음 행동.
 * 연결 전에는 [고객사와 연결] [새 고객사로 만들기], 연결 후에는 [처리 중] [처리 완료]로 좁힌다.
 */
export function EventCard({
  event,
  clientName,
  clientTag = null,
  onLink,
  onCreateClient,
  onStatus,
  compact = false,
  collapsible = false,
  answer = null,
}: {
  /** D-976 고객 문의면 답변 칸으로 가는 길(연결된 업체가 있을 때만) */
  answer?: EventAnswer | null
  event: CustomerEvent
  clientName: string | null
  /** D-182: 연결된 업체가 어느 쪽인지(대표 화면에서 컨설턴트 고객일 때만 '컨설턴트 고객') */
  clientTag?: string | null
  onLink: () => void
  onCreateClient: () => void
  onStatus: (status: CustomerEventStatus) => void
  compact?: boolean
  /** D-627 처음엔 머리 · 누가 · 무엇만 — 누르면 업체 · 제출 내용 · 단추(모두 펼치기 · inbox.cards 따름) */
  collapsible?: boolean
}) {
  const [fieldsOpen, setFieldsOpen] = useState(false)
  const [allOpen] = useFold('inbox.cards', false)
  const [cardOpen, setCardOpen] = useState(false)
  // D-976 답이 없는 문의에서 [처리 완료] 를 누르면 한 번 더 묻는다(누른 순간 답이 있는지 다시 읽는 동안은 checking)
  const [askClose, setAskClose] = useState(false)
  const [checking, setChecking] = useState(false)
  const locked = checking || !!answer?.busy
  const labels = answer?.labels ?? ASK_LABELS
  const resolve = () => {
    if (!answer) return onStatus('resolved')
    if (locked) return
    setChecking(true)
    void answer
      .verify()
      .then((stillOpen) => {
        if (stillOpen === true) setAskClose(true)
        else if (stillOpen === false) onStatus('resolved')
      })
      .finally(() => setChecking(false))
  }
  const body = !collapsible || allOpen || cardOpen
  const s = eventSummary(event)
  const isDemo = event.payload.demo === true
  const suggestion =
    event.eventType === 'service_order_created' && typeof event.payload.product_slug === 'string'
      ? suggestServiceForProduct(event.payload.product_slug)
      : null
  const waited = waitingDays(event, todayLocalDate())
  const waitLevel = waitingLevel(waited)
  const fields = Object.entries(event.payload).filter(([k, v]) => k !== 'demo' && k !== 'intake' && typeof v === 'string' && v !== '')
  const open = isOpenEvent(event)
  // D-692(토스처럼 ③) 급한 것은 이름 앞 빨간 점 · 새 신청은 파란 점(테두리 색은 모두 같은 회색 하나 — 예전 빨강 · 진한 · 옅은 세 가지)
  const dot = open && event.priority === 'high' ? 'bg-danger-500' : open && event.status === 'new' ? 'bg-brand-500' : ''
  // 접힌 줄에는 주문 번호를 빼고 — 펼치면 '고객이 제출한 내용 › 주문번호' 에 그대로 있다
  const orderNo = typeof event.payload.order_number === 'string' ? event.payload.order_number : ''
  const what = !body && orderNo ? s.what.replace(` (${orderNo})`, '') : s.what

  return (
    <article
      // D-692 테두리는 모두 같은 회색 — 급한 정도는 이름 앞 점 하나와 '지금' 알약으로(D-483 한쪽 선 금지는 그대로)
      data-urgent={dot === 'bg-danger-500' ? '1' : undefined}
      className={`relative overflow-hidden rounded-(--radius-card) border border-slate-200 bg-white ${compact ? 'p-3' : 'p-4'}`}
    >
      {/* 머리줄 — 급한 것 · 오래 기다린 날 · 처리 상태만 남긴다 */}
      <div className="t-meta flex flex-wrap items-center gap-1.5">
        {event.priority === 'high' && open && <Badge tone="danger">지금</Badge>}
        {/* D-627 접힌 카드는 종류 이름을 글로 다시 쓰지 않는다(아래 '무엇' 줄이 같은 말) */}
        <span className={body ? 'font-medium text-slate-500' : 'sr-only'}>{EVENT_TYPE_LABEL[event.eventType]}</span>
        {event.status !== 'new' && <Badge tone={STATUS_TONE[event.status]}>{EVENT_STATUS_LABEL[event.status]}</Badge>}
        {waitLevel && (
          <span data-testid="event-waiting">
            <Badge tone={waitLevel === 'danger' ? 'danger' : 'warning'}>{waited}일째 대기</Badge>
          </span>
        )}
        {isDemo && <Badge tone="neutral">샘플</Badge>}
        {(body || !waitLevel) && (
          <span className="ml-auto text-slate-400">
            <time dateTime={event.occurredAt}>{activityTimeText(event.occurredAt)}</time>
          </span>
        )}
      </div>

      {collapsible ? (
        <button type="button" aria-expanded={body} onClick={() => setCardOpen((v) => !v)} data-testid="event-toggle" className="tap -mx-1 mt-1 flex w-[calc(100%+0.5rem)] items-start gap-2 rounded-(--radius-control) px-1 text-left hover:bg-slate-50">
          <span className="min-w-0 flex-1">
            <span className="t-card flex items-center gap-2 break-keep [overflow-wrap:anywhere] text-slate-900">
              {dot && <span aria-hidden="true" data-testid="event-dot" className={`size-2 shrink-0 rounded-full ${dot}`} />}
              <span className="min-w-0">{s.who}</span>
            </span>
            <span className="t-sub block break-keep [overflow-wrap:anywhere] text-slate-600">{what}</span>
          </span>
          <ChevronDown aria-hidden="true" className={`mt-1 size-4 shrink-0 text-slate-400 transition-transform ${body ? 'rotate-180' : ''}`} />
        </button>
      ) : (
        <>
          <p className="t-card mt-1.5 flex items-center gap-2 break-keep [overflow-wrap:anywhere] text-slate-900">
            {dot && <span aria-hidden="true" data-testid="event-dot" className={`size-2 shrink-0 rounded-full ${dot}`} />}
            <span className="min-w-0">{s.who}</span>
          </p>
          <p className="t-sub break-keep [overflow-wrap:anywhere] text-slate-600">{what}</p>
        </>
      )}
      {body && (
      <>

      <div className="t-sub mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        {event.operationsClientId ? (
          <Link
            to={`/ops/clients/${event.operationsClientId}`}
            className="tap inline-flex max-w-full min-w-0 items-center gap-1 font-medium text-brand-700 [overflow-wrap:anywhere] hover:underline"
          >
            <Building2 aria-hidden="true" className="size-3.5 shrink-0" />
            {clientName ?? '연결된 업체'} 열기
          </Link>
        ) : (
          <span className="inline-flex items-center gap-1 text-slate-500">
            <Link2 aria-hidden="true" className="size-3.5" /> 아직 업체와 연결되지 않음
          </span>
        )}
        {event.operationsClientId && clientTag && (
          <span data-testid="event-client-type" className="t-meta rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
            {clientTag}
          </span>
        )}
        {suggestion && <span className="text-slate-500">· 추천: {suggestion.shortLabel}</span>}
      </div>

      {!compact && fields.length > 0 && (
        <div className="mt-2">
          <button
            type="button"
            onClick={() => setFieldsOpen((v) => !v)}
            aria-expanded={fieldsOpen}
            className="tap inline-flex items-center gap-1 text-[0.875rem] font-medium text-slate-600 hover:text-slate-800"
          >
            {fieldsOpen ? <ChevronUp aria-hidden="true" className="size-4" /> : <ChevronDown aria-hidden="true" className="size-4" />}
            고객이 제출한 내용 {fields.length}개
          </button>
          {fieldsOpen && (
            <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 rounded-(--radius-control) bg-slate-50 p-3 text-[0.875rem] sm:grid-cols-2">
              {fields.map(([k, v]) => (
                <div key={k} className="flex gap-2">
                  <dt className="w-24 shrink-0 text-slate-500">{FIELD_LABEL[k] ?? '기타 항목'}</dt>
                  <dd className="min-w-0 break-all text-slate-800">{String(v)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}

      {event.handlingNote && (
        <p className="mt-2 rounded-(--radius-control) bg-slate-50 px-3 py-2 text-[0.875rem] text-slate-600">처리 메모 · {event.handlingNote}</p>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {open ? (
          <>
            {!event.operationsClientId && (
              <>
                <button type="button" onClick={onLink} className="tap t-sub inline-flex h-11 items-center gap-1 rounded-(--radius-control) bg-brand-600 px-3 font-semibold text-white hover:bg-brand-700 sm:h-10">
                  <Link2 aria-hidden="true" className="size-4" /> 업체와 연결
                </button>
                <button type="button" onClick={onCreateClient} className="tap t-sub inline-flex h-11 items-center gap-1 rounded-(--radius-control) border border-slate-200 px-3 font-medium text-slate-700 hover:bg-slate-50 sm:h-10">
                  <Plus aria-hidden="true" className="size-4" /> 새 업체로 만들기
                </button>
              </>
            )}
            {/* D-976 고객 문의 — 아직 답이 없으면 주 단추는 [답변하러 가기](카드만 닫으면 고객은 답을 못 받는다) */}
            {answer?.pending && event.operationsClientId && (
              <Link to={answer.to} data-testid="event-answer-go" className="tap t-sub inline-flex h-11 items-center gap-1 rounded-(--radius-control) border border-brand-600 bg-brand-600 px-3 font-semibold text-white hover:bg-brand-700 sm:h-10">
                {answer.labels?.icon === 'doc' ? <FileCheck2 aria-hidden="true" className="size-4" /> : <MessageSquareReply aria-hidden="true" className="size-4" />} {labels.go}
              </Link>
            )}
            {event.operationsClientId && event.status !== 'in_progress' && (
              <button type="button" disabled={locked} onClick={() => onStatus('in_progress')} className="tap t-sub inline-flex h-11 items-center rounded-(--radius-control) border border-slate-200 px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:h-10">
                확인 · 처리 중
              </button>
            )}
            {event.operationsClientId && (
              <button
                type="button"
                disabled={locked}
                onClick={resolve}
                data-testid="event-resolve"
                className={answer?.pending
                  ? 'tap t-sub inline-flex h-11 items-center rounded-(--radius-control) border border-slate-200 bg-white px-3 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:h-10'
                  : 'tap t-sub inline-flex h-11 items-center rounded-(--radius-control) border border-brand-600 bg-brand-600 px-3 font-semibold text-white hover:bg-brand-700 disabled:opacity-60 sm:h-10'}
              >
                처리 완료
              </button>
            )}
            <button type="button" disabled={locked} onClick={() => onStatus('ignored')} className="tap t-sub inline-flex h-11 items-center rounded-(--radius-control) px-3 font-medium text-slate-500 hover:bg-slate-100 disabled:opacity-60 sm:h-10">
              보류
            </button>
          </>
        ) : (
          <button type="button" onClick={() => onStatus(event.operationsClientId ? 'in_progress' : 'new')} className="tap t-sub inline-flex h-11 items-center gap-1 rounded-(--radius-control) border border-slate-200 px-3 font-medium text-slate-700 hover:bg-slate-50 sm:h-10">
            <RotateCcw aria-hidden="true" className="size-4" /> 다시 열기
          </button>
        )}
      </div>
      {open && askClose && answer && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-2" role="group" aria-label="처리 없이 닫을지" data-testid="event-close-ask">
          <p className="t-sub min-w-0 flex-1 basis-56 break-keep text-danger-700">{labels.ask}</p>
          <Link to={answer.to} className="tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 hover:underline">
            {labels.go}
          </Link>
          {answer.onCloseWithout && (
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                setAskClose(false)
                answer.onCloseWithout?.()
              }}
              data-testid="event-close-without"
              className="tap t-sub inline-flex min-h-10 items-center font-semibold text-slate-700 hover:underline"
            >
              {labels.close}
            </button>
          )}
          <button type="button" onClick={() => setAskClose(false)} className="tap t-sub inline-flex min-h-10 items-center text-slate-500 hover:underline">
            취소
          </button>
        </div>
      )}
      </>
      )}
    </article>
  )
}
