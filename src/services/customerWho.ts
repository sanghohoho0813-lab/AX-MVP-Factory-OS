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

export const TITLES =
  '(?:대표(?:이사|자)?|부대표|사장|부사장|회장|이사|상무|전무|본부장|부장|차장|과장|계장|팀장|실장|소장|원장|점장|공장장|대리|주임|사원|총무|매니[저져]|사모|여사|담당자?|이사장|부회장|센터장|지사장|지점장|국장|감사|고문|교수|박사|간사|세무사|회계사|노무사|법무사|변호사|변리사|관세사|책임(?:연구원)?|선임(?:연구원)?|수석(?:연구원)?|연구원|연구소장|프로|비서|기사|반장|직장|조장|파트장|그룹장|지배인|디자이너|개발자|간호사|선생|C[EFTOM]O)'
/** 맡은 일이 붙은 직함 — '경리과장 · 재무이사 · 기획실장 · 전무이사' */
export const ROLE = `(?:(?:경리|총무|회계|재무|인사|관리|영업|구매|생산|물류|행정|기획|경영(?:지원)?|지원|사업|개발|연구|마케팅|홍보|품질|기술|전략|해외|공무|전무|상무)\\s*)?${TITLES}`
const TITLED = new RegExp(`${TITLES}$`)
/** '부장 이영희 · 과장 김민수' — 직함이 앞에 온 꼴 */
const TITLE_FIRST = new RegExp(`^(${ROLE})\\s+([가-힣]{2,4})$`)
/** 부서 · 맡은 일만 적은 칸('경리 · 재무팀 · 영업담당') — 이름이 아니다 */
const DEPT = /^(경리|총무|회계|재무|인사|관리|영업|구매|생산|물류|행정|기획|경영(?:지원)?|지원|사업|개발|연구|마케팅|홍보|품질|자재|무역|해외|공무|시설|고객)\s*(팀|부|과|실|본부)?\s*(?:담당자?)?$/
/** '해외영업팀 · 경영지원본부' */
const TEAM = /^([가-힣A-Za-z]{2,8}(?:팀|본부|부서|사업부))\s*(?:담당자?)?$/
// D-1088 이 파일은 로그인 없는 서류 올리기 화면(/up)도 받는다 — iOS 16.3 까지의 사파리는 뒤돌아보기 정규식(?<= · ?<!)이 하나만 있어도 조각을 통째로 못 읽는다. 여기서는 쓰지 않는다(qa:public 이 잰다)
/** '경리 김민수 · 김민수 경리 · 영업팀 김민수' — 이름에 맡은 일을 붙여 적은 칸(직함이 아니다) */
const JOB = '(?:경리|총무|회계|재무|인사|관리|영업|구매|생산|물류|행정|기획|경영지원|지원|개발|연구|마케팅|홍보|품질|자재|무역|공무|시설|담당자?|실무자?|직원)(?:\\s*(?:팀|부|과|실|본부|담당자?))?'
const JOB_NAME = new RegExp(`^(?:${JOB}\\s+([가-힣]{2,4})|([가-힣]{2,4})\\s+${JOB})$`)
/** 모른다고 적은 칸 */
const BLANK = /^(?:[-–—.?·\s]+|없음|미상|모름|미정|미확인|확인\s*(?:필요|중|예정|요)|입력\s*(?:필요|중|예정|전)|파악\s*중|추후|나중에|해당\s*없음|미기재|미입력|미등록|비공개|공란|[ㅇoO○●0xX*]{2,})$/
/** 이름 없이 직함만 */
const ONLY_CEO = /^(?:대표(?:이사|자)?|사장)$/
/** '홍길동 대표 · 홍길동 대표이사님 · 김과장(경리) · 홍길동 외 1명' → 첫 분의 이름 · 직함만(모른다고 적은 칸은 '') */
const bare = (v: string | undefined): string => {
  const one = (v ?? '')
    // '홍길동 과장 010-1234-5678' — 번호 · 메일은 부르는 말이 아니다
    .replace(/\S+@\S+|\+?\d[\d\s().-]{5,}\d/g, ' ')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')
    .split(/[,/·&;]|\s(?:및|겸)\s|\s*외\s*(?:\d+|[한두세])\s*(?:명|인|분)?/)[0]
    .replace(/\s+/g, ' ')
    .trim()
    // '홍길동 1965년생 · 홍길동 65'
    .replace(/([가-힣])\s+\d{2,4}\s*(?:년생?|세)?$/, '$1')
    .replace(/\s*님$/, '')
    .replace(/\s*CEO$/i, ' 대표')
    .trim()
  if (BLANK.test(one)) return ''
  const words = one.split(' ')
  // '홍 길 동 · 홍 길동' 은 한 이름 · '홍길동 김철수' 는 두 분 — 첫 분
  if (words.length > 1 && words.every((w) => /^[가-힣]{1,4}$/.test(w)) && !LEAD.test(one) && !TITLED.test(one) && !TITLE_FIRST.test(one) && !JOB_NAME.test(one) && !FAMILY.test(one)) {
    if (words[0].length === 1 && words.join('').length <= 4) return words.join('')
    if (words.every((w) => w.length >= 2)) return words[0]
  }
  return one
}
/** 대표님의 가족 · 아는 분 — 이름에 '님' 만 */
const FAMILY = /^([가-힣]{2,4})\s+(?:배우자|아내|부인|남편|아들|딸|사위|며느리|가족|동생|형|누나|오빠|언니|지인|친구|팀원|소개자?)$/
/** 괄호 속에 적은 직함 · 맡은 일('김민수 (경리) · 이영희(부장)') */
const inParen = (v: string | undefined): string => (/[([]\s*([^)\]]{1,10}?)\s*[)\]]/.exec(v ?? '')?.[1] ?? '').replace(/\s*님$/, '')
/** 앞에 붙은 직함('대표이사 홍길동 · 공동대표 홍길동 · 대표이사:홍길동') */
const LEAD = /^(?:(?:공동|각자|단독)\s*)?(?:대표(?:이사|자)?|사장)님?(?:\s*[:：]\s*|\s+)(?=\S)/
/** 대표 칸에 적힌 다른 직함('홍길동 부사장 · 홍길동 이사장') — 대표님으로 바꿔 부르지 않는다 */
const OTHER_TITLE =
  /(?:부사장|이사장|부대표|부회장|회장|원장|소장|교장|총장|관장|센터장|세무사|회계사|노무사|법무사|변호사|변리사|관세사)$|(?:(?:^|[^표]|(?:^|[^대])표)\s|^[가-힣]{1,3})(?:이사|상무|전무|본부장|부장|차장|과장|실장|팀장|감사|고문|교수|박사|선생)$/

export type WhoRecord = Partial<Pick<ClientOpsRecord, 'representativeName' | 'contactName' | 'contactTitle' | 'activity' | 'nextAction'>>

/** 이름처럼 생겼나 — 아니면 '대표님' 을 붙여 단정하지 않는다 */
const NAME = /^(?:[가-힣]{2,5}|[A-Za-z][A-Za-z .'-]*)$/

export function customerWho(record: WhoRecord, unknown = '대표님'): string {
  const lead = (v: string | undefined) => {
    const x = bare(v).replace(LEAD, '')
    return BLANK.test(x) ? '' : x
  }
  const rep = lead(record.representativeName).replace(/([가-힣]{2})\s*씨$/, '$1')
  const front = TITLE_FIRST.exec(rep)
  if (front && !ONLY_CEO.test(front[1])) return `${front[2]} ${front[1]}님`
  if (OTHER_TITLE.test(rep)) return `${rep}님`
  const name = rep.replace(/\s*(?:(?:공동|각자|단독)\s*)?(?:대표(?:이사|자)?|사장)$/, '')
  // '정대표' 는 성만 남으니 붙여 부른다('정대표님')
  if (name) return name.length > 1 || name === rep ? `${name} 대표님` : `${rep}님`
  const contact = lead(record.contactName)
  if (!contact) return unknown
  const first = TITLE_FIRST.exec(contact)
  if (first) return ONLY_CEO.test(first[1]) ? `${first[2]} 대표님` : `${first[2]} ${first[1]}님`
  const job = JOB_NAME.exec(contact)
  if (job) return `${job[1] ?? job[2]}님`
  const kin = FAMILY.exec(contact)
  if (kin) return `${kin[1]}님`
  const dept = DEPT.exec(contact)
  if (dept) return `${dept[1]}${dept[2] ?? ''} 담당자님`
  // '김민수씨' — 대표가 아닌 분을 적는 꼴
  const mr = /^([가-힣]{2,4})\s*씨$/.exec(contact)?.[1]
  if (mr) return `${mr}님`
  if (ONLY_CEO.test(contact)) return '대표님'
  if (TITLED.test(contact)) return `${contact}님`
  const team = TEAM.exec(contact)
  if (team) return `${team[1]} 담당자님`
  const title = bare(record.contactTitle) || inParen(record.contactName)
  if (ONLY_CEO.test(title)) return `${contact} 대표님`
  // 부서 · 맡은 일('경리 · 재무팀')은 직함이 아니다 — 이름에 '님' 만
  if (title) return TITLED.test(title) ? `${contact} ${title}님` : `${contact}님`
  return cameByLink(record) || !NAME.test(contact) ? `${contact}님` : `${contact} 대표님`
}

/** D-1059 회사 이름과 함께 부르는 말 — '가람정밀(주) 대표님'. 담당자만 아는 곳은 담당자로('가람정밀(주) 박과장님') */
export function companyWho(record: WhoRecord & Partial<Pick<ClientOpsRecord, 'companyName'>>): string {
  const who = customerWho(record)
  const company = (record.companyName ?? '').trim()
  if (!company) return who
  return `${company} ${/대표님$/.test(who) ? '대표님' : who}`
}
