/**
 * 지원사업 알림 — 불러오기 · 알리기(카톡 문구 · 찾기 링크 · 고객 화면) (D-141).
 * 알림 화면 · 업체 상세 · 오늘이 같은 동작을 쓴다. 알릴 때마다 '보낸 기록' 을 남긴다(다시 보낼 때 날짜가 보인다).
 */
import { companyWho } from '../../services/customerWho'
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { AuthContext } from '../../auth/authContext'
import { brand } from '../../brand/brand.config'
import { listLinks, publishUpdate } from '../../services/customerBridgeService'
import { listNotices, listSent, recordSent, type SentChannel, type SentExtra, type SentRecord } from '../../services/grants/grantStore'
import { digestExtra, digestHistory, digestMessage, digestSheet, sentIndexOf, type DigestHistoryLine, type DigestItem, type DigestSheet, type SentIndex } from '../../services/grants/grantDigest'
import type { GrantMatch, GrantNotice } from '../../services/grants/grantMatch'
import { noticeMessage, shareMessage } from '../../services/grants/grantText'
import { profileLine } from '../../services/grants/grantProfile'
import { copyText, finderLink, fitSummary, grantClients, grantIndex, type GrantClient } from '../../services/grants/grantView'
import type { ClientOpsRecord } from '../../types/clientOps'
import { mergeNotices, useGrantFeed } from '../../services/grants/grantFeed'
import type { PortalClientLink } from '../../types/bridge'
import { useIsPilot, useViewingPilot } from '../../auth/osAccess'
import { useCustomerAudience } from '../../config/customerAudience'
import { useSenderLine } from '../layout/useCurrentUser'
import { todayLocalDate } from '../../lib/appClock'
import { errorText } from '../../lib/errorText'
import { GRANT_FOLLOW_KEY, grantFollowText } from '../../services/pitchState'
import { ensureFollowTodo, followNote } from '../../services/pitchFollow'

/** D-563 외부 구독 고객 계정 — 지원사업 알림(전문 모듈 묶음)이 닫혀 있다. 공고를 주지 않으면 맞는 공고 수 · 칩 · 알림이 함께 사라진다 */
const NO_NOTICES: GrantNotice[] = []

export function useGrantData(workspaceId: string | null) {
  const [notices, setNotices] = useState<GrantNotice[]>([])
  const [sent, setSent] = useState<SentRecord[]>([])
  const [links, setLinks] = useState<PortalClientLink[]>([])
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  // D-165: 작업공간이 바뀌면 앞 작업공간의 늦은 답은 버린다(새 목록을 덮지 않게)
  const latest = useRef(0)
  const reload = useCallback(async () => {
    const ticket = ++latest.current
    try {
      const [n, s, l] = await Promise.all([listNotices(workspaceId), listSent(workspaceId).catch(() => [] as SentRecord[]), listLinks(workspaceId).catch(() => [] as PortalClientLink[])])
      if (ticket !== latest.current) return
      setNotices(n)
      setSent(s)
      setLinks(l)
      setError('')
    } catch (cause) {
      if (ticket !== latest.current) return
      setError(cause instanceof Error ? cause.message : '지원사업 공고를 불러오지 못했습니다.')
    } finally {
      if (ticket === latest.current) setLoaded(true)
    }
  }, [workspaceId])
  useEffect(() => {
    void reload()
  }, [reload])
  const linkOf = useCallback((clientId: string) => links.find((l) => l.operationsClientId === clientId && l.status === 'active') ?? null, [links])
  // D-143: 기업마당에서 받은 공고(모든 화면이 같은 것을 같이 쓴다)를 직접 넣은 공고와 합친다
  const customer = useCustomerAudience()
  const feed = useGrantFeed(!customer)
  const all = useMemo(() => (customer ? NO_NOTICES : mergeNotices(notices, feed.notices)), [customer, notices, feed.notices])
  return { notices: all, manualNotices: notices, setNotices, sent, setSent, links, linkOf, loaded, error, reload, feed }
}

export interface ClientGrantSummary {
  fit: number
  check: number
  urgentFit: number
}

/**
 * 고객 관리 · 영업 보드 · 미팅 준비 — 업체마다 '맞는 지원사업 N건' (D-143).
 * 공고는 같은 저장소(기업마당 하루 한 번 + 직접 넣은 공고)에서, 업체 × 공고 계산은 한 번만.
 */
/** 공고만 — 직접 넣은 공고 + 기업마당(보낸 기록 · 고객 화면 연결은 읽지 않는다) */
export function useGrantNotices(workspaceId: string | null): GrantNotice[] {
  const [manual, setManual] = useState<GrantNotice[]>([])
  useEffect(() => {
    let alive = true
    listNotices(workspaceId)
      .then((n) => alive && setManual(n))
      .catch(() => {
        // 직접 넣은 공고를 못 읽어도 기업마당 공고로 센다
      })
    return () => {
      alive = false
    }
  }, [workspaceId])
  const customer = useCustomerAudience()
  const feed = useGrantFeed(!customer)
  return useMemo(() => (customer ? NO_NOTICES : mergeNotices(manual, feed.notices)), [customer, manual, feed.notices])
}

export function useClientGrantSummaries(workspaceId: string | null, records: readonly ClientOpsRecord[], today: string): Map<string, ClientGrantSummary> {
  const notices = useGrantNotices(workspaceId)
  const clients = useMemo(() => grantClients(records as ClientOpsRecord[], today), [records, today])
  return useMemo(() => {
    const out = new Map<string, ClientGrantSummary>()
    if (notices.length === 0 || clients.length === 0) return out
    const index = grantIndex(notices, clients, today)
    for (const [id, ms] of index.byClient) {
      const s = fitSummary(ms)
      out.set(id, { fit: s.fit, check: s.check, urgentFit: s.urgentFit })
    }
    return out
  }, [notices, clients, today])
}

const md = (ymd: string) => (ymd ? `${Number(ymd.slice(5, 7))}월 ${Number(ymd.slice(8, 10))}일` : '')

export function useGrantActions(o: {
  workspaceId: string | null
  setSent: (fn: (prev: SentRecord[]) => SentRecord[]) => void
  linkOf: (clientId: string) => PortalClientLink | null
  toast: (msg: string) => void
}) {
  const { workspaceId, setSent, linkOf, toast } = o
  // D-162: 공개 찾기 화면의 알림 신청은 대표 상담신청함으로 들어간다 — Pilot 은 그 링크를 나누지 않는다
  const pilot = useIsPilot()
  // D-577 외부 구독 고객의 글에는 대표 회사 이름을 붙이지 않는다 — 내 브랜드 서명으로(대표 · 내부 팀장은 예전 그대로)
  const customer = useCustomerAudience()
  const mine = useSenderLine()
  const sender = pilot && customer ? mine : brand.brandNameKo
  const remember = useCallback(
    /** 보낸 기록을 남겼으면 true */
    async (clientId: string, ids: string[], channel: SentChannel, extra: SentExtra = {}): Promise<boolean> => {
      try {
        const rec = await recordSent(workspaceId, clientId, ids, channel, extra)
        setSent((prev) => [rec, ...prev])
        return true
      } catch {
        // 보낸 기록을 못 남겨도 문구 복사는 된 것이다
        return false
      }
    },
    [workspaceId, setSent],
  )

  // D-974 문구 복사 · 한 장 인쇄는 '알린 것' 이지 '받으신 것' 이 아니다 — 3일 뒤 '전달 · 반응 확인' 할 일 한 줄(진단서와 같은 길 · 업체마다 열린 것 하나).
  // 찾기 링크(고객이 스스로 찾는다) · 고객 화면(열어 봄이 따로 남는다)은 부르지 않는다.
  const auth = useContext(AuthContext)
  const userId = auth?.session?.user.id ?? null
  // 대표가 팀장 화면을 볼 때는 만들지 않는다 — 대표 이름의 할 일이 팀장 작업공간에 생기면 팀장도 대표도 평소 화면에서 못 본다
  const viewing = useViewingPilot() !== null
  /** 복사 · 인쇄 알림과 따로 — 넣었을 때 · 기한을 옮겼을 때 · 못 넣었을 때만 한 줄 알린다(이미 있으면 조용히) */
  const followUp = useCallback(
    async (client: GrantClient, titles: readonly string[]) => {
      if (viewing || titles.length === 0) return
      const note = followNote(await ensureFollowTodo({ workspaceId, userId, clientId: client.record.id, key: GRANT_FOLLOW_KEY, day: todayLocalDate(), content: (prev) => grantFollowText(titles, prev) }))
      if (note) toast(`${client.record.companyName} —${note.replace(/^ · /, ' ')}`)
    },
    [workspaceId, userId, viewing, toast],
  )

  const copyNotice = useCallback(
    async (client: GrantClient, match: GrantMatch) => {
      const ok = await copyText(noticeMessage({ companyName: client.record.companyName, who: companyWho(client.record), match, sender }))
      toast(ok ? `${client.record.companyName} — 카톡 문구를 복사했습니다` : '복사하지 못했습니다')
      if (!ok) return
      // D-1092 '미리 준비할 사업' 은 진짜 공고로도 알린 것으로 남긴다(같은 공고를 새 것이라고 또 내밀지 않게)
      await remember(client.record.id, [match.notice.id, ...(match.notice.realId ? [match.notice.realId] : [])], 'kakao')
      await followUp(client, [match.notice.title])
    },
    [remember, followUp, toast, sender],
  )

  const copyAll = useCallback(
    async (client: GrantClient, matches: GrantMatch[]) => {
      const link = pilot ? '' : finderLink(window.location.origin, client.profile)
      const text = shareMessage({ companyName: client.record.companyName, who: companyWho(client.record), profileLine: profileLine(client.profile), matches, link, sender })
      const ok = await copyText(text)
      toast(ok ? `${client.record.companyName} — 맞는 공고 ${matches.length}건 문구를 복사했습니다` : '복사하지 못했습니다')
      if (!ok) return
      // 할 일 글의 공고 이름은 보낸 기록에 남기는 것과 같은 다섯 건까지
      const told = matches.slice(0, 5)
      await remember(client.record.id, told.map((m) => m.notice.id), 'kakao')
      await followUp(client, told.map((m) => m.notice.title))
    },
    [remember, followUp, toast, pilot, sender],
  )

  /** D-623 골라서 보내기 — 미리 보기 글(보내는 글과 같은 함수) */
  const digestText = useCallback((client: GrantClient, items: readonly DigestItem[], note: string) => digestMessage({ companyName: client.record.companyName, who: companyWho(client.record), sender, items, note }), [sender])

  /** D-623 고른 공고 · 한 줄 의견을 한 통으로 복사하고, 그때의 공고 이름 · 의견까지 보낸 기록에 남긴다 */
  const sendDigest = useCallback(
    async (client: GrantClient, items: readonly DigestItem[], note: string): Promise<boolean> => {
      if (items.length === 0) return false
      const ok = await copyText(digestText(client, items, note))
      if (!ok) toast('복사하지 못했습니다')
      if (ok) {
        // D-1025 '남겼어요' 는 실제로 남긴 뒤에만
        const kept = await remember(client.record.id, items.map((it) => it.match.notice.id), 'kakao', digestExtra(items, note))
        toast(`${client.record.companyName} — 공고 ${items.length}건 문구를 복사했습니다${kept ? ' · 보낸 기록에 남겼어요' : ' · 보낸 기록에는 못 남겼어요'}`)
        // 판이 닫히는 것을 기다리게 하지 않는다 — 할 일 알림은 따로 뜬다
        void followUp(client, items.map((it) => it.match.notice.title))
      }
      return ok
    },
    [digestText, remember, followUp, toast],
  )

  /** D-645 대표님께 드리는 한 장 — 인쇄 창을 연 묶음을 보낸 기록에 '한 장' 으로 남긴다(문구 복사와 같은 기록 · 이름 · 의견) */
  const recordSheet = useCallback(
    async (client: GrantClient, items: readonly DigestItem[], note: string) => {
      if (items.length === 0) return
      await remember(client.record.id, items.map((it) => it.match.notice.id), 'sheet', digestExtra(items, note))
      // 인쇄 창을 더 늦추지 않는다(예전처럼 보낸 기록까지만 기다린다) — 할 일은 뒤에서 넣고 따로 알린다
      void followUp(client, items.map((it) => it.match.notice.title))
    },
    [remember, followUp],
  )

  const copyLink = useCallback(
    async (client: GrantClient | null) => {
      if (pilot) return
      const ok = await copyText(finderLink(window.location.origin, client?.profile ?? null))
      toast(ok ? (client ? `${client.record.companyName} 조건으로 찾기 링크를 복사했습니다` : '지원사업 찾기 링크를 복사했습니다') : '복사하지 못했습니다')
      if (ok && client) await remember(client.record.id, [], 'link')
    },
    [remember, toast, pilot],
  )

  /** 계약 고객(고객 화면 계정이 연결된 업체) — 고객 화면 '안내' 로 올린다 */
  // D-1025 올리는 중인 업체 — 답을 기다리는 사이 또 눌러도 같은 안내가 고객 화면에 두 번 올라가지 않게
  const posting = useRef(new Set<string>())
  const toPortal = useCallback(
    async (client: GrantClient, matches: GrantMatch[]) => {
      const link = linkOf(client.record.id)
      if (!link || matches.length === 0 || posting.current.has(client.record.id)) return
      posting.current.add(client.record.id)
      const one = matches.length === 1 ? matches[0] : null
      const title = one ? `맞는 지원사업: ${one.notice.title}`.slice(0, 120) : `맞는 지원사업 ${matches.length}건이 있습니다`
      const body = (one ? [one] : matches.slice(0, 8))
        .map((m) => `· ${m.notice.title} — ${m.deadline.label}${m.notice.applyEnd ? ` (${md(m.notice.applyEnd)})` : ''}${m.verdict === 'check' ? ' · 확인 필요' : ''}${m.notice.url ? `\n  ${m.notice.url}` : ''}`)
        .join('\n')
      const due = matches.map((m) => m.notice.applyEnd).filter(Boolean).sort()[0] ?? ''
      try {
        await publishUpdate(workspaceId, {
          linkId: link.id,
          category: 'notice',
          title,
          body: `${body}\n\n신청을 원하시면 이 화면에서 '추가 상담' 으로 남겨 주세요. 서류 준비부터 도와드립니다.`,
          customerActionRequired: false,
          dueDate: due,
        })
        toast(`${client.record.companyName} 고객 화면에 올렸습니다`)
        // D-211: 올린 글에 실제로 넣은 공고만 '보냄' 으로(예전: 9건째부터는 안 올렸는데 보낸 것으로 적혀 오늘 알림에서 사라졌다)
        await remember(client.record.id, (one ? [one] : matches.slice(0, 8)).map((m) => m.notice.id), 'portal')
      } catch (cause) {
        toast(errorText(cause, '고객 화면에 올리지 못했습니다 — 잠시 뒤 다시 눌러 주세요'))
      } finally {
        posting.current.delete(client.record.id)
      }
    },
    [linkOf, workspaceId, remember, toast],
  )

  return { copyNotice, copyAll, copyLink: pilot ? null : copyLink, toPortal, digestText, sendDigest, recordSheet }
}

/** D-623 업체 판에 넘기는 '골라서 보내기' 묶음 — 알린 기록 · 보낸 기록 줄 · 미리 보기 · 보내기 */
export interface DigestControl {
  index: SentIndex
  history: DigestHistoryLine[]
  preview: (items: readonly DigestItem[], note: string) => string
  onSend: (items: readonly DigestItem[], note: string) => Promise<boolean>
  /** D-645 대표님께 드리는 한 장 — 종이 모양 · 인쇄한 묶음 기록 */
  sheet: (items: readonly DigestItem[], note: string) => DigestSheet
  onSheet: (items: readonly DigestItem[], note: string) => Promise<void>
}

/** 보낸 기록을 한 번만 묶어 두고, 업체마다 판에 넘길 묶음을 만든다 */
export function useGrantDigest(o: { sent: readonly SentRecord[]; notices: readonly GrantNotice[]; actions: Pick<ReturnType<typeof useGrantActions>, 'digestText' | 'sendDigest' | 'recordSheet'> }): (client: GrantClient) => DigestControl {
  const { sent, notices, actions } = o
  const index = useMemo(() => sentIndexOf(sent), [sent])
  const titles = useMemo(() => new Map(notices.map((n) => [n.id, n.title])), [notices])
  const { digestText, sendDigest, recordSheet } = actions
  return useCallback(
    (client: GrantClient): DigestControl => ({
      index,
      history: digestHistory(sent, client.record.id, (id) => titles.get(id) ?? ''),
      preview: (items, note) => digestText(client, items, note),
      onSend: (items, note) => sendDigest(client, items, note),
      sheet: (items, note) => digestSheet({ record: client.record, items, note, today: todayLocalDate() }),
      onSheet: (items, note) => recordSheet(client, items, note),
    }),
    [index, sent, titles, digestText, sendDigest, recordSheet],
  )
}
