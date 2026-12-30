/**
 * D-647 찾기 창 속 — 머리줄 [찾기] 를 누르거나 Ctrl/Cmd+K · `/` 로 열었을 때만 받는다(앱 뼈대에서 뺌).
 * 고객 관리 업체(D-120 — 대표자 · 사업자번호 · 전화 뒷자리로도) · 고객사 · 프로젝트 · 지금 해야 할 일 · 도구함 ·
 * 화면 · 기능 이름(D-592 — 사용법 안내와 같은 표) · 결과 자료를 묶음으로 찾아 실제 화면으로 옮긴다. 여닫기 · 단축키는 GlobalSearch.
 */

import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { isKakaoTalk, pastedTalk } from '../../services/kakaoShape'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Search, CornerDownLeft } from 'lucide-react'
import { organizationRepository, projectRepository } from '../../repositories'
import { normalizeQuery } from '../../lib/format'
import { computeProjectJourney } from '../../services/journeyService'
import { useActiveProject } from '../../context/activeProject'
import { peekProjectCache } from '../../domain/consulting/projectCache'
import { searchTools } from '../../config/toolRegistry'
import { AuthContext } from '../../auth/authContext'
import { useIsPilot } from '../../auth/osAccess'
import { isPilotHiddenPath } from '../../config/moduleRegistry'
import { listClients } from '../../services/clientOpsService'
import { matchesClientSearch } from '../../services/clientOpsSearch'
import { isProspect } from '../../services/salesPipeline'
import type { ClientOpsRecord } from '../../types/clientOps'
import { useGuideGroups } from '../guide/useGuideGroups'
import { searchScreens } from '../../content/screenSearch'
import { useAiAssistAccess } from '../../auth/ownerAiAccess'
import { useViewingPilot } from '../../auth/osAccess'
import { useCustomerAudience } from '../../config/customerAudience'
import { looksLikeQuestion, searchAiRecords, searchMyPosts, type AiHit, type PostLite } from '../../services/assistant/search'
import type { ActivityEntry } from '../../services/assistant/activity'
import type { Conversation, Memory } from '../../services/assistant/model'
import { searchSent, type SentEntry } from '../../services/outboundLog'
import { commandHandoff } from '../../services/command/handoff'
import { lastSaid } from '../../services/command/followUp'
import { useFollowHandoff } from '../home/useFollowHandoff'
import { todayLocalDate } from '../../lib/appClock'
import { useMicInput } from '../../lib/useMicInput'
import { MicButton, MicCancel } from '../chat/MicButton'
import { DictationBar } from '../chat/DictationBar'
import { ClientsMissedLine } from '../../tools/shared/ClientsMissed'

interface Hit {
  group: '바로 하기' | 'AI 비서' | '고객 관리' | 'AI 기록' | '내가 쓴 글' | '보낸 안내' | '고객사' | '프로젝트' | '특허·MVP' | '지금 해야 할 일' | '전문 모듈' | '화면 · 기능' | '결과·자료'
  label: string
  sublabel?: string
  onSelect: () => void
}

const RESULT_SHORTCUTS: { label: string; keywords: string; path: string }[] = [
  { label: '제출자료·보고서', keywords: '제출자료 보고서 결과 자료', path: '/deliverables/results' },
  { label: '검증 결과', keywords: '검증 결과 테스트', path: '/validation/results' },
  { label: '사례 라이브러리', keywords: '사례 라이브러리 레퍼런스', path: '/cases' },
  { label: '전체 진행 현황', keywords: '전체 진행 현황 리포트 대시보드', path: '/reports' },
]

export function SearchDialog({ onClose }: { onClose: () => void }) {
  const close = onClose
  const navigate = useNavigate()
  // D-815 길잡이가 넘긴 것 따라가기(화면 열기 · 손짓 · 설정 말 · 방금 거 취소)
  const follow = useFollowHandoff(navigate)
  const { setActiveProject } = useActiveProject()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  // D-120: 고객 관리 업체 — 열 때마다 새로 읽는다(못 읽으면 이 묶음만 빠진다)
  const auth = useContext(AuthContext)
  const pilot = useIsPilot()
  const workspaceId = auth?.currentWorkspaceId ?? null
  const [opsClients, setOpsClients] = useState<ClientOpsRecord[]>([])
  /** D-1069 업체 목록을 못 읽었으면 '일치하는 항목이 없습니다' 라고 하지 않는다 */
  const [missed, setMissed] = useState(false)
  const [round, setRound] = useState(0)
  // D-592 화면 · 기능 이름으로도 찾기 — 사용법 안내와 같은 표(이 계정에 보이는 것만)
  const guide = useGuideGroups()
  // D-714 AI 기록(AI 비서 대화 · 화면에서 한 일 · 기억) — AI 비서를 쓰는 계정만(대표 · 내부 팀장 · 대표가 팀장 화면으로 볼 때는 없음)
  const assistAccess = useAiAssistAccess()
  const viewing = useViewingPilot() !== null
  const customer = useCustomerAudience()
  const aiOn = !customer && !viewing && (assistAccess === 'owner' || assistAccess === 'pilot')
  const owner = auth?.session?.user.id ?? 'local'
  const [aiData, setAiData] = useState<{ convs: Conversation[]; acts: ActivityEntry[]; mems: Memory[] } | null>(null)
  useEffect(() => {
    if (!aiOn) return
    let alive = true
    void Promise.all([import('../../services/assistant/store'), import('../../services/assistant/activity')])
      .then(([st, act]) => Promise.allSettled([st.loadConversations(workspaceId, owner), act.loadActivities(workspaceId, owner), st.loadMemories(workspaceId, owner)]))
      .then(([c, a, m]) => {
        if (alive) setAiData({ convs: c.status === 'fulfilled' ? c.value : [], acts: a.status === 'fulfilled' ? a.value : [], mems: m.status === 'fulfilled' ? m.value : [] })
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [aiOn, workspaceId, owner])
  // D-731 내가 쓴 글(스레드 글 · 릴스/틱톡 대본) · D-733 긴 영상 기획 — AI 기록과 같은 계정(대표 · 내부 팀장)만 · 창을 열 때 한 번 읽는다
  const [posts, setPosts] = useState<PostLite[] | null>(null)
  useEffect(() => {
    if (!aiOn) return
    let alive = true
    void Promise.all([import('../../services/marketing/threads'), import('../../services/marketing/shorts'), import('../../services/marketing/radarStore')])
      .then(([th, sh, rd]) => Promise.all([Promise.allSettled([th.listThreadPosts(workspaceId), sh.listShortPosts(workspaceId), rd.listIdeas(workspaceId)]), rd.IDEA_STATUS_LABEL] as const))
      .then(([[t, s, d], labels]) => {
        if (!alive) return
        const list: PostLite[] = [
          ...(t.status === 'fulfilled' ? t.value : []).map((p) => ({ kind: 'thread' as const, id: p.id, topic: p.topic, text: [p.body, p.selfComment, p.tag].filter(Boolean).join('\n'), status: p.status, postedOn: p.postedOn, savedAt: p.savedAt })),
          ...(s.status === 'fulfilled' ? s.value : []).map((p) => ({ kind: 'short' as const, id: p.id, topic: p.topic, text: [p.script, p.caption, p.hashtags].filter(Boolean).join('\n'), status: p.status, postedOn: p.postedOn, savedAt: p.savedAt })),
          // D-733 긴 영상 기획(내 콘텐츠 줄) — 제목 후보 · 관점 · 첫 문장 · 대본 · 메모
          ...(d.status === 'fulfilled' ? d.value : []).map((i) => ({ kind: 'long' as const, id: i.id, topic: i.topic, text: [...i.titleCandidates, i.angle, i.hook, i.script, i.memo].filter(Boolean).join('\n'), status: i.status === 'published' ? ('posted' as const) : ('draft' as const), postedOn: i.publishDate, savedAt: i.savedAt, stateLabel: labels[i.status] })),
        ]
        setPosts(list)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [aiOn, workspaceId])
  // D-747 보낸 안내(오늘 [보낼 안내] 에서 [보냈어요] 누른 글) — 대표가 팀장 화면을 볼 때는 없음 · 창을 열 때 한 번 읽는다
  const [sent, setSent] = useState<SentEntry[] | null>(null)
  useEffect(() => {
    if (viewing) return
    let alive = true
    void (async () => {
      try {
        const m = await import('../../services/outboundLog')
        const list = await m.loadSent(workspaceId, owner)
        if (alive) setSent(list)
      } catch {
        // 못 읽으면 이 묶음만 빠진다
      }
    })()
    return () => {
      alive = false
    }
  }, [viewing, workspaceId, owner])
  useEffect(() => {
    let alive = true
    listClients(workspaceId)
      .then((list) => {
        if (!alive) return
        setOpsClients(list.filter((r) => r.archivedAt === null))
        setMissed(false)
      })
      .catch(() => {
        // 검색은 다른 묶음으로 계속 — 다만 업체는 못 찾았다고 알린다(D-1069)
        if (alive) setMissed(true)
      })
    return () => {
      alive = false
    }
  }, [workspaceId, round])

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 20)
    return () => clearTimeout(t)
  }, [])

  const hits = useMemo<Hit[]>(() => {
    const q = normalizeQuery(query)
    // D-162: Pilot 에게는 AX 고객사 · 프로젝트 · 특허·MVP · 결과자료(대표 전용 화면)를 찾아 주지 않는다
    const orgs = pilot ? [] : organizationRepository.getAll()
    const projects = pilot ? [] : projectRepository.getAll().filter((p) => p.status !== 'archived')
    const out: Hit[] = []

    // 고객 관리 업체 — 회사명 · 대표자 · 담당자 · 사업자번호 · 전화 뒷자리 · 직접 만든 칸
    if (q) {
      for (const r of opsClients.filter((c) => matchesClientSearch(c, query)).slice(0, 8)) {
        const who = r.representativeName || r.contactName
        out.push({
          group: '고객 관리',
          label: r.companyName,
          sublabel: [isProspect(r) ? '잠재고객' : '계약 고객', who, r.contactPhone || r.businessNumber].filter(Boolean).join(' · '),
          onSelect: () => { navigate(`/ops/clients/${r.id}`); close() },
        })
      }
    }

    // D-714 AI 기록 — 업체 이름으로 찾으면 그 업체에 묶인 대화 · 글 · 기억도
    if (q && aiData) {
      const nameOf = (id: string) => (id ? opsClients.find((c) => c.id === id)?.companyName ?? '' : '')
      for (const h of searchAiRecords(query, aiData, nameOf, 6) as AiHit[]) {
        out.push({ group: 'AI 기록', label: h.label, sublabel: h.sublabel, onSelect: () => { navigate(h.path); close() } })
      }
    }

    // D-731 내가 쓴 글 — 낱말로 찾으면 그 글이 글 칸에 바로 열린다(?open=)
    if (q && posts?.length) {
      for (const h of searchMyPosts(query, posts, 5)) {
        out.push({ group: '내가 쓴 글', label: h.label, sublabel: h.sublabel, onSelect: () => { navigate(h.path); close() } })
      }
    }

    // D-747 보낸 안내 — 낱말 · 업체 이름으로 그때 보낸 글을 찾고, 누르면 그 업체
    if (q && sent?.length) {
      for (const h of searchSent(query, sent, 5)) {
        out.push({ group: '보낸 안내', label: h.label, sublabel: h.sublabel, onSelect: () => { navigate(h.path); close() } })
      }
    }

    for (const o of orgs) {
      if (!q || `${o.name} ${o.industry} ${o.primaryContact.name}`.toLowerCase().includes(q)) {
        out.push({ group: '고객사', label: o.name, sublabel: o.industry, onSelect: () => { navigate(`/clients/${o.id}`); close() } })
      }
    }
    for (const p of projects) {
      const orgName = orgs.find((o) => o.id === p.organizationId)?.name ?? ''
      if (!q || `${p.name} ${p.projectCode} ${orgName}`.toLowerCase().includes(q)) {
        out.push({ group: '프로젝트', label: p.name, sublabel: `${orgName} · ${p.projectCode}`, onSelect: () => { setActiveProject(p.id); navigate(`/projects/${p.id}`); close() } })
      }
    }
    // 특허·MVP(예전 컨설팅 작업실) — 마지막으로 읽은 목록에서 (화면을 한 번 연 뒤부터 잡힌다)
    for (const c of pilot ? [] : peekProjectCache()) {
      if (c.status === 'archived') continue
      if (!q || `${c.clientName} ${c.title} ${c.currentStage}`.toLowerCase().includes(q)) {
        out.push({ group: '특허·MVP', label: `${c.clientName} · ${c.title}`, sublabel: `현재 ${c.currentStage}`, onSelect: () => { navigate(`/studio/${c.id}`); close() } })
      }
    }
    // 지금 해야 할 일 (행동이 필요한 프로젝트)
    for (const p of projects) {
      const j = computeProjectJourney(p)
      if (!j.needsAction) continue
      if (!q || `${j.actionText} ${j.orgName} ${p.name}`.toLowerCase().includes(q)) {
        out.push({ group: '지금 해야 할 일', label: j.actionText, sublabel: `${j.orgName} · ${p.name}`, onSelect: () => { setActiveProject(p.id); navigate(j.actionPath); close() } })
      }
    }
    // 도구함 — "부채비율" 처럼 도구 이름이 아닌 말로도 찾게 한다 (D-89)
    const toolPaths = new Set<string>()
    for (const t of searchTools(query)) {
      if (!t.path || (pilot && isPilotHiddenPath(t.path))) continue
      const path = t.path
      out.push({ group: '전문 모듈', label: t.label, sublabel: t.navHint ?? t.desc.slice(0, 40), onSelect: () => { navigate(path); close() } })
      toolPaths.add(path)
    }
    // D-592 화면 · 기능 — 메뉴 이름 · 화면 안 기능 이름(안내 글)으로. 위 전문 모듈에 이미 나온 화면은 겹쳐 적지 않는다
    for (const h of searchScreens(query, guide.groups, { pilot: guide.pilot, basic: guide.basic })) {
      if (toolPaths.has(h.path)) continue
      out.push({ group: '화면 · 기능', label: h.label, sublabel: h.sublabel, onSelect: () => { navigate(h.path); close() } })
    }
    for (const s of pilot ? [] : RESULT_SHORTCUTS) {
      if (!q || s.keywords.includes(q) || s.label.toLowerCase().includes(q)) {
        out.push({ group: '결과·자료', label: s.label, onSelect: () => { navigate(s.path); close() } })
      }
    }
    const list = out.slice(0, 24)
    // D-761 말 한 마디로 일 시키기 — 계산 · 콘텐츠 · 일정 · 할 일은 AI 비서가 바로, 업체 · 계산기 · 절세 설계는 그 화면으로(맨 위 · Enter 한 번)
    const hand = query.trim().length >= 3 ? commandHandoff(query, todayLocalDate(), { allowAssistant: aiOn, clients: opsClients, basic: customer, toToday: !aiOn, last: lastSaid() }) : null
    if (hand) {
      const go: Hit = { group: '바로 하기', label: hand.label, sublabel: '말한 대로 바로 해요', onSelect: () => { close(); follow(hand, { quiet: true }) } }
      list.unshift(go)
    }
    // D-718 찾는 말을 그대로 AI 비서에게 — 물음처럼 보이면 맨 위(Enter 한 번), 아니면 맨 아래 한 줄
    if (aiOn && query.trim().length >= 2) {
      // 적은 말을 이름에 되풀이하지 않는다(찾기 결과처럼 보여 '찾은 자료' 로 오해되지 않게 — 적은 말은 위 칸에 이미 있다)
      const ask: Hit = { group: 'AI 비서', label: 'AI 비서에게 이대로 묻기', sublabel: '기억 · 업체 자료 · 할 일을 같이 보고 답해요', onSelect: () => { navigate(`/assistant?ask=${encodeURIComponent(query.trim())}`); close() } }
      // 나눈 대화를 주소에 싣지 않는다
      if (hand) return isKakaoTalk(query) ? list : [...list, ask]
      return looksLikeQuestion(query) || list.length === 0 ? [ask, ...list] : [...list, ask]
    }
    return list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, opsClients, pilot, guide.groups, guide.basic, aiData, aiOn, posts, sent, customer])

  useEffect(() => { setActive(0) }, [query])

  // D-761 찾기 창에서도 말로 — ✓ 를 누르면 그 말대로(일 시키기 · 화면 열기 · 묻기), 아니면 찾은 목록이 보인다
  const mic = useMicInput(query, setQuery, (full) => {
    const said = full.trim()
    const hand = commandHandoff(said, todayLocalDate(), { allowAssistant: aiOn, clients: opsClients, basic: customer, toToday: !aiOn, last: lastSaid() })
    if (hand) {
      close()
      follow(hand)
      return
    }
    if (aiOn && said.length >= 2 && looksLikeQuestion(said)) {
      navigate(`/assistant?ask=${encodeURIComponent(said)}`)
      close()
    }
  })

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(i + 1, hits.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); hits[active]?.onSelect() }
  }

  // 그룹핑 (표시 순서 유지)
  const grouped: { group: Hit['group']; items: { hit: Hit; index: number }[] }[] = []
  hits.forEach((hit, index) => {
    let g = grouped.find((x) => x.group === hit.group)
    if (!g) { g = { group: hit.group, items: [] }; grouped.push(g) }
    g.items.push({ hit, index })
  })

  return createPortal(
    <div className="fixed inset-0 z-[10000] flex items-start justify-center bg-navy-950/40 p-4 pt-[10vh]" role="dialog" aria-modal="true" aria-label="빠른 이동 검색">
      <button type="button" aria-label="검색 닫기" className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className="relative flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-(--radius-panel) border border-slate-200 bg-white shadow-(--shadow-overlay)">
        <div className="flex items-center gap-2 border-b border-slate-100 px-4">
          <Search aria-hidden="true" className="size-5 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={mic.liveText}
            readOnly={mic.listening}
            onChange={(e) => {
              if (!mic.listening) setQuery(e.target.value)
            }}
            onPaste={(e) => {
              // 한 줄 칸이라 붙여 넣으면 줄이 모두 붙는다 — 카톡 대화는 통째로 골라 적는 창으로
              const talk = mic.listening ? '' : pastedTalk(e)
              const hand = talk ? commandHandoff(talk, todayLocalDate(), { allowAssistant: aiOn, clients: opsClients, basic: customer, toToday: !aiOn }) : null
              if (!hand) return
              e.preventDefault()
              close()
              follow(hand)
            }}
            onKeyDown={(e) => {
              if (mic.listening && e.key === 'Enter') {
                e.preventDefault()
                mic.sendNow()
                return
              }
              onKeyDown(e)
            }}
            placeholder="업체 · 대표 · 전화번호 뒷자리 · 화면 이름"
            aria-label="찾기 · 또는 시킬 일"
            className="h-14 w-full bg-transparent text-[1rem] text-slate-900 outline-none placeholder:text-slate-400"
            data-testid="search-input"
          />
          <MicCancel mic={mic} testId="search-mic-cancel" size="size-9" />
          <MicButton mic={mic} testId="search-mic" size="size-9" finishSends />
        </div>
        {mic.listening ? (
          <div className="border-b border-slate-100 px-4 py-1.5">
            <DictationBar speaking={mic.speaking} elapsedMs={mic.elapsedMs} idleLeftMs={mic.idleLeftMs} prefix="search" />
          </div>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {missed && query.trim() ? (
            <ClientsMissedLine className="mb-1" onRetry={() => setRound((n) => n + 1)}>
              <b className="font-semibold text-slate-900">업체는 찾지 못했어요.</b> 업체 목록을 지금은 읽지 못했어요.
            </ClientsMissedLine>
          ) : null}
          {/* D-718 찾은 것이 없으면 '없습니다' 한 줄 + (AI 비서를 쓰는 계정은) 그 아래 'AI 비서에게 이대로 묻기' */}
          {hits.every((h) => h.group === 'AI 비서') && !(missed && query.trim()) ? (
            <p className="px-3 py-6 text-center text-[0.9375rem] break-keep text-slate-500" data-testid="search-empty">
              {query.trim() ? '일치하는 항목이 없습니다.' : '업체 이름이나 화면 이름을 적어 보세요 — 예: 일정 · 서류 · 스레드'}
            </p>
          ) : null}
          {hits.length === 0 ? null : (
            grouped.map((g) => (
              <div key={g.group} className="mb-1">
                <p className="px-3 py-1.5 text-[0.875rem] font-semibold text-slate-400" data-testid="search-group">{g.group}</p>
                <ul>
                  {g.items.map(({ hit, index }) => (
                    <li key={index}>
                      <button
                        type="button"
                        onMouseEnter={() => setActive(index)}
                        onClick={hit.onSelect}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left ${active === index ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
                        data-testid="search-hit"
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-[1rem] font-medium text-slate-800">{hit.label}</span>
                          {hit.sublabel && <span className="block truncate text-[0.875rem] text-slate-500">{hit.sublabel}</span>}
                        </span>
                        {active === index && <CornerDownLeft aria-hidden="true" className="size-4 shrink-0 text-brand-500" />}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
