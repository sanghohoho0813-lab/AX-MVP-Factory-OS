/**
 * D-354 모듈 '어느 업체 일인가요?' — 업체 없이 연 모듈 화면 맨 위에서 바로 업체를 고른다.
 * 대표 목표 3 "계산기는 상황 예시로 — 한 번 누르면 그 업체 숫자로 설계까지".
 * 예전에는 상황 예시가 '위에서 업체를 먼저 고르면' 이라고 했지만 모듈 화면 위에는 고르는 곳이 없었다(업체 상세 › 모듈 입구로만 들어올 수 있었다).
 *
 *  - 고르면 같은 화면 · 같은 주소에 ?client= 만 붙인다(각 화면이 이미 읽는 길 — D-89 · D-199). 넣어 둔 상황 예시(?preset=)도 그대로.
 *  - 업체로 열었으면 띠의 [다른 업체] 로 바꾸거나 [업체 없이 쓰기] 로 뺀다.
 *  - 업체 명단은 틀이 한 번 읽은 것을 나눠 쓴다(loadClients). 보관한 업체는 빼고, 최근에 고친 업체가 먼저.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Building2, ChevronRight, Search } from 'lucide-react'
import type { ClientOpsRecord } from '../../types/clientOps'
import { contractStageOf } from '../../types/clientOps'
import { ClientsMissed } from './ClientsMissed'
import { useToolClient } from './toolClientContext'
import { PICK_EVENT, filterPickClients } from './toolClientPick'
import { Modal } from '../../components/ui/Modal'

const STAGE: Record<ReturnType<typeof contractStageOf>, string> = { pre: '잠재고객', signed: '계약 고객', closed: '완료' }

export function ToolClientPicker({
  clientId,
  loadClients,
  mode,
}: {
  clientId: string | null
  loadClients: () => Promise<ClientOpsRecord[]>
  /** bar — 업체 없이 열었을 때 맨 위 한 줄 · switch — 업체 띠 안의 [다른 업체] 단추만 */
  mode: 'bar' | 'switch'
}) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const on = () => setOpen(true)
    window.addEventListener(PICK_EVENT, on)
    return () => window.removeEventListener(PICK_EVENT, on)
  }, [])
  return (
    <>
      {mode === 'bar' ? (
        // D-697 토스처럼 — 점선 상자 + 진한 단추(화면의 주 단추와 겹쳤다) 대신 설정 줄 한 줄: 왼쪽 질문 · 오른쪽 '고르기 ›', 줄 전체가 단추
        <div
          data-testid="tool-client-pick"
          // D-627 설명 줄은 마우스를 올리면(글자 수 한도 — 띠에는 질문 한 줄 + 단추만)
          title="고르면 그 업체 숫자(직원 · 매출 · 주소 등)로 채워지고, 결과를 그 업체에 붙일 수 있어요."
          className="no-print rounded-(--radius-panel) border border-slate-200 bg-white"
        >
          <button
            type="button"
            onClick={() => setOpen(true)}
            data-testid="tool-client-pick-open"
            className="tap flex w-full min-w-0 items-center gap-3 rounded-(--radius-panel) px-4 py-2.5 text-left hover:bg-slate-50"
          >
            <Building2 aria-hidden="true" className="size-4 shrink-0 text-brand-600" />
            <span className="t-body min-w-0 flex-1 truncate font-semibold text-slate-900">어느 업체 일인가요?</span>
            <span className="t-sub inline-flex shrink-0 items-center gap-0.5 font-semibold text-brand-700">
              업체 고르기
              <ChevronRight aria-hidden="true" className="size-4" />
            </span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          data-testid="tool-client-switch"
          className="tap t-sub inline-flex shrink-0 items-center gap-1 font-medium text-brand-700 hover:underline"
        >
          다른 업체
        </button>
      )}
      {open && <PickerDialog clientId={clientId} loadClients={loadClients} onClose={() => setOpen(false)} />}
    </>
  )
}

function PickerDialog({ clientId, loadClients, onClose }: { clientId: string | null; loadClients: () => Promise<ClientOpsRecord[]>; onClose: () => void }) {
  const { missed } = useToolClient()
  const [list, setList] = useState<ClientOpsRecord[] | null>(null)
  const [q, setQ] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    let alive = true
    void loadClients().then((l) => {
      if (alive) setList(l)
    })
    return () => {
      alive = false
    }
  }, [loadClients])
  useEffect(() => {
    // 창이 뜬 뒤 찾기 칸에 — 휴대폰은 자판이 화면을 가려 목록을 못 보니 PC 만
    if (window.matchMedia?.('(min-width: 640px)').matches) window.setTimeout(() => inputRef.current?.focus(), 30)
  }, [])
  const shown = useMemo(() => filterPickClients(list ?? [], q), [list, q])

  const go = (id: string | null) => {
    const params = new URLSearchParams(location.search)
    if (id) params.set('client', id)
    else params.delete('client')
    const s = params.toString()
    onClose()
    navigate(`${location.pathname}${s ? `?${s}` : ''}${location.hash}`)
  }

  return (
    <Modal open title="어느 업체 일인가요?" onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="tool-client-pick-dialog">
        <label className="flex items-center gap-2 rounded-(--radius-control) border border-slate-300 bg-white px-3 focus-within:border-brand-500">
          <Search aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && shown.length === 1) go(shown[0].id)
            }}
            placeholder="이름 · 대표 · 전화로 찾기"
            aria-label="업체 찾기"
            data-testid="tool-client-pick-search"
            className="t-body min-h-11 min-w-0 flex-1 bg-transparent outline-none"
          />
        </label>
        {list === null ? (
          <p className="t-sub text-slate-500">업체 기록을 읽는 중…</p>
        ) : missed && list.length === 0 ? (
          <ClientsMissed />
        ) : list.length === 0 ? (
          <p className="t-sub break-keep text-slate-600">
            아직 업체가 없어요 —{' '}
            <Link to="/ops/clients" onClick={onClose} className="font-bold text-brand-700 hover:underline">
              고객 관리
            </Link>
            에서 만들면 여기서 고를 수 있어요.
          </p>
        ) : shown.length === 0 ? (
          <p className="t-sub text-slate-600" data-testid="tool-client-pick-none">
            ‘{q.trim()}’ 와 맞는 업체가 없어요.
          </p>
        ) : (
          // D-700 토스처럼 — 줄마다 두른 상자 대신 칸막이 줄 목록(고른 업체는 글자 굵게 · 오른쪽 표시)
          <ul className="flex max-h-[min(55vh,26rem)] flex-col divide-y divide-slate-100 overflow-y-auto" data-testid="tool-client-pick-list">
            {shown.slice(0, 60).map((c) => {
              const on = c.id === clientId
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => go(c.id)}
                    data-client={c.id}
                    aria-current={on ? 'true' : undefined}
                    className={`tap flex w-full min-w-0 items-center gap-2 px-2 py-2.5 text-left hover:bg-slate-50 ${on ? 'bg-slate-50' : ''}`}
                  >
                    <Building2 aria-hidden="true" className="size-4 shrink-0 text-slate-400" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="t-body truncate font-semibold text-slate-900">{c.companyName || '이름 없는 업체'}</span>
                      {(c.representativeName || c.industry) && (
                        <span className="t-meta truncate text-slate-500">{[c.representativeName && `대표 ${c.representativeName}`, c.industry].filter(Boolean).join(' · ')}</span>
                      )}
                    </span>
                    <span className={`t-meta shrink-0 ${on ? 'font-semibold text-brand-700' : 'text-slate-500'}`}>{on ? '지금 업체' : STAGE[contractStageOf(c.status)]}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {clientId && (
          <button type="button" onClick={() => go(null)} className="tap t-sub self-start font-medium text-slate-600 hover:text-brand-700 hover:underline" data-testid="tool-client-pick-clear">
            업체 없이 쓰기(예시 가정으로)
          </button>
        )}
      </div>
    </Modal>
  )
}
