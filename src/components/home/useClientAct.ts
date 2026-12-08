/**
 * 말로 업체 기록을 바꾸는 일 — 오늘 대화창과 AI 비서가 같이 쓴다. 결과는 한 장(CommandResultCard) · 바꿨으면 [되돌리기](방금 거 취소도 됨).
 *
 * D-771 수금 확인 — "한솔테크 잔금 받았어" · "미래상사 계약금 입금 처리해 줘"
 *   분명히 시킨 말 + 어느 돈인지 하나 → 바로 적고 [되돌리기] / '받았어'(묻는 말일 수도) · 여럿 → 결과 한 장에서 한 번 누르면 적는다
 *   받았다는 말인데 안 받은 돈이 없으면 → 가로채지 않는다(보통 물음으로). 저장은 업체 돈 탭 [입금 확인] 과 같은 길(withFee).
 * D-775 영업 단계 — "미래상사 2차 미팅으로 옮겨 줘"(보드와 같은 함수 · 계약 완료는 화면으로 안내)
 * D-776 업체 정보 — "한솔테크 전화번호 010-…로 바꿔 줘" · 담당자 · 대표 · 직원 수 · 이메일
 */
import { useRef, useState } from 'react'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { speakResult } from '../../lib/speakPref'
import { feeAskResult, feeDoneResult, feeNoneResult, feePickResult, matchFees, type FeeCommand } from '../../services/command/feeCommand'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import type { CommandResult } from '../../services/command/types'
import type { ClientEditCommand, StageCommand } from '../../services/command/clientEdit'
import type { ActOutcome } from '../../services/command/clientEditResult'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'

export interface ClientActState {
  q: string
  /** 아직 읽는 중이면 null */
  result: CommandResult | null
  busy: boolean
  undo?: () => Promise<void>
}

export function useClientAct(deps: { records: () => readonly ClientOpsRecord[]; onSaved?: (r: ClientOpsRecord) => void; /** 저장 대신 그 화면으로(계약 완료 창 — D-779) */ onGo?: (path: string, toast: string) => void }) {
  const { showToast } = useToast()
  const [state, setState] = useState<ClientActState | null>(null)
  const depsRef = useRef(deps)
  depsRef.current = deps
  const pending = useRef<{ cmd: FeeCommand; clientId: string } | null>(null)
  /** 되돌릴 때는 그때의 최신 판에 얹는다 — 그 사이 다른 칸을 고쳤으면(저장 소식으로 이 화면 목록이 더 새것) 그 판을 쓴다 */
  const latestOf = (saved: ClientOpsRecord): ClientOpsRecord => {
    const cur = depsRef.current.records().find((r) => r.id === saved.id)
    return cur && (cur.updatedAt ?? '') >= (saved.updatedAt ?? '') ? cur : saved
  }

  const write = async (q: string, cmd: FeeCommand, record: ClientOpsRecord, feeId: string) => {
    const today = todayLocalDate()
    const fee = record.fees.find((f) => f.id === feeId)
    if (!fee) return
    setState((s) => (s ? { ...s, busy: true } : s))
    try {
      const { saveClient, withFee } = await import('../../services/clientOpsService')
      const saved = await saveClient(withFee(record, feeId, { receivedAt: today }))
      depsRef.current.onSaved?.(saved)
      pending.current = null
      const undo = async () => {
        const back = await saveClient(withFee(latestOf(saved), feeId, { receivedAt: null }))
        depsRef.current.onSaved?.(back)
      }
      const result = feeDoneResult(saved, fee, today, cmd.heard)
      setState({ q, result, busy: false, undo })
      rememberUndo(`입금 확인 — ${record.companyName} ${fee.label}`, undo)
      speakResult(result.title)
    } catch (e) {
      const title = errorText(e, '입금으로 적지 못했어요 — 업체 돈 탭에서 직접 눌러 주세요')
      setState((s) => (s ? { ...s, busy: false } : s))
      showToast(title)
    }
  }

  /** 맡았으면 true — 받았다는 말인데 안 받은 돈이 없으면 false(보통 물음으로) */
  const run = (raw: string, cmd: FeeCommand): boolean => {
    const q = raw.trim()
    const today = todayLocalDate()
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    const m = matchFees(cmd, record)
    if (!m.picked && m.choices.length === 0) {
      if (!cmd.sure) return false
      pending.current = null
      setState({ q, result: feeNoneResult(cmd, record), busy: false })
      return true
    }
    pending.current = { cmd, clientId: record.id }
    if (m.picked && cmd.sure && m.exact) {
      setState({ q, result: feeAskResult(cmd, record, m.picked, today), busy: true })
      void write(q, cmd, record, m.picked.id)
      return true
    }
    setState({ q, result: m.picked ? feeAskResult(cmd, record, m.picked, today) : feePickResult(cmd, record, m.choices, today), busy: false })
    return true
  }

  /** D-775 · D-776 영업 단계 · 업체 정보 — 무엇을 할지는 clientEditResult 가 정한다(여기는 저장 · 되돌리기만) */
  const apply = async (q: string, pick: (m: typeof import('../../services/command/clientEditResult')) => ActOutcome) => {
    pending.current = null
    setState({ q, result: null, busy: true })
    try {
      const out = pick(await import('../../services/command/clientEditResult'))
      if (out.type === 'info') {
        setState({ q, result: out.result, busy: false })
        speakResult(out.result.title)
        return
      }
      if (out.type === 'go') {
        setState(null)
        depsRef.current.onGo?.(out.path, out.toast)
        return
      }
      const { saveClient } = await import('../../services/clientOpsService')
      const saved = await saveClient(out.next)
      depsRef.current.onSaved?.(saved)
      const undo = async () => {
        const back = await saveClient(out.revert(latestOf(saved)))
        depsRef.current.onSaved?.(back)
      }
      setState({ q, result: out.result, busy: false, undo })
      rememberUndo(out.undoLabel, undo)
      speakResult(out.result.title)
    } catch (e) {
      const title = errorText(e, '바꾸지 못했어요 — 업체 화면에서 직접 고쳐 주세요')
      setState({ q, result: { kind: 'write', ok: false, title, heard: [], rows: [], links: [], aiText: '' }, busy: false })
      showToast(title)
    }
  }
  /** 맡았으면 true(그 업체 기록이 이 화면에 없으면 false) */
  const runStage = (raw: string, cmd: StageCommand): boolean => {
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    void apply(raw.trim(), (m) => m.stageOutcome(cmd, record))
    return true
  }
  const runEdit = (raw: string, cmd: ClientEditCommand): boolean => {
    const record = depsRef.current.records().find((r) => r.id === cmd.clientId)
    if (!record) return false
    void apply(raw.trim(), (m) => m.editOutcome(cmd, record))
    return true
  }

  /** 결과 한 장의 단추 — 그 돈을 오늘 입금으로 */
  const act = (feeId: string) => {
    const cur = state
    const p = pending.current
    if (!cur || cur.busy || !p) return
    const record = depsRef.current.records().find((r) => r.id === p.clientId)
    if (!record) return
    void write(cur.q, p.cmd, record, feeId)
  }

  const undo = async () => {
    const cur = state
    if (!cur?.undo || cur.busy) return
    setState({ ...cur, busy: true })
    try {
      await cur.undo()
      forgetUndo(cur.undo)
      setState(null)
      showToast('되돌렸어요')
    } catch (e) {
      setState({ ...cur, busy: false })
      showToast(errorText(e, '되돌리지 못했어요 — 업체 돈 탭에서 직접 고쳐 주세요'))
    }
  }

  return {
    state,
    runFee: run,
    runStage,
    runEdit,
    act,
    undo: () => void undo(),
    close: () => {
      pending.current = null
      setState(null)
    },
    fold: () => setState((s) => (s && !s.busy ? null : s)),
  }
}
