/**
 * D-1043 약속 나서기 창 — 언제 · 어디서(길찾기) · 달력에 넣기 · 받아 올 서류.
 * 달력에 저장하는 것은 사람이다(여기서는 달력 화면을 열거나 파일을 만들 뿐 — '넣었어요' 라고 쓰지 않는다).
 */
import { useState } from 'react'
import { CalendarPlus, Copy, MapPin } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { NearStops } from './NearStops'
import { CallButton } from './opsControls'
import { downloadText } from '../consulting/studioParts'
import { copyText } from '../../lib/copyText'
import { apptName } from '../../services/apptKind'
import { minutesNow } from '../../services/apptDue'
import { nowDate } from '../../lib/appClock'
import { relativeDay } from '../../services/clientOpsNextAction'
import { openRequests, requestProgress } from '../../services/docRequests'
import { calEventOf, calStale, goKindOf, goWhen, googleCalUrl, icsName, icsOf, kakaoMapUrl, lastPlace, looksAddress, naverMapUrl, placeOf } from '../../services/goOut'
import { PLACE_MAX } from '../../services/apptGo'
import type { ClientOpsRecord } from '../../types/clientOps'

const linkButton = 'tap t-sub inline-flex min-h-11 items-center justify-center rounded-(--radius-control) border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:border-brand-400 hover:text-brand-700'
/** 받아 올 서류를 몇 개까지 적나 — 나머지는 서류함에서 */
const DOCS_MAX = 5

export function GoOutSheet({
  record,
  today,
  nowIso,
  onPlace,
  onCal,
  onClose,
  workspaceId,
  readOnly = false,
  onOther,
}: {
  record: ClientOpsRecord
  today: string
  nowIso: () => string
  /** 만나는 곳 저장 — toCompany 면 비어 있던 회사 주소에도. 됐으면 true */
  onPlace: (place: string, toCompany: boolean) => Promise<boolean>
  /** 달력 화면 · 파일을 열었다 */
  onCal: () => void
  onClose: () => void
  workspaceId: string | null
  /** 팀장 화면을 볼 때 — 적지 않는다 */
  readOnly?: boolean
  /** 가는 김에 들를 곳에 방문을 적었을 때 — 다른 업체의 기록이다 */
  onOther: (saved: ClientOpsRecord) => void
}) {
  const kind = goKindOf(record.nextAction)
  const place = placeOf(record)
  const last = lastPlace(record)
  const stale = calStale(record, today, minutesNow(nowDate()))
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const [toCompany, setToCompany] = useState(true)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const event = calEventOf(record, typeof window === 'undefined' ? '' : window.location.origin)
  const pending = openRequests(record).flatMap((r) => requestProgress(record, r, today).pending.map((p) => p.item.label))
  const docs = [...new Set(pending)]
  /** 회사 주소가 비어 있고 주소 꼴로 적었을 때만 — 가게 이름을 회사 주소로 적지 않는다 */
  const canCompany = kind === 'visit' && !record.businessAddress.trim() && looksAddress(text)

  const save = async (value: string) => {
    if (busy) return
    setBusy(true)
    const ok = await onPlace(value, canCompany && toCompany)
    setBusy(false)
    if (ok) setEditing(false)
  }

  const asking = editing || (kind === 'visit' && !place.text)
  return (
    <Modal open title={`${record.companyName} · ${apptName(record.nextAction)}`} onClose={onClose}>
      <div className="flex flex-col gap-5" data-testid="go-sheet" data-kind={kind} data-place={place.from}>
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1">
            <span className="t-section block break-keep text-slate-900" data-testid="go-when">
              {goWhen(record)}
            </span>
            <span className="t-sub text-slate-600">{relativeDay(record.nextActionDueDate, today)}</span>
          </p>
          <CallButton phone={record.contactPhone} name={record.companyName} clientId={record.id} />
        </div>

        {(kind === 'visit' || place.text) && (
          <section className="flex flex-col gap-2" aria-label="만나는 곳">
            {place.text && !editing && (
              <>
                <p className="t-body flex items-start gap-2 break-keep text-slate-900 [overflow-wrap:anywhere]" data-testid="go-place">
                  <MapPin aria-hidden="true" className="mt-1 size-4 shrink-0 text-slate-500" />
                  <span className="min-w-0">
                    {place.text}
                    <span className="t-sub block text-slate-600">{place.from === 'company' ? '회사 주소' : '이번 약속에만 적은 곳'}</span>
                  </span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <a href={kakaoMapUrl(place.text)} target="_blank" rel="noopener noreferrer" className={linkButton} data-testid="go-kakao">
                    카카오맵
                  </a>
                  <a href={naverMapUrl(place.text)} target="_blank" rel="noopener noreferrer" className={linkButton} data-testid="go-naver">
                    네이버지도
                  </a>
                  <button
                    type="button"
                    className={linkButton}
                    data-testid="go-copy"
                    onClick={() => {
                      void copyText(place.text).then((ok) => setCopied(ok))
                    }}
                  >
                    <Copy aria-hidden="true" className="mr-1.5 size-4" />
                    {copied ? '복사했어요' : '주소 복사'}
                  </button>
                </div>
                <button
                  type="button"
                  className="tap t-sub min-h-10 self-start font-semibold text-brand-700 hover:underline"
                  data-testid="go-other"
                  onClick={() => {
                    setText(place.from === 'typed' ? place.text : '')
                    setEditing(true)
                  }}
                >
                  {place.from === 'typed' ? '만나는 곳 고치기' : '다른 곳에서 만나요'}
                </button>
              </>
            )}
            {asking && (
              <form
                className="flex flex-col gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (text.trim() || place.from === 'typed') void save(text)
                }}
              >
                <label className="t-sub block font-semibold text-slate-700">
                  어디서 만나나요?
                  <input
                    value={text}
                    maxLength={PLACE_MAX}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="주소 또는 가게 이름"
                    data-testid="go-place-input"
                    className="mt-1 w-full rounded-(--radius-control) border border-slate-300 bg-white px-3 py-2.5 text-[1rem] font-normal text-slate-900 focus:border-brand-500 focus:outline-none"
                  />
                </label>
                <p className="t-meta break-keep text-slate-600">고객께 보내는 일정 확인 글에도 이 장소가 나가요 — 내 메모는 적지 마세요.</p>
                {last && !text && (
                  <button type="button" onClick={() => setText(last)} data-testid="go-last" className="tap t-sub min-h-10 self-start rounded-full border border-slate-300 px-3 font-medium text-slate-700 hover:border-brand-400">
                    지난번 — {last}
                  </button>
                )}
                {canCompany && (
                  <label className="t-sub flex min-h-10 items-center gap-2 text-slate-700">
                    <input type="checkbox" checked={toCompany} onChange={(e) => setToCompany(e.target.checked)} className="size-5 shrink-0 accent-brand-600" data-testid="go-to-company" />
                    회사 주소에도 적기(지금 비어 있어요)
                  </label>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" variant={place.text ? 'primary' : 'secondary'} disabled={busy || (!text.trim() && place.from !== 'typed')} data-testid="go-place-save">
                    {busy ? '저장 중…' : place.from === 'typed' && !text.trim() ? '비우기' : '저장'}
                  </Button>
                  {editing && (
                    <Button variant="ghost" onClick={() => setEditing(false)} disabled={busy}>
                      취소
                    </Button>
                  )}
                </div>
              </form>
            )}
          </section>
        )}

        {docs.length > 0 && (
          <p className="t-sub break-keep text-slate-700" data-testid="go-docs">
            <span className="font-semibold text-slate-900">받아 올 서류 {docs.length}</span> — {docs.slice(0, DOCS_MAX).join(' · ')}
            {docs.length > DOCS_MAX ? ` 외 ${docs.length - DOCS_MAX}` : ''}
          </p>
        )}

        {/* D-1121 같은 시 · 군 · 구의 고객 가운데 들를 까닭이 있는 곳 — 만나는 곳을 적었는데 주소로 못 읽으면 어디인지 모르므로 내밀지 않는다 */}
        {kind === 'visit' && !editing && (
          <NearStops workspaceId={workspaceId} place={place.text} clientId={record.id} day={record.nextActionDueDate} today={today} readOnly={readOnly} onSaved={onOther} />
        )}

        {event && (
          <section className="flex flex-col gap-2" aria-label="달력에 넣기">
            <p className="t-card flex items-center gap-2 font-semibold text-slate-900">
              <CalendarPlus aria-hidden="true" className="size-5 text-slate-500" />내 달력에 넣기
            </p>
            <p className="t-sub break-keep text-slate-600">이 화면을 닫아 두어도 휴대폰 달력이 알려 줘요.</p>
            {stale && (
              <p className="t-sub break-keep text-danger-700" data-testid="go-stale">
                약속이 바뀌었어요. 달력에 {stale}로 넣어 두셨으면 그것은 지워 주세요.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <a href={googleCalUrl(event)} target="_blank" rel="noopener noreferrer" className={linkButton} onClick={onCal} data-testid="go-google">
                구글 달력
              </a>
              <button
                type="button"
                className={linkButton}
                data-testid="go-ics"
                onClick={() => {
                  downloadText(icsName(event), icsOf(event, nowIso()), 'text/calendar')
                  onCal()
                }}
              >
                아이폰 · 삼성 달력
              </button>
            </div>
            <p className="t-meta break-keep text-slate-600">열린 화면에서 [저장]을 눌러야 들어가요. 약속을 바꾸면 달력은 따로 고쳐 주세요.</p>
          </section>
        )}
      </div>
    </Modal>
  )
}
