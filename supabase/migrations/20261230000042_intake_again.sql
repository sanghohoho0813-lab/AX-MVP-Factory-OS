-- 0042 상담 신청을 하루 안에 다시 보낸 글이 버려지던 것(D-1035)
--
-- 예전(0027): 같은 연락처가 하루 안에 다시 보내면 'ok' 만 돌려주고 아무것도 적지 않았다 — 신청한 분은 '전달됐어요' 를 보는데 그 글은 어디에도 없었다.
-- 지금: 새 줄을 만들지 않고 처음 신청(그 작업공간 · 이틀 안 · 링크로 들어온 업체)의 '남긴 말' 에 이어 적고 활동 기록 한 줄을 더한다.
--   - 새 표 · 새 칸 0 · 지우기 0 · 있던 함수 둘을 고쳐 만들 뿐이다(create or replace)
--   - 답은 예전처럼 'ok' 하나다 — 그 번호가 먼저 신청했는지를 밖에서 알 수 없게
--   - 공개 화면에는 'again' 표시 하나를 더한다 — 앱이 '다시 보낸 글도 적힌다' 를 알고 글을 사실대로 쓴다(예전 앱은 무시한다)
-- 운영 적용은 대표 승인 뒤. 되돌리기: supabase/manual/rollback_0042.sql(0027 의 두 함수로 되돌린다)
begin;

create or replace function public.public_intake_form(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('title', l.title, 'intro', l.intro, 'again', true)
    from public.public_intake_links l
    join public.workspaces w on w.id = l.workspace_id
    join public.os_access a on a.user_id = w.owner_id
   where l.slug = lower(btrim(coalesce(p_slug, ''))) and l.revoked_at is null
   limit 1;
$$;

create or replace function public.public_intake_submit(p_slug text, p_payload jsonb)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  l         public.public_intake_links%rowtype;
  v_name    text;
  v_company text;
  v_phone   text;
  v_email   text;
  v_message text;
  v_source  text;
  v_ip      text;
  v_contact text;
  v_at      timestamptz := now();
  v_client  text;
  v_before  text;
  v_again   text;
  v_iso     text := to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
begin
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' or length(p_payload::text) > 4000 then
    raise exception 'invalid payload' using errcode = '22023';
  end if;
  select li.* into l
    from public.public_intake_links li
    join public.workspaces w on w.id = li.workspace_id
    join public.os_access a on a.user_id = w.owner_id
   where li.slug = lower(btrim(coalesce(p_slug, ''))) and li.revoked_at is null
   limit 1;
  if l.id is null then
    return 'closed';
  end if;
  if coalesce(p_payload->>'consent', 'false') <> 'true' then
    raise exception 'consent required' using errcode = '22023';
  end if;
  -- 사람 눈에 안 보이는 칸 — 채워져 있으면 로봇. 접수된 것처럼 답하고 아무것도 안 넣는다
  if btrim(coalesce(p_payload->>'website', '')) <> '' then
    return 'ok';
  end if;

  v_name    := left(btrim(regexp_replace(coalesce(p_payload->>'name', ''), '[\r\n\t]+', ' ', 'g')), 30);
  v_company := left(btrim(regexp_replace(coalesce(p_payload->>'company_name', ''), '[\r\n\t]+', ' ', 'g')), 60);
  v_phone   := left(btrim(coalesce(p_payload->>'phone', '')), 30);
  v_email   := left(btrim(coalesce(p_payload->>'email', '')), 80);
  v_message := left(btrim(coalesce(p_payload->>'message', '')), 500);
  v_source  := btrim(coalesce(p_payload->>'source', ''));
  if v_name = '' and v_company = '' then
    raise exception 'name required' using errcode = '22023';
  end if;
  if v_phone = '' and v_email = '' then
    raise exception 'contact required' using errcode = '22023';
  end if;
  if v_phone <> '' and v_phone !~ '^[0-9+() -]{8,20}$' then
    raise exception 'invalid phone' using errcode = '22023';
  end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'invalid email' using errcode = '22023';
  end if;
  if v_source not in ('스레드', '인스타', '유튜브', '블로그') then
    v_source := '상담 링크';
  end if;

  -- 전체 둑(10분 300번) — 넘쳐도 서버가 버티게
  if (select count(*) from public.public_intake_log g
       where g.kind = 'intake_link' and g.at > now() - interval '10 minutes') >= 300 then
    raise exception 'too many requests' using errcode = '54000';
  end if;
  -- 한 곳(접속 주소)에서 10분 5번 — 앞단(Cloudflare)이 넣는 cf-connecting-ip 먼저. 원문은 남기지 않고 해시만
  v_ip := btrim(split_part(coalesce(
            nullif(current_setting('request.headers', true), '')::jsonb ->> 'cf-connecting-ip',
            nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-forwarded-for',
            nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-real-ip', ''), ',', 1));
  if v_ip <> '' then
    if (select count(*) from public.public_intake_log g
         where g.kind = 'intake_link_ip' and g.key_hash = public.hash_access_token(v_ip)
           and g.at > now() - interval '10 minutes') >= 5 then
      raise exception 'too many requests' using errcode = '54000';
    end if;
    insert into public.public_intake_log (kind, key_hash) values ('intake_link_ip', public.hash_access_token(v_ip));
  end if;
  -- 링크 하나에 10분 20번 · 하루 200번 — 주소가 퍼져 장난이 와도 그 사람 고객 목록이 넘치지 않게
  if (select count(*) from public.public_intake_log g
       where g.kind = 'intake_link' and g.key_hash = public.hash_access_token(l.id::text)
         and g.at > now() - interval '10 minutes') >= 20
     or (select count(*) from public.public_intake_log g
       where g.kind = 'intake_link' and g.key_hash = public.hash_access_token(l.id::text)
         and g.at > now() - interval '1 day') >= 200 then
    raise exception 'too many requests' using errcode = '54000';
  end if;
  -- 같은 연락처를 동시에 두 번 눌러도 한 줄(예전에는 둘 다 '처음' 으로 보고 두 줄이 될 수 있었다)
  v_contact := l.id::text || '|' || lower(coalesce(nullif(regexp_replace(v_phone, '[^0-9]', '', 'g'), ''), v_email));
  perform pg_advisory_xact_lock(hashtextextended('intake_contact:' || v_contact, 0));
  -- 같은 연락처가 하루 안에 다시 보냄 — 새 줄을 만들지 않고, 그 사이 새로 적은 글을 처음 신청에 이어 적는다(0042).
  if exists (select 1 from public.public_intake_log g
              where g.kind = 'intake_link_contact' and g.key_hash = public.hash_access_token(v_contact)
                and g.at > now() - interval '1 day') then
    select c.id into v_client
      from public.operations_clients c
     where c.workspace_id = l.workspace_id
       and c.created_at > now() - interval '2 days'
       and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(c.payload->'activity') = 'array' then c.payload->'activity' else '[]'::jsonb end) e
                    where e->>'text' like '상담 신청 링크로 직접 신청%')
       and ((v_phone <> '' and regexp_replace(coalesce(c.payload->>'contactPhone', ''), '[^0-9]', '', 'g') = regexp_replace(v_phone, '[^0-9]', '', 'g'))
         or (v_phone = '' and lower(coalesce(c.payload->>'contactEmail', '')) = lower(v_email)))
     order by c.created_at desc
     limit 1
     for update;
    if v_client is not null then
      -- 소개 · 글 표시('(소개 …) ' · '(글 …) ')는 처음 신청에만 — 이어 적는 글에서는 뗀다
      v_again := btrim(regexp_replace(v_message, '^(\((소개|글 )[^()]{0,40}\)\s*)+', ''));
      select coalesce(c.payload->'sales'->>'concern', '') into v_before from public.operations_clients c where c.id = v_client;
      -- 빈 글 · 이미 적혀 있는 글이면 버리는 것이 없다
      if v_again = '' or position(v_again in v_before) > 0 then
        return 'ok';
      end if;
      -- 하루 5번 · 이어 적은 글 2,000자까지 — 넘으면 '전달됐다' 고 하지 않는다
      if length(v_before) + length(v_again) > 2000
         or (select count(*) from public.public_intake_log g
              where g.kind = 'intake_link_again' and g.key_hash = public.hash_access_token(v_contact)
                and g.at > now() - interval '1 day') >= 5 then
        raise exception 'too many requests' using errcode = '54000';
      end if;
      insert into public.public_intake_log (kind, key_hash) values ('intake_link_again', public.hash_access_token(v_contact));
      update public.operations_clients c
         set payload = jsonb_set(
               jsonb_set(c.payload, '{sales}', case when jsonb_typeof(c.payload->'sales') = 'object' then c.payload->'sales' else '{}'::jsonb end
                 || jsonb_build_object('concern', case when btrim(v_before) = '' then v_again
                      else v_before || ' · ' || to_char(v_at at time zone 'Asia/Seoul', 'FMMM/FMDD') || ' 다시 보낸 글: ' || v_again end)),
               '{activity}', jsonb_build_array(jsonb_build_object(
                 'id', gen_random_uuid()::text, 'kind', 'sales',
                 'text', '상담 신청 링크로 한 번 더 보냄 — ' || left(v_again, 200),
                 'serviceKey', null, 'at', v_iso)) || (c.payload->'activity')),
             -- 이미 연락을 마쳐 다음 할 일이 비어 있으면 다시 오늘로 — 적어 둔 약속 · 할 일은 건드리지 않는다
             next_action = case when btrim(coalesce(c.next_action, '')) = '' then '상담 신청 — 연락드리기' else c.next_action end,
             next_action_due_date = case when btrim(coalesce(c.next_action, '')) = '' then (v_at at time zone 'Asia/Seoul')::date else c.next_action_due_date end
       where c.id = v_client;
      update public.public_intake_links set last_received_at = v_at where id = l.id;
      return 'ok';
    end if;
    -- 처음 신청이 지워졌거나 연락처가 바뀌었으면 아래로 — 새 신청으로 받는다(버리지 않는다)
  end if;
  insert into public.public_intake_log (kind, key_hash) values ('intake_link_contact', public.hash_access_token(v_contact));
  insert into public.public_intake_log (kind, key_hash) values ('intake_link', public.hash_access_token(l.id::text));

  -- 잠재고객(업체 기록 · 계약 전) — 앱이 영업 관리에서 손으로 등록할 때와 같은 모양(status waiting · sales.stage lead)
  insert into public.operations_clients (id, workspace_id, company_name, status, next_action, next_action_due_date, payload)
  values (
    gen_random_uuid()::text,
    l.workspace_id,
    coalesce(nullif(v_company, ''), v_name),
    'waiting',
    '상담 신청 — 연락드리기',
    (v_at at time zone 'Asia/Seoul')::date,
    jsonb_build_object(
      'contactName', v_name,
      'contactPhone', v_phone,
      'contactEmail', v_email,
      'sales', jsonb_build_object(
        'stage', 'lead', 'source', v_source, 'referrer', '', 'interests', '[]'::jsonb,
        'concern', v_message, 'expectedFee', null,
        'history', jsonb_build_array(jsonb_build_object('at', v_iso, 'from', null, 'to', 'lead')),
        'movedAt', v_iso),
      'activity', jsonb_build_array(jsonb_build_object(
        'id', gen_random_uuid()::text, 'kind', 'sales',
        'text', '상담 신청 링크로 직접 신청 — 잠재고객 등록 · ' || v_source,
        'serviceKey', null, 'at', v_iso))
    )
  );
  update public.public_intake_links set received_count = received_count + 1, last_received_at = v_at where id = l.id;
  return 'ok';
end;
$$;

revoke all on function public.public_intake_form(text) from public;
revoke all on function public.public_intake_submit(text, jsonb) from public;
grant execute on function public.public_intake_form(text) to anon, authenticated;
grant execute on function public.public_intake_submit(text, jsonb) to anon, authenticated;

commit;
