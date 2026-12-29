/**
 * 매출 · 비용 저장 (D-142) — 모듈 기록 `finance/subscriptions` · `finance/expenses` · `finance/settings`.
 * 계약 매출은 저장하지 않는다(계약 수금 항목에서 매번 계산 — 두 벌이 되지 않게).
 * D-496 계약 밖 매출(강의료 · 일회성 수수료 등)만 `finance/incomes` 에 직접 적는다.
 * 카드번호 · 계좌번호 칸은 없다. 결제 수단은 '법인카드' 같은 구분만.
 */
import { generateId } from '../../storage/localStore'
import { nowIso } from '../../lib/appClock'
import { insertOnce, sameContent, sameSig } from '../insertOnce'
import { deleteRow, listRows, readRow, saveRow } from '../moduleData'
import { DEFAULT_SETTINGS, normalizeExpense, normalizeIncome, normalizeSettings, normalizeSubscription, type Expense, type FinanceSettings, type Income, type Subscription } from './financeCore'

const MODULE = 'finance'

/** 저장 — 새로 적는 것은 답을 못 받고 다시 눌러도 한 줄(D-1022 insertOnce) · 있던 줄 고치기는 그 번호 그대로 */
async function putNew<T extends { id: string; clientId?: string }>(bucket: string, workspaceId: string | null, input: { id?: string }, clean: T): Promise<T> {
  const put = async (id: string): Promise<T> => {
    const { id: _i, ...data } = clean
    void _i
    await saveRow(workspaceId, MODULE, bucket, { id, clientId: clean.clientId || undefined, data: data as unknown as Record<string, unknown> })
    return { ...clean, id }
  }
  if (input.id) return put(input.id)
  return insertOnce({
    sig: sameSig(bucket, workspaceId, input),
    id: clean.id,
    insert: put,
    // 이미 들어간 줄이면 다시 쓰지 않는다 — 그 뒤 고친 금액을 덮지 않게
    find: async (id) => {
      const row = await readRow(workspaceId, MODULE, bucket, id)
      return row ? ({ ...(row.data as unknown as T), id } as T) : null
    },
    same: (got) => sameContent(got, clean),
  })
}

export async function listSubscriptions(workspaceId: string | null): Promise<Subscription[]> {
  const rows = await listRows(workspaceId, MODULE, 'subscriptions')
  return rows.map((r) => normalizeSubscription({ ...r.data, createdAt: r.createdAt, updatedAt: r.updatedAt }, r.id, r.updatedAt)).filter((s): s is Subscription => s !== null)
}

export async function saveSubscription(workspaceId: string | null, input: Omit<Subscription, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }): Promise<Subscription> {
  const newId = input.id ?? `sub_${generateId()}`
  const now = nowIso()
  const clean = normalizeSubscription({ ...input, createdAt: input.createdAt ?? now, updatedAt: now }, newId, now)
  if (!clean) throw new Error('이름을 적어 주세요.')
  if (!(clean.amount > 0)) throw new Error('금액을 적어 주세요.')
  return putNew('subscriptions', workspaceId, input, clean)
}

export async function removeSubscription(workspaceId: string | null, id: string): Promise<void> {
  await deleteRow(workspaceId, MODULE, 'subscriptions', id)
}

export async function listExpenses(workspaceId: string | null): Promise<Expense[]> {
  const rows = await listRows(workspaceId, MODULE, 'expenses')
  return rows
    .map((r) => normalizeExpense({ ...r.data, createdAt: r.createdAt, updatedAt: r.updatedAt }, r.id, r.updatedAt))
    .filter((e): e is Expense => e !== null)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
}

export async function saveExpense(workspaceId: string | null, input: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }): Promise<Expense> {
  const newId = input.id ?? `exp_${generateId()}`
  const now = nowIso()
  const clean = normalizeExpense({ ...input, createdAt: input.createdAt ?? now, updatedAt: now }, newId, now)
  if (!clean) throw new Error('금액과 날짜를 확인해 주세요.')
  return putNew('expenses', workspaceId, input, clean)
}

export async function removeExpense(workspaceId: string | null, id: string): Promise<void> {
  await deleteRow(workspaceId, MODULE, 'expenses', id)
}

/** D-496 직접 적는 매출 */
export async function listIncomes(workspaceId: string | null): Promise<Income[]> {
  const rows = await listRows(workspaceId, MODULE, 'incomes')
  return rows
    .map((r) => normalizeIncome({ ...r.data, createdAt: r.createdAt, updatedAt: r.updatedAt }, r.id, r.updatedAt))
    .filter((e): e is Income => e !== null)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
}

export async function saveIncome(workspaceId: string | null, input: Omit<Income, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }): Promise<Income> {
  const newId = input.id ?? `inc_${generateId()}`
  const now = nowIso()
  const clean = normalizeIncome({ ...input, createdAt: input.createdAt ?? now, updatedAt: now }, newId, now)
  if (!clean) throw new Error('금액과 날짜를 확인해 주세요.')
  return putNew('incomes', workspaceId, input, clean)
}

export async function removeIncome(workspaceId: string | null, id: string): Promise<void> {
  await deleteRow(workspaceId, MODULE, 'incomes', id)
}

/**
 * D-211: 설정 줄 이름에 워크스페이스를 붙인다 — module_data.id 는 전체에서 하나라서, 예전처럼 모두 'finance_settings' 면
 * 다른 워크스페이스가 저장할 때 첫 워크스페이스의 줄과 부딪쳐 저장이 막히거나(권한) 그 줄을 빼앗았다.
 * 예전 이름의 줄은 읽기만 한다(지우지 않는다).
 */
const settingsId = (workspaceId: string | null) => `finance_settings:${workspaceId ?? 'local'}`

export async function loadSettings(workspaceId: string | null): Promise<FinanceSettings> {
  const rows = await listRows(workspaceId, MODULE, 'settings')
  const row = rows.find((r) => r.id === settingsId(workspaceId)) ?? rows.find((r) => r.id === 'finance_settings') ?? rows[0]
  return row ? normalizeSettings(row.data) : DEFAULT_SETTINGS
}

export async function saveSettings(workspaceId: string | null, s: FinanceSettings): Promise<FinanceSettings> {
  const clean = normalizeSettings(s)
  await saveRow(workspaceId, MODULE, 'settings', { id: settingsId(workspaceId), data: clean as unknown as Record<string, unknown> })
  return clean
}

/** 그 순간 저장된 설정 위에 고친 칸만 — 다른 기기에서 바꾼 다른 칸을 덮지 않는다 */
export async function patchSettings(workspaceId: string | null, fix: (now: FinanceSettings) => FinanceSettings): Promise<FinanceSettings> {
  return saveSettings(workspaceId, fix(await loadSettings(workspaceId)))
}
