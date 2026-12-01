-- 🚨 자동 공개 켜기(0039 뒤 · 대표 승인 뒤에만 · 운영 DB) — 기본은 꺼짐(안전 모드: 자동 후보는 담당자 승인 대기열에만)
--
-- 켜도 고객에게 바로 보이는 것은 아래를 **모두** 지난 자동 항목뿐이다(DB 가 늘 다시 본다):
--   등록된 서비스 · 자동 공개 등급(PUBLIC_AUTO) · 규칙 ACTIVE(검증한 사람 · 때 · 같은 판 전문가 검증 · 법령 시행 중 · 다시 볼 날 · 공식 출처 full)
--   · 판정한 규칙 판 = 지금 규칙 판 · 판정한 공고 판 = 지금 공고 판 · 판정 유효기간 안 · 회사 정보 그대로 · 필수 자격 확인.
-- 지금 ACTIVE 규칙이 0개면 켜도 고객 화면은 그대로다. 먼저 docs/GROWTH_FIRST_RULES.md 의 검증을 마친다.
-- 쓰는 법: 아래 '여기에_확인_문구' 를 정확히 자동 공개를 켭니다 로 바꿔야 켜진다(그대로 실행하면 아무것도 안 바뀜 — 잘못 눌러 켜지지 않게).
-- 끄기: 맨 아래 주석 한 줄 — 끄는 그 순간 자동 항목은 고객 화면에서 빠진다(승인 항목은 그대로).
begin;
update public.growth_engine_config set auto_publish = true, updated_at = now() where id = 1 and '여기에_확인_문구' = '자동 공개를 켭니다';
commit;
select auto_publish, (select count(*) from public.growth_rule_status where status = 'ACTIVE') as active_rules from public.growth_engine_config where id = 1;
-- 끄기: update public.growth_engine_config set auto_publish = false, updated_at = now() where id = 1;
