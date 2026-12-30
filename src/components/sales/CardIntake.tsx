/** D-1037 명함 등록 창 + 저장 · 되돌리기 + 등록한 분들께 첫 인사(오늘 [보낼 안내] 와 같은 판) */
import { useEffect, useState } from 'react'
import { CardSheet } from './CardSheet'
import { NoticesSheet } from '../ops/TodayNotices'
import { CardsStopped, saveCards, type CardDone, type CardMet, type CardRow } from '../../services/cardSave'
import { joinImports, undoImport, type ImportResult } from '../../services/clientBulkImport'
import { readCardTodo } from '../../services/cardMet'
import { dropHeldCards, heldCards } from '../../services/cardHand'
import type { ClientOpsRecord } from '../../types/clientOps'
import { errorText } from '../../lib/errorText'
import { useToast } from '../ui/toastContext'

export function CardIntake({
  clients,
  today,
  workspaceId,
  onSaved,
  onReload,
  onClose,
}: {
  clients: ClientOpsRecord[]
  today: string
  workspaceId: string | null
  /** 새로 만들었거나 채운 업체 */
  onSaved: (records: ClientOpsRecord[]) => void
  /** 되돌린 뒤 — 목록을 다시 읽는다 */
  onReload: () => void
  onClose: () => void
}) {
  const { showToast } = useToast()
  const [first] = useState(heldCards)
  useEffect(dropHeldCards, [])
  /** 이 창에서 지금까지 넣은 것 — 끊겨서 두 번에 나눠 눌러도 되돌리기는 한 번 */
  const [sum, setSum] = useState<ImportResult>({ added: [], filled: [], works: [] })
  const [greetIds, setGreetIds] = useState<string[] | null>(null)

  const undo = async (all: ImportResult) => {
    try {
      const r = await undoImport(workspaceId, all)
      onReload()
      showToast(`되돌렸어요${r.kept ? ` — 그 뒤 고친 ${r.kept}곳은 남겨 뒀어요` : ''}`)
    } catch (cause) {
      showToast(errorText(cause, '되돌리지 못했어요 — 다시 눌러 주세요'))
    }
  }

  const save = async (rows: CardRow[], met: CardMet): Promise<{ saved: string[]; error: string }> => {
    let done: CardDone
    let error = ''
    try {
      done = await saveCards(workspaceId, rows, met, today)
    } catch (cause) {
      if (!(cause instanceof CardsStopped)) return { saved: [], error: errorText(cause, '저장하지 못했어요 — 다시 눌러 주세요') }
      done = cause.done
      error = errorText(cause, '저장하지 못했어요')
    }
    const all = joinImports(sum, done.result)
    setSum(all)
    const touched = [...done.at.values()].map((x) => x.client)
    if (touched.length) onSaved(touched)
    if (error) return { saved: [...done.at.keys()], error }
    const same = [...done.at.values()].filter((x) => x.how === 'same').length
    const words = [all.added.length ? `잠재고객 ${all.added.length}곳 등록` : '', all.filled.length ? `${all.filled.length}곳은 빈 칸만 채움` : '', same ? `${same}곳은 이미 다 적혀 있음` : ''].filter(Boolean).join(' · ')
    showToast(words, all.added.length + all.filled.length > 0 ? { label: '되돌리기', onClick: () => void undo(all) } : undefined)
    const greet = [...new Map([...all.added, ...all.filled.map((f) => f.after)].map((r) => [r.id, r])).values()].filter((r) => readCardTodo(r.nextAction)).map((r) => r.id)
    if (greet.length) setGreetIds(greet)
    else onClose()
    return { saved: [...done.at.keys()], error: '' }
  }

  if (greetIds)
    return <NoticesSheet clients={clients.filter((c) => greetIds.includes(c.id))} among={clients} peek today={today} workspaceId={workspaceId} onSaved={(r) => onSaved([r])} onClose={onClose} />
  return <CardSheet clients={clients} today={today} first={first} onSave={save} onClose={onClose} />
}
