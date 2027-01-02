/**
 * D-1137 미팅 준비의 '만나서 보여 드릴 것' — 이 고객에게 지금 보여 드릴 수 있는 종이를 고르고, 누르면 그 종이만 화면 가득.
 * 고르는 것은 내 화면에서(금액이 든 것 · 아직 안 드린 것은 표시) — 같이 보는 화면에는 고른 것만 나온다.
 */
import { useEffect, useMemo, useState } from 'react'
import { MonitorUp } from 'lucide-react'
import { useCustomerAudience } from '../../config/customerAudience'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { preloadLater } from '../../lib/preloadLater'
import { introReady, loadIntro, type IntroDraft } from '../../services/introCard'
import { paperChoices, type PaperKey } from '../../services/meetPapers'
import { contractStageOf, type ClientOpsRecord } from '../../types/clientOps'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { useSubsidyBook } from './useSubsidyBook'

type Deck = (typeof import('./MeetDeck'))['default']
const loadDeck = (): Promise<Deck> => import('./MeetDeck').then((m) => m.default)

export default function MeetPapersRow({ record, records, workspaceId, today }: { record: ClientOpsRecord; records: readonly ClientOpsRecord[]; workspaceId: string | null; today: string }) {
  const customer = useCustomerAudience()
  const { ent } = useEntitlements()
  const signed = contractStageOf(record.status) === 'signed'
  const [intro, setIntro] = useState<IntroDraft | null>(null)
  useEffect(() => {
    // 계약한 분께 내 소개는 없다
    if (signed) return
    let live = true
    loadIntro(workspaceId).then(
      (d) => live && setIntro(d),
      // 못 읽으면 소개만 빠진다 — 나머지는 보여 드릴 수 있다
      () => undefined,
    )
    return () => {
      live = false
    }
  }, [workspaceId, signed])
  const hasIntro = !!intro && introReady({ ...intro, name: '-' } as unknown as Parameters<typeof introReady>[0])
  // 끝난 고객 · 계약한 고객만 — 받은 고용지원금만 있어도 성과 보고서가 있다
  const subsidy = useSubsidyBook(workspaceId, record.id)
  const choices = useMemo(() => paperChoices(record, today, { customer, intro: hasIntro, subsidy: subsidy.book }), [record, today, customer, hasIntro, subsidy.book])
  /** 넘겨 보는 화면 — 미팅 자리에서 인터넷이 끊겨 있어도 열리게 미리 받아 둔다 */
  const [Deck, setDeck] = useState<Deck | null>(null)
  const [busy, setBusy] = useState(false)
  const [fail, setFail] = useState(false)
  useEffect(() => preloadLater(() => void loadDeck().then((d) => setDeck(() => d), () => undefined), 1500), [])
  const [pick, setPick] = useState<ReadonlySet<PaperKey> | null>(null)
  const [showing, setShowing] = useState<PaperKey[] | null>(null)
  /** 진단서에 제안드릴 것이 하나도 없다 — 고객 앞에서 빈 진단서를 열지 않게 꺼 둔다 */
  const [blank, setBlank] = useState(false)
  const choose = async () => {
    setFail(false)
    let none = false
    if (choices.some((c) => c.key === 'diagnosis')) {
      try {
        const { buildInsights, isOffer } = await import('../../services/clientInsights')
        none = !buildInsights(record, today, [], (k) => featureUsable(ent, k)).some(isOffer)
      } catch {
        none = true
      }
    }
    setBlank(none)
    setPick(new Set(choices.filter((c) => c.on && !(none && c.key === 'diagnosis')).map((c) => c.key)))
  }
  const start = async (keys: PaperKey[]) => {
    setFail(false)
    if (!Deck) {
      setBusy(true)
      try {
        const d = await loadDeck()
        setDeck(() => d)
      } catch {
        // 화면을 통째로 오류로 바꾸지 않는다 — 고른 것은 그대로
        setFail(true)
        return
      } finally {
        setBusy(false)
      }
    }
    setShowing(keys)
  }
  if (!choices.length) return null
  const chosen = choices.filter((c) => pick?.has(c.key)).map((c) => c.key)
  return (
    <>
      <button
        type="button"
        onClick={() => void choose()}
        className="tap t-sub flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-1.5 text-left hover:bg-slate-50"
        data-testid="meet-papers"
        data-guide="fn-show-paper"
      >
        <MonitorUp aria-hidden="true" className="size-4 shrink-0 text-brand-700" />
        <span className="min-w-0 flex-1 break-keep text-slate-700">
          <strong className="font-semibold text-slate-900">만나서 보여 드릴 것 {choices.length}</strong>
        </span>
        <span aria-hidden="true" className="shrink-0 text-slate-400">›</span>
      </button>
      {pick && !showing && (
        <Modal
          open
          title="만나서 보여 드릴 것"
          onClose={() => setPick(null)}
          footer={
            <Button variant="primary" disabled={!chosen.length || busy} onClick={() => void start(chosen)} data-testid="meet-papers-start">
              {busy ? '여는 중…' : '크게 보여 드리기'}
            </Button>
          }
        >
          <div className="flex flex-col gap-2" data-testid="meet-papers-pick">
            {choices.map((c) => (
              <label key={c.key} className="tap flex min-h-11 cursor-pointer items-center gap-2.5 rounded-(--radius-control) border border-slate-200 bg-white px-3 py-1.5" data-testid="meet-paper" data-key={c.key}>
                <input
                  type="checkbox"
                  checked={pick.has(c.key)}
                  onChange={() => {
                    const next = new Set(pick)
                    if (!next.delete(c.key)) next.add(c.key)
                    setPick(next)
                  }}
                  className="size-5 shrink-0 accent-brand-600"
                />
                <span className="t-body min-w-0 break-keep text-slate-900">
                  {c.title}
                  {(c.note || (blank && c.key === 'diagnosis')) && <span className="t-sub text-slate-500"> — {c.note ?? '아직 제안드릴 것이 없어요'}</span>}
                </span>
              </label>
            ))}
            {fail && (
              <p role="alert" className="t-sub break-keep text-danger-700" data-testid="meet-papers-fail">
                지금 인터넷이 끊겨 열지 못했어요 — 연결되면 다시 눌러 주세요
              </p>
            )}
            <p className="t-sub break-keep text-slate-600">고객께 드리는 종이만 나와요 — 수수료 · 메모 · 다른 고객은 안 보여요. 닫을 때는 두 번 눌러요.</p>
          </div>
        </Modal>
      )}
      {showing && Deck && (
        <Deck
          record={record}
          records={records}
          workspaceId={workspaceId}
          today={today}
          keys={showing}
          intro={intro}
          onClose={() => {
            setShowing(null)
            setPick(null)
          }}
        />
      )}
    </>
  )
}
