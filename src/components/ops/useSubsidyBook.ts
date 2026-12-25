/**
 * 받은 고용지원금 읽기 (D-1008) — 성과 보고서 창 · 오늘 안부 문구가 같이 쓴다.
 * 고용지원금이 열리지 않은 계정(구독 고객)은 읽지 않는다.
 */
import { useCallback, useEffect, useState } from 'react'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { EMPTY_SUBSIDY, loadSubsidyBooks, type SubsidyBook } from '../../services/subsidyIncome'

const NONE: ReadonlyMap<string, SubsidyBook> = new Map()

export function useSubsidyBook(workspaceId: string | null, clientId: string): { book: SubsidyBook; state: 'loading' | 'ready' | 'failed'; reload: () => void } {
  const { ent } = useEntitlements()
  const open = featureUsable(ent, 'employment')
  const [turn, setTurn] = useState(0)
  const key = `${workspaceId ?? ''}|${clientId}|${turn}`
  const [got, setGot] = useState<{ key: string; book: SubsidyBook; failed: boolean } | null>(null)
  useEffect(() => {
    if (!open) return
    let alive = true
    loadSubsidyBooks(workspaceId, [clientId])
      .then((m) => alive && setGot({ key, book: m.get(clientId) ?? EMPTY_SUBSIDY, failed: false }))
      .catch(() => alive && setGot({ key, book: EMPTY_SUBSIDY, failed: true }))
    return () => {
      alive = false
    }
  }, [open, workspaceId, clientId, key])
  const reload = useCallback(() => setTurn((n) => n + 1), [])
  if (!open) return { book: EMPTY_SUBSIDY, state: 'ready', reload }
  if (!got || got.key !== key) return { book: EMPTY_SUBSIDY, state: 'loading', reload }
  return { book: got.book, state: got.failed ? 'failed' : 'ready', reload }
}

/** 여러 업체 한 번에 — 읽는 중에는 문구를 복사하지 않게(금액이 다르게 나간다) · 못 읽었으면 그렇다고 알리게 상태를 같이 준다 */
export function useSubsidyBooks(workspaceId: string | null, clientIds: readonly string[]): { books: ReadonlyMap<string, SubsidyBook>; state: 'loading' | 'ready' | 'failed' } {
  const { ent } = useEntitlements()
  const open = featureUsable(ent, 'employment')
  const ids = [...new Set(clientIds)].sort().join(',')
  const key = `${workspaceId ?? ''}|${ids}`
  const [got, setGot] = useState<{ key: string; books: ReadonlyMap<string, SubsidyBook>; failed: boolean } | null>(null)
  useEffect(() => {
    if (!open || !ids) return
    let alive = true
    loadSubsidyBooks(workspaceId, ids.split(','))
      .then((m) => alive && setGot({ key, books: m, failed: false }))
      .catch(() => alive && setGot({ key, books: NONE, failed: true }))
    return () => {
      alive = false
    }
  }, [open, workspaceId, ids, key])
  if (!open || !ids) return { books: NONE, state: 'ready' }
  if (!got || got.key !== key) return { books: got?.books ?? NONE, state: 'loading' }
  return { books: got.books, state: got.failed ? 'failed' : 'ready' }
}
