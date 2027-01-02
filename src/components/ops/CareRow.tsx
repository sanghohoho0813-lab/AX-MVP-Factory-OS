/**
 * 계약 고객 한 곳을 챙기는 줄 — 안부 · 1주년 · 재계약(D-155 · D-684). 오늘 화면 '안부 챙길 계약 고객' 과 업체 화면 '지금 할 것 › 계약 끝'(D-1013)이 같은 줄을 쓴다.
 * 저장은 `editClient`(누른 순간 저장된 기록 위에 고침만) — 화면이 들고 있던 옛 기록으로 되덮지 않는다.
 */
import { SmsButton } from './SmsButton'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarRange, Check, ChevronRight, Copy, FileText, RefreshCcw } from 'lucide-react'
import { contractStageOf, type ClientOpsRecord } from '../../types/clientOps'
import { careAgainOn, careLeftText, careMessage, careSayFor, careSnoozeUntil, withCareContactFor, withCareSnooze, type CareItem } from '../../services/clientCare'
import { renewSentOn, renewShort, savedRenew } from '../../services/renewOffer'
import { editClient } from '../../services/clientOpsService'
import type { SubsidyBook } from '../../services/subsidyIncome'
import { errorText } from '../../lib/errorText'
import { copyText } from '../../lib/copyText'
import { useToast } from '../ui/toastContext'
import { Button } from '../ui/Button'
import { useSenderLine } from '../layout/useCurrentUser'
import { useCustomerAudience } from '../../config/customerAudience'
import { RenewDealSheet } from './RenewDealSheet'

const mdWord = (d: string): string => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8, 10))}일`

export function CareRow({
  item: it,
  record: rec,
  today,
  workspaceId,
  subsidy,
  showName = true,
  onSaved,
  onLeave,
}: {
  item: CareItem
  record: ClientOpsRecord
  today: string
  workspaceId: string | null
  /** D-1008 문구의 '자금 확보 …' 가 성과 보고서 숫자와 같게 — 받은 고용지원금 */
  subsidy: { books: ReadonlyMap<string, SubsidyBook>; state: 'loading' | 'ready' | 'failed' }
  /** 업체 화면 안에서는 업체 이름을 되풀이하지 않는다 */
  showName?: boolean
  onSaved: (record: ClientOpsRecord) => void
  /** 성과 보고서로 갈 때 — 업체 화면의 판을 닫는다 */
  onLeave?: () => void
}) {
  const { showToast } = useToast()
  const sender = useSenderLine()
  const customer = useCustomerAudience()
  const [busy, setBusy] = useState(false)
  const [renewing, setRenewing] = useState(false)
  const [more, setMore] = useState(false)
  const save = async (change: (r: ClientOpsRecord) => ClientOpsRecord, done: string): Promise<boolean> => {
    if (busy) return false
    setBusy(true)
    try {
      onSaved(await editClient(workspaceId, it.clientId, change))
      showToast(done)
      return true
    } catch (cause) {
      showToast(errorText(cause, '저장하지 못했습니다. 다시 눌러 주세요.'))
      return false
    } finally {
      setBusy(false)
    }
  }
  const renewal = it.reason === 'renewal'
  const say = careSayFor(rec, it, today)
  // 끝난 것으로 둔 업체는 제안서를 만들지 않는다(새 계약부터) — 눌러도 안 되는 단추를 내밀지 않는다
  const canOffer = contractStageOf(rec.status) === 'signed'
  const offer = canOffer ? savedRenew(rec) : null
  // 제안서를 드리기 전에는 제안서가, 드린 뒤에는 [재계약했어요] 가 먼저
  const offered = !canOffer || renewSentOn(rec) !== ''
  const renewedButton = (
    <Button size="sm" variant={offered ? 'primary' : 'secondary'} data-testid="care-renewed" data-guide="fn-care-renewed" disabled={busy} onClick={() => setRenewing(true)}>
      <RefreshCcw aria-hidden="true" className="size-4" /> 재계약했어요
    </Button>
  )
  const again = renewal ? careAgainOn(rec, it, today) : ''
  const contactedButton = (
    <Button
      size="sm"
      variant={renewal ? 'secondary' : 'primary'}
      data-testid="care-contacted"
      disabled={busy}
      onClick={() =>
        void save(
          (r) => withCareContactFor(r, it, today, undefined, subsidy.books.get(it.clientId)),
          renewal ? `${it.companyName} — 연락한 것으로 적었습니다. ${again ? `${mdWord(again)}에 다시 보여 드려요` : '같은 일로는 더 띄우지 않아요'}` : `${it.companyName} — 오늘 연락한 것으로 적었습니다`,
        )
      }
    >
      <Check aria-hidden="true" className="size-4" /> 연락했어요
    </Button>
  )
  return (
    <li className="flex flex-col gap-2 px-4 py-3" data-testid="care-row" data-reason={it.reason} data-client={it.clientId}>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        {showName && (
          <Link to={`/ops/clients/${it.clientId}`} className="tap t-sub inline-flex items-center font-bold [overflow-wrap:anywhere] text-slate-900 hover:text-brand-700 hover:underline">
            {it.companyName}
          </Link>
        )}
        <span className={`t-sub min-w-0 flex-[1_1_12rem] break-keep ${it.urgent ? 'font-semibold text-warning-800' : 'text-slate-600'}`} data-testid="care-text">
          {it.text}
        </span>
      </div>
      {/* D-1133 이번 안부 글에 무엇이 들어가는지 — 복사하기 전에 안다 */}
      {say && (
        <p className="t-sub break-keep text-slate-600" data-testid="care-say" data-key={say.key}>
          이번 글에는 — <span className="font-semibold text-slate-800">{say.label}</span>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {/* D-1105 재계약은 제안서 한 장이 먼저 — 문구 · 보고서 · 일정표는 [다른 자료] 에 접어 둔다 */}
        {renewal && (
          <>
            {canOffer && <Link
              to={`/ops/clients/${it.clientId}?renew=1`}
              data-testid="care-offer"
              data-guide="fn-renew-offer"
              onClick={onLeave}
              className={`tap t-sub inline-flex h-10 items-center gap-1.5 rounded-(--radius-control) border px-3 font-medium ${offered ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50' : 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700'}`}
            >
              <FileText aria-hidden="true" className="size-4" /> {offer ? '재계약 제안서 보기' : '재계약 제안서'}
            </Link>}
            {renewedButton}
            {contactedButton}
            <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="tap t-sub inline-flex min-h-10 items-center gap-1 px-1 font-semibold text-slate-600 hover:underline" data-testid="care-more">
              <ChevronRight aria-hidden="true" className={`size-4 ${more ? 'rotate-90' : ''}`} /> 다른 자료
            </button>
          </>
        )}
      </div>
      {offer && renewal && <p className="t-sub break-keep text-slate-600" data-testid="care-offer-line">만들어 둔 제안 — {renewShort(offer)}</p>}
      {(!renewal || more) && <div className="flex flex-wrap gap-2">
        <Button
            size="sm"
            variant="secondary"
            data-testid="care-kakao"
            // D-1008 받은 고용지원금을 읽는 동안에는 잠근다 — 누른 때에 따라 금액이 다르게 나가지 않게
            disabled={subsidy.state === 'loading'}
            onClick={async () => {
              const book = subsidy.books.get(it.clientId)
              const ok = await copyText(careMessage(rec, it, today, sender, book))
              const left = subsidy.state === 'failed' ? '받은 고용지원금은 읽지 못해 빼고 적었어요' : careLeftText(rec, it, today, book)
              showToast(ok ? `${it.companyName} ${it.reason === 'renewal' ? '재계약' : '안부'} 문구를 복사했습니다${left ? ` — ${left}` : ''}` : '복사하지 못했습니다')
            }}
          >
            <Copy aria-hidden="true" className="size-4" /> {it.reason === 'renewal' ? '재계약 문구' : '안부 카톡'}
        </Button>
        {subsidy.state !== 'loading' && <SmsButton look="sm" phone={rec.contactPhone} text={careMessage(rec, it, today, sender, subsidy.books.get(it.clientId))} name={it.companyName} testId="care-sms" />}
        {(it.reason === 'anniversary' || it.reason === 'renewal') && (
          <Link
            // D-212: 1주년 카톡이 '지난 1년' 을 말하니 보고서도 최근 12개월로 연다(예전: 올해 — 2월이면 거의 빈 종이)
            // D-684 재계약은 계약일부터(그동안 함께 한 것 전부)
            to={`/ops/clients/${it.clientId}?report=1&period=${it.reason === 'renewal' ? 'contract' : 'last12'}`}
            data-testid="care-report"
            onClick={onLeave}
            className="tap t-sub inline-flex h-10 items-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-medium text-slate-800 hover:bg-slate-50"
          >
            <FileText aria-hidden="true" className="size-4" /> 성과 보고서
          </Link>
        )}
        {/* D-1099 재계약 자리에서는 지난 1년 다음에 '앞으로 1년' — 구독 계정에는 1년 일정표가 닫혀 있다 */}
        {it.reason === 'renewal' && !customer && (
          <Link
            to={`/ops/clients/${it.clientId}?tab=smart&year=1`}
            data-testid="care-yearplan"
            onClick={onLeave}
            className="tap t-sub inline-flex h-10 items-center gap-1.5 rounded-(--radius-control) border border-slate-300 bg-white px-3 font-medium text-slate-800 hover:bg-slate-50"
          >
            <CalendarRange aria-hidden="true" className="size-4" /> 다음 1년 일정표
          </Link>
        )}
        {!renewal && contactedButton}
        <Button
          size="sm"
          variant="ghost"
          data-testid="care-snooze"
          disabled={busy}
          onClick={() => {
            const until = careSnoozeUntil(it, today)
            void save((r) => withCareSnooze(r, until), `${it.companyName} — ${Number(until.slice(5, 7))}/${Number(until.slice(8, 10))}에 다시 보여 드립니다`)
          }}
        >
          다음에
        </Button>
      </div>}
      {renewing && <RenewDealSheet record={rec} today={today} workspaceId={workspaceId} onSaved={onSaved} onClose={() => setRenewing(false)} />}
    </li>
  )
}
