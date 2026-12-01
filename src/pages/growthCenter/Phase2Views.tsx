/**
 * 성장관리 센터 2단계 보기(0038) — 대표만(성장관리 권한 · DB 가 판단).
 *
 *  - 공고로 보내기(?view=match): 공고 찾기 → 공고 하나 → 맞는 업체(추천 엔진 판정 그대로) → 고르기 · 업체마다 고객 글 고치기 →
 *    [고객 화면 미리보기] → [n곳에 올리기](일괄 발행 · 승인까지 한 번에 · 기록은 DB 감사 줄 + 항목 기록).
 *  - 다시 볼 항목(?view=rereview): 공고 정정 · 취소 · 접수 끝 · 규칙 멈춤 · 판 바뀜 → [다시 승인] · [내리기] · [보완 과제].
 *  - 업체별 진행(?view=clients): 업체마다 관심 · 상담 · 본 사람 → 한 곳(&client=) 탭 셋: 항목 · 시기 일정 · 기록 + [고객 화면으로 보기].
 *  - 규칙 관문: 승인 대기 안 한 줄 → 규칙마다 자동 공개 여부 · 막는 까닭(읽기만 — 켜는 것은 검증 기록 뒤 SQL · 화면에서 켜지 않는다).
 * 고객에게 보이는 글은 제목(80) · 한 줄(200)만. 금액은 검증된 공고만 · 그 밖은 '확인 필요'(DB 가 정한다).
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, ChevronRight, Circle, Pencil, Search } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { useToast } from '../../components/ui/toastContext'
import type { ClientOpsRecord } from '../../types/clientOps'
import { ITEM_STATE_LABEL, type ItemState } from '../../services/growth/itemState'
import { GATE_BLOCK_LABEL, RULE_BASIS_LABEL, ruleBasis, type GateBlock } from '../../services/growth/rules'
import {
  ELIGIBILITY_LABEL,
  FIT_LABEL,
  REREVIEW_REASON_LABEL,
  matchClientsForNotice,
  publishRows,
  seasonPlan,
  type NoticeMatch,
} from '../../services/growth/centerFlow'
import {
  CONSULT_STATUS_LABEL,
  addRemedies,
  clientTimeline,
  growthErrorText,
  listCentralNotices,
  listClientItems,
  previewClient,
  publishBatch,
  reopenItem,
  reviewItem,
  ruleGates,
  serviceLabel,
  topicsText,
  viewCounts,
  type CentralNotice,
  type ClientItem,
  type ConsultStatus,
  type PreviewItem,
  type RereviewRow,
  type RuleGate,
  type TimelineEntry,
} from '../../services/growthCenter'
import { List, More } from './parts'
import { md, when } from './format'

const PAGE = 5
const kstToday = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10)
const stateLabel = (s: string) => ITEM_STATE_LABEL[s as ItemState] ?? '상태 바뀜'

/* ================= 공고로 보내기 ================= */
export function MatchView({ ws, clients, onPublished }: { ws: string; clients: readonly ClientOpsRecord[]; onPublished: (msg: string) => void }) {
  const [params, setParams] = useSearchParams()
  const noticeId = params.get('notice')
  const [query, setQuery] = useState('')
  const [notices, setNotices] = useState<CentralNotice[] | null>(null)
  const [err, setErr] = useState('')
  const [shown, setShown] = useState(PAGE)

  const search = useCallback(async (q: string) => {
    setErr('')
    try {
      setNotices(await listCentralNotices(q))
      setShown(PAGE)
    } catch (cause) {
      setErr(growthErrorText(cause, '공고를 읽지 못했어요 — 다시 눌러 주세요.'))
      setNotices([])
    }
  }, [])
  useEffect(() => {
    void search('')
  }, [search])

  const picked = notices?.find((n) => n.id === noticeId) ?? null
  const pick = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('notice', id)
    else next.delete('notice')
    setParams(next)
  }

  if (noticeId && picked) return <NoticeMatches ws={ws} clients={clients} notice={picked} onBack={() => pick(null)} onPublished={onPublished} />

  return (
    <div className="mt-4" data-testid="gc-match">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void search(query)
        }}
      >
        <label className="relative min-w-0 flex-1">
          <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="공고 이름으로 찾기"
            aria-label="공고 이름으로 찾기"
            className="h-11 w-full rounded-(--radius-control) border border-slate-300 bg-white pr-3 pl-9"
            data-testid="gc-notice-search"
          />
        </label>
        <Button type="submit" data-testid="gc-notice-find">
          찾기
        </Button>
      </form>
      {err && <p className="t-sub mt-2 text-danger-700">{err}</p>}
      {notices === null ? (
        <p className="t-sub mt-3 text-slate-600">불러오는 중…</p>
      ) : notices.length === 0 ? (
        <p className="t-body mt-3 text-slate-700" data-testid="gc-notice-empty">
          열린 공고가 없어요.
        </p>
      ) : (
        <div className="mt-3">
          <List testId="gc-notices">
            {notices.slice(0, shown).map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => pick(n.id)} data-testid="gc-notice-row" className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="t-body block truncate font-semibold text-slate-900">{n.title}</span>
                    <span className="t-meta block truncate text-slate-600">
                      {n.apply_end ? `마감 ${md(n.apply_end)}` : '마감 글 확인'}
                      {n.agency ? ` · ${n.agency}` : ''}
                      {n.noticeStatus === 'corrected' ? ' · 정정됨' : ''}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </List>
          <More shown={shown} total={notices.length} onMore={() => setShown((x) => x + 20)} />
        </div>
      )}
    </div>
  )
}

function NoticeMatches({ ws, clients, notice, onBack, onPublished }: { ws: string; clients: readonly ClientOpsRecord[]; notice: CentralNotice; onBack: () => void; onPublished: (msg: string) => void }) {
  const matches = useMemo(() => matchClientsForNotice(clients, notice, kstToday()), [clients, notice])
  const [selected, setSelected] = useState<Set<string>>(() => new Set(matches.filter((m) => m.preselect).map((m) => m.clientId)))
  const [edits, setEdits] = useState<Map<string, { title: string; reason: string }>>(() => new Map())
  const [editing, setEditing] = useState<NoticeMatch | null>(null)
  const [preview, setPreview] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [shown, setShown] = useState(PAGE)
  const textOf = (m: NoticeMatch) => edits.get(m.clientId) ?? { title: m.candidate.title, reason: m.candidate.reason }
  const chosen = matches.filter((m) => selected.has(m.clientId))
  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  const send = async () => {
    setBusy(true)
    setErr('')
    try {
      const rows = publishRows(chosen.map((m) => ({ clientId: m.clientId, candidate: m.candidate, ...textOf(m) })), ws)
      const r = await publishBatch(rows)
      setConfirm(false)
      const hidden = r.published - r.shown
      onPublished(
        [`${r.shown}곳 고객 화면에 올렸어요`, hidden > 0 ? `${hidden}곳은 승인했지만 지금은 안 보여요(고객이 숨김 · 공고 · 규칙)` : '', r.skipped > 0 ? `${r.skipped}곳은 건너뜀(서비스 숨김 · 닫힌 공고)` : '']
          .filter(Boolean)
          .join(' · '),
      )
    } catch (cause) {
      setErr(growthErrorText(cause, '올리지 못했어요 — 아무것도 바뀌지 않았어요. 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-4" data-testid="gc-match-notice">
      <button type="button" onClick={onBack} data-testid="gc-match-back" className="tap t-sub -ml-1 rounded-(--radius-control) px-1 py-1 font-semibold text-brand-700 hover:bg-slate-50">
        ‹ 다른 공고
      </button>
      <p className="t-body mt-1 font-semibold break-keep text-slate-900">{notice.title}</p>
      <p className="t-meta mt-0.5 text-slate-600">
        맞는 업체 {matches.length}곳 · 고른 {chosen.length}곳{notice.apply_end ? ` · 마감 ${md(notice.apply_end)}` : ''}
      </p>
      {matches.length === 0 ? (
        <p className="t-body mt-3 break-keep text-slate-700" data-testid="gc-match-empty">
          이 공고에 맞는 업체가 없어요(업종 · 지역 · 업력 기준).
        </p>
      ) : (
        <>
          <div className="mt-3">
            <List testId="gc-match-list">
              {matches.slice(0, shown).map((m) => {
                const on = selected.has(m.clientId)
                return (
                  <li key={m.clientId} className="flex items-center" data-testid="gc-match-row" data-client={m.clientId} data-selected={on ? '1' : '0'}>
                    <button type="button" onClick={() => toggle(m.clientId)} aria-pressed={on} data-testid="gc-match-check" className="tap flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      {on ? <CheckCircle2 aria-hidden="true" className="size-5 shrink-0 text-brand-600" /> : <Circle aria-hidden="true" className="size-5 shrink-0 text-slate-300" />}
                      <span className="min-w-0 flex-1">
                        <span className="t-body block truncate font-semibold text-slate-900">{m.company}</span>
                        <span className="t-meta block truncate text-slate-600">
                          {FIT_LABEL[m.candidate.fit]} · {ELIGIBILITY_LABEL[m.candidate.eligibility]}
                          {edits.has(m.clientId) ? ' · 글 고침' : ''}
                        </span>
                      </span>
                    </button>
                    <button type="button" onClick={() => setEditing(m)} aria-label={`${m.company} 고객 글 고치기`} data-testid="gc-match-edit" className="tap mr-2 inline-flex size-10 shrink-0 items-center justify-center rounded-(--radius-control) text-slate-600 hover:bg-slate-50">
                      <Pencil aria-hidden="true" className="size-4" />
                    </button>
                  </li>
                )
              })}
            </List>
            <More shown={shown} total={matches.length} onMore={() => setShown((x) => x + 20)} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => setPreview(true)} disabled={chosen.length === 0} data-testid="gc-match-preview">
              고객 화면 미리보기
            </Button>
            <Button variant="primary" onClick={() => setConfirm(true)} disabled={chosen.length === 0} data-testid="gc-match-send" data-guide="fn-growth-match-send">
              {chosen.length}곳에 올리기
            </Button>
          </div>
        </>
      )}
      {editing && (
        <EditTextModal
          match={editing}
          value={textOf(editing)}
          onClose={() => setEditing(null)}
          onSave={(v) => {
            setEdits((m) => new Map(m).set(editing.clientId, v))
            setEditing(null)
          }}
        />
      )}
      {preview && (
        <Modal open title="고객 화면 미리보기" onClose={() => setPreview(false)}>
          <div className="flex flex-col gap-2" data-testid="gc-match-preview-modal">
            <p className="t-meta text-slate-600">고객 AX · 홈페이지에 이렇게 보여요(업체마다).</p>
            {chosen.slice(0, 10).map((m) => (
              <CustomerCard
                key={m.clientId}
                company={m.company}
                item={{ title: textOf(m).title, reason: textOf(m).reason, deadline: m.candidate.deadline, checkNeeded: m.candidate.eligibility !== 'confirmed', amountLabel: notice.amountVerified ? '공고 금액(검증됨)' : '확인 필요', obligation: false }}
              />
            ))}
            {chosen.length > 10 && <p className="t-meta text-slate-600">외 {chosen.length - 10}곳</p>}
          </div>
        </Modal>
      )}
      {confirm && (
        <Modal
          open
          title={`${chosen.length}곳에 올릴까요?`}
          onClose={() => setConfirm(false)}
          footer={
            <div className="flex justify-end gap-2">
              <Button onClick={() => setConfirm(false)} disabled={busy}>
                취소
              </Button>
              <Button variant="primary" onClick={() => void send()} disabled={busy} data-testid="gc-match-confirm">
                {busy ? '올리는 중…' : '올리기'}
              </Button>
            </div>
          }
        >
          <p className="t-body break-keep text-slate-800">고른 업체의 고객 화면(연결된 AX · 홈페이지 계정)에 보여요. 문자 · 메일은 보내지 않아요.</p>
          <p className="t-meta mt-2 break-keep text-slate-600">서비스를 숨긴 업체 · 닫힌 공고는 건너뛰어요. 나중에 [다시 볼 항목] 에서 내릴 수 있어요.</p>
          {err && <p className="t-sub mt-2 text-danger-700">{err}</p>}
        </Modal>
      )}
    </div>
  )
}

function EditTextModal({ match, value, onClose, onSave }: { match: NoticeMatch; value: { title: string; reason: string }; onClose: () => void; onSave: (v: { title: string; reason: string }) => void }) {
  const [title, setTitle] = useState(value.title)
  const [reason, setReason] = useState(value.reason)
  const c = match.candidate
  return (
    <Modal
      open
      title={match.company}
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => onSave({ title, reason })} disabled={!title.trim()} data-testid="gc-match-save">
            이 글로
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="gc-match-edit-modal">
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">고객에게 보일 제목</span>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className="h-11 rounded-(--radius-control) border border-slate-300 px-3" data-testid="gc-match-title" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="t-sub font-semibold text-slate-800">고객에게 보일 한 줄</span>
          <textarea value={reason} maxLength={200} rows={3} onChange={(e) => setReason(e.target.value)} className="rounded-(--radius-control) border border-slate-300 px-3 py-2" data-testid="gc-match-reason" />
        </label>
        <p className="t-sub break-keep text-slate-600">
          <span className="font-semibold">내부 근거(고객에게 안 보임)</span> · {c.internalNote || '—'}
        </p>
        {c.needs.length > 0 && <p className="t-sub break-keep text-slate-600">받을 자료 · {c.needs.join(', ')}</p>}
      </div>
    </Modal>
  )
}

/** 고객 화면 카드 한 장(미리보기 · 기록 0) */
function CustomerCard({ company, item }: { company?: string; item: Pick<PreviewItem, 'title' | 'reason' | 'deadline' | 'checkNeeded' | 'amountLabel' | 'obligation'> }) {
  return (
    <div className="rounded-(--radius-panel) border border-slate-200 bg-white p-3" data-testid="gc-customer-card">
      {company && <p className="t-meta text-slate-500">{company}</p>}
      <p className="t-body font-semibold break-keep text-slate-900">{item.title}</p>
      {item.reason && <p className="t-sub mt-0.5 break-keep text-slate-700">{item.reason}</p>}
      <p className="t-meta mt-1 text-slate-600">
        {[item.obligation ? '꼭 해야 하는 일' : '', item.deadline ? `마감 ${md(item.deadline)}` : '', item.amountLabel ? `금액 ${item.amountLabel}` : '', item.checkNeeded ? '자격 확인 필요' : ''].filter(Boolean).join(' · ')}
      </p>
    </div>
  )
}

/* ================= 다시 볼 항목 ================= */
export function RereviewView({ rows, name, onChanged }: { rows: readonly RereviewRow[]; name: (id: string) => string; onChanged: (msg: string) => void }) {
  const [open, setOpen] = useState<RereviewRow | null>(null)
  const [remedyFor, setRemedyFor] = useState<{ id: string; title: string } | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const reopen = async () => {
    if (!open) return
    setBusy(true)
    setErr('')
    try {
      const r = await reopenItem(open.id)
      setOpen(null)
      onChanged(r.visible ? '다시 열었어요 — 고객 화면에 보여요.' : '다시 열었어요(승인 · 규칙에 따라 보여요).')
    } catch (cause) {
      setErr(growthErrorText(cause, '다시 열지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  const act = async (decision: 'approve' | 'reject') => {
    if (!open) return
    setBusy(true)
    setErr('')
    try {
      const r = await reviewItem(open.id, decision)
      setOpen(null)
      onChanged(decision === 'approve' ? (r.visible ? '다시 승인했어요 — 고객 화면에 보여요.' : '다시 승인했어요(지금은 공고 · 규칙 때문에 안 보여요).') : '내렸어요 — 고객 화면에서 빠져요.')
    } catch (cause) {
      setErr(growthErrorText(cause, '하지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="mt-4">
      {rows.length === 0 ? (
        <p className="t-body text-slate-700" data-testid="gc-rereview-empty">
          다시 볼 항목이 없어요.
        </p>
      ) : (
        <>
          <List testId="gc-rereview">
            {rows.slice(0, shown).map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => setOpen(r)} data-testid="gc-rereview-row" className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="t-body block truncate font-semibold text-slate-900">{r.title}</span>
                    <span className="t-meta block truncate text-slate-600">
                      {name(r.clientId)} · {r.reasons.map((x) => REREVIEW_REASON_LABEL[x] ?? x).join(' · ')}
                    </span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </List>
          <More shown={shown} total={rows.length} onMore={() => setShown((x) => x + 20)} />
        </>
      )}
      {open && (
        <Modal
          open
          title="다시 볼 항목"
          onClose={() => setOpen(null)}
          footer={
            open.state === 'expired' ? (
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="primary" onClick={() => void reopen()} disabled={busy} data-testid="gc-rr-reopen">
                  다시 열기
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2">
                <Button onClick={() => setRemedyFor({ id: open.id, title: open.title })} disabled={busy} data-testid="gc-rr-remedy">
                  보완 과제
                </Button>
                <Button onClick={() => void act('reject')} disabled={busy} data-testid="gc-rr-reject">
                  내리기
                </Button>
                <Button variant="primary" onClick={() => void act('approve')} disabled={busy} data-testid="gc-rr-approve">
                  다시 승인
                </Button>
              </div>
            )
          }
        >
          <div className="flex flex-col gap-2" data-testid="gc-rereview-modal">
            <p className="t-body font-semibold break-keep text-slate-900">{open.title}</p>
            <p className="t-sub text-slate-600">
              {name(open.clientId)} · {serviceLabel(open.serviceId)} · {stateLabel(open.state)}
            </p>
            <p className="t-sub break-keep text-danger-700">{open.reasons.map((x) => REREVIEW_REASON_LABEL[x] ?? x).join(' · ')}</p>
            <p className="t-meta break-keep text-slate-600">
              {open.state === 'expired' ? '끝났던 공고가 다시 열렸어요 — [다시 열기] 를 누르면 고객 화면에 다시 보여요.' : '바뀐 공고 · 규칙을 확인했으면 [다시 승인]. 고객이 이미 상담 · 진행 중이면 그대로 보여요.'}
            </p>
            {err && <p className="t-sub text-danger-700">{err}</p>}
          </div>
        </Modal>
      )}
      {remedyFor && (
        <RemedyModal
          item={remedyFor}
          onClose={() => setRemedyFor(null)}
          onDone={(n) => {
            setRemedyFor(null)
            setOpen(null)
            onChanged(`보완 과제 ${n}개를 올렸어요 — 고객 화면에 보여요.`)
          }}
        />
      )}
    </div>
  )
}

/** 보완 과제(반려 · 부결 뒤) — 3칸까지 · 제목만 있으면 됨 */
export function RemedyModal({ item, onClose, onDone }: { item: { id: string; title: string }; onClose: () => void; onDone: (n: number) => void }) {
  const [tasks, setTasks] = useState([{ title: '', reason: '' }, { title: '', reason: '' }, { title: '', reason: '' }])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const filled = tasks.filter((t) => t.title.trim())
  const save = async () => {
    setBusy(true)
    setErr('')
    try {
      onDone(await addRemedies(item.id, filled))
    } catch (cause) {
      setErr(growthErrorText(cause, '올리지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      open
      title="보완 과제"
      onClose={onClose}
      footer={
        <div className="flex justify-end">
          <Button variant="primary" onClick={() => void save()} disabled={busy || filled.length === 0} data-testid="gc-remedy-save">
            {filled.length}개 올리기
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3" data-testid="gc-remedy-modal">
        <p className="t-sub break-keep text-slate-600">'{item.title}' 다음에 고객이 할 일(예: 재무제표 보완 · 다음 공고 준비)</p>
        {tasks.map((t, i) => (
          <div key={i} className="flex flex-col gap-1">
            <input
              value={t.title}
              maxLength={80}
              placeholder={`과제 ${i + 1}`}
              onChange={(e) => setTasks((xs) => xs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
              className="h-11 rounded-(--radius-control) border border-slate-300 px-3"
              data-testid={`gc-remedy-title-${i}`}
            />
            {t.title.trim() && (
              <input
                value={t.reason}
                maxLength={200}
                placeholder="고객에게 보일 한 줄(선택)"
                onChange={(e) => setTasks((xs) => xs.map((x, j) => (j === i ? { ...x, reason: e.target.value } : x)))}
                className="h-11 rounded-(--radius-control) border border-slate-300 px-3"
                data-testid={`gc-remedy-reason-${i}`}
              />
            )}
          </div>
        ))}
        {err && <p className="t-sub text-danger-700">{err}</p>}
      </div>
    </Modal>
  )
}

/* ================= 업체별 진행 ================= */
const ENGAGED = new Set(['interested', 'consult_requested', 'in_progress'])

export function ClientsView({ ws, clients, name }: { ws: string; clients: readonly ClientOpsRecord[]; name: (id: string) => string }) {
  const [params, setParams] = useSearchParams()
  const clientId = params.get('client')
  const [items, setItems] = useState<ClientItem[] | null>(null)
  const [views, setViews] = useState<Map<string, number>>(new Map())
  const [err, setErr] = useState('')
  const [shown, setShown] = useState(PAGE)
  const load = useCallback(async () => {
    setErr('')
    try {
      const it = await listClientItems(ws)
      setItems(it)
      setViews(await viewCounts(it.map((x) => x.id)).catch(() => new Map<string, number>()))
    } catch (cause) {
      setErr(growthErrorText(cause, '읽지 못했어요 — 다시 눌러 주세요.'))
      setItems([])
    }
  }, [ws])
  useEffect(() => {
    void load()
  }, [load])
  const go = (id: string | null) => {
    const next = new URLSearchParams(params)
    if (id) next.set('client', id)
    else next.delete('client')
    setParams(next)
  }
  const rows = useMemo(() => {
    const by = new Map<string, { id: string; engaged: number; viewers: number; total: number; last: string }>()
    for (const it of items ?? []) {
      const r = by.get(it.clientId) ?? { id: it.clientId, engaged: 0, viewers: 0, total: 0, last: '' }
      r.total += 1
      if (ENGAGED.has(it.state)) r.engaged += 1
      r.viewers += views.get(it.id) ?? 0
      if (it.updatedAt > r.last) r.last = it.updatedAt
      by.set(it.clientId, r)
    }
    return [...by.values()].sort((a, b) => b.engaged - a.engaged || b.last.localeCompare(a.last))
  }, [items, views])

  const record = clients.find((c) => c.id === clientId)
  if (clientId) {
    return <ClientDetail ws={ws} clientId={clientId} record={record ?? null} company={name(clientId)} items={(items ?? []).filter((x) => x.clientId === clientId)} views={views} onBack={() => go(null)} onChanged={() => void load()} />
  }
  return (
    <div className="mt-4">
      {err && <p className="t-sub mb-2 text-danger-700">{err}</p>}
      {items === null ? (
        <p className="t-sub text-slate-600">불러오는 중…</p>
      ) : rows.length === 0 ? (
        <p className="t-body text-slate-700" data-testid="gc-clients-empty">
          아직 올린 항목이 있는 업체가 없어요.
        </p>
      ) : (
        <>
          <List testId="gc-clients">
            {rows.slice(0, shown).map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => go(r.id)} data-testid="gc-clients-row" className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="t-body block truncate font-semibold text-slate-900">{name(r.id)}</span>
                    <span className="t-meta block truncate text-slate-600">
                      항목 {r.total} · 본 사람 {r.viewers}
                    </span>
                  </span>
                  <span className={`t-sub shrink-0 font-semibold ${r.engaged > 0 ? 'text-danger-700' : 'text-slate-500'}`}>{r.engaged > 0 ? `관심 ${r.engaged}` : '관심 0'}</span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </List>
          <More shown={shown} total={rows.length} onMore={() => setShown((x) => x + 20)} />
        </>
      )}
    </div>
  )
}

type DetailTab = 'items' | 'season' | 'log'
const DETAIL_TAB: Record<DetailTab, string> = { items: '항목', season: '시기 일정', log: '기록' }
const KIND_TAG: Record<ClientItem['itemKind'], string> = { recommendation: '', obligation: '꼭 해야 하는 일', remedy: '보완 과제' }
const ACTOR_LABEL: Record<string, string> = { customer: '고객', installation: '고객(AX)', portal: '고객(홈페이지)', staff: '담당자', system: '자동' }

function ClientDetail({ ws, clientId, record, company, items, views, onBack, onChanged }: { ws: string; clientId: string; record: ClientOpsRecord | null; company: string; items: ClientItem[]; views: Map<string, number>; onBack: () => void; onChanged: () => void }) {
  const { showToast } = useToast()
  const [tab, setTab] = useState<DetailTab>('items')
  const [log, setLog] = useState<TimelineEntry[] | null>(null)
  const [preview, setPreview] = useState<PreviewItem[] | null>(null)
  const [itemOpen, setItemOpen] = useState<ClientItem | null>(null)
  const [remedyFor, setRemedyFor] = useState<{ id: string; title: string } | null>(null)
  const [shown, setShown] = useState(PAGE)
  const season = useMemo(() => (record ? seasonPlan(record, kstToday()) : { lines: [], asks: [] }), [record])
  useEffect(() => {
    if (tab === 'log' && log === null) void clientTimeline(ws, clientId).then(setLog, () => setLog([]))
  }, [tab, log, ws, clientId])
  useEffect(() => setShown(PAGE), [tab])
  return (
    <div className="mt-4" data-testid="gc-client" data-client={clientId}>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onBack} data-testid="gc-client-back" className="tap t-sub -ml-1 rounded-(--radius-control) px-1 py-1 font-semibold text-brand-700 hover:bg-slate-50">
          ‹ 업체 목록
        </button>
        <span className="flex-1" />
        <Button size="sm" onClick={() => void previewClient(ws, clientId).then(setPreview, () => setPreview([]))} data-testid="gc-client-preview">
          고객 화면으로 보기
        </Button>
      </div>
      <p className="t-body mt-1 font-semibold break-keep text-slate-900">{company}</p>
      <nav aria-label="업체 보기" className="mt-2">
        <ul className="flex border-b border-slate-200">
          {(Object.keys(DETAIL_TAB) as DetailTab[]).map((t) => (
            <li key={t} className="min-w-0">
              <button
                type="button"
                onClick={() => setTab(t)}
                aria-current={tab === t ? 'page' : undefined}
                data-testid={`gc-client-tab-${t}`}
                className={`tap -mb-px min-h-11 border-b-2 px-3 font-semibold ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800'}`}
              >
                <span className="text-[0.875rem]">{DETAIL_TAB[t]}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {tab === 'items' && (
        <div className="mt-3">
          {items.length === 0 ? (
            <p className="t-body text-slate-700">아직 항목이 없어요.</p>
          ) : (
            <>
              <List testId="gc-client-items">
                {items.slice(0, shown).map((it) => (
                  <li key={it.id}>
                    <button type="button" onClick={() => setItemOpen(it)} data-testid="gc-client-item" data-state={it.state} className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                      <span className="min-w-0 flex-1">
                        <span className="t-body block truncate font-semibold text-slate-900">{it.title}</span>
                        <span className="t-meta block truncate text-slate-600">
                          {[KIND_TAG[it.itemKind], it.reviewStatus === 'candidate' ? '승인 전' : it.reviewStatus === 'rejected' ? '내림' : '', `본 사람 ${views.get(it.id) ?? 0}`].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className={`t-sub shrink-0 font-semibold ${ENGAGED.has(it.state) ? 'text-danger-700' : 'text-slate-600'}`}>{stateLabel(it.state)}</span>
                    </button>
                  </li>
                ))}
              </List>
              <More shown={shown} total={items.length} onMore={() => setShown((x) => x + 20)} />
            </>
          )}
        </div>
      )}

      {tab === 'season' && (
        <div className="mt-3" data-testid="gc-client-season">
          {!record ? (
            <p className="t-body text-slate-700">업체 기록을 읽지 못했어요.</p>
          ) : season.lines.length === 0 ? (
            <p className="t-body text-slate-700">지금 챙길 시기 일정이 없어요.</p>
          ) : (
            <List>
              {season.lines.slice(0, shown).map((l) => (
                <li key={`${l.kind}|${l.title}`} className="flex items-center gap-3 px-4 py-3" data-testid="gc-season-row">
                  <span className="t-sub w-12 shrink-0 font-semibold tabular-nums text-slate-700">{l.deadline ? md(l.deadline) : '—'}</span>
                  <span className="min-w-0 flex-1">
                    <span className="t-body block truncate font-semibold text-slate-900">{l.label}</span>
                    <span className="t-meta block truncate text-slate-600">{l.hard ? `담당자 판단 · ${l.title}` : l.title}</span>
                  </span>
                </li>
              ))}
            </List>
          )}
          {season.lines.length > shown && <More shown={shown} total={season.lines.length} onMore={() => setShown((x) => x + 20)} />}
          {season.asks.length > 0 && (
            <details className="mt-3 rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="gc-season-asks">
              <summary className="tap t-sub cursor-pointer px-4 py-3 font-semibold text-slate-800">받을 자료 {season.asks.length}가지</summary>
              <ul className="divide-y divide-slate-100 border-t border-slate-100">
                {season.asks.map((a) => (
                  <li key={a.ask} className="px-4 py-2.5">
                    <span className="t-sub block font-semibold break-keep text-slate-900">{a.ask}</span>
                    <span className="t-meta block break-keep text-slate-600">{a.why}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}

      {tab === 'log' && (
        <div className="mt-3" data-testid="gc-client-log">
          {log === null ? (
            <p className="t-sub text-slate-600">불러오는 중…</p>
          ) : log.length === 0 ? (
            <p className="t-body text-slate-700">아직 기록이 없어요.</p>
          ) : (
            <>
              <List>
                {log.slice(0, shown).map((e, i) => (
                  <li key={`${e.at}-${i}`} className="flex items-center gap-3 px-4 py-3" data-testid="gc-log-row" data-kind={e.kind}>
                    <span className="t-meta w-20 shrink-0 tabular-nums text-slate-600">{when(e.at)}</span>
                    <span className="min-w-0 flex-1">
                      <span className="t-sub block truncate font-semibold text-slate-900">{e.kind === 'consult' ? topicsText(e.title.split(',')) : e.title}</span>
                      <span className="t-meta block truncate text-slate-600">
                        {e.kind === 'view'
                          ? `본 사람 ${e.viewers}`
                          : e.kind === 'service'
                            ? `서비스 ${e.to === 'hidden' ? '전체 숨김' : '보류'}`
                            : `${e.kind === 'consult' ? `상담 ${e.to ? (CONSULT_STATUS_LABEL[e.to as ConsultStatus] ?? '단계 바뀜') : ''}` : e.to ? stateLabel(e.to) : ''}${e.actor ? ` · ${ACTOR_LABEL[e.actor] ?? '기록'}` : ''}`}
                      </span>
                    </span>
                  </li>
                ))}
              </List>
              <More shown={shown} total={log.length} onMore={() => setShown((x) => x + 20)} />
            </>
          )}
        </div>
      )}

      {itemOpen && (
        <Modal
          open
          title={itemOpen.title}
          onClose={() => setItemOpen(null)}
          footer={
            itemOpen.itemKind !== 'remedy' ? (
              <div className="flex justify-end">
                <Button onClick={() => setRemedyFor({ id: itemOpen.id, title: itemOpen.title })} data-testid="gc-item-remedy">
                  보완 과제 만들기
                </Button>
              </div>
            ) : undefined
          }
        >
          <ul className="divide-y divide-slate-100" data-testid="gc-item-modal">
            <li className="t-sub flex justify-between gap-3 py-2">
              <span className="text-slate-600">상태</span>
              <span className="font-semibold text-slate-900">{stateLabel(itemOpen.state)}</span>
            </li>
            <li className="t-sub flex justify-between gap-3 py-2">
              <span className="text-slate-600">서비스</span>
              <span className="font-semibold text-slate-900">{serviceLabel(itemOpen.serviceId)}</span>
            </li>
            <li className="t-sub flex justify-between gap-3 py-2">
              <span className="text-slate-600">마감 · 본 사람</span>
              <span className="font-semibold text-slate-900">
                {itemOpen.deadline ? md(itemOpen.deadline) : '—'} · {views.get(itemOpen.id) ?? 0}
              </span>
            </li>
          </ul>
        </Modal>
      )}
      {remedyFor && (
        <RemedyModal
          item={remedyFor}
          onClose={() => setRemedyFor(null)}
          onDone={(n) => {
            setRemedyFor(null)
            setItemOpen(null)
            showToast(`보완 과제 ${n}개를 올렸어요.`)
            onChanged()
          }}
        />
      )}
      {preview && (
        <Modal open title="고객 화면(지금)" onClose={() => setPreview(null)}>
          <div className="flex flex-col gap-2" data-testid="gc-client-preview-modal">
            {preview.length === 0 ? <p className="t-body text-slate-700">고객에게 보이는 항목이 없어요.</p> : preview.slice(0, 20).map((p) => <CustomerCard key={p.id} item={p} />)}
          </div>
        </Modal>
      )}
    </div>
  )
}

/* ================= 규칙 관문(읽기만) ================= */
export function GatesLine() {
  const [gates, setGates] = useState<RuleGate[] | null>(null)
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(10)
  useEffect(() => {
    // 켜진 규칙을 맨 위로(무엇이 지금 고객에게 저절로 가는지 먼저) · 그다음 번호 순
    void ruleGates().then((g) => setGates([...g].sort((a, b) => Number(b.live) - Number(a.live) || a.serviceId.localeCompare(b.serviceId))), () => setGates([]))
  }, [])
  if (!gates || gates.length === 0) return null
  const live = gates.filter((g) => g.live).length
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} data-testid="gc-gates-open" className="tap t-sub mt-3 flex w-full items-center gap-2 rounded-(--radius-control) px-1 py-2 text-left text-slate-700 hover:bg-slate-50">
        <span className="min-w-0 flex-1 break-keep">
          자동 공개 규칙 켜짐 {live} / {gates.length}
        </span>
        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
      </button>
      {open && (
        <Modal open title="자동 공개 규칙" onClose={() => setOpen(false)}>
          <div data-testid="gc-gates">
            <p className="t-meta mb-2 break-keep text-slate-600">켜려면 출처 전문 검증 · 같은 판 전문가 검증 · 법령 시행일 · 다시 볼 날이 모두 있어야 해요(화면에서 켜지 않아요).</p>
            <List>
              {gates.slice(0, shown).map((g) => (
                <li key={g.serviceId} className="flex items-center gap-3 px-4 py-2.5" data-testid="gc-gate-row" data-live={g.live ? '1' : '0'}>
                  <span className="min-w-0 flex-1">
                    <span className="t-sub block truncate font-semibold text-slate-900">{serviceLabel(g.serviceId)}</span>
                    {ruleBasis(g.serviceId) && (
                      <span className="t-meta block truncate text-slate-600" data-testid="gc-gate-basis">
                        {RULE_BASIS_LABEL[ruleBasis(g.serviceId)!]}
                      </span>
                    )}
                  </span>
                  <span className={`t-meta shrink-0 ${g.live ? 'font-semibold text-success-700' : 'text-slate-600'}`}>{g.live ? '켜짐' : (GATE_BLOCK_LABEL[g.blocks[0] as GateBlock] ?? g.blocks[0] ?? '꺼짐')}</span>
                </li>
              ))}
            </List>
            <More shown={shown} total={gates.length} onMore={() => setShown((x) => x + 30)} />
          </div>
        </Modal>
      )}
    </>
  )
}
