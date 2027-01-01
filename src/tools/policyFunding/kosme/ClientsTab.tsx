/**
 * 올해 중진공 · 소상공인 공고에 맞는 내 업체 — 접수가 열리기 전에 먼저 연락할 곳.
 * 판정 · 글은 진단 화면 · 맞춤 추천과 같은 함수(`services/kosmeClients`). 줄을 누르면 그 업체의 정책자금 진단으로.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { ClientsMissed } from '../../shared/ClientsMissed'
import { useToolClient } from '../../shared/toolClientContext'
import { todayLocalDate } from '../../../lib/appClock'
import type { ClientOpsRecord } from '../../../types/clientOps'
import { fundTabPath, useFundStart } from './FundStart'
import { kosmeClients, type KosmeClientRow, type NoticeOrg } from '../../../services/kosmeClients'

type Group = 'open' | 'check' | 'closed' | 'busy'
/** short — 휴대폰에서 네 묶음이 한 줄에 들어가게(수가 두 자리여도) */
const GROUPS: { key: Group; label: string; short: string }[] = [
  { key: 'open', label: '신청할 곳', short: '신청' },
  { key: 'check', label: '확인할 곳', short: '확인' },
  { key: 'closed', label: '안 되는 곳', short: '안 됨' },
]
const FIRST = 4

/** 줄 아래 한 줄 — 신청할 곳은 자금 이름, 확인할 곳은 무엇을, 안 되는 곳은 까닭 */
function underOf(r: KosmeClientRow, group: Group): string {
  if (group === 'busy') return r.busy
  if (group === 'closed') return r.judgement.stops[0]?.text ?? ''
  if (group === 'check') return r.wait || r.judgement.checks[0] || r.judgement.line
  return [r.fund, r.again ? '지난해 떨어짐 · 올해 다시' : ''].filter(Boolean).join(' · ')
}

export function KosmeClientsTab({ org = 'kosme' }: { org?: NoticeOrg }) {
  const { loadClients, missed } = useToolClient()
  const [clients, setClients] = useState<ClientOpsRecord[] | null>(null)
  const [group, setGroup] = useState<Group>('open')
  const [more, setMore] = useState(false)
  useEffect(() => {
    let alive = true
    void loadClients().then((list) => {
      if (alive) setClients(list)
    })
    return () => {
      alive = false
    }
  }, [loadClients])
  const { start, busy } = useFundStart((saved) => setClients((prev) => prev?.map((c) => (c.id === saved.id ? saved : c)) ?? prev))
  const list = useMemo(() => (clients && !missed ? kosmeClients(clients, todayLocalDate(), org) : null), [clients, missed, org])
  if (missed) return <ClientsMissed />
  if (!list) return <p className="t-sub text-slate-400">업체를 읽는 중…</p>
  const rows = list[group]
  const shown = more ? rows : rows.slice(0, FIRST)
  // D-1080 진행 중인 곳은 있을 때만 — 준비를 건 업체가 여기로 옮겨 온다
  const groups = list.busy.length || group === 'busy' ? [...GROUPS.slice(0, 1), { key: 'busy' as const, label: '진행 · 받음', short: '진행' }, ...GROUPS.slice(1)] : GROUPS
  return (
    <div className="flex flex-col gap-3" data-testid="kosme-clients">
      <div className="inline-flex self-start rounded-xl bg-slate-100 p-1" role="group" aria-label="내 업체 가르기">
        {groups.map((g) => (
          <button
            key={g.key}
            type="button"
            aria-pressed={group === g.key}
            aria-label={`${g.label} ${list[g.key].length}`}
            onClick={() => {
              setGroup(g.key)
              setMore(false)
            }}
            data-testid={`kosme-group-${g.key}`}
            className={`min-h-10 rounded-lg px-3 text-sm whitespace-nowrap ${group === g.key ? 'bg-white font-bold text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            <span className="sm:hidden">{g.short}</span>
            <span className="hidden sm:inline">{g.label}</span> {list[g.key].length}
          </button>
        ))}
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-white px-4 py-6 text-center text-sm break-keep text-slate-500" data-testid="kosme-clients-empty">
          {group === 'open' ? (list.unknown.length ? `업종 · 설립일을 적으면 볼 수 있는 곳 ${list.unknown.length}` : '지금은 없어요') : '없어요'}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((r) => (
            <li key={r.client.id} className="flex items-stretch rounded-xl border border-slate-200 bg-white">
              <Link
                to={group === 'busy' ? fundTabPath(r.client.id) : `/tools/policy-funding/diagnosis?client=${encodeURIComponent(r.client.id)}`}
                data-testid="kosme-client-row"
                className="tap flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl px-4 py-2.5"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-900">{r.client.companyName}</span>
                  <span className={`block text-sm break-keep text-slate-600 ${group === 'open' ? 'truncate' : 'line-clamp-2'}`}>{underOf(r, group)}</span>
                </span>
                {group === 'open' && (r.round || (more && r.offices.length > 0)) && (
                  <span className="shrink-0 text-right text-sm text-slate-500">
                    {r.round && <span className="block font-semibold text-slate-900" data-testid="kosme-client-round">{r.round}</span>}
                    {more && r.offices[0]}
                  </span>
                )}
                {group !== 'open' && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-slate-400" />}
              </Link>
              {group === 'open' && r.fundKey && (
                <button
                  type="button"
                  onClick={() => void start(r.client, { org, key: r.fundKey })}
                  disabled={!!busy}
                  aria-label={`${r.client.companyName} ${r.fund} 신청 준비`}
                  data-testid="kosme-client-start"
                  className="tap min-h-11 shrink-0 rounded-xl px-4 text-sm font-semibold text-blue-700"
                >
                  준비
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {rows.length > FIRST && (
        <button type="button" onClick={() => setMore((v) => !v)} className="min-h-11 self-start rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700" data-testid="kosme-clients-more">
          {more ? '접기' : `${rows.length - FIRST}곳 더 보기`}
        </button>
      )}
      {more && (list.unknown.length > 0 || list.other > 0) && (
        <p className="text-sm break-keep text-slate-500" data-testid="kosme-clients-rest">
          {[list.unknown.length ? `업종 · 설립일을 몰라 못 본 곳 ${list.unknown.length}` : '', list.other ? `소상공인이 아닌 곳 ${list.other}` : ''].filter(Boolean).join(' · ')}
        </p>
      )}
    </div>
  )
}
