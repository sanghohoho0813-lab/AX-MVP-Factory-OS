/**
 * D-713 업체 화면 'AI 로 한 일' — 이 업체로 만든 글 · 대본(화면에서 한 AI 일) · 이 업체에 묶은 AI 비서 대화 · AI 비서가 기억하는 이 업체 사실.
 * 대표(2026-12-02) "하나 고객을 등록해놨고 거길 타겟으로 글을 썼거나 · 영상을 만들었거나 · 그 정보도 거기에 다 연결이 되게."
 * 업체 화면 '활동 기록' 아래 접힌 칸 — 펼칠 때만 읽는다(업체 화면을 무겁게 하지 않게). 누르면 AI 비서에서 그 글 · 그 대화가 열린다.
 * 꼬리표는 주소(?client= · /ops/clients/<id>) · 대화를 업체에 묶은 것 · 기억의 업체만 — 이름이 같다고 잇지 않는다.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Brain, History, MessageSquareText, Sparkles } from 'lucide-react'
import { loadActivities, type ActivityEntry } from '../../services/assistant/activity'
import { loadConversations, loadMemories } from '../../services/assistant/store'
import type { Conversation, Memory } from '../../services/assistant/model'

interface Row {
  key: string
  kind: 'act' | 'conv'
  title: string
  meta: string
  at: string
  to: string
}

const day = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${d.getMonth() + 1}/${d.getDate()}`
}

/** 순수 — 이 업체 것만 · 새 것부터 */
export function clientAiRows(clientId: string, acts: readonly ActivityEntry[], convs: readonly Conversation[]): Row[] {
  const a: Row[] = acts
    .filter((x) => x.clientId === clientId)
    .map((x) => ({ key: `a_${x.id}`, kind: 'act', title: x.title, meta: `${x.label || '화면'} · ${day(x.at)}`, at: x.at, to: `/assistant?act=${encodeURIComponent(x.id)}` }))
  const c: Row[] = convs
    .filter((x) => x.clientId === clientId && x.messages.length)
    .map((x) => ({ key: `c_${x.id}`, kind: 'conv', title: x.title, meta: `AI 비서 대화 · 말 ${x.messages.length}개 · ${day(x.updatedAt)}`, at: x.updatedAt, to: `/assistant?c=${encodeURIComponent(x.id)}` }))
  return [...a, ...c].sort((p, q) => q.at.localeCompare(p.at))
}

export function ClientAiWork({ ws, owner, clientId }: { ws: string | null; owner: string; clientId: string }) {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [mems, setMems] = useState<Memory[]>([])
  const [failed, setFailed] = useState(false)
  const [shown, setShown] = useState(5)
  useEffect(() => {
    let alive = true
    void Promise.allSettled([loadActivities(ws, owner), loadConversations(ws, owner), loadMemories(ws, owner)]).then(([a, c, m]) => {
      if (!alive) return
      setRows(clientAiRows(clientId, a.status === 'fulfilled' ? a.value : [], c.status === 'fulfilled' ? c.value : []))
      setMems(m.status === 'fulfilled' ? m.value.filter((x) => x.clientId === clientId) : [])
      setFailed(a.status === 'rejected' && c.status === 'rejected')
    })
    return () => {
      alive = false
    }
  }, [ws, owner, clientId])

  if (!rows) return <p className="t-sub text-slate-500">불러오는 중…</p>
  return (
    <div className="flex flex-col gap-3" data-testid="client-ai-work">
      {failed ? <p className="t-sub text-red-700">AI 기록을 못 읽었어요 — 잠시 뒤 다시 펼쳐 주세요.</p> : null}
      {rows.length === 0 && mems.length === 0 && !failed ? <p className="t-sub break-keep text-slate-600">아직 없어요. 이 업체 화면 · 모듈에서 AI 로 쓰거나, AI 비서 대화를 이 업체에 묶으면 여기에 쌓여요.</p> : null}
      {rows.length ? (
        <ul className="flex flex-col divide-y divide-slate-100 rounded-(--radius-control) border border-slate-200">
          {rows.slice(0, shown).map((r) => (
            <li key={r.key}>
              <Link to={r.to} className="tap flex min-h-12 items-center gap-2.5 px-3 py-2 hover:bg-slate-50" data-testid="client-ai-row" data-kind={r.kind}>
                {r.kind === 'act' ? <History aria-hidden="true" className="size-4 shrink-0 text-violet-600" /> : <MessageSquareText aria-hidden="true" className="size-4 shrink-0 text-violet-600" />}
                <span className="min-w-0 flex-1">
                  <span className="t-body block truncate text-slate-900">{r.title}</span>
                  <span className="t-meta block truncate text-slate-500">{r.meta}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {rows.length > shown ? (
        <button type="button" onClick={() => setShown((n) => n + 10)} className="tap t-sub self-start rounded-full border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50" data-testid="client-ai-more">
          {rows.length - shown}개 더 보기
        </button>
      ) : null}
      {mems.length ? (
        <div className="flex flex-col gap-1" data-testid="client-ai-mems">
          <p className="t-sub flex items-center gap-1.5 font-semibold text-slate-700">
            <Brain aria-hidden="true" className="size-4 text-violet-600" />
            AI 비서가 기억하는 것 {mems.length}개
          </p>
          <ul className="t-sub flex flex-col gap-0.5 pl-6 text-slate-700">
            {mems.slice(0, 5).map((m) => (
              <li key={m.id} className="break-keep">
                · {m.text}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <Link
        to={`/assistant?client=${encodeURIComponent(clientId)}`}
        className="tap t-sub inline-flex min-h-10 items-center gap-1.5 self-start rounded-full border border-violet-200 bg-white px-3 font-semibold text-violet-700 hover:bg-violet-50"
        data-testid="client-ai-ask"
        data-guide="fn-client-ai-ask"
      >
        <Sparkles aria-hidden="true" className="size-4" />이 업체로 AI 비서에게 묻기
      </Link>
    </div>
  )
}
