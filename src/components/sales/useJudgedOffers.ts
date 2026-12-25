/**
 * D-1010 이 업체의 맞춤 추천 판정을 영업 화면(상품 · 제안 · 미팅 준비)의 추천으로.
 * 판정 엔진은 무거워서 화면이 열린 뒤에 받아 온다. null = 아직 읽는 중(빈 목록과 다르다).
 */
import { useEffect, useMemo, useState } from 'react'
import { featureUsable, useEntitlements } from '../../lib/entitlementsStore'
import { useCustomerAudience } from '../../config/customerAudience'
import type { JudgedOffer } from '../../services/salesEngine'
import type { ClientOpsRecord } from '../../types/clientOps'

type Engine = typeof import('../../services/judgedOffers')
const NONE: readonly JudgedOffer[] = []

export function useJudgedOffers(record: ClientOpsRecord | null, today: string): readonly JudgedOffer[] | null {
  const { ent } = useEntitlements()
  // 구독 고객에게는 판정 모듈이 닫혀 있다(D-562) — 받아 오지도 않고, 미팅 준비는 관심사만으로 예전 그대로
  const closed = useCustomerAudience()
  const [engine, setEngine] = useState<Engine | 'failed' | null>(null)
  useEffect(() => {
    if (closed) return
    let alive = true
    import('../../services/judgedOffers')
      .then((m) => alive && setEngine(m))
      .catch(() => alive && setEngine('failed'))
    return () => {
      alive = false
    }
  }, [closed])
  return useMemo(() => {
    if (closed || !record || engine === 'failed') return NONE
    return engine ? engine.judgedOffersOf(record, today, (key) => featureUsable(ent, key)) : null
  }, [closed, engine, ent, record, today])
}
