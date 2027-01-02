/**
 * D-761 명령 길잡이 — 말(음성) · 글 한 마디로 OS 의 일을 시킨 결과 한 장.
 * 어디서 시켜도(오늘 대화창 · AI 비서 · 오른쪽 대화 판 · 모듈 대화창) 같은 모양으로 그린다(CommandResultCard).
 * 숫자 · 판정은 모듈(규칙 계산)이 낸 그대로 — AI 는 aiText 를 받아 설명만 한다.
 */
export interface CommandRow {
  label: string
  value: string
  /** 가장 중요한 숫자(굵게) */
  strong?: boolean
}

export interface CommandLink {
  label: string
  path: string
  /** D-781 그 화면에 같이 실어 보낼 값(세금 계산기 이동 값 — D-225). 저장된 대화에는 남기지 않는다 */
  state?: unknown
}

/** 결과 안의 글 한 덩어리(콘텐츠 초안 · 문구) — 복사 단추가 붙는다 */
export interface CommandText {
  title: string
  body: string
  /** 짧은 꼬리표(스레드 · 릴스 · 긴 영상 …) */
  tag?: string
}

/** D-771 결과 한 장에서 한 번 더 누를 것(입금으로 적기 · 여럿 가운데 고르기) — 저장된 대화에는 남기지 않는다(지난 단추를 다시 누르지 않게) */
export interface CommandAction {
  id: string
  label: string
  primary?: boolean
}

export interface CommandResult {
  /** 'salary-ceo' · 'salary-staff' · 'content' · 'schedule' … */
  kind: string
  ok: boolean
  /** 한 줄 답(머리) */
  title: string
  /** 알아들은 것 — '대표 급여 · 실효부담률 20% 이하' */
  heard: string[]
  rows: CommandRow[]
  texts?: CommandText[]
  /** 계산 근거 · 조심할 점 */
  notes?: string[]
  links: CommandLink[]
  /** D-768 이렇게 말해 보세요 — 누르면 질문칸에 들어가는 말 */
  says?: string[]
  /** D-767 전화 걸기 단추(업체 한 줄 — 숫자만) */
  call?: { label: string; tel: string; /** D-1136 걸고 돌아오면 결과를 물을 업체 */ clientId?: string }
  /** D-771 한 번 더 누를 것 */
  actions?: CommandAction[]
  /** AI 에게 그대로 넘길 규칙 계산 결과(설명용) — 숫자를 바꾸지 말라는 말과 함께 보낸다 */
  aiText: string
}

/** '응 · 적어 줘' 한 마디로 누를 수 있는 판인가 — 단추가 하나이거나 · 주 단추 하나에 '기록만' 이 곁들여진 판 */
export const onePrimary = (list?: readonly CommandAction[]): boolean => list?.length === 1 || (!!list && list.filter((a) => a.primary).length === 1 && list.every((a) => a.primary || a.id === 'memo'))

export const won = (n: number): string => `${Math.round(n).toLocaleString('ko-KR')}원`
/** 1085만원 · 1억 2,000만원 */
export const manWon = (n: number): string => {
  const v = Math.round(n)
  if (Math.abs(v) >= 1e8) {
    const eok = Math.floor(v / 1e8)
    const man = Math.round((v - eok * 1e8) / 1e4)
    return `${eok}억${man ? ` ${man.toLocaleString('ko-KR')}만` : ''}원`
  }
  if (Math.abs(v) >= 1e4) return `${Math.round(v / 1e4).toLocaleString('ko-KR')}만원`
  return won(v)
}
export const pctText = (r: number): string => `${(r * 100).toFixed(1)}%`

/** 저장된 결과(대화 기록) 다시 읽기 — 깨진 것은 null */
export function commandOf(v: unknown): CommandResult | null {
  if (!v || typeof v !== 'object') return null
  const r = v as Record<string, unknown>
  const s = (x: unknown, max = 400) => (typeof x === 'string' ? x.slice(0, max) : '')
  if (typeof r.kind !== 'string' || typeof r.title !== 'string') return null
  const arr = (x: unknown) => (Array.isArray(x) ? x : [])
  return {
    kind: s(r.kind, 40),
    ok: r.ok !== false,
    title: s(r.title),
    heard: arr(r.heard).map((h) => s(h, 120)).filter(Boolean).slice(0, 6),
    rows: arr(r.rows)
      .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : null))
      .filter((x): x is Record<string, unknown> => !!x && typeof x.label === 'string')
      .slice(0, 24)
      .map((x) => ({ label: s(x.label, 80), value: s(x.value, 200), ...(x.strong ? { strong: true } : {}) })),
    ...(Array.isArray(r.texts)
      ? {
          texts: arr(r.texts)
            .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : null))
            .filter((x): x is Record<string, unknown> => !!x && typeof x.title === 'string')
            .slice(0, 10)
            .map((x) => ({ title: s(x.title, 160), body: s(x.body, 6000), ...(typeof x.tag === 'string' && x.tag ? { tag: s(x.tag, 60) } : {}) })),
        }
      : {}),
    ...(Array.isArray(r.notes) ? { notes: arr(r.notes).map((n) => s(n, 300)).filter(Boolean).slice(0, 6) } : {}),
    links: arr(r.links)
      .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : null))
      .filter((x): x is Record<string, unknown> => !!x && typeof x.path === 'string' && String(x.path).startsWith('/'))
      .slice(0, 4)
      .map((x) => ({ label: s(x.label, 40), path: s(x.path, 600) })),
    ...(Array.isArray(r.says) ? { says: arr(r.says).map((x) => s(x, 80)).filter(Boolean).slice(0, 36) } : {}),
    ...(r.call && typeof r.call === 'object' && /^\+?\d{7,15}$/.test(String((r.call as Record<string, unknown>).tel ?? '')) ? { call: { label: s((r.call as Record<string, unknown>).label, 20) || '전화 걸기', tel: String((r.call as Record<string, unknown>).tel), ...(typeof (r.call as Record<string, unknown>).clientId === 'string' ? { clientId: s((r.call as Record<string, unknown>).clientId, 80) } : {}) } } : {}),
    aiText: s(r.aiText, 8000),
  }
}

/** AI 에게 같이 보낼 칸 — '모듈 계산 결과(규칙 계산 · 숫자 그대로)' */
export function commandSection(r: CommandResult): { name: string; rows: Record<string, string>[] } {
  const rows: Record<string, string>[] = [{ 항목: '결과', 값: r.title }]
  for (const h of r.heard) rows.push({ 항목: '알아들은 것', 값: h })
  for (const x of r.rows) rows.push({ 항목: x.label, 값: x.value })
  for (const t of r.texts ?? []) rows.push({ 항목: t.title, 값: t.body.slice(0, 280) })
  for (const n of r.notes ?? []) rows.push({ 항목: '근거 · 조심', 값: n })
  return { name: '모듈 계산 결과(규칙 계산 · 숫자 그대로)', rows: rows.slice(0, 40) }
}
