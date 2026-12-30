/**
 * D-1052 업무 '하는 순서' — 기록 모양만 다루는 작은 함수(저장 · 합치기가 같이 쓴다 · 다른 것을 들여오지 않는다).
 */
import type { ClientOpsRecord, ServiceKey, ServiceState, WorkStep } from '../types/clientOps'

export const STEP_MAX = 20
export const STEP_TEXT_MAX = 60
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** 한 줄 글 — 앞의 번호 · 글머리표는 뗀다('1. 서류 받기' · '- 신청하기' · '✓ …') */
export function cleanStep(raw: unknown): string {
  return String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:\(?\d{1,2}\s*[.)단](?:계\s*[:.)]?)?\s*|[①-⑳]\s*|[-–—•·*▪■□☐☑✓✔]\s*|\[[ xXvV]?\]\s*)+/u, '')
    .trim()
    .slice(0, STEP_TEXT_MAX)
    .trim()
}

export function normalizeSteps(raw: unknown): WorkStep[] {
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  const out: WorkStep[] = []
  for (const x of raw as Partial<WorkStep>[]) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id || seen.has(x.id)) continue
    const text = String(x.text ?? '').replace(/\s+/g, ' ').trim().slice(0, STEP_TEXT_MAX)
    if (!text) continue
    seen.add(x.id)
    out.push({
      id: x.id,
      text,
      ...(typeof x.doneOn === 'string' && DAY.test(x.doneOn) ? { doneOn: x.doneOn } : {}),
      ...(typeof x.due === 'string' && DAY.test(x.due) ? { due: x.due } : {}),
    })
  }
  // 두 기기에서 같이 적어 넘친 줄도 버리지 않는다 — 새로 적을 때만 20줄로 막는다
  return out
}

/** 아직 안 끝낸 첫 걸음 */
export function nextOf<T extends { doneOn?: string }>(steps: readonly T[] | undefined): T | null {
  return steps?.find((s) => !s.doneOn) ?? null
}

/** '다음에 할 일' 글 — 모두 끝냈으면 '' */
export function nextStepText(steps: readonly { text: string; doneOn?: string }[]): string {
  return nextOf(steps)?.text ?? ''
}

/** '5개 중 2개 끝' — 순서가 없으면 null */
export function stepCount(state: Pick<ServiceState, 'steps'>): { done: number; all: number; next: WorkStep | null } | null {
  const steps = state.steps
  if (!steps?.length) return null
  return { done: steps.filter((s) => s.doneOn).length, all: steps.length, next: nextOf(steps) }
}

/** 이 기간에 끝낸 걸음 — 이번 달 알리기 · 보고서 초안(업무마다 끝낸 날 차례) */
export function stepsDoneIn(record: ClientOpsRecord, from: string, to: string): { key: ServiceKey; id: string; text: string; on: string }[] {
  const out: { key: ServiceKey; id: string; text: string; on: string }[] = []
  for (const [key, st] of Object.entries(record.services) as [ServiceKey, ServiceState | undefined][])
    for (const s of st?.steps ?? []) if (s.doneOn && s.doneOn >= from && s.doneOn <= to) out.push({ key, id: s.id, text: s.text, on: s.doneOn })
  return out.sort((a, b) => a.on.localeCompare(b.on))
}
