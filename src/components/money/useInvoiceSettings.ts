/** D-1029 세금계산서 설정(켰는지 · 언제부터 · 부가세) 읽기 — 업체 수금 탭 · 오늘 칩이 같이 쓴다 */
import { useEffect, useState } from 'react'
import type { InvoiceSettings } from '../../services/finance/financeCore'
import { loadSettings } from '../../services/finance/financeStore'

/** 이 작업공간의 세금계산서 설정 — need 가 참일 때만 읽는다. 못 읽으면 아무것도 띄우지 않는다 */
export function useInvoiceSettings(workspaceId: string | null, need: boolean): [InvoiceSettings | undefined, (s: InvoiceSettings) => void, boolean] {
  const [got, setGot] = useState<{ ws: string | null; invoice: InvoiceSettings | undefined } | null>(null)
  useEffect(() => {
    if (!need) return
    let alive = true
    loadSettings(workspaceId)
      .then((s) => alive && setGot({ ws: workspaceId, invoice: s.invoice }))
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [workspaceId, need])
  const mine = got && got.ws === workspaceId ? got : null
  return [mine?.invoice, (invoice) => setGot({ ws: workspaceId, invoice }), !!mine]
}
