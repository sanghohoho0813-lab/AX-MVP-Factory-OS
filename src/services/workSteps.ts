/**
 * D-1052 업무 하는 순서 — 한 번 적은 순서를 다음 고객에게 그대로.
 *
 * 업무 카드에는 '다음에 할 일' 한 칸뿐이라, 같은 일을 다른 고객에게 할 때마다 머릿속에서 다시 꺼내 적었고
 * 끝낸 걸음은 지우고 새로 적느라 어디까지 했는지 · 언제 했는지가 남지 않았다.
 *
 *  - 순서는 그 업체 업무 칸 안에(`ServiceState.steps`) — 새 표 0 · 따로 둔 '틀' 도 없다: 다음 고객에게는 **가장 최근에 그 업무를 한 고객의 순서**를 가져온다.
 *  - 있으면 '다음에 할 일' 은 늘 아직 안 끝낸 첫 걸음(그 글을 읽던 곳 — 오늘 · 일정 · 고객 카드 · 말로 묻기 — 이 그대로 따라온다).
 *  - 끝낸 걸음에는 끝낸 날이 남는다 → 이번 달 알리기 · 보고서 초안(꺼 둔 채 — 고객이 봐도 되면 켠다).
 *  - 언제까지를 적은 걸음은 일정 · 오늘에 뜬다(할 일을 따로 만들지 않는다).
 */
import type { ClientOpsRecord, ServiceKey, ServiceState, WorkStep } from '../types/clientOps'
import { serviceStateOf } from '../types/clientOps'
import { STEP_MAX, cleanStep, nextStepText } from './workStepsCore'
import { withActivity } from './clientOpsActivity'
import { withService } from './clientOpsService'
import { PITCH_START_NEXT } from './pitchState'

export { isUsualStep, starterSteps } from './workStepsUsual'
export { STEP_MAX, STEP_TEXT_MAX, cleanStep, nextOf, normalizeSteps, stepCount, stepsDoneIn } from './workStepsCore'

const newStepId = (): string => `st_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/** 여러 줄 글 → 걸음 글들(빈 줄 · 같은 글은 뺀다) */
export function stepLines(text: string): string[] {
  const out: string[] = []
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const t = cleanStep(raw)
    if (t && !out.includes(t)) out.push(t)
  }
  return out
}

/**
 * 고친 글 → 걸음. 같은 글은 그 걸음 그대로(끝낸 날 · 언제까지),
 * 글을 조금 고친 걸음은 — 남은 옛 걸음과 새 글이 **같은 자리에 하나씩**일 때만 그 걸음을 이어 쓴다(다른 일에 끝낸 표시가 옮겨 붙지 않게).
 */
export function stepsFromText(text: string, prev: readonly WorkStep[] = []): WorkStep[] {
  const lines = stepLines(text).slice(0, STEP_MAX)
  const left = new Map(prev.map((s, i) => [i, s]))
  const out: (WorkStep | null)[] = lines.map((t) => {
    const hit = [...left].find(([, s]) => s.text === t)
    if (!hit) return null
    left.delete(hit[0])
    return hit[1]
  })
  const same = lines.length === prev.length
  return lines.map((t, i) => {
    const kept = out[i]
    if (kept) return kept
    const old = same ? left.get(i) : undefined
    if (old) {
      left.delete(i)
      return { ...old, text: t }
    }
    return { id: newStepId(), text: t }
  })
}

/** 걸음을 바꿔 넣는다 — '다음에 할 일' 도 같이. 비우면 순서를 거두고 마지막 다음 할 일은 한 줄로 남긴다 */
export function withSteps(record: ClientOpsRecord, key: ServiceKey, steps: WorkStep[]): ClientOpsRecord {
  if (steps.length === 0) {
    const cur = serviceStateOf(record.services, key)
    const next = withService(record, key, { nextStep: cur.nextStep })
    const { steps: _gone, ...rest } = next.services[key] as ServiceState
    void _gone
    return { ...next, services: { ...next.services, [key]: rest } }
  }
  return withService(record, key, { steps, nextStep: nextStepText(steps) })
}

const doneText = (name: string, step: string): string => `${name} — ${step} 끝냄`

/**
 * 한 걸음을 끝냈다고 적거나 거둔다.
 * '시작 전' 업무의 걸음을 끝냈으면 업무도 '진행 중' 으로(손을 댄 일이다) — 다른 상태(회신 대기 · 보류 …)는 건드리지 않는다.
 */
export function withStepDone(record: ClientOpsRecord, key: ServiceKey, id: string, on: string | null, name: string): ClientOpsRecord {
  const cur = serviceStateOf(record.services, key)
  const step = cur.steps?.find((s) => s.id === id)
  if (!cur.steps || !step || !!step.doneOn === !!on) return record
  const steps = cur.steps.map((s) => {
    if (s.id !== id) return s
    const { doneOn: _was, ...rest } = s
    void _was
    return on ? { ...rest, doneOn: on } : rest
  })
  let out = withSteps(record, key, steps)
  if (on) {
    if (cur.status === 'not_started') out = withService(out, key, { status: 'in_progress' })
    return withActivity(out, 'service_status', doneText(name, step.text), key)
  }
  // 잘못 누른 것을 거두면 방금 적힌 한 줄도 거둔다(그 뒤 적힌 줄은 그대로)
  const at = out.activity.findIndex((a) => a.serviceKey === key && a.text === doneText(name, step.text))
  return at >= 0 ? { ...out, activity: out.activity.filter((_, i) => i !== at) } : out
}

export function withStepDue(record: ClientOpsRecord, key: ServiceKey, id: string, due: string): ClientOpsRecord {
  const cur = serviceStateOf(record.services, key)
  if (!cur.steps) return record
  return withSteps(
    record,
    key,
    cur.steps.map((s) => {
      if (s.id !== id) return s
      const { due: _was, ...rest } = s
      void _was
      return due ? { ...rest, due } : rest
    }),
  )
}

/** 이 업무를 가장 최근에 한 다른 고객의 순서 — 글만 가져온다(끝낸 날 · 언제까지는 그 고객 것이다) */
export function lastSteps(records: readonly ClientOpsRecord[], key: ServiceKey, exceptId: string): { clientId: string; name: string; steps: string[] } | null {
  let best: { clientId: string; name: string; steps: string[]; at: string } | null = null
  for (const r of records) {
    if (r.id === exceptId) continue
    const st = r.services[key]
    if (!st?.steps?.length) continue
    const at = [st.startedAt ?? '', st.completedAt ?? '', ...st.steps.map((s) => s.doneOn ?? '')].sort().at(-1) || r.updatedAt
    if (!best || at > best.at) best = { clientId: r.id, name: r.companyName, steps: st.steps.map((s) => s.text), at }
  }
  return best ? { clientId: best.clientId, name: best.name, steps: best.steps } : null
}

/* ------------------------------------------------------------------ */
/* D-1056 업무를 시작할 때 지난번 순서도 같이                              */
/* ------------------------------------------------------------------ */

export interface WorkOrder {
  key: ServiceKey
  /** 이 순서로 하던 고객 */
  clientId: string
  name: string
  steps: string[]
}

/** 그 고객만의 글(회사 · 대표 · 담당자 이름이 든 걸음)은 다른 고객에게 옮기지 않는다 */
const squeeze = (v: string) => v.replace(/\s+/g, '').toLowerCase()
function ownWords(r: ClientOpsRecord): string[] {
  return [r.companyName.replace(/\(.*?\)|㈜|주식회사|유한회사/g, ''), r.representativeName ?? '', r.contactName ?? ''].map(squeeze).filter((w) => w.length >= 2)
}

/** 적어 둔 것이 없는 업무인가 — 순서도 · 다음에 할 일도(업무를 시작하며 저절로 적힌 한 줄은 빈 것으로 본다) */
const blankWork = (st: Pick<ServiceState, 'steps' | 'nextStep'>): boolean => !st.steps?.length && ['', PITCH_START_NEXT].includes((st.nextStep ?? '').trim())

/** 이번에 시작할 업무마다 지난번 순서 — 이미 적어 둔 업무 · 적은 적 없는 업무는 없다 */
export function ordersFor(records: readonly ClientOpsRecord[], record: ClientOpsRecord, keys: readonly ServiceKey[]): WorkOrder[] {
  return [...new Set(keys)].flatMap((key) => {
    if (!blankWork(serviceStateOf(record.services, key))) return []
    const hit = lastSteps(records, key, record.id)
    const from = hit && records.find((r) => r.id === hit.clientId)
    if (!hit || !from) return []
    const own = ownWords(from)
    const steps = hit.steps.filter((t) => !own.some((w) => squeeze(t).includes(w)))
    return steps.length ? [{ key, clientId: hit.clientId, name: hit.name, steps }] : []
  })
}

/** 막 시작한 업무에 그 순서를 넣는다 — 진행 중이고 적어 둔 것이 없는 업무만(그 사이 적었으면 그대로) */
export function withOrders(record: ClientOpsRecord, orders: readonly WorkOrder[] | undefined): ClientOpsRecord {
  return (orders ?? []).reduce((cur, o) => {
    const st = serviceStateOf(cur.services, o.key)
    return st.status === 'in_progress' && blankWork(st) ? withSteps(cur, o.key, stepsFromText(o.steps.join('\n'))) : cur
  }, record)
}
