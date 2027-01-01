import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { getDataModeConfig } from '../../data/dataMode'
import { CLOUD_WRITE_EVENT } from '../deviceView'
import { publicWaitFor, withPatience } from './patience'
import { markWrite, tableWritten } from './writeMarks'

/** 자료를 쓰는 요청이 끝나면 창에 알린다(D-164 보기 무대 — PC · 휴대폰 화면이 서로 새로 읽게). 요청 자체는 그대로. */
const patientFetch = withPatience((input, init) => fetch(input, init))
const notifyingFetch: typeof fetch = async (input, init) => {
  // D-1085 표를 고치는 요청은 떠날 때 · 끝날 때 표시한다 — 고치기 전에 떠난 읽기를 고친 뒤에 이어 쓰지 않게(rowShelf)
  const table = tableWritten(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase())
  if (table) markWrite(table)
  const res = await patientFetch(input, init).finally(() => {
    if (table) markWrite(table)
  })
  try {
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (res.ok && method !== 'GET' && method !== 'HEAD' && /\/(rest|storage)\/v1\//.test(url) && !url.includes('/rest/v1/rpc/') && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(CLOUD_WRITE_EVENT))
    }
  } catch {
    /* 알림이 안 돼도 저장은 그대로 */
  }
  return res
}

/**
 * Supabase 클라이언트 (지연 생성). 이 모듈은 supabase 모드에서만 동적 import되어
 * local 데모 모드의 entry 번들에 Supabase SDK가 포함되지 않게 한다.
 * UI 컴포넌트는 이 모듈을 직접 쓰지 않고 Repository·Service 계층을 통해 접근한다.
 */

let client: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient {
  if (client) return client
  const cfg = getDataModeConfig()
  if (cfg.mode !== 'supabase') {
    throw new Error('supabase 모드가 아닙니다.')
  }
  if (cfg.configError || !cfg.supabaseUrl || !cfg.supabaseAnonKey) {
    throw new Error('Supabase 설정이 올바르지 않습니다.')
  }
  client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    global: { fetch: notifyingFetch },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  return client
}

let anonClient: SupabaseClient | null = null

/**
 * L-41 · D-652 로그인 없는 공개 화면용 — 세션을 읽지도 남기지도 않는다(늘 로그인 안 한 사람으로).
 * 컨설턴트가 자기 브라우저에서 업체 대표용 링크를 열어 봐도 컨설턴트 자격으로 올리지 않게.
 */
export function getAnonSupabaseClient(): SupabaseClient {
  if (anonClient) return anonClient
  const cfg = getDataModeConfig()
  if (cfg.mode !== 'supabase') throw new Error('supabase 모드가 아닙니다.')
  if (cfg.configError || !cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error('Supabase 설정이 올바르지 않습니다.')
  anonClient = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    global: { fetch: withPatience((input, init) => fetch(input, init), publicWaitFor) },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'axmvp-public-anon' },
  })
  return anonClient
}

/** 테스트·로그아웃 시 클라이언트 캐시 초기화 */
export function resetSupabaseClient(): void {
  client = null
}
