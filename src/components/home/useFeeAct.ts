/**
 * D-771 말로 수금 확인 — "한솔테크 잔금 받았어" · "미래상사 계약금 입금 처리해 줘". 오늘 대화창과 AI 비서가 같이 쓴다.
 *   분명히 시킨 말 + 어느 돈인지 하나 → 바로 적고 [되돌리기](방금 거 취소도 됨)
 *   '받았어'(묻는 말일 수도) · 여럿 → 결과 한 장에서 한 번 누르면 적는다
 *   받았다는 말인데 안 받은 돈이 없으면 → 가로채지 않는다(보통 물음으로)
 * 저장은 업체 돈 탭의 [입금 확인] 과 같은 길(withFee → saveClient — 활동 기록 '입금 확인' 한 줄).
 */
import { useRef, useState } from 'react'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { speakResult } from '../../lib/speakPref'
import { feeAskResult, feeDoneResult, feeNoneResult, feePickResult, matchFees, type FeeCommand } from '../../services/command/feeCommand'
import { forgetUndo, rememberUndo } from '../../services/command/lastUndo'
import type { CommandResult } from '../../services/command/types'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToast } from '../ui/toastContext'

export interface FeeActState {
  q: string
  result: CommandResult
  busy: boolean
  undo?: () => Promise<void>
}

export function useFeeAct(deps: { records: () => readonly ClientOpsRecord[]; onSaved?: (r: ClientOpsRecord) => void }) {
  const { showToast } = useToast()
  const [state, setState] = useState<FeeActState | null>(null)
  const depsRef = useRef(deps)
  depsRef.current = deps
  const pending = useRef<{ cmd: FeeCommand; clientId: string } | null>(null)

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
        const back = await saveClient(withFee(saved, feeId, { receivedAt: null }))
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
      showToast('되돌렸어요 — 다시 안 받은 돈이에요')
    } catch (e) {
      setState({ ...cur, busy: false })
      showToast(errorText(e, '되돌리지 못했어요 — 업체 돈 탭에서 직접 고쳐 주세요'))
    }
  }

  return {
    state,
    run,
    act,
    undo: () => void undo(),
    close: () => {
      pending.current = null
      setState(null)
    },
    fold: () => setState((s) => (s && !s.busy ? null : s)),
  }
}
