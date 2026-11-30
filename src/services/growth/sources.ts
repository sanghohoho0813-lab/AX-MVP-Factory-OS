/**
 * v6.0 성장관리 — 공식 확인 출처(G6 · 기준서 §10 L01~L10 · FINAL 6 L11~L18).
 *
 * 여기 적힌 '확인' 은 2026-11-30 에 공식 페이지에서 그 법령 · 공고가 **있다는 것과 관련 내용**을 본 것이다.
 * 첨부 전문 · 모든 상품의 자격 조건을 검증했다는 뜻이 아니다(scope = 'existence'). 전문을 검증한 출처만 'full' 로 바꾼다.
 * 규칙(rules.ts)은 이 번호로 출처를 가리키고, 출처가 'full' 이 아니거나 다시 볼 날이 지나면 그 규칙은 저절로 발행되지 않는다(fail closed).
 */

export type SourceScope = 'existence' | 'partial' | 'full'

export interface OfficialSource {
  id: string
  title: string
  url: string
  /** 무엇까지 확인했는가 — 'existence' 는 존재 · 관련 내용만 */
  scope: SourceScope
  /** 확인한 날(YYYY-MM-DD) */
  checkedAt: string
  /** 다시 볼 날 — 법령 월 1회 기본 · 공고는 매일 변경 확인 대상 */
  reviewDue: string
  /** 적용 범위와 한계(기준서 원문 요지) */
  limits: string
}

export const OFFICIAL_SOURCES: readonly OfficialSource[] = [
  { id: 'L01', title: '조세특례제한법 제6조제2항(창업벤처 세액감면)', url: 'https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1031125999', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '창업 후 3년 · 2027-12-31 · 50% · 기산 · 제1항 제외 · 확인 취소/만료. 시행령 · 업종 · 개별 적용은 추가 검토.' },
  { id: 'L02', title: '국세기본법 제45조의2(경정 등의 청구)', url: 'https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1032258625', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '일반 5년 및 개별 예외. 세목 · 과세연도별 확인.' },
  { id: 'L03', title: '이노비즈 운영규정', url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280952&chrClsCd=010201', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '2026-06-22 시행 · 업력 3년 · 업종 요건. 제외 · 평가 세부 검증 필요.' },
  { id: 'L04', title: '메인비즈 운영규정', url: 'https://www.law.go.kr/LSW/admRulInfoP.do?admRulSeq=2100000280984', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '업력 3년 기본. 제외 및 업력 산정 예외 확인 필요.' },
  { id: 'L05', title: '연구소 · 전담부서 신규신고 요건', url: 'https://www.rnd.or.kr/user/newly/requirements.do', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '인적 · 물적 요건 및 대표 · 학력 예외. 연구조직 인정과 세액공제는 별도.' },
  { id: 'L06', title: '2026 중진공 정책자금 변경공고(기업마당)', url: 'https://bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128114', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '공고 존재 및 자금 구분 확인. 첨부 세부 조건 미검증.' },
  { id: 'L07', title: '2026 소진공 정책자금 변경공고(기업마당)', url: 'https://www.bizinfo.go.kr/sii/siia/selectSIIA200Detail.do?pblancId=PBLN_000000000128098', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '변경공고 존재 확인. 자금별 세부 조건 미검증.' },
  { id: 'L08', title: '기업마당 공고 API', url: 'https://bizinfo.go.kr/apiList.do', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '공식 공고 API 제공 확인. 실제 키 · 응답 · 이용조건 · 쪽 나눔 한계는 운영 키로 검증 필요.' },
  { id: 'L09', title: '세무사법 제2조의2(소개 · 알선 대가 금지)', url: 'https://www.law.go.kr/lsInfoP.do?efYd=20260624&lsiSeq=280355', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '세무대리 소개 · 알선 대가 금지. 업무 · 수익모델 별도 검토.' },
  { id: 'L10', title: '금융소비자보호법 제12조(판매업자 등록)', url: 'https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1025059005', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '판매 · 대리 · 중개 · 자문업 등록. 정책자금별 적용 · 허용 업무 별도 검토.' },
  { id: 'L11', title: '소상공인기본법 제2조', url: 'https://law.go.kr/lsInfoP.do?ancYnChk=0&lsId=013671', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '소기업 및 근로자 요건. 특례와 시행일 별도.' },
  { id: 'L12', title: '소상공인기본법 시행령 제3조', url: 'https://law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lspttninfSeq=164825', scope: 'partial', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '업종별 10/5명 미만 및 상시근로자 산정. 매출액 표 · 예외 전체는 후속 검증.' },
  { id: 'L13', title: '중진공 융자제한기업', url: 'https://search.kosmes.or.kr/nsh/SH/SBI/SHSBI002M0.do', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '소상공인 제조업 · 혁신성장 · 초격차 · 신산업 등 예외 및 자금별 조건. 개별 공고별 세부 적용 필요.' },
  { id: 'L14', title: '중진공 정책자금 절차', url: 'https://hp.kosmes.or.kr/nsh/SH/SBI/SHSBI003M0.do', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '정책우선도 · 평가 · 융자 결정 · 사후관리. 자기 신고와 기관 결정 구분.' },
  { id: 'L15', title: '신보 공식 FAQ(전환보증)', url: 'https://www.kodit.or.kr/kodit/na/ntt/selectNttList.do?bbsId=77&mi=2611', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-31', limits: '기보 보증 해지 후 신보 전환보증 가능 안내. 상품별 제한 · 실제 조건 별도 확인.' },
  { id: 'L16', title: '중기부 2026-11-24 중진공 변경공고(제2026-639호)', url: 'https://www.mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1072735&cbIdx=310', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '변경 공고 존재 확인. 첨부 전체 조건 미검증.' },
  { id: 'L17', title: '중기부 공식 공고 목록(소상공인 정책자금 변경 제2026-616호)', url: 'https://www.mss.go.kr/site/smba/ex/bbs/List.do?cbIdx=310', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '변경 공고 확인. 개별 조건 미검증.' },
  { id: 'L18', title: '중기부 2026-10-01 중진공 변경공고(혁신성장 공동기준 7차)', url: 'https://mss.go.kr/site/smba/ex/bbs/View.do?bcIdx=1071549&cbIdx=310&parentSeq=1071549', scope: 'existence', checkedAt: '2026-11-30', reviewDue: '2026-12-07', limits: '혁신성장 공동기준 7차 개편 반영 확인. 분야 코드 · 최신 별표 확인 필요.' },
]

export function sourceById(id: string): OfficialSource | undefined {
  return OFFICIAL_SOURCES.find((s) => s.id === id)
}

/** 이 출처로 자동 발행을 받쳐 줄 수 있는가 — 전문 검증(full) · 다시 볼 날 안 지남 */
export function sourceSupportsLive(id: string, today: string): boolean {
  const s = sourceById(id)
  return !!s && s.scope === 'full' && s.reviewDue >= today
}
