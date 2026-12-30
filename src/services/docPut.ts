/**
 * D-893 대화창에 붙인 서류를 '서류함에 넣어 줘 · 이 서류로 업체 등록해 줘' — 어디로 보낼지 정하기(순수 · 화면 없음).
 * 오늘 대화창 · 오른쪽 AI 도우미가 같이 쓴다(AI 비서는 같은 재료 — fileAsk · docCompanyFrom · vaultTarget — 를 자기 화면의 창으로 잇는다).
 * 새로 파일을 받는 대화창을 만들면 fileAsk 로 말을 읽고 이 함수로 갈 곳을 정한다 — 화면마다 갈래를 따로 만들지 않는다.
 *   client   그 업체 서류 올리기로(말한 이름 · 보고 있는/고른 업체 · 서류 글 속 사업자등록번호 · 이름 전체)
 *   card     명함이라고 말한 사진 — 서류가 아니니 '명함으로 등록' 창으로(D-1037 · 서류함에 넣지 않는다)
 *   receipt  영수증이라고 말한 사진 — 매출 · 비용의 '영수증으로 적기' 창으로(D-1071)
 *   new      새 업체 등록 창으로(서류로 칸을 채운다)
 *   exists   새로 등록해 달라고 했는데 이미 등록된 업체 — 두 번 등록하지 않는다
 *   many     후보가 여럿 — 업체 이름을 같이 말해 달라고 한다
 *   unknown  어느 회사 서류인지 서류에서도 못 읽음 — 엉뚱한 창으로 넘기지 않고 묻는다
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { receiptSaid, vaultTarget } from './assistant/vault'
import { docCompanyFrom } from './docTarget'

/** 명함을 등록해 달라는 말인가('이 명함 등록해 줘 · 명함으로 업체 등록해 줘') */
export const cardSaid = (said: string): boolean => /명함/.test(said)

export type DocPut = { to: 'card' } | { to: 'receipt' } | { to: 'client'; clientId: string } | { to: 'new'; name: string } | { to: 'exists'; clientId: string } | { to: 'many'; candidates: string[] } | { to: 'unknown' }

export async function docPutOf(
  asked: 'vault' | 'new',
  said: string,
  focusClientId: string,
  docs: readonly { fileName: string; text: string; method?: string }[],
  clients: readonly ClientOpsRecord[],
  aliases: Readonly<Record<string, string>> = {},
): Promise<DocPut> {
  if (asked === 'new' && receiptSaid(said)) return { to: 'receipt' }
  if (asked === 'new' && cardSaid(said)) return { to: 'card' }
  const co = await docCompanyFrom(docs as Parameters<typeof docCompanyFrom>[0], clients).catch(() => null)
  const target = vaultTarget(said, focusClientId, docs.map((d) => `${d.fileName}\n${d.text}`).join('\n'), clients, aliases, co?.clientId ?? '')
  if (target.by === 'many') return { to: 'many', candidates: target.candidates }
  if (asked === 'new' && target.clientId) return { to: 'exists', clientId: target.clientId }
  if (asked === 'vault' && target.clientId) return { to: 'client', clientId: target.clientId }
  if (asked === 'vault' && !co?.name) return { to: 'unknown' }
  return { to: 'new', name: co?.name ?? '' }
}
