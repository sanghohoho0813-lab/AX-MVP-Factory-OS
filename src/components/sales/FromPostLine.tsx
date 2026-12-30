/**
 * D-1047 무슨 글을 보고 온 분인지 한 줄 — 첫 통화 · 미팅 전에(보낼 안내 · 업체 화면 · 미팅 준비). 화면에만 — 고객에게 보내는 글에는 넣지 않는다.
 * 표시(sales.postCode)가 있는 업체에서만 글 보관함을 한 번 읽는다. 못 읽거나 글을 못 찾으면 아무것도 그리지 않는다.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PostRef } from '../../services/marketing/postLeads'
import { postLine } from '../../services/marketing/postLeads'
import { loadPostIndex } from '../../services/marketing/postIndexLoad'
import { useViewingPilot } from '../../auth/osAccess'

export function FromPostLine({ code, workspaceId, className = '' }: { code: string | undefined; workspaceId: string | null; className?: string }) {
  const viewing = useViewingPilot() !== null
  const [got, setGot] = useState<{ code: string; ref: PostRef | null } | null>(null)
  useEffect(() => {
    if (!code) return
    let alive = true
    loadPostIndex(workspaceId).then(
      (ix) => alive && setGot({ code, ref: ix.get(code) ?? null }),
      () => undefined,
    )
    return () => {
      alive = false
    }
  }, [code, workspaceId])
  const ref = got && got.code === code ? got.ref : null
  if (!code || !ref) return null
  return (
    <p className={`t-sub min-w-0 [overflow-wrap:anywhere] break-keep text-slate-700 ${className}`} data-testid="from-post">
      <span className="font-semibold text-slate-600">본 글</span> {postLine(ref)}
      {!viewing && (
        <Link to={ref.href} className="tap ml-1.5 font-semibold text-brand-700 hover:underline" data-testid="from-post-open">
          글 보기
        </Link>
      )}
    </p>
  )
}
