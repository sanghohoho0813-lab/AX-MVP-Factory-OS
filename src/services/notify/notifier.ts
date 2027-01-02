/**
 * D-906 먼저 알려 주기 — OS 가 열려 있는 동안 도는 작은 시계(설정을 켠 기기에서만 받는 조각).
 *  - 30초마다 지금 띄울 알림을 고른다(notifyPlan · 이미 보낸 것 빼고) · 앱 아이콘 숫자를 맞춘다.
 *  - 할 일 · 업체 기록은 5분마다 · 화면으로 돌아왔을 때(1분에 한 번까지) 다시 읽는다 — 오늘 화면과 같은 함수(listJournal · listClients).
 *  - 보낸 것은 이 브라우저에 오늘 것만 기억한다(axmvp.notify.sent) — 탭이 여럿이어도 한 번(기억 + 같은 tag).
 *  - 알림을 누르면 그 화면으로(서비스 워커가 열린 창에 알려 주거나 · 창 알림이면 그 자리에서).
 */
import { isShowing } from '../../lib/showing'
import { nowDate, todayLocalDate } from '../../lib/appClock'
import { notifyPermission, readNotifyPref } from '../../lib/notifyPref'
import { listJournal } from '../journalService'
import { listClients } from '../clientOpsService'
import type { InvoiceSettings } from '../finance/financeCore'
import { loadSettings } from '../finance/financeStore'
import { briefResult, wrapResult } from '../command/askCommand'
import { briefInputOf } from '../command/briefInput'
import type { JournalEntry } from '../../types/bridge'
import type { ClientOpsRecord } from '../../types/clientOps'
import { badgeCountOf, planNotices } from './notifyPlan'
import { goalDoneText, goalsOf } from '../goalProgress'
import { NOTIFY_OPEN_MESSAGE, setBadge, showNote } from './notifyShow'
import { readRemindIds, readRemindLeads, REMIND_ADDED_EVENT } from './remindAt'

const SENT_KEY = 'axmvp.notify.sent'
const TICK_MS = 30_000
const RELOAD_MS = 5 * 60_000
const FOCUS_RELOAD_MS = 60_000

function readSent(today: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(SENT_KEY) ?? 'null') as { date?: string; ids?: unknown } | null
    if (v && v.date === today && Array.isArray(v.ids)) return new Set(v.ids.filter((x): x is string => typeof x === 'string'))
  } catch {
    /* 못 읽으면 빈 것 */
  }
  return new Set()
}

function markSent(today: string, id: string) {
  try {
    const ids = [...readSent(today), id].slice(-200)
    localStorage.setItem(SENT_KEY, JSON.stringify({ date: today, ids }))
  } catch {
    /* 못 적어도 같은 tag 라 겹쳐 뜨지 않는다 */
  }
}

/** 같은 브라우저의 탭 사이 자물쇠(Web Locks) — 없는 브라우저는 그냥(같은 tag 라 겹쳐 뜨지는 않는다) */
async function withSendLock(fn: () => Promise<void>): Promise<void> {
  const locks = (navigator as Navigator & { locks?: { request: (name: string, cb: () => Promise<void>) => Promise<void> } }).locks
  if (locks?.request) {
    try {
      await locks.request('axmvp-notify-send', fn)
      return
    } catch {
      /* 아래로 */
    }
  }
  await fn()
}

/** 이 앱 안 주소만('/…' · '//다른 곳' 은 아님) */
const inApp = (url: unknown): url is string => typeof url === 'string' && url.startsWith('/') && !url.startsWith('//')

export interface NotifierOptions {
  workspaceId: string | null
  /** 알림을 누르면 그 주소로(앱 안에서) */
  navigate: (url: string) => void
}

/** 시작 — 멈추는 함수를 돌려준다 */
export function startNotifier(opts: NotifierOptions): () => void {
  let alive = true
  let entries: JournalEntry[] = []
  /** 업무 일기를 읽었나 — 못 읽었으면 '다시 연락' 을 세지 않는다(어제 통화한 곳이 아침 한 장에 들어가지 않게) */
  let journalRead = false
  let records: ClientOpsRecord[] = []
  /** D-1033 세금계산서 챙기기를 켠 작업공간만 — 아침 한 장에 건수 */
  let invoice: InvoiceSettings | undefined
  let loaded = 0
  let loading: Promise<void> | null = null
  let ticking = false

  const load = (): Promise<void> => {
    if (loading) return loading
    loading = (async () => {
      const [j, c, s] = await Promise.all([listJournal(opts.workspaceId).catch(() => null), listClients(opts.workspaceId).catch(() => null), loadSettings(opts.workspaceId).catch(() => null)])
      if (j) {
        entries = j
        journalRead = true
      }
      if (c) records = c
      if (s) invoice = s.invoice
      loaded = Date.now()
    })().finally(() => {
      loading = null
    })
    return loading
  }

  const tick = async () => {
    // D-1137 고객과 화면을 같이 보는 동안에는 띄우지 않는다(다른 고객 이름이 들어 있다) — 닫으면 다음 차례에 뜬다
    if (!alive || ticking || isShowing()) return
    ticking = true
    try {
      if (!loaded || Date.now() - loaded > RELOAD_MS) await load()
      if (!alive) return
      const pref = readNotifyPref()
      if (!pref.on) return
      const now = nowDate()
      const today = todayLocalDate(now)
      setBadge(badgeCountOf(entries, today))
      if (notifyPermission() !== 'granted') return
      let brief: { title: string; quiet: boolean } | null = null
      try {
        const r = briefResult(briefInputOf(today, entries, records, records, journalRead ? entries : null, invoice))
        brief = { title: r.title, quiet: r.rows.length === 0 }
      } catch {
        brief = null
      }
      // D-961 저녁 한 장 — '오늘 마무리해 줘' 한 장과 같은 함수(wrapResult) · 남은 것(할 일 · 늦은 것 · 매일 하는 일 · 안 보낸 안내)이 있을 때만
      let wrap: { title: string; quiet: boolean } | null = null
      if (pref.evening) {
        try {
          const t = new Date(`${today}T00:00:00Z`)
          t.setUTCDate(t.getUTCDate() + 1)
          const w = wrapResult({ ...briefInputOf(today, entries, records, records, journalRead ? entries : null), did: { total: 0, finished: 0, latest: '' }, tomorrow: t.toISOString().slice(0, 10) })
          wrap = { title: w.title, quiet: !w.title.startsWith('오늘 마무리 —') }
        } catch {
          wrap = null
        }
      }
      // D-909 다 된 맡긴 일 — 그 화면의 값 그대로 계산(goalsOf)
      let goalsDone: { entryId: string; name: string; text: string }[] = []
      try {
        goalsDone = goalsOf(entries, records, today)
          .filter((g) => g.state?.done && g.record)
          .map((g) => ({ entryId: g.entry.id, name: g.record?.companyName ?? '', text: goalDoneText(g.goal) }))
      } catch {
        goalsDone = []
      }
      const items = planNotices({ now, today, entries, clients: records, pref, sent: readSent(today), brief, wrap, goalsDone, remindIds: readRemindIds(), remindLeads: readRemindLeads() })
      if (!items.length) return
      // 탭이 여럿이면 같은 때에 같이 돈다 — 보내는 일은 탭 사이 자물쇠 안에서 하나씩(보낸 것 기억을 다시 보고 · 적고 · 띄운다)
      await withSendLock(async () => {
        for (const it of items) {
          // 기록을 읽는 사이 · 다른 탭에서 보여 드리기 시작했으면 '보냈다' 고 적지 않고 그대로 둔다 — 닫은 뒤에 뜬다
          if (isShowing()) return
          if (readSent(today).has(it.id)) continue
          markSent(today, it.id)
          await showNote(it.title, { body: it.body, tag: it.tag, url: it.url })
        }
      })
    } finally {
      ticking = false
    }
  }

  const onVisible = () => {
    if (document.visibilityState !== 'visible') return
    if (Date.now() - loaded > FOCUS_RELOAD_MS) loaded = 0
    void tick()
  }
  // 서비스 워커가 '이 주소로' 라고 알려 오면(알림을 눌렀을 때)
  const onSwMessage = (e: MessageEvent) => {
    const d = e.data as { type?: string; url?: string } | null
    if (d && d.type === NOTIFY_OPEN_MESSAGE && inApp(d.url)) opts.navigate(d.url)
  }
  const onWindowOpen = (e: Event) => {
    const url = (e as CustomEvent<string>).detail
    if (inApp(url)) opts.navigate(url)
  }

  // D-918 '30분 뒤에 알려 줘' 를 막 넣었으면 할 일을 바로 다시 읽는다(5분 뒤가 아니라)
  const onRemind = () => {
    loaded = 0
    void tick()
  }
  const timer = window.setInterval(() => void tick(), TICK_MS)
  window.addEventListener(REMIND_ADDED_EVENT, onRemind)
  document.addEventListener('visibilitychange', onVisible)
  window.addEventListener('focus', onVisible)
  window.addEventListener(NOTIFY_OPEN_MESSAGE, onWindowOpen)
  const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : null
  if (sw) {
    sw.addEventListener('message', onSwMessage)
    try {
      sw.startMessages()
    } catch {
      /* 넘어간다 */
    }
  }
  void tick()

  return () => {
    alive = false
    window.clearInterval(timer)
    window.removeEventListener(REMIND_ADDED_EVENT, onRemind)
    document.removeEventListener('visibilitychange', onVisible)
    window.removeEventListener('focus', onVisible)
    window.removeEventListener(NOTIFY_OPEN_MESSAGE, onWindowOpen)
    sw?.removeEventListener('message', onSwMessage)
  }
}
