/**
 * D-1014 고객에게 보내는 글의 부르는 말 — 한 곳에서.
 *
 * 예전에는 글마다 달랐다: 첫 인사는 '강하람님', 같은 분께 보내는 서류 올리기 문구는 '강하람 대표님'. 대표 이름을 아는 업체인데도
 * 서류 요청은 담당자 이름에 '대표님' 을 붙여 '김과장 대표님' 이 나갔다.
 *  - 대표 이름을 알면 '○○ 대표님'
 *  - 담당자만 알면: 직함이 붙어 있으면 그대로('이과장님' · '김민수 부장님') · 상담 신청 링크로 직접 신청한 분은 대표인지 모르니 '○○님'
 *    · 그 밖에는 등록 창 '대표자·담당자' 칸에 적은 이름이라 '○○ 대표님'
 *  - 아무 이름도 없으면 '대표님'
 */
import type { ClientOpsRecord } from '../types/clientOps'
import { cameByLink } from './leftWords'

const TITLED = /(?:대표(?:이사|자)?|부대표|사장|부사장|회장|이사|상무|전무|본부장|부장|차장|과장|계장|팀장|실장|소장|원장|점장|공장장|대리|주임|사원|총무|매니저|사모|여사|담당자?|이사장|부회장|센터장|지사장|지점장|국장|감사|고문|교수|박사|간사|세무사|회계사|노무사|법무사|변호사|변리사|관세사)$/
/** 부서 · 맡은 일만 적은 칸('경리 · 재무팀 · 영업담당') — 이름이 아니다 */
const DEPT = /^(경리|총무|회계|재무|인사|관리|영업|구매|생산|물류|행정|기획|경영(?:지원)?|지원|사업|개발|연구|마케팅|홍보|품질|자재|무역|해외|공무|시설|고객)\s*(팀|부|과|실|본부)?\s*(?:담당자?)?$/
/** 모른다고 적은 칸 */
const BLANK = /^(?:[-–—.?·\s]+|없음|미상|모름|미정|미확인|확인\s*필요|해당\s*없음)$/
/** 이름 없이 직함만 */
const ONLY_CEO = /^(?:대표(?:이사|자)?|사장)$/
/** '홍길동 대표 · 홍길동 대표이사님 · 김과장(경리) · 홍길동 외 1명' → 첫 분의 이름 · 직함만(모른다고 적은 칸은 '') */
const bare = (v: string | undefined): string => {
  const one = (v ?? '')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .split(/[,/·&;]|\s및\s|\s*외\s*(?:\d+|[한두세])\s*(?:명|인|분)?/)[0]
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\s*님$/, '')
  return BLANK.test(one) ? '' : one
}
/** 앞에 붙은 직함('대표이사 홍길동 · 공동대표 홍길동') */
const LEAD = /^(?:(?:공동|각자|단독)\s*)?(?:대표(?:이사|자)?|사장)\s*[:：]?\s+(?=\S)/
/** 대표 칸에 적힌 다른 직함('홍길동 부사장 · 홍길동 이사장') — 대표님으로 바꿔 부르지 않는다 */
const OTHER_TITLE = /(?:부사장|이사장|부대표|부회장|회장|원장|소장|교장|총장|관장|센터장)$/

export type WhoRecord = Partial<Pick<ClientOpsRecord, 'representativeName' | 'contactName' | 'contactTitle' | 'activity' | 'nextAction'>>

export function customerWho(record: WhoRecord, unknown = '대표님'): string {
  const rep = bare(record.representativeName).replace(LEAD, '')
  if (OTHER_TITLE.test(rep)) return `${rep}님`
  const name = rep.replace(/\s*(?:(?:공동|각자|단독)\s*)?(?:대표(?:이사|자)?|사장)$/, '')
  // '정대표' 는 성만 남으니 붙여 부른다('정대표님')
  if (name) return name.length > 1 || name === rep ? `${name} 대표님` : `${rep}님`
  const contact = bare(record.contactName).replace(LEAD, '')
  if (!contact) return unknown
  const dept = DEPT.exec(contact)
  if (dept) return `${dept[1]}${dept[2] ?? ''} 담당자님`
  // '김민수씨' — 대표가 아닌 분을 적는 꼴
  const mr = /^([가-힣]{2,4})\s*씨$/.exec(contact)?.[1]
  if (mr) return `${mr}님`
  if (ONLY_CEO.test(contact)) return '대표님'
  if (TITLED.test(contact)) return `${contact}님`
  const title = bare(record.contactTitle)
  // 부서 · 맡은 일('경리 · 재무팀')은 직함이 아니다 — 이름에 '님' 만
  if (title) return TITLED.test(title) ? `${contact} ${title}님` : `${contact}님`
  return cameByLink(record) ? `${contact}님` : `${contact} 대표님`
}
