/**
 * D-1096 신청서 준비(답 · 쓰신 글) — 신청 건마다 한 줄(모듈 기록 `grants/plans`). 새 표 0.
 * 업체를 지우면 같이 지워진다(module_data.client_id). 다른 업체 글과 견주는 것은 [점검하기] 를 눌렀을 때만 읽는다.
 */
import { listRows, readRow, saveRowChecked } from '../moduleData'
import { listClients } from '../clientOpsService'
import { normalizePlan, type OtherPlan, type PlanRecord } from './planKit'

const MODULE = 'grants'
const BUCKET = 'plans'
const rowId = (appId: string): string => `plan_${appId}`

export async function readPlan(workspaceId: string | null, appId: string): Promise<PlanRecord | null> {
  const row = await readRow(workspaceId, MODULE, BUCKET, rowId(appId))
  return row ? normalizePlan(row.data) : null
}

export async function savePlan(workspaceId: string | null, a: { appId: string; clientId: string; plan: PlanRecord; before: PlanRecord | null }): Promise<PlanRecord> {
  const pack = (p: PlanRecord): Record<string, unknown> => ({ appId: a.appId, answers: p.answers, draft: p.draft, sent: p.sent, sentOn: p.sentOn, own: p.own })
  const row = await saveRowChecked(workspaceId, MODULE, BUCKET, { id: rowId(a.appId), clientId: a.clientId, data: pack(a.plan), ...(a.before ? { before: pack(a.before) } : {}) })
  return normalizePlan(row.data)
}

/** 견줄 것 — 다른 업체에 남긴 신청서 글 · 업체 이름. 못 읽으면 null(없다고 하지 않는다) */
export async function readPlanPeers(workspaceId: string | null, clientId: string): Promise<{ others: OtherPlan[]; clients: { id: string; companyName: string }[] } | null> {
  try {
    const [rows, records] = await Promise.all([listRows(workspaceId, MODULE, BUCKET), listClients(workspaceId)])
    const name = new Map(records.map((r) => [r.id, r.companyName]))
    return {
      others: rows
        .filter((r) => r.clientId && r.clientId !== clientId)
        .map((r) => ({ clientId: r.clientId, companyName: name.get(r.clientId) ?? '다른 업체', draft: normalizePlan(r.data).draft }))
        .filter((o) => o.draft.trim()),
      clients: records.map((r) => ({ id: r.id, companyName: r.companyName })),
    }
  } catch {
    return null
  }
}
