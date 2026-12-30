/**
 * 확인할 것 (D-158) — 모든 업체에서 프로그램이 준비한 것을 한 화면에.
 * 대표는 '맞아요 / 아니에요' 만 고른다. 서류를 올리면 여기로 결정 거리가 모인다.
 */
import { LoadFailed } from '../components/ui/LoadFailed'
import { useMissedRead } from '../lib/useMissedRead'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCheck } from 'lucide-react'
import { WorkspaceScope } from '../components/workspace/WorkspaceScope'
import { PageHeader } from '../components/ui/PageHeader'
import { Button } from '../components/ui/Button'
import { Blank } from '../components/ui/primitives'
import { useToast } from '../components/ui/toastContext'
import { DecisionList, useDecisionAnswer } from '../components/ops/DecisionList'
import { NO_DECISIONS, useAllDecisionsState } from '../components/ops/useAllDecisions'
import { useGrantData } from '../components/grants/useGrants'
import { featureUsable, useEntitlements } from '../lib/entitlementsStore'
import { listClients, saveClient } from '../services/clientOpsService'
import { listJournal } from '../services/journalService'
import { journalTouch } from '../services/recontact'
import type { DecisionTouch } from '../services/decisions'
import { useViewingPilot } from '../auth/osAccess'
import { DECISION_BULK_KINDS, DECISION_KIND_LABEL, type DecisionKind } from '../services/decisionLabels'
import { todayLocalDate } from '../lib/appClock'
import type { ClientOpsRecord } from '../types/clientOps'
import { useClientSaveNews } from '../services/clientSaveNews'

const KINDS: DecisionKind[] = ['fact', 'autofill', 'money', 'apply', 'doc', 'shelf', 'stale', 'module', 'next', 'grant', 'followup']

function DecideContent({ workspaceId, userId }: { workspaceId: string | null; userId: string | null }) {
  const { showToast } = useToast()
  const today = todayLocalDate()
  const [records, setRecords] = useState<ClientOpsRecord[]>([])
  // SYNC-6 업체 저장이 끝나면(합쳐 저장 · 같은 칸을 고른 뒤 포함) — 확인할 것도 그 판으로
  useClientSaveNews(setRecords)
  // D-160: 한 번에 여러 건 답할 때도 저장 직전의 최신 기록 위에 적는다
  const recordsRef = useRef(records)
  recordsRef.current = records
  const [loaded, setLoaded] = useState(false)
  const [kind, setKind] = useState<DecisionKind | 'all'>('all')
  const { notices, linkOf } = useGrantData(workspaceId)
  const { ent } = useEntitlements()
  const usable = useCallback((key: string) => featureUsable(ent, key), [ent])

  // D-1068 처음 읽기에 실패했으면 '확인할 것이 없습니다' 대신 [다시 불러오기]
  const { missed, done: readDone, fail: readFail } = useMissedRead(workspaceId)
  const [reading, setReading] = useState(false)
  const load = useCallback(() => {
    setReading(true)
    listClients(workspaceId)
      .then((r) => {
        setRecords(r)
        readDone()
      })
      .catch((cause) => {
        if (!readFail()) showToast(cause instanceof Error ? cause.message : '업체를 불러오지 못했습니다.')
      })
      .finally(() => {
        setLoaded(true)
        setReading(false)
      })
  }, [workspaceId, showToast, readDone, readFail])
  useEffect(() => {
    load()
  }, [load])

  // D-1026 '다시 연락' 은 업무 일기의 통화까지 봐야 묻는다(못 읽었거나 팀장 화면을 볼 때는 묻지 않는다)
  const lookingAt = useViewingPilot()
  const [touch, setTouch] = useState<DecisionTouch>(null)
  useEffect(() => {
    let alive = true
    if (lookingAt === null) listJournal(workspaceId).then((rows) => alive && setTouch(journalTouch(rows, today)), () => undefined)
    return () => {
      alive = false
    }
  }, [workspaceId, today, lookingAt])
  // D-479 업체가 많으면(60곳 넘게) 나눠서 모은다 — 모으는 동안 화면은 움직이고, 다 모이면 목록이 뜬다
  const { list, pending } = useAllDecisionsState(records, today, notices, usable, lookingAt === null ? touch : null)
  const all = list ?? NO_DECISIONS
  const gathering = pending && all.length === 0
  const shown = kind === 'all' ? all : all.filter((d) => d.kind === kind)
  const { answer, answerMany, busy } = useDecisionAnswer({
    workspaceId,
    userId,
    today,
    notices,
    latest: (id) => recordsRef.current.find((r) => r.id === id),
    save: async (next) => {
      const saved = await saveClient(next)
      setRecords((prev) => prev.map((r) => (r.id === saved.id ? saved : r)))
      return saved
    },
    linkOf,
  })
  const clients = new Set(all.map((d) => d.clientId)).size
  // D-210: 지우는 결정(주민등록번호일 수 있는 법인번호)은 '모두 맞아요' 에 넣지 않는다
  // D-303: 주주 관계는 골라야 해서 한꺼번에 처리하지 않는다
  const bulkable = shown.filter((d) => d.effect.type !== 'clear-corp-number' && d.effect.type !== 'holder-relation')

  if (missed) return <LoadFailed title="확인할 것" busy={reading} onRetry={() => void load()} />

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="확인할 것"
        descriptionAsHint
        description="올린 서류 · 업체 기록 · 받아 둔 공고를 읽고 프로그램이 먼저 준비했습니다. 맞으면 [맞아요], 아니면 [아니에요] 만 누르세요."
      />
      <p className="t-body text-slate-700" data-testid="decide-summary">
        {loaded && !gathering ? (all.length ? <><b className="font-bold text-slate-900">{clients}곳</b>에서 <b className="font-bold text-brand-700">{all.length}건</b></> : '서류에서 읽은 내용 가운데, 사람이 한 번 봐야 하는 것만 여기에 모여요.') : loaded ? `업체 ${records.length}곳에서 확인할 것을 모으는 중…` : '불러오는 중…'}
      </p>
      {all.length > 0 && (
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="종류">
          {(['all', ...KINDS] as (DecisionKind | 'all')[]).map((k) => {
            const n = k === 'all' ? all.length : all.filter((d) => d.kind === k).length
            if (k !== 'all' && n === 0) return null
            return (
              <button
                key={k}
                type="button"
                aria-pressed={kind === k}
                onClick={() => setKind(k)}
                data-testid={`decide-kind-${k}`}
                data-guide="fn-decide-kinds"
                className={`tap t-sub shrink-0 rounded-full border px-3 py-1.5 font-semibold whitespace-nowrap ${kind === k ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-700'}`}
              >
                {k === 'all' ? '전체' : DECISION_KIND_LABEL[k]} {n}
              </button>
            )
          })}
        </div>
      )}
      {/* D-160: 종류를 고르면 그 종류를 한 번에 — 카톡 문구(복사)는 하나씩 보내야 하므로 없다 */}
      {kind !== 'all' && DECISION_BULK_KINDS.includes(kind) && bulkable.length >= 2 && (
        <div className="flex flex-col gap-2 rounded-(--radius-control) border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center" data-testid="decide-bulk">
          <p className="t-sub min-w-0 flex-1 break-keep text-slate-700">
            {DECISION_KIND_LABEL[kind]} {bulkable.length}건을 다 읽어 보셨으면 한 번에 처리할 수 있어요.
          </p>
          <Button size="sm" variant="primary" className="self-start sm:self-auto" disabled={busy !== null} onClick={() => void answerMany(bulkable)} data-testid="decide-bulk-yes" data-guide="fn-decide-bulk">
            <CheckCheck aria-hidden="true" className="size-4" /> 이 {bulkable.length}건 모두 맞아요
          </Button>
        </div>
      )}
      {loaded && !gathering && all.length === 0 ? (
        <Blank
          title="지금 확인할 것이 없습니다. 업체에 서류를 올리면 프로그램이 읽고 맞는지 물어볼 것을 여기로 가져옵니다."
          icon={<CheckCheck className="size-7" />}
          action={
            <Link to="/ops/clients" className="t-sub font-semibold text-brand-700 hover:underline">
              고객 관리로 →
            </Link>
          }
        />
      ) : (
        shown.length > 0 && <DecisionList compact decisions={shown} busy={busy} resetKey={kind} linked={(id) => !!linkOf(id)} onAnswer={(d, a) => void answer(d, a)} />
      )}
    </div>
  )
}

export function OpsDecidePage() {
  return <WorkspaceScope>{(ctx) => <DecideContent workspaceId={ctx.workspaceId} userId={ctx.userId} />}</WorkspaceScope>
}
