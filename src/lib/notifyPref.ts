/**
 * D-906 먼저 알려 주기 — 이 기기 설정(2026-12-13 대표 지시 "LLM 은 답을 주고 이 OS 는 일을 끝낸다 — 매일 열게 하는 장치").
 *  - 켜 두면 OS 가 열려 있는 동안 아침 한 장 · 시각을 적은 할 일 · 업체 약속 30분 전을 이 기기 알림으로 먼저 알려 주고, 앱 아이콘에 남은 할 일 수를 단다.
 *  - 이 브라우저에만 기억한다(서버 · 다른 기기로 보내지 않는다 · 밖으로 나가는 발송 0). 기본은 끔 — 브라우저 허락은 사람이 단추를 눌렀을 때만 묻는다.
 *  - 앱 뼈대(AppShell)가 이 파일을 읽는다 — 다른 파일을 끌어오지 않게 작게 둔다(알림을 만드는 일은 켰을 때만 따로 받는 조각 services/notify).
 */
import { useSyncExternalStore } from 'react'

export interface NotifyPref {
  on: boolean
  /** 아침 한 장 시각 'HH:MM' — '' 이면 아침 한 장 끔 */
  morning: string
  /** 시각을 적은 할 일 · 약속을 몇 분 전에 — 0 이면 끔 */
  ahead: number
  /** D-961 저녁 한 장 시각 'HH:MM' — 하루 마무리(남은 할 일 · 늦은 것 · 안 보낸 안내가 있을 때만) · '' 이면 끔 */
  evening: string
}

export const NOTIFY_DEFAULT: NotifyPref = { on: false, morning: '08:30', ahead: 30, evening: '18:30' }
/** D-961 저녁 한 장 시각 고르개 */
export const EVENING_CHOICES: readonly string[] = ['17:30', '18:00', '18:30', '19:00', '20:00', '21:00']
/** 아침 한 장 시각 고르개 */
export const MORNING_CHOICES: readonly string[] = ['07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00']
/** 몇 분 전 고르개 */
export const AHEAD_CHOICES: readonly number[] = [10, 30, 60]

const KEY = 'axmvp.notify'
const EVENT = 'axmvp:notify-pref'

let cache: { raw: string | null; pref: NotifyPref } | null = null

export function readNotifyPref(): NotifyPref {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    raw = null
  }
  if (cache && cache.raw === raw) return cache.pref
  let pref = NOTIFY_DEFAULT
  try {
    const v = raw ? (JSON.parse(raw) as Partial<NotifyPref>) : null
    if (v && typeof v === 'object') {
      pref = {
        on: v.on === true,
        morning: typeof v.morning === 'string' && (v.morning === '' || /^\d{2}:\d{2}$/.test(v.morning)) ? v.morning : NOTIFY_DEFAULT.morning,
        ahead: typeof v.ahead === 'number' && v.ahead >= 0 && v.ahead <= 180 ? Math.round(v.ahead) : NOTIFY_DEFAULT.ahead,
        evening: typeof v.evening === 'string' && (v.evening === '' || /^\d{2}:\d{2}$/.test(v.evening)) ? v.evening : NOTIFY_DEFAULT.evening,
      }
    }
  } catch {
    pref = NOTIFY_DEFAULT
  }
  cache = { raw, pref }
  return pref
}

/** 바꾼 칸만 고쳐 쓴다(이 버전이 모르는 값은 그대로 둔다) */
export function writeNotifyPref(patch: Partial<NotifyPref>) {
  try {
    let old: Record<string, unknown> = {}
    try {
      old = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>
    } catch {
      old = {}
    }
    localStorage.setItem(KEY, JSON.stringify({ ...old, ...readNotifyPref(), ...patch }))
  } catch {
    /* 못 적어도 넘어간다 */
  }
  try {
    window.dispatchEvent(new Event(EVENT))
  } catch {
    /* 창이 없으면 넘어간다 */
  }
}

export function useNotifyPref(): NotifyPref {
  return useSyncExternalStore(
    (l) => {
      window.addEventListener(EVENT, l)
      window.addEventListener('storage', l)
      return () => {
        window.removeEventListener(EVENT, l)
        window.removeEventListener('storage', l)
      }
    },
    readNotifyPref,
    () => NOTIFY_DEFAULT,
  )
}

/** 이 브라우저가 알림을 띄울 수 있나(아이폰 사파리 탭 · 카카오톡 안 브라우저는 못 함) */
export const canNotify = (): boolean => typeof window !== 'undefined' && 'Notification' in window && typeof window.Notification === 'function'

/** 지금 허락 상태 — 'granted' · 'denied' · 'default' · 못 띄우면 'unsupported' */
export function notifyPermission(): NotificationPermission | 'unsupported' {
  if (!canNotify()) return 'unsupported'
  try {
    return window.Notification.permission
  } catch {
    return 'unsupported'
  }
}
