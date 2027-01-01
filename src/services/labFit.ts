/**
 * D-1111 연구소(전담부서) 이야기를 꺼낼 만한 회사인가.
 *
 * 예전에는 직원이 두 명만 넘으면 '검토해 볼 만함' 이라, 분식집 · 미용실 · 편의점 · 임대업까지 모든 업체의 '먼저 제안할 것' 이 똑같이 '정책자금 · 연구소' 였다.
 * 법은 서비스업도 대부분 받아 주지만(유흥 관련만 빠진다) **새 제품 · 기술을 만들고 있다는 근거**가 있어야 꺼낼 말이다 — 인정을 받으려면 연구만 하는 사람과 연구 과제가 있어야 한다.
 *
 *  - 근거는 업체 기록에 있는 것만 — 업종(만드는 일 · 개발 · 설계) · 특허나 벤처 같은 기술 인증 · 진행 중인 그 업무 · 적어 둔 관심사.
 *  - 근거가 없다고 '안 된다' 고 하지 않는다. 판정은 모듈(설립 가능성 체크) 그대로이고, 먼저 권하지 않을 뿐이다.
 * 규칙 계산이다(AI 아님).
 */
import { isServiceTouched } from '../content/clientOpsCatalog'
import { serviceStateOf, type ClientOpsRecord } from '../types/clientOps'
import { bizKindsOf } from './bizKind'
import { usableFactValue } from './customerFacts'
import { credentialsOf } from './grants/grantProfile'
import { keepRights } from './keepRights'

export interface LabFit {
  ok: boolean
  /** 대표님께 말할 때 앞에 붙이는 까닭 — '제품을 직접 만드시니'. 말로 할 까닭이 아니면 '' */
  because: string
}

const NO: LabFit = { ok: false, because: '' }
const SOFT = /소프트웨어|프로그램|개발|시스템|솔루션|플랫폼|데이터|게임|웹|앱|인공\s*지능|AI/i
const MAKES = /설계|디자인|엔지니어|연구|시험|분석|개발/
/** 적어 둔 관심사 · 걱정 글 */
const WANTS = /연구소|전담\s*부서|연구\s*개발|R\s*&\s*D|알앤디|벤처|특허/i

export function labFit(record: ClientOpsRecord, today: string): LabFit {
  const biz = [usableFactValue(record, 'businessCategory'), usableFactValue(record, 'businessItem'), record.industry ?? '']
  const kinds = bizKindsOf(...biz)
  if (keepRights(record).some((r) => !r.ask && ['patent', 'utility'].includes(r.kind))) return { ok: true, because: '특허를 가지고 계시니' }
  if (kinds.includes('manufacturing')) return { ok: true, because: '제품을 직접 만드시니' }
  // 정보통신 · 전문 서비스업은 넓다(영상 제작 · 통신판매 · 광고대행) — 만드는 일이라고 적힌 것만
  const text = biz.join(' ')
  if (kinds.includes('ict') && SOFT.test(text)) return { ok: true, because: '프로그램 · 서비스를 직접 개발하시니' }
  if (kinds.some((k) => k === 'professional' || k === 'consulting' || k === 'licensed_pro') && MAKES.test(text)) return { ok: true, because: '설계 · 디자인 · 개발 같은 일을 직접 하시니' }
  const certs = credentialsOf(record, today).certs
  if (certs.some((c) => c === 'venture' || c === 'innobiz')) return { ok: true, because: '기술을 인정받은 회사이시니' }
  if (WANTS.test([...(record.sales?.interests ?? []), record.sales?.concern ?? ''].join(' '))) return { ok: true, because: '' }
  if ((['venture', 'patent'] as const).some((k) => isServiceTouched(serviceStateOf(record.services, k)))) return { ok: true, because: '' }
  return NO
}
