/**
 * 서류 이름 표 — 파일 이름 · 말에 이 말이 있으면 그 기본 칸이다.
 * 서류를 올릴 때 칸 찾기(docClassify)와 말로 받음 표시(D-798 command/tickRun)가 같은 표를 쓴다.
 */
export const BUILTIN_NAME_HINTS: Record<string, RegExp> = {
  businessRegistration: /사업자\s*등록증|사업자등록/,
  corporateRegistry: /등기부|등기사항|등기\s*전부/,
  representativeId: /신분증|주민등록증|운전면허|여권/,
  smeCertificate: /중소기업\s*확인/,
  healthInsurance: /건강보험|득실/,
  cretopReport: /크레탑|cretop|기업\s*종합\s*보고서|kodata/i,
  payrollRoster: /가입자|4대\s*보험|피보험자|사원\s*명부|직원\s*명부/,
}
