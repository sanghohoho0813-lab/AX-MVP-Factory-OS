-- 🚨 첫 규칙 검증 · 켜기 틀(대표 승인 뒤 · 원문을 확인한 규칙만 · 운영 DB) — docs/GROWTH_FIRST_RULES.md
--
-- 이 파일은 **모든 줄이 주석**이다. 그대로 실행하면 아무것도 바뀌지 않는다.
-- 쓰는 법: 원문으로 확인한 규칙의 블록만 주석(-- )을 풀고, '대표_사용자_번호' 를 대표 계정 번호(auth.users.id)로 바꿔 SQL Editor 에서 실행.
-- 순서: ① 출처 전문 검증(full) → ② 같은 판 전문가 검증(법령 시행일 · 다시 볼 날) → ③ 켜기(ACTIVE). 하나라도 모자라면 DB 가 거절한다.
-- 켜도 자동 공개 스위치(growth_engine_config.auto_publish)가 꺼져 있으면 고객 화면은 그대로다(안전 모드 — 승인 대기열에만).
-- 되돌리기: 그 규칙을 SUSPENDED 로(맨 아래) — 지우지 않는다.

-- begin;
-- select set_config('request.jwt.claims', json_build_object('sub', '대표_사용자_번호', 'role', 'authenticated')::text, true);

-- ── 경정청구 검토(TAX01) — 국세기본법 제45조의2 원문 확인 뒤 ──
-- select public.growth_source_set('L02', 'full', public.growth_today() + 30, '제45조의2 ① 5년 · ② 후발적 3개월 — 원문 대조 완료');
-- select public.growth_rule_verify('TAX01', '0.1.0', '{L02}', date '2026-10-02', null, public.growth_today() + 30, true, '경정청구 — 실제 신고 이력 과세연도만 · 환급액 표시 0');
-- select public.growth_rule_set_status('TAX01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', public.growth_today() + 30, '{L02}', '원문 확인 · 대표 승인');

-- ── 창업벤처 세액감면 검토(TAX03 · 담당자 승인 서비스 — 켜도 저절로 나가지 않음) — 조세특례제한법 제6조 제2항 원문 확인 뒤 ──
-- select public.growth_source_set('L01', 'full', public.growth_today() + 30, '제6조 ② 창업 3년 안 벤처확인 · 2027-12-31 — 원문 대조 완료');
-- select public.growth_rule_verify('TAX03', '0.1.0', '{L01}', date '2026-09-18', date '2027-12-31', public.growth_today() + 30, true, '창업벤처 감면 — 세무사 확인 필요(담당자 판단)');
-- select public.growth_rule_set_status('TAX03', 'ACTIVE', 'REVIEW_REQUIRED', '0.1.0', public.growth_today() + 30, '{L01}', '원문 확인 · 대표 승인');

-- ── 메인비즈 · 이노비즈 갱신(CERT02 · CERT03) — 운영규정 연장 신청 조문 원문 확인 뒤 ──
-- select public.growth_source_set('L04', 'full', public.growth_today() + 30, '메인비즈 운영규정(고시 제2026-45호) 연장 신청 조문 대조 완료');
-- select public.growth_rule_verify('CERT02', '0.1.0', '{L04}', date '2026-06-22', null, public.growth_today() + 30, true, '메인비즈 — 업력 3년 · 연장 기간');
-- select public.growth_rule_set_status('CERT02', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', public.growth_today() + 30, '{L04}', '원문 확인 · 대표 승인');
-- select public.growth_source_set('L03', 'full', public.growth_today() + 30, '이노비즈 운영규정(고시 제2026-44호) 연장 신청 조문 대조 완료');
-- select public.growth_rule_verify('CERT03', '0.1.0', '{L03}', date '2026-06-22', null, public.growth_today() + 30, true, '이노비즈 — 업력 3년 · 연장 기간');
-- select public.growth_rule_set_status('CERT03', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', public.growth_today() + 30, '{L03}', '원문 확인 · 대표 승인');

-- ── 맞춤 정부지원사업(GOV01) — 운영 키 첫 수집 · 공고 20건 표본 대조 뒤 ──
-- select public.growth_source_set('L08', 'full', public.growth_today() + 30, '기업마당 API 운영 키 응답 · 이용조건 · 표본 20건 대조 완료');
-- select public.growth_rule_verify('GOV01', '0.1.0', '{L08}', public.growth_today(), null, public.growth_today() + 30, true, '공고 조건 맞춤 — 필수 자격 확인 전 자동 공개 0');
-- select public.growth_rule_set_status('GOV01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', public.growth_today() + 30, '{L08}', '첫 수집 확인 · 대표 승인');

-- ── 벤처 재확인(CERT01) — 벤처기업확인요령 두 판(L19 옛 고시 · L20 개정 고시) 본문 · 부칙 원문 확인 뒤 ──
--    두 판 모두 full 이어야 켜진다(재확인 신청 기간 · 개정 제19조 시행일). 2026-12-01 기준 두 판 모두 머리만 확인 — 아직 켜지 않는다.
-- select public.growth_source_set('L19', 'full', public.growth_today() + 30, '고시 제2025-28호 재확인 신청 기간 조문 대조 완료');
-- select public.growth_source_set('L20', 'full', public.growth_today() + 30, '고시 제2026-68호 개정 제19조 · 부칙 시행일 대조 완료');
-- select public.growth_rule_verify('CERT01', '0.1.0', '{L19,L20}', date '2026-08-20', null, public.growth_today() + 30, true, '벤처 재확인 — 옛 고시 · 개정 고시 시행일 구분');
-- select public.growth_rule_set_status('CERT01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', public.growth_today() + 30, '{L19,L20}', '원문 확인 · 대표 승인');

-- ── 가결산 준비 안내(FIS01) — 미래AI랩 내부 경영관리 기준(M01 · 법령 아님 · 법정 의무로 표시하지 않음) ──
--    일반 가결산 안내만 자동 추천 가능. 구체 절세 · 재무개선 전략(FIS05 · FIS07 등)은 담당자 승인 서비스 그대로.
--    내부 기준은 FIS · SALES · AX · SITE 의 의무 아닌 서비스에만 붙는다(다른 규칙에 붙이면 DB 가 거절).
-- select public.growth_source_set('M01', 'full', public.growth_today() + 30, '미래AI랩 경영관리 기준(가결산 권장 일정) — 대표 승인');
-- select public.growth_rule_verify('FIS01', '0.1.0', '{M01}', public.growth_today(), null, public.growth_today() + 30, false, '가결산 일반 안내 — 법정 의무 아님');
-- select public.growth_rule_set_status('FIS01', 'ACTIVE', 'PUBLIC_AUTO', '0.1.0', public.growth_today() + 30, '{M01}', '내부 기준 승인 · 대표 승인');

-- 확인(읽기만): 켜진 규칙 · 자동 공개 가능 여부
-- select service_id, status, rule_version, review_due, public.growth_rule_live(service_id) as live from public.growth_rule_status order by service_id;
-- commit;

-- 되돌리기(그 규칙만 멈춤 · 지우지 않음):
-- select public.growth_rule_set_status('TAX01', 'SUSPENDED', 'PUBLIC_AUTO', '0.1.0', null, '{L02}', '대표 지시로 멈춤');
