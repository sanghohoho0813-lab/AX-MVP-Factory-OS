-- 0040 되돌리기 — 구독 결제(D-749)를 멈춘다. 대표가 되돌리라고 할 때만.
-- 하는 일: 결제 · 읽기만 스위치를 끄고 · 앱 · 서버 · 대표 함수의 실행 권한을 거두고 · 읽기만 막기(트리거 · 파일 문)를 뺀다
--          → 설정 › 요금제 · 결제 칸이 숨고, 기간이 끝난 고객도 예전처럼 쓰기가 된다(AI 는 예전처럼 이용 기간을 본다).
-- 남기는 것: 결제 기록 · 손님 번호 · 카드(결제 키) · 늘어난 이용 기간 · 무료 기간 값 · 표 · 함수 본문 — 아무것도 지우지 않는다.
-- 토스에 걸린 자동결제는 우리 서버가 부를 때만 결제된다 — 함수 권한을 거두면 정기 결제도 멈춘다(이미 끝난 결제의 환불은 토스 관리 화면에서).
-- 다시 켜려면 0040 파일을 통째로 다시 실행(기록이 그대로 돌아온다 · 무료 기간은 대표가 바꾼 값 그대로).
begin;
update public.billing_config set enabled = false, enforce = false, updated_at = now() where id = 1;
revoke execute on function public.billing_state() from authenticated;
revoke execute on function public.billing_prepare() from authenticated;
revoke execute on function public.billing_set_cancel(boolean) from authenticated;
revoke execute on function public.billing_admin() from authenticated;
revoke execute on function public.billing_admin_save(boolean, boolean, integer, integer) from authenticated;
revoke execute on function public.billing_server_card(text, uuid, text, text, text) from anon, authenticated;
revoke execute on function public.billing_server_begin(text, uuid, text) from anon, authenticated;
revoke execute on function public.billing_server_finish(text, uuid, text, boolean, text, timestamptz, text, text) from anon, authenticated;
revoke execute on function public.billing_server_due(text, integer) from anon, authenticated;
do $$
declare r record;
begin
  for r in select c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relnamespace = 'public'::regnamespace and t.tgname = 'zz_billing_read_only' loop
    execute format('drop trigger zz_billing_read_only on public.%I', r.relname);
  end loop;
end $$;
drop policy if exists "zz Billing read-only files insert" on storage.objects;
drop policy if exists "zz Billing read-only files update" on storage.objects;
drop policy if exists "zz Billing read-only files delete" on storage.objects;
commit;
-- 확인: false | false | 0 이면 되돌려진 것
select has_function_privilege('authenticated', 'public.billing_state()', 'execute') as app_fn,
       has_function_privilege('anon', 'public.billing_server_begin(text,uuid,text)', 'execute') as server_fn,
       (select count(*) from pg_policies where policyname like 'zz Billing read-only%')
         + (select count(*) from pg_trigger where tgname = 'zz_billing_read_only') as read_only_gates;
