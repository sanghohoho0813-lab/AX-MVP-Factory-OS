import { useEffect, useRef, useState } from 'react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useToolClient } from './toolClientContext'

/**
 * D-1069 모듈 저장소를 채우고 나서 화면을 연다 — 업체 목록이나 모듈 기록을 못 읽었으면 'failed'.
 * 예전에는 못 읽어도 빈 화면을 열었다. 그 위에서 저장하면 새 줄이 생겨 예전 기록이 가려질 수 있었다(같은 칸은 새 줄이 이긴다).
 */
export function useModuleReady(hydrate: (clients: ClientOpsRecord[]) => Promise<unknown>) {
  const { readClients, retryClients } = useToolClient()
  const run = useRef(hydrate)
  run.current = hydrate
  const [state, setState] = useState<'wait' | 'ready' | 'failed'>('wait')
  useEffect(() => {
    let alive = true
    setState((s) => (s === 'ready' ? s : 'wait'))
    void readClients()
      .then((list) => run.current(list))
      .then(
        () => alive && setState('ready'),
        () => alive && setState((s) => (s === 'ready' ? s : 'failed')),
      )
    return () => {
      alive = false
    }
  }, [readClients])
  return { state, retry: retryClients }
}
