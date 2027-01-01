/**
 * D-787 말로 지원사업 묻기 — "○○에 맞는 지원사업 뭐 있어?" · "맞는 공고 있는 업체 어디야"
 *
 * 대표(최종 목표): "그릇 먼저(규칙) — 알아서 맞는 모듈을 돌려 결과를."
 * 여기는 말 읽기만(가볍게). 맞는지는 지원사업 화면 · 고객 카드가 쓰는 함수(grantIndex · matchGrant)가 정한다(grantsRun.ts — 따로 판정하지 않는다).
 *  - 업체 한 곳을 말하면 그 업체에 맞는 공고(조건 맞음 먼저 · 마감 급한 순), 말하지 않으면 업체마다 맞는 공고 수.
 *  - 신청 방법 · 서류 · 문구 · 보내기는 받지 않는다(그 화면 · AI 가 답한다).
 * 규칙 계산이다(AI 아님). 전문 모듈이라 고객 계정에는 닫힌다(길잡이가 막는다).
 */
import { findClients, type NamedClient } from '../homeAsk/homeAsk'
import { dropLeadFiller } from '../homeAsk/todoCommand'

export interface GrantsAsk {
  /** 비면 업체마다 맞는 공고 수 */
  clientId: string | null
  /** D-1092 아직 접수 전인 사업(미리 준비할 것)을 묻는 말 */
  soon?: boolean
  heard: string
}

const GRANT = /(지원\s*사업|공고|바우처|보조금)/
/** '곧 열리는 · 미리 준비할 · 3월에 접수하는' — 아직 안 열린 사업 */
const SOON = /(곧\s*(?:열|나오|나올|뜨|뜰|시작|접수)|미리\s*(?:준비|챙길|알려|볼)|열릴|나올\s*(?:지원|공고|사업)|(?:접수|공고)\s*(?:예정|전인)|올해\s*(?:열리는|나오는|나올))/
const WHAT = /(뭐|뭘|무엇|있어|있나|있지|있는지|알려|보여|추천|찾아|맞는|해당|되는|돼\??$|몇\s*(?:건|개)|어디|어느)/
const NOT = /(문구|문자|카톡|보내|보낼|등록|추가해|넣어|적어|메모|기록해|신청\s*(?:방법|서류|준비|하려)|어떻게|왜|써\s*줘|글|콘텐츠|주제|마감\s*언제|일정에|할\s*일|열어|화면|받아\s*와|받아오|가져와|채용\s*공고|구인)/

export function grantsAsk(text: string, clients: readonly NamedClient[], aliases: Readonly<Record<string, string>> = {}): GrantsAsk | null {
  const t = dropLeadFiller(String(text ?? '').replace(/\s+/g, ' ').trim())
  if (t.length < 5 || t.length > 50 || !GRANT.test(t) || !WHAT.test(t) || NOT.test(t)) return null
  const ids = findClients(t, clients, aliases)
  if (ids.length > 1) return null
  if (ids.length === 1) {
    const name = clients.find((c) => c.id === ids[0])?.companyName ?? '업체'
    return SOON.test(t) ? { clientId: ids[0], soon: true, heard: `${name} · 미리 준비할 지원사업` } : { clientId: ids[0], heard: `${name}에 맞는 지원사업` }
  }
  return SOON.test(t) ? { clientId: null, soon: true, heard: '미리 준비할 지원사업' } : { clientId: null, heard: '업체마다 맞는 지원사업' }
}
