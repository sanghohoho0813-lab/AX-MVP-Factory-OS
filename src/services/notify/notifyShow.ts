/**
 * D-906 먼저 알려 주기 — 이 기기 알림 띄우기 · 켜고 끄기 · 앱 아이콘 숫자(브라우저 기능만 · 서버 · 외부 발송 0).
 *  - 알림은 서비스 워커(public/sw.js — 알림을 누르면 열린 OS 창으로 · 받아 둔 파일을 꺼내 쓰는 일은 하지 않는다)로 띄운다.
 *    서비스 워커가 없는 브라우저는 창 알림(new Notification)으로.
 *  - 허락은 사람이 [켬] · '알림 켜 줘' 를 했을 때만 묻는다.
 *  - 설정 칸 · 말(useSettingAct)이 이 파일을 쓴다 — 작게 둔다(알림 계획 · 자료 읽기는 notifier 조각).
 */
import { canNotify, notifyPermission, readNotifyPref, writeNotifyPref } from '../../lib/notifyPref'

export const NOTIFY_OPEN_MESSAGE = 'axmvp-notify-open'
const SW_URL = '/sw.js'
const ICON = '/icons/app-192.png'

const hasSw = (): boolean => typeof navigator !== 'undefined' && 'serviceWorker' in navigator && !!navigator.serviceWorker

/** 알림용 서비스 워커(이미 있으면 그것) — 못 하면 null */
export async function notifySw(): Promise<ServiceWorkerRegistration | null> {
  if (!hasSw()) return null
  try {
    const have = await navigator.serviceWorker.getRegistration('/')
    if (have && (have.active || have.installing || have.waiting)) return have
    return await navigator.serviceWorker.register(SW_URL, { scope: '/' })
  } catch {
    return null
  }
}

/** 알림 한 장 — 띄웠으면 true */
export async function showNote(title: string, opts: { body: string; tag: string; url: string }): Promise<boolean> {
  if (notifyPermission() !== 'granted') return false
  const options: NotificationOptions = { body: opts.body, tag: opts.tag, icon: ICON, lang: 'ko', data: { url: opts.url } }
  const reg = await notifySw()
  if (reg) {
    try {
      // 막 등록한 워커는 켜질 때까지 기다린다(준비가 안 된 채 부르면 실패하는 브라우저가 있다)
      const ready = reg.active ? reg : await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))])
      if (ready) {
        await ready.showNotification(title, options)
        return true
      }
    } catch {
      /* 아래 창 알림으로 */
    }
  }
  try {
    const n = new window.Notification(title, options)
    n.onclick = () => {
      try {
        window.focus()
      } catch {
        /* 넘어간다 */
      }
      window.dispatchEvent(new CustomEvent(NOTIFY_OPEN_MESSAGE, { detail: opts.url }))
      n.close()
    }
    return true
  } catch {
    return false
  }
}

/** 켬 — 허락을 묻고(처음 한 번) 서비스 워커를 올리고 설정을 켠다 */
export async function enableNotify(): Promise<'on' | 'denied' | 'default' | 'unsupported'> {
  if (!canNotify()) return 'unsupported'
  let p = notifyPermission()
  if (p === 'default') {
    try {
      p = await window.Notification.requestPermission()
    } catch {
      p = 'default'
    }
  }
  if (p !== 'granted') return p === 'denied' ? 'denied' : p === 'unsupported' ? 'unsupported' : 'default'
  await notifySw()
  writeNotifyPref({ on: true })
  void sayHello()
  return 'on'
}

/** 켰다는 첫 알림 — 아침 한 장과 같은 자리(tag)라 아침 한 장이 오면 그것으로 바뀐다 */
export function sayHello(): Promise<boolean> {
  const pref = readNotifyPref()
  const parts = [pref.morning ? `아침 ${pref.morning.replace(/^0/, '')} 오늘 한 장` : '', pref.ahead ? `시각 적은 할 일 · 약속 ${pref.ahead}분 전` : ''].filter(Boolean)
  return showNote('이제 먼저 알려 드려요', { body: parts.length ? `${parts.join(' · ')}을 이 기기로 알려 드려요` : '앱 아이콘에 남은 할 일 수를 달아 드려요', tag: 'axmvp-morning', url: '/' })
}

/** 끔 — 설정만 끄고 아이콘 숫자를 지운다(허락은 브라우저에 그대로) */
export function disableNotify() {
  writeNotifyPref({ on: false })
  setBadge(0)
}

/** 앱 아이콘 숫자(되는 기기만 — 홈 화면 · 작업 표시줄에 넣은 앱) */
export function setBadge(n: number) {
  try {
    const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (n > 0) void nav.setAppBadge?.(n)?.catch(() => undefined)
    else void nav.clearAppBadge?.()?.catch(() => undefined)
  } catch {
    /* 못 하는 기기 */
  }
}
