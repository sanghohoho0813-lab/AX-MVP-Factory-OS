-- D-1035 하루 안에 다시 보낸 상담 신청 글도 적기(0042) 시험 — 로컬 시험 DB(axqa)에서만. test-0027 다음에 돈다.
\set QUIET 1
\set ON_ERROR_STOP 1
grant usage on schema qa to anon;
grant execute on all functions in schema qa to anon, authenticated;
create table if not exists qa.slugs (k text primary key, slug text);
truncate qa.slugs;
grant all on qa.slugs to anon, authenticated;
select set_config('request.headers', '', false);
select set_config('request.jwt.claim.sub', '19000000-0000-0000-0000-0000000000b1', false);
set role authenticated;
insert into qa.slugs select 'P', public.intake_link_save(v, '김팀장 상담 신청', '')->'link'->>'slug' from qa.ids where k = 'P';
reset role;
select set_config('request.jwt.claim.sub', '24000000-0000-0000-0000-0000000000d1', false);
set role authenticated;
insert into qa.slugs select 'C', public.intake_link_save(v, '고객 컨설턴트 상담', '')->'link'->>'slug' from qa.ids where k = 'C';
reset role;
create or replace function qa.lead(p_ws text, p_name text) returns jsonb language sql as $$
  select jsonb_build_object('n', count(*), 'concern', max(c.payload->'sales'->>'concern'), 'acts', max(jsonb_array_length(c.payload->'activity')), 'next', max(c.next_action), 'due', max(c.next_action_due_date)::text, 'first', max(c.payload->'activity'->0->>'text'))
    from public.operations_clients c where c.workspace_id = (select v from qa.ids where k = p_ws) and c.payload->>'contactName' = p_name $$;

select set_config('request.jwt.claim.sub', '', false);
set role anon;
select qa.eq('AG1 처음 신청', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","message":"정책자금 상담 받고 싶어요","consent":true}') from qa.slugs where k = 'P'), 'ok');
select qa.eq('AG2 하루 안에 다른 글로 다시 = ok(번호 모양 달라도)', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"01022220001","message":"(소개 k7qm2pa) 급합니다. 내일 오전에 전화 주세요","consent":true}') from qa.slugs where k = 'P'), 'ok');
reset role;
select qa.eq('AG3 두 줄이 되지 않고 그 신청에 이어 적힘(소개 표시는 떼고)', (select (l->>'n') || ' | ' || regexp_replace(l->>'concern', '\d+/\d+', 'M/D') || ' | ' || (l->>'acts') || ' | ' || (l->>'first') from qa.lead('P', '박다시') l), '1 | 정책자금 상담 받고 싶어요 · M/D 다시 보낸 글: 급합니다. 내일 오전에 전화 주세요 | 2 | 상담 신청 링크로 한 번 더 보냄 — 급합니다. 내일 오전에 전화 주세요');
set role anon;
select qa.eq('AG4 같은 글을 또 보냄 · 빈 글 = ok(더 적지 않음)', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","message":"급합니다. 내일 오전에 전화 주세요","consent":true}') || ' ' || public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","consent":true}') from qa.slugs where k = 'P'), 'ok ok');
reset role;
select qa.eq('AG5 그대로 한 줄 · 기록 둘', (select (l->>'n') || ' ' || (l->>'acts') from qa.lead('P', '박다시') l), '1 2');

-- 이미 잡아 둔 약속은 건드리지 않는다 · 할 일이 비어 있으면 다시 오늘로
update public.operations_clients set next_action = '첫 통화 · 오후 3시', next_action_due_date = current_date + 2 where payload->>'contactName' = '박다시';
set role anon;
select qa.eq('AG6 약속이 잡힌 뒤 다시 보냄 = ok', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","message":"(소개 k7qm2pa) (글 k7qm2pa) 직원은 12명이에요","consent":true}') from qa.slugs where k = 'P'), 'ok');
reset role;
select qa.eq('AG7 약속 그대로 · 글은 이어짐(소개 · 어느 글 표시는 떼고)', (select (l->>'next') || ' ' || ((l->>'due') = (current_date + 2)::text)::text || ' ' || (position('직원은 12명이에요' in l->>'concern') > 0)::text || ' ' || (position('(글' in l->>'concern') = 0)::text from qa.lead('P', '박다시') l), '첫 통화 · 오후 3시 true true true');
update public.operations_clients set next_action = '', next_action_due_date = null where payload->>'contactName' = '박다시';
select set_config('request.headers', '{"cf-connecting-ip":"42.0.0.1"}', false);
set role anon;
select qa.eq('AG8 할 일이 빈 뒤 다시 보냄 = ok', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","message":"언제 연락 주시나요","consent":true}') from qa.slugs where k = 'P'), 'ok');
reset role;
select qa.eq('AG9 다시 오늘 할 일로', (select (l->>'next') || ' ' || ((l->>'due') = (now() at time zone 'Asia/Seoul')::date::text)::text from qa.lead('P', '박다시') l), '상담 신청 — 연락드리기 true');

-- 다른 링크 · 다른 작업공간에는 섞이지 않는다
set role anon;
select qa.eq('AG10 같은 번호가 다른 컨설턴트에게 신청 = 거기 새 줄', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","message":"두 번째 사무실","consent":true}') from qa.slugs where k = 'C'), 'ok');
reset role;
select qa.eq('AG11 두 작업공간에 한 줄씩 · 글은 자기 것만', (select (p->>'n') || ' ' || (c->>'n') || ' ' || (position('두 번째 사무실' in p->>'concern'))::text || ' ' || (c->>'concern') from qa.lead('P', '박다시') p, qa.lead('C', '박다시') c), '1 1 0 두 번째 사무실');

-- 처음 신청이 지워졌으면 새 신청으로(버리지 않는다)
delete from public.operations_clients where payload->>'contactName' = '박다시' and workspace_id = (select v from qa.ids where k = 'C');
set role anon;
select qa.eq('AG12 지운 뒤 다시 = ok', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","message":"지운 뒤 글","consent":true}') from qa.slugs where k = 'C'), 'ok');
reset role;
select qa.eq('AG13 새 줄로 들어옴', (select (c->>'n') || ' ' || (c->>'concern') from qa.lead('C', '박다시') c), '1 지운 뒤 글');

-- 손으로 등록한 업체에는 이어 적지 않는다(링크로 들어온 업체만)
update public.operations_clients set payload = jsonb_set(payload, '{activity,0,text}', '"새 업체 등록"') where payload->>'contactName' = '박다시' and workspace_id = (select v from qa.ids where k = 'C');
set role anon;
select qa.eq('AG14 손으로 등록한 업체와 번호가 같으면 = ok', (select public.public_intake_submit(slug, '{"name":"박다시","phone":"010-2222-0001","message":"다시 적은 글","consent":true}') from qa.slugs where k = 'C'), 'ok');
reset role;
select qa.eq('AG15 손으로 등록한 기록은 그대로 · 새 줄', (select string_agg(c.payload->'sales'->>'concern', ' / ' order by c.created_at, c.payload->'sales'->>'concern' desc) from public.operations_clients c where c.payload->>'contactName' = '박다시' and c.workspace_id = (select v from qa.ids where k = 'C')), '지운 뒤 글 / 다시 적은 글');

-- 한도 — 하루 5번 넘으면 '전달됐다' 고 하지 않는다
select set_config('request.headers', '', false);
do $$
declare i int; r text := '';
begin
  for i in 1..4 loop
    begin
      perform public.public_intake_submit((select slug from qa.slugs where k = 'P'), jsonb_build_object('name', '박다시', 'phone', '010-2222-0001', 'message', '또 보냄 ' || i, 'consent', true));
      r := r || 'o';
    exception when others then r := r || 'x'; end;
  end loop;
  raise notice '%  AG16 이어 적기 하루 5번까지 — 그 뒤는 오류 = %', case when r = 'ooxx' then 'PASS' else 'FAIL' end, r;
end $$;
-- 이메일만 적은 분
set role anon;
select qa.eq('AG17 이메일만 적은 분도 이어 적기(대소문자 달라도)', (select public.public_intake_submit(slug, '{"name":"이메일","email":"A@x.kr","message":"첫 글","consent":true}') || public.public_intake_submit(slug, '{"name":"이메일","email":"a@X.kr","message":"둘째 글","consent":true}') from qa.slugs where k = 'P'), 'okok');
select qa.eq('AG18 숨은 칸(로봇) · 닫힌 주소는 예전 그대로', (select public.public_intake_submit(slug, '{"name":"이메일","email":"a@x.kr","message":"로봇 글","website":"http://x","consent":true}') from qa.slugs where k = 'P') || ' ' || public.public_intake_submit('000000000000', '{"name":"x","phone":"010-7000-0001","consent":true}'), 'ok closed');
reset role;
select qa.eq('AG19 한 줄 · 이어짐 · 로봇 글 0', (select (l->>'n') || ' ' || (l->>'concern' ~ '^첫 글 · \d+/\d+ 다시 보낸 글: 둘째 글$')::text from qa.lead('P', '이메일') l), '1 true');

-- 정리
delete from public.operations_clients where payload->>'contactName' in ('박다시', '이메일');
delete from public.public_intake_links;
delete from public.public_intake_log where kind like 'intake_link%';
drop function qa.lead(text, text);
