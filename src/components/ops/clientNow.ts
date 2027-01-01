/**
 * D-660 · D-667 이 업체에 지금 걸린 것(규칙만 · 화면 없음) — 알약 · 판은 ClientNowRow.tsx.
 */
import { useEffect, useMemo, useState } from 'react'
import { contractStageOf, type ClientOpsRecord } from '../../types/clientOps'
import type { JournalEntry } from '../../types/bridge'
import { listJournalFor } from '../../services/journalService'
import { dueMd, requestSummary } from '../../services/docRequests'
import { outboundNotices } from '../../services/outbound'
import { careItemFor } from '../../services/clientCare'
import { isNowNews, monthWord, openWork } from '../../services/monthNews'
import { freshFinYear } from '../../services/finLight'
import { useSenderLine } from '../layout/useCurrentUser'

export type NowKind = 'uploads' | 'notices' | 'docreq' | 'renewal' | 'twin' | 'news' | 'refer' | 'fin'

export interface NowItem {
  kind: NowKind
  /** 알약 하나일 때 글(다섯 자 안팎 — '일 순서 안내' 자리에 선다) */
  short: string
  /** 판의 한 줄 — 이름 · 숫자 · 누르면 */
  label: string
  value: string
  go: string
  /** 사흘 넘게 기다린 서류 요청 — 빨간 글자 */
  danger: boolean
}

/** 이 업체에 지금 걸린 것(급한 순서) */
export function clientNowItems(record: ClientOpsRecord, today: string, sender: string, uploads: number, inDocs: boolean, twinName = '', newsYm = '', among: readonly ClientOpsRecord[] = [record], refer = '', journal?: readonly JournalEntry[] | null): NowItem[] {
  const out: NowItem[] = []
  // D-1018 같은 분의 기록이 하나 더 — 적기 전에 모으는 것이 먼저다(두 곳에 나눠 적히지 않게)
  if (twinName) out.push({ kind: 'twin', short: '같은 분 기록', label: '같은 분의 기록', value: twinName, go: '하나로 모으기', danger: false })
  if (uploads > 0 && !inDocs) out.push({ kind: 'uploads', short: `받은 서류 ${uploads}`, label: '받은 서류', value: `${uploads}개`, go: '칸에 넣기', danger: false })
  const notices = record.archivedAt ? 0 : outboundNotices([record], today, sender, among, journal).length
  if (notices > 0) out.push({ kind: 'notices', short: `보낼 안내 ${notices}`, label: '보낼 안내', value: `${notices}건`, go: '문구 보기', danger: false })
  const req = inDocs ? null : requestSummary(record, today)
  if (req) {
    out.push({
      kind: 'docreq',
      short: req.done ? '서류 다 받음' : req.due || req.waitingDays === 0 ? '서류 요청함' : `서류 ${req.waitingDays}일째`,
      label: req.done ? '요청한 서류' : `서류 요청 ${req.due ? `${dueMd(req.due)}까지` : req.waitingDays === 0 ? '오늘' : `${req.waitingDays}일째`}`,
      value: `${req.got}/${req.total}`,
      go: '서류함에서 보기',
      danger: !req.done && req.waitingDays >= 3,
    })
  }
  // D-1013 계약 끝나는 날이 30일 안(끝난 뒤 30일까지) — 오늘 '안부 챙길 계약 고객' 과 같은 규칙 · 같은 줄(CareRow)을 이 업체 화면에서도
  const care = careItemFor(record, today)
  if (care?.reason === 'renewal' && care.renewal) {
    const { endsAt, daysLeft } = care.renewal
    const when = daysLeft > 0 ? `${daysLeft}일` : daysLeft === 0 ? '오늘' : `${-daysLeft}일 지남`
    out.push({ kind: 'renewal', short: `계약 끝 ${when}`, label: '계약 끝', value: `${dueMd(endsAt)}(${daysLeft > 0 ? `${when} 남음` : when})`, go: '재계약 챙기기', danger: daysLeft <= 0 })
  }
  // D-1104 새 재무제표로 지난해와 견줄 수 있게 됐는데 아직 이야기를 안 드렸으면(30일)
  const fin = freshFinYear(record, today)
  if (fin) out.push({ kind: 'fin', short: '결산 비교', label: '새 결산', value: `${fin - 1}년 → ${fin}년`, go: '무엇이 달라졌나 보기', danger: false })
  // D-1021 매달 받는 고객 — 25일부터 다음 달 10일까지 그 달에 한 일을 아직 안 알렸으면(부르는 쪽이 useMonthNewsDue 로 넘긴다)
  // D-1054 매달 받지 않아도 맡은 일이 진행 중인데 2주째 소식이 없으면 '진행 상황'(newsYm = 'now')
  if (newsYm) out.push(isNowNews(newsYm) ? { kind: 'news', short: '진행 상황 알리기', label: '진행 상황', value: '2주 넘게 소식 없음', go: '글 만들기', danger: false } : { kind: 'news', short: '한 일 알리기', label: '한 일 알리기', value: monthWord(newsYm), go: '글 만들기', danger: false })
  // D-1023 맡은 일을 잘 마친 지 2주 안 — 소개를 부탁하기 좋은 때
  if (refer) out.push({ kind: 'refer', short: '소개 부탁', label: '소개 부탁', value: refer, go: '글 보기', danger: false })
  return out
}

export function useClientNow(record: ClientOpsRecord | null, today: string, uploads: number, inDocs: boolean, twinName = '', newsYm = '', among?: readonly ClientOpsRecord[], refer = '', journal?: readonly JournalEntry[] | null): NowItem[] {
  const sender = useSenderLine()
  return useMemo(() => (record ? clientNowItems(record, today, sender, uploads, inDocs, twinName, newsYm, among, refer, journal) : []), [record, today, sender, uploads, inDocs, twinName, newsYm, among, refer, journal])
}

/** D-1026 이 업체의 업무 일기 — 계약 전 업체 · 맡은 일이 진행 중인 업체(D-1054)만 읽는다('다시 연락 · 진행 상황' 이 어제 통화한 곳에 뜨지 않게). 못 읽었거나 팀장 화면 보기면 null */
export function useLeadJournal(record: ClientOpsRecord | null, workspaceId: string | null, off: boolean, /** 바뀌면 다시 읽는다(탭을 옮김 · 업체 기록 저장) — 방금 적은 통화가 바로 반영되게 */ version = ''): readonly JournalEntry[] | null {
  const id = !off && record && !record.archivedAt && (contractStageOf(record.status) === 'pre' || openWork(record).length > 0) ? record.id : ''
  const [got, setGot] = useState<{ id: string; rows: JournalEntry[] } | null>(null)
  useEffect(() => {
    if (!id) return
    let alive = true
    listJournalFor(workspaceId, id).then(
      (rows) => alive && setGot({ id, rows }),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [id, workspaceId, version])
  return got && got.id === id ? got.rows : null
}

/** D-672 이 업체에 '받았다고 알리기' 가 걸려 있나 — 올린 서류를 넣은 그 판에서 바로 잇는다 */
export function gotNoticeCount(record: ClientOpsRecord | null, today: string): number {
  if (!record || record.archivedAt) return 0
  return outboundNotices([record], today).filter((n) => n.kind === 'got').length
}
