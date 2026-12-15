/**
 * 도구마다 어디서 가져왔는가 — 원본 저장소 · 브랜치(D-957).
 *
 * 예전에는 도구목록(toolRegistry)의 `origin` 칸에 있어 화면 묶음에 그대로 실려 나갔다 — 화면은 이 값을 그리지 않는데
 * 배포본을 뜯어보면 내부 저장소 이름 · 구조가 보였다. 그래서 여기로 옮겼다.
 * **앱 코드는 이 파일을 들여오지 않는다** — 시험(tools.test '옮겨 온 것은 원본을 적는다')과 사람이 읽는 기록만.
 * 새 도구를 옮겨 오면 여기에 한 줄.
 */
export const TOOL_ORIGINS: Record<string, string> = {
  tax: '기업지원단 배포 HTML',
  'startup-tax': 'startup-tax-checker',
  cretop: 'corp-consult-sales-os · cretop-engine',
  employment: 'git-test · kind-cori (고용지원금 매니저 Pro)',
  labcare: 'corp-consult-sales-os · LabCare 브랜치',
  'policy-funding': 'policy-funding-os',
  'sales-kit': 'corp-consult-sales-os · main (법인컨설팅 세일즈 OS)',
  'cert-os': 'MIRAE 기업인증 Core (src/certification)',
  homepage: 'D-202 — 블록 구성 방식만 참고 · 자체 구현',
  content: 'D-203 — 콘텐츠 생성 흐름만 참고 · 규칙 + 업종 견본으로 자체 구현',
}
