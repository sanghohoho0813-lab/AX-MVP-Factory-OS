/**
 * D-1112 미팅 준비 › 계약한 고객 — 여쭐 것이 먼저, 나머지(끝낼 일 · 지난 만남 뒤 한 일 · 지난번 이야기 · 돈)는 접힌 한 줄씩.
 * 세는 것은 `services/meetCare` 한 곳. 저장하는 것은 '안 하신대요' 답 하나뿐이다 — 만난 뒤에는 약속 결과 창이 적는다.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Copy } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { nowIso } from '../../lib/appClock'
import { fromState } from '../../lib/navFrom'
import { copyText } from '../../lib/copyText'
import { listJournal } from '../../services/journalService'
import { buildMeetCare, careAskText } from '../../services/meetCare'
import { dueMd } from '../../services/docRequests'
import { useSubsidyBook } from '../ops/useSubsidyBook'
import { useUploadWaitingRev } from '../ops/useUploadInbox'
import { Button } from '../ui/Button'
import { LINK_BUTTON } from './salesStyle'
import { Disclosure } from '../ui/primitives'
import { useToast } from '../ui/toastContext'

const ASK_FIRST = 3
const LINK = 'tap t-sub inline-flex min-h-10 items-center font-semibold text-brand-700 underline decoration-slate-300 underline-offset-4 hover:decoration-current'

function Lines({ title, items, testId }: { title: string; items: readonly string[]; testId: string }) {
  if (!items.length) return null
  return (
    <div data-testid={testId}>
      {title && <p className="t-sub mb-1 font-semibold text-slate-500">{title}</p>}
      <ul className="flex flex-col gap-1">
        {items.map((x) => (
          <li key={x} className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">
            · {x}
          </li>
        ))}
      </ul>
    </div>
  )
}

export default function MeetingCare({
  record,
  workspaceId,
  today,
  offers,
  talk,
  onOffer,
  onRounds,
  onSave,
  children,
}: {
  record: ClientOpsRecord
  workspaceId: string | null
  today: string
  /** 이번에 이야기해 볼 것 — 맞춤 추천 카드의 머리글(구독 고객은 없음) */
  offers: readonly { name: string; why: string }[]
  /** 말하기 대본이 열린 계정(대표 · 팀장) */
  talk: boolean
  /** 구독 고객 — 추가 제안서 한 장 */
  onOffer?: () => void
  /** 추가 계약 이야기 — 1 · 2 · 3차 화면으로 */
  onRounds: () => void
  /** 답을 적을 때(안 하신대요) — 이것 말고는 저장하지 않는다 */
  onSave?: (next: ClientOpsRecord, msg: string) => Promise<boolean>
  /** 꺼내기 좋은 이야기 — 단추 줄 앞에 */
  children?: ReactNode
}) {
  const location = useLocation()
  const { showToast } = useToast()
  const [turn, setTurn] = useState(0)
  const key = `${workspaceId ?? ''}|${turn}`
  const [log, setLog] = useState<{ key: string; list: JournalEntry[]; failed: boolean } | null>(null)
  const [allAsks, setAllAsks] = useState(false)
  const subsidy = useSubsidyBook(workspaceId, record.id)
  const uploadsRev = useUploadWaitingRev()
  useEffect(() => {
    let alive = true
    listJournal(workspaceId)
      .then((list) => alive && setLog({ key, list, failed: false }))
      .catch(() => alive && setLog({ key, list: [], failed: true }))
    return () => {
      alive = false
    }
  }, [workspaceId, key])
  const ready = log?.key === key
  const care = useMemo(
    () => buildMeetCare(record, log?.list ?? [], today, subsidy.book),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- uploadsRev: 고객이 올린 서류 수가 바뀌면 다시
    [record, log, today, subsidy.book, uploadsRev],
  )
  if (!ready) return <p role="status" className="t-sub py-3 text-slate-500">지난 이야기를 읽는 중…</p>

  const shown = allAsks ? care.asks : care.asks.slice(0, ASK_FIRST)
  const did = care.metOn ? `지난 만남(${dueMd(care.metOn)}) 뒤 한 일` : '그동안 한 일'
  const last = care.talks[0]
  const path = (q: string) => `/ops/clients/${record.id}?${q}`
  return (
    <div data-testid="care-meeting" className="flex flex-col gap-3">
      {log?.failed && (
        <p role="alert" className="t-sub flex flex-wrap items-center gap-x-3 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-2 break-keep text-danger-700">
          업무 일기를 읽지 못해 지난 이야기 · 할 일은 빠졌어요.
          <button type="button" onClick={() => setTurn((n) => n + 1)} className={LINK}>
            다시 읽기
          </button>
        </p>
      )}

      <section aria-label="만나서 여쭐 것" data-testid="care-asks" className="flex flex-col gap-2.5 rounded-(--radius-panel) border border-slate-200 bg-white p-4 sm:p-5">
        <h2 className="t-section text-slate-900">만나서 여쭐 것</h2>
        {care.uploads > 0 && (
          <Link to={path('tab=docs')} state={fromState(location)} className={LINK} data-testid="care-uploads">
            올려 주신 서류 {care.uploads}개가 있어요 — 만나기 전에 넣어 두기
          </Link>
        )}
        {care.asks.length === 0 ? (
          <p className="t-body break-keep text-slate-700" data-testid="care-asks-none">
            기다리는 것이 없어요 — 요즘 회사 사정을 편하게 여쭤보세요.
          </p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {shown.map((a) => (
              <li key={a.id} data-testid="care-ask" data-kind={a.kind} className="flex flex-col gap-0.5">
                <span className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">{a.say}</span>
                {a.note && <span className="t-meta break-keep text-slate-500 [overflow-wrap:anywhere]">{a.note}</span>}
                {a.open && (
                  <Link to={path(a.open)} state={fromState(location)} className={`${LINK} self-start`} data-testid="care-goal-open">
                    {a.off ? '들은 목표 적기' : '올해 목표 보기'}
                  </Link>
                )}
                {a.off && onSave && (
                  <button type="button" onClick={() => void onSave({ ...record, decided: { ...(record.decided ?? {}), ...Object.fromEntries((a.off ?? []).map((k) => [k, { a: 'no' as const, at: nowIso() }])) } }, '더 여쭙지 않을게요')} className={`${LINK} self-start`} data-testid="care-option-no">
                    {a.kind === 'goal' ? '올해는 여쭙지 않기' : '안 하신대요 — 더 여쭙지 않기'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-center gap-x-4">
          {care.asks.length > ASK_FIRST && (
            <button type="button" onClick={() => setAllAsks((v) => !v)} className={LINK} data-testid="care-asks-more">
              {allAsks ? '접기' : `${care.asks.length - ASK_FIRST}개 더 보기`}
            </button>
          )}
          {care.asks.length > 0 && (
            <button type="button" onClick={async () => showToast((await copyText(careAskText(care.asks))) ? '여쭐 말을 복사했어요' : '복사하지 못했어요 — 글을 길게 눌러 복사해 주세요')} className={`${LINK} gap-1`} data-testid="care-copy">
              <Copy aria-hidden="true" className="size-4" /> 여쭐 말 복사
            </button>
          )}
        </div>
      </section>

      {care.todos.length + care.handed.length > 0 && (
        <div data-testid="care-todos">
          <Disclosure title="만나기 전에 끝낼 일" hint={`${care.todos.length + care.handed.length}건`}>
            {care.handed.length > 0 && (
              <ul className="mb-1.5 flex flex-col gap-1" data-testid="care-handed">
                {care.handed.map((h) => (
                  <li key={h.id} className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">
                    · {h.text}
                    <span className={`t-sub ${h.quiet ? 'font-semibold text-danger-700' : 'text-slate-500'}`}> {h.state}</span>{' '}
                    <Link to={path(`handed=${encodeURIComponent(h.id)}`)} state={fromState(location)} className={LINK}>
                      어디까지 됐는지 여쭤보기
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <ul className="flex flex-col gap-1.5">
              {care.todos.map((t) => (
                <li key={t.id} className="t-body break-keep text-slate-900 [overflow-wrap:anywhere]">
                  · {t.text}
                  {t.due && <span className={`t-sub ${t.late ? 'font-semibold text-danger-700' : 'text-slate-500'}`}> {t.late ? `${dueMd(t.due)} 지남` : dueMd(t.due)}</span>}
                </li>
              ))}
            </ul>
            {care.todos.length > 0 && (
              <Link to={path('tab=journal')} state={fromState(location)} className={`${LINK} mt-1`}>
                업무 일기에서 끝내기
              </Link>
            )}
          </Disclosure>
        </div>
      )}

      <div data-testid="care-did">
        <Disclosure title={did} hint={[care.did.length ? `${care.did.length}가지` : '', care.doing.length ? `하는 중 ${care.doing.length}` : ''].filter(Boolean).join(' · ') || '적어 둔 일이 없어요'}>
          <div className="flex flex-col gap-3">
            {care.did.length === 0 && care.doing.length === 0 && care.next.length === 0 && (
              <p className="t-body break-keep text-slate-700">끝낸 업무 · 신청 · 받은 서류가 아직 없어요. 업무 탭에 적어 두면 여기 모여요.</p>
            )}
            <Lines title="" items={care.did} testId="care-did-list" />
            <Lines title="지금 하고 있는 일" items={care.doing} testId="care-doing" />
            <Lines title="앞으로 챙길 일" items={care.next} testId="care-next" />
            <Lines title="나만 보기 — 내가 끝낸 할 일" items={care.didInner} testId="care-did-inner" />
            <Lines title="나만 보기 — 적어 둔 다음 할 일" items={care.nextInner} testId="care-next-inner" />
            {subsidy.state === 'failed' && <p className="t-sub break-keep text-slate-700">받은 고용지원금은 읽지 못해 뺐어요.</p>}
            <Link to={path('news=now')} state={fromState(location)} className={LINK} data-testid="care-news">
              대표님께 드릴 한 장으로 만들기 — 인쇄 · 문구
            </Link>
          </div>
        </Disclosure>
      </div>

      {last && (
        <div data-testid="care-talks">
          <Disclosure title="지난번 이야기" hint={`${dueMd(last.on)} ${last.what} · 나만 보기`}>
            <ul className="flex flex-col gap-3">
              {care.talks.map((t) => (
                <li key={`${t.on}|${t.what}|${t.text.slice(0, 20)}`} data-testid="care-talk">
                  <p className="t-sub font-semibold text-slate-500">
                    {dueMd(t.on)} · {t.what}
                  </p>
                  <p className="t-body break-keep whitespace-pre-line text-slate-900 [overflow-wrap:anywhere]">{t.text || '적어 둔 말이 없어요'}</p>
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      )}

      {care.money.length > 0 && (
        <div data-testid="care-money">
          <Disclosure title="돈 · 계약 이야기" hint={`${care.money.length}건 · 나만 보기`}>
            <p className="t-sub mb-1.5 font-semibold text-slate-500">나만 보기</p>
            <ul className="flex flex-col gap-1.5">
              {care.money.map((m) => (
                <li key={m.id}>
                  <Link to={m.path} state={fromState(location)} className="tap t-body inline-flex min-h-10 items-center break-keep text-slate-900 underline decoration-slate-300 underline-offset-4 [overflow-wrap:anywhere] hover:text-brand-700">
                    {m.text}
                  </Link>
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      )}

      {offers.length > 0 && (
        <div data-testid="care-offers">
          <Disclosure title="이번에 이야기해 볼 것" hint={offers.map((o) => o.name).join(' · ')}>
            <ul className="flex flex-col gap-2">
              {offers.map((o) => (
                <li key={o.name} className="flex flex-col">
                  <span className="t-body font-semibold text-slate-900">{o.name}</span>
                  <span className="t-sub break-keep text-slate-700 [overflow-wrap:anywhere]">{o.why}</span>
                </li>
              ))}
            </ul>
          </Disclosure>
        </div>
      )}

      {children}
      <div className="flex flex-wrap items-center gap-2">
        {talk && (
          <Link to={path('tab=smart&talk=1')} state={fromState(location)} data-testid="care-talk-script" className={`${LINK_BUTTON.secondary} min-h-10`}>
            말하기 대본
          </Link>
        )}
        {onOffer && (
          <Button variant="secondary" size="sm" onClick={onOffer} data-testid="care-offer" data-guide="fn-offer-sheet">
            추가 제안서
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onRounds} data-testid="care-rounds">
          추가 계약이면 2차 · 클로징 준비
        </Button>
      </div>
    </div>
  )
}
