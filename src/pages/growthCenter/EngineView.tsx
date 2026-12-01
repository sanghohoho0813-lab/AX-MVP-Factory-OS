/**
 * 성장관리 센터 — 엔진(3단계). 서버가 업체마다 후보를 계산해 승인 대기열에 넣는다(고객이 로그인하지 않아도).
 *  1) 지금 상태 세 줄(자동 공개 · 예약 실행 · 멈춤) → 2) [전체 다시 계산] 큰 단추 하나 → 3) 업체별 결과(5곳씩 · 업체 한 곳만 다시).
 *  안전 모드(자동 공개 꺼짐)에서는 무엇을 계산해도 고객 화면은 그대로 — 승인 대기 · 다시 볼 항목에서 사람이 고른다.
 *  예약 실행 · 자동 공개 켜기는 여기서 못 한다(대표 승인 뒤 SQL — docs/GROWTH_OPS_RUNBOOK.md).
 */
import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import {
  ENGINE_CATEGORY_LABEL,
  ENGINE_CATEGORY_ORDER,
  ENGINE_RUN_STATUS_LABEL,
  engineRun,
  engineSet,
  growthErrorText,
  serviceLabel,
  type EngineClient,
  type EngineRunResult,
  type EngineStatus,
} from '../../services/growthCenter'
import { Line, List, More } from './parts'
import { when } from './format'

const PAGE = 5

const FAIL_TEXT: Record<Exclude<EngineRunResult, { ok: true }>['reason'], string> = {
  off: '서버 설정이 아직 없어요(배포 · 키 확인) — 운영 순서서를 봐 주세요.',
  paused: '엔진이 멈춰 있어요 — [다시 켜기] 를 먼저 눌러 주세요.',
  locked: '다른 계산이 도는 중이에요 — 잠시 뒤 다시 눌러 주세요.',
  running: '같은 계산이 아직 도는 중이에요 — 잠시 뒤 다시 눌러 주세요.',
  not_allowed: '성장관리 권한이 있는 계정만 할 수 있어요.',
  not_installed: 'DB 3단계(0039)가 아직 없어요.',
  failed: '계산하지 못했어요 — 다시 눌러 주세요.',
}

/** 업체 한 곳의 대표 종류(가장 먼저 사람이 볼 것) */
function mainLine(c: EngineClient): string {
  if (c.status === 'error') return '계산 실패 — 다시 계산해 주세요'
  const parts = ENGINE_CATEGORY_ORDER.filter((k) => (c.counts[k] ?? 0) > 0).map((k) => `${ENGINE_CATEGORY_LABEL[k]} ${c.counts[k]}`)
  if ((c.counts.asks ?? 0) > 0) parts.push(`받을 자료 ${c.counts.asks}`)
  return parts.slice(0, 3).join(' · ') || '후보 없음'
}

export function EngineView({ ws, status, name, onChanged }: { ws: string; status: EngineStatus; name: (id: string) => string; onChanged: (msg: string) => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [resume, setResume] = useState<{ requestId: string; clientId: string | null } | null>(null)
  const [shown, setShown] = useState(PAGE)
  const [open, setOpen] = useState<EngineClient | null>(null)
  const last = status.runs[0]

  const run = async (clientId: string | null, requestId: string = crypto.randomUUID()) => {
    setBusy(true)
    setErr('')
    try {
      const r = await engineRun(ws, requestId, clientId)
      if (!r.ok) {
        setErr(FAIL_TEXT[r.reason])
        return
      }
      // 이미 끝난 실행(다 함 · 다섯 번 이어 함)을 다시 부른 것이면 [이어서 계산] 을 거둔다 — 새로 시작하는 단추로
      setResume(!r.already && (r.status === 'partial' || r.status === 'stopped') ? { requestId, clientId } : null)
      onChanged(
        r.already
          ? r.status === 'done'
            ? '이 계산은 이미 끝났어요.'
            : '이 계산은 다섯 번까지 이어 했어요 — [전체 다시 계산] 으로 새로 시작해 주세요.'
          : r.status === 'partial'
          ? `일부만 계산했어요(업체 ${r.done}곳) — [이어서 계산] 을 눌러 주세요.`
          : r.status === 'stopped'
            ? `멈췄어요(업체 ${r.done}곳까지) — 다시 켜고 이어서 계산할 수 있어요.`
            : `계산했어요 — 업체 ${r.done}곳 · 새 후보 ${r.created} · 고쳐 씀 ${r.refreshed}${r.failed ? ` · 실패 ${r.failed}` : ''}`,
      )
    } finally {
      setBusy(false)
    }
  }
  const toggle = async () => {
    setBusy(true)
    setErr('')
    try {
      await engineSet(ws, status.config.paused ? 'resume' : 'pause')
      onChanged(status.config.paused ? '엔진을 다시 켰어요.' : '엔진을 멈췄어요 — 도는 계산은 다음 업체에서 멈춰요.')
    } catch (cause) {
      setErr(growthErrorText(cause, '바꾸지 못했어요 — 다시 눌러 주세요.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-4 space-y-4" data-testid="gc-engine">
      <List testId="gc-engine-config">
        <Line label="자동 공개" value={status.config.autoPublish ? '켜짐' : '꺼짐 — 승인 대기열에만'} testId="gc-engine-auto" />
        <Line label="예약 실행(하루 한 번)" value={status.config.cronEnabled ? (status.config.cronTarget ? '켜짐' : '켜짐 · 이 작업공간 빠짐') : '꺼짐'} testId="gc-engine-cron" />
        <Line label="마지막 계산" value={last ? `${when(last.startedAt)} · ${ENGINE_RUN_STATUS_LABEL[last.status] ?? last.status}` : '아직 없음'} testId="gc-engine-last" />
      </List>

      {status.config.paused ? (
        <p className="t-body font-semibold text-danger-700" data-testid="gc-engine-paused">
          엔진이 멈춰 있어요.
        </p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {resume ? (
          <Button variant="primary" disabled={busy || status.config.paused} onClick={() => void run(resume.clientId, resume.requestId)} data-testid="gc-engine-resume-run" data-guide="fn-growth-engine-run">
            이어서 계산
          </Button>
        ) : (
          <Button variant="primary" disabled={busy || status.config.paused} onClick={() => void run(null)} data-testid="gc-engine-run" data-guide="fn-growth-engine-run">
            {busy ? '계산하는 중…' : '전체 다시 계산'}
          </Button>
        )}
        <Button variant="secondary" disabled={busy} onClick={() => void toggle()} data-testid={status.config.paused ? 'gc-engine-unpause' : 'gc-engine-pause'}>
          {status.config.paused ? '다시 켜기' : '멈추기'}
        </Button>
      </div>
      {err ? (
        <p className="t-sub text-danger-700" role="alert" data-testid="gc-engine-err">
          {err}
        </p>
      ) : null}

      {status.clients.length === 0 ? (
        <p className="t-body text-slate-700" data-testid="gc-engine-empty">
          아직 계산한 업체가 없어요.
        </p>
      ) : (
        <>
          <List testId="gc-engine-clients">
            {status.clients.slice(0, shown).map((c) => (
              <li key={c.clientId}>
                <button type="button" onClick={() => setOpen(c)} data-testid="gc-engine-client" data-client={c.clientId} className="tap flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
                  <span className="min-w-0 flex-1">
                    <span className="t-body block truncate font-semibold text-slate-900">{c.company || name(c.clientId)}</span>
                    <span className={`t-meta block truncate ${c.status === 'error' ? 'text-danger-700' : 'text-slate-600'}`}>{mainLine(c)}</span>
                  </span>
                  <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                </button>
              </li>
            ))}
          </List>
          <More shown={shown} total={status.clients.length} onMore={() => setShown((x) => x + 20)} />
        </>
      )}

      {status.runs.length > 0 && (
        <details className="rounded-(--radius-panel) border border-slate-200 bg-white" data-testid="gc-engine-runs">
          <summary className="tap t-sub cursor-pointer px-4 py-3 font-semibold text-slate-800">계산 기록 {status.runs.length}</summary>
          <ul className="divide-y divide-slate-100 border-t border-slate-100">
            {status.runs.map((r) => (
              <li key={r.id} className="t-meta px-4 py-2.5 text-slate-700" data-testid="gc-engine-run-row">
                {when(r.startedAt)} · {r.trigger === 'cron' ? '예약' : '수동'} · {r.scope === 'client' ? name(r.clientId ?? '') || '업체 한 곳' : '전체'} · {ENGINE_RUN_STATUS_LABEL[r.status] ?? r.status} · 업체 {r.done}/{r.total}
                {r.failed ? ` · 실패 ${r.failed}` : ''} · 새 후보 {r.created}
              </li>
            ))}
          </ul>
        </details>
      )}

      {open && (
        <Modal open onClose={() => setOpen(null)} title={open.company || name(open.clientId)}>
          <ul className="divide-y divide-slate-100" data-testid="gc-engine-detail">
            {ENGINE_CATEGORY_ORDER.filter((k) => (open.counts[k] ?? 0) > 0).map((k) => (
              <li key={k} className="t-sub flex justify-between py-2">
                <span className="text-slate-700">{ENGINE_CATEGORY_LABEL[k]}</span>
                <span className="font-semibold text-slate-900 tabular-nums">{open.counts[k]}</span>
              </li>
            ))}
          </ul>
          {open.asks.length > 0 && (
            <div className="mt-3" data-testid="gc-engine-asks">
              <p className="t-sub font-semibold text-slate-900">받을 자료</p>
              <ul className="mt-1 space-y-1">
                {open.asks.slice(0, 5).map((a) => (
                  <li key={`${a.serviceId}:${a.ask}`} className="t-meta text-slate-700">
                    {a.ask} · {serviceLabel(a.serviceId)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="t-meta mt-3 text-slate-500">마지막 계산 {when(open.lastAt)}</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button
              variant="primary"
              disabled={busy || status.config.paused}
              onClick={() => {
                const id = open.clientId
                setOpen(null)
                void run(id)
              }}
              data-testid="gc-engine-one"
            >
              이 업체만 다시 계산
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
