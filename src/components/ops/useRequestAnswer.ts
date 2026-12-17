/**
 * D-976 · D-977 고객이 보낸 것의 카드(상담신청함 · 오늘)에 '처리할 곳으로 가는 길' 을 붙인다.
 *
 * 고객이 고객 화면에서 보낸 문의 · 올린 서류는 두 곳에 남는다 — 상담신청함의 카드(customer_events)와
 * 업체 › 고객 플랫폼 탭의 원본(portal_requests · portal_documents). 예전에는 카드에서 [처리 완료] 를 눌러도
 * 고객에게 답은 가지 않았고(서류는 '확인 중' 그대로), 처리할 곳으로 가는 길도 없었다.
 *   - pending: 카드의 원본 id 로 '아직 처리 전인지' 를 읽어 알려 준다. 아직 못 읽었으면 false(모르는 것을 '처리 전' 이라고 하지 않는다 — 주 단추만 안 뜬다).
 *     다시 읽는 동안에는 앞 값을 그대로 둔다(카드 하나가 바뀔 때마다 다른 카드가 깜빡이지 않게).
 *   - verify: [처리 완료] 를 누른 그 순간 그 원본 하나를 다시 읽는다 — 읽기 전 · 읽기 실패 · 다른 기기에서 그 사이 처리한 경우에도 묻는 말이 사실과 맞게.
 *   - onCloseWithout:
 *       문의 = [답변 없이 완료] — 아직 답변 대기인 문의만 '해결' 로 닫고 카드도 닫는다(전화로 답한 경우 — 두 곳이 같이 닫힌다).
 *       서류 = [카드만 닫기] — 서류는 건드리지 않는다(확인 완료는 서류함에 넣는 일이라 탭에서 한다). 확인 전인 서류는 다음 날부터 오늘 화면이 다시 알린다.
 *     도는 동안에는 그 카드의 단추를 잠근다(busy). 원본은 바뀌었는데 카드만 못 닫았으면 그렇다고 알린다.
 * 대표가 팀장 화면을 보는 중에는 이 단추를 주지 않는다(남의 작업공간 것을 대신 닫지 않는다).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { CustomerEvent } from '../../types/bridge'
import {
  documentIdOfEvent,
  documentReviewPath,
  isOpenEvent,
  openRequestIdsAmong,
  requestAnswerPath,
  requestIdOfEvent,
  resolveRequestById,
  unreviewedDocumentIdsAmong,
  updateEvent,
} from '../../services/customerBridgeService'
import { useViewingPilot } from '../../auth/osAccess'
import { errorText } from '../../lib/errorText'
import type { EventAnswer } from './EventCard'

type Kind = 'ask' | 'doc'

/** 이 카드의 원본(문의 · 올린 서류) — 둘 다 아니면 null */
function sourceOf(e: CustomerEvent): { kind: Kind; id: string } | null {
  const ask = requestIdOfEvent(e)
  if (ask) return { kind: 'ask', id: ask }
  const doc = documentIdOfEvent(e)
  return doc ? { kind: 'doc', id: doc } : null
}

const DOC_LABELS = { go: '확인하러 가기', ask: "이 서류는 아직 확인 전이에요 — 고객 화면에는 '확인 중' 으로 보여요.", close: '카드만 닫기', icon: 'doc' as const }

/**
 * [카드만 닫기] 뒤 알림 — 닫은 뒤 그 서류를 다시 읽은 대로만 말한다(묻는 줄이 떠 있는 사이 다른 기기에서 처리했을 수 있다).
 * still: true = 아직 확인 전 · false = 이미 처리됨 · null = 못 읽음(모르는 것을 단정하지 않는다)
 */
export function cardOnlyClosedText(still: boolean | null): string {
  if (still === true) return '카드만 닫았어요 — 서류는 아직 확인 전이에요. 확인은 고객 플랫폼 탭에서 해 주세요.'
  if (still === false) return '카드를 닫았어요 — 그 서류는 이미 처리돼 있어요.'
  return '카드만 닫았어요 — 서류 확인은 고객 플랫폼 탭에서 해 주세요.'
}

interface Known {
  ws: string
  /** 물어본 원본('ask:id' · 'doc:id') */
  asked: Set<string>
  /** 그 가운데 아직 처리 전인 것 */
  open: Set<string>
}

const readOpen = async (workspaceId: string | null, kind: Kind, ids: readonly string[]) =>
  kind === 'ask' ? openRequestIdsAmong(workspaceId, ids) : unreviewedDocumentIdsAmong(workspaceId, ids)

export function useRequestAnswers(
  workspaceId: string | null,
  events: readonly CustomerEvent[],
  opts: { onClosed: (updated: CustomerEvent, text: string) => void; onError: (text: string) => void },
): (event: CustomerEvent) => EventAnswer | null {
  const viewing = useViewingPilot() !== null
  const ws = workspaceId ?? ''
  // 열려 있는 문의 · 서류 카드가 바뀔 때만 다시 읽는다(카드가 없으면 읽지 않는다)
  const key = useMemo(() => {
    const out = new Set<string>()
    for (const e of events) {
      if (!isOpenEvent(e) || !e.operationsClientId) continue
      const src = sourceOf(e)
      if (src) out.add(`${src.kind}:${src.id}`)
    }
    return [...out].sort().join(',')
  }, [events])
  const [known, setKnown] = useState<Known>({ ws: '', asked: new Set(), open: new Set() })
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const busyRef = useRef(new Set<string>())
  useEffect(() => {
    if (!key) return
    let alive = true
    const keys = key.split(',')
    const idsOf = (kind: Kind) => keys.filter((k) => k.startsWith(`${kind}:`)).map((k) => k.slice(kind.length + 1))
    // 문의와 서류는 따로 읽는다 — 한쪽을 못 읽어도 다른 쪽 카드의 주 단추는 뜬다.
    //   못 읽은 갈래는 앞 값 그대로(새 카드는 '모름' 으로 남고, 누르는 순간 verify 가 다시 읽는다)
    const safe = (kind: Kind) => {
      const ids = idsOf(kind)
      return ids.length ? readOpen(workspaceId, kind, ids).then((got): Set<string> | null => got, () => null) : Promise.resolve<Set<string> | null>(new Set())
    }
    void Promise.all([safe('ask'), safe('doc')]).then(([asks, docs]) => {
      if (!alive) return
      setKnown((cur) => {
        const base = cur.ws === ws ? cur : { ws, asked: new Set<string>(), open: new Set<string>() }
        const asked = new Set<string>()
        const open = new Set<string>()
        for (const k of keys) {
          const kind: Kind = k.startsWith('ask:') ? 'ask' : 'doc'
          const got = kind === 'ask' ? asks : docs
          if (got) {
            asked.add(k)
            if (got.has(k.slice(kind.length + 1))) open.add(k)
          } else if (base.asked.has(k)) {
            asked.add(k)
            if (base.open.has(k)) open.add(k)
          }
        }
        return { ws, asked, open }
      })
    })
    return () => {
      alive = false
    }
  }, [workspaceId, ws, key])
  const mark = useCallback(
    (k: string, open: boolean) =>
      setKnown((cur) => {
        const base = cur.ws === ws ? cur : { ws, asked: new Set<string>(), open: new Set<string>() }
        const asked = new Set(base.asked).add(k)
        const next = new Set(base.open)
        if (open) next.add(k)
        else next.delete(k)
        return { ws, asked, open: next }
      }),
    [ws],
  )
  const { onClosed, onError } = opts
  return useCallback(
    (event: CustomerEvent): EventAnswer | null => {
      const src = sourceOf(event)
      if (!src || !event.operationsClientId || !isOpenEvent(event)) return null
      const k = `${src.kind}:${src.id}`
      const lock = async (run: () => Promise<void>) => {
        if (busyRef.current.has(k)) return
        busyRef.current.add(k)
        setBusy(new Set(busyRef.current))
        try {
          await run()
        } finally {
          busyRef.current.delete(k)
          setBusy(new Set(busyRef.current))
        }
      }
      const closeAsk = () =>
        lock(async () => {
          let req: Awaited<ReturnType<typeof resolveRequestById>>
          try {
            req = await resolveRequestById(workspaceId, src.id)
          } catch (cause) {
            onError(errorText(cause, '닫지 못했어요 — 잠시 뒤 다시 눌러 주세요.'))
            return
          }
          mark(k, false)
          try {
            const updated = await updateEvent(event, { status: 'resolved' })
            onClosed(
              updated,
              !req ? '그 문의는 이미 지워져 있어 카드만 닫았어요.' : req.status === 'answered' ? '그 사이 답변이 달린 문의예요 — 카드만 닫았어요.' : '답변 없이 완료로 닫았어요 — 고객 화면에는 해결로 보여요.',
            )
          } catch {
            onError(req && req.status !== 'answered' ? '문의는 해결로 바꿨어요 — 상담신청함 카드는 닫지 못했어요. [처리 완료] 를 다시 눌러 주세요.' : '카드를 닫지 못했어요 — 잠시 뒤 다시 눌러 주세요.')
          }
        })
      const closeDoc = () =>
        lock(async () => {
          let updated: CustomerEvent
          try {
            updated = await updateEvent(event, { status: 'resolved' })
          } catch (cause) {
            onError(errorText(cause, '카드를 닫지 못했어요 — 잠시 뒤 다시 눌러 주세요.'))
            return
          }
          // 닫은 뒤 그 서류를 다시 읽어 아는 대로만 말한다(못 읽으면 단정하지 않는다)
          const still = await readOpen(workspaceId, 'doc', [src.id]).then((ids) => ids.has(src.id), () => null)
          if (still !== null) mark(k, still)
          onClosed(updated, cardOnlyClosedText(still))
        })
      return {
        to: src.kind === 'ask' ? requestAnswerPath(event.operationsClientId, src.id) : documentReviewPath(event.operationsClientId, src.id),
        labels: src.kind === 'doc' ? DOC_LABELS : undefined,
        pending: known.ws === ws && known.asked.has(k) && known.open.has(k),
        busy: busy.has(k),
        verify: async () => {
          try {
            const open = (await readOpen(workspaceId, src.kind, [src.id])).has(src.id)
            mark(k, open)
            return open
          } catch (cause) {
            onError(errorText(cause, src.kind === 'ask' ? '문의에 답변이 있는지 읽지 못했어요 — 잠시 뒤 다시 눌러 주세요.' : '서류를 확인했는지 읽지 못했어요 — 잠시 뒤 다시 눌러 주세요.'))
            return null
          }
        },
        onCloseWithout: viewing ? undefined : () => void (src.kind === 'ask' ? closeAsk() : closeDoc()),
      }
    },
    [known, busy, ws, workspaceId, viewing, mark, onClosed, onError],
  )
}
