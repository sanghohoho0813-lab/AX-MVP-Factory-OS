-- 0042 되돌리기 — 상담 신청 함수 둘을 0027 의 글 그대로 되돌린다. 대표가 되돌리라고 할 때만.
-- 남기는 것: 그동안 이어 적힌 글 · 활동 기록 · 신청 업체 — 아무것도 지우지 않는다. 다시 켜려면 0042 파일을 통째로 다시 실행.
begin;

create or replace function public.public_intake_form(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object('title', l.title, 'intro', l.intro)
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
  -- 같은 연락처는 링크마다 하루 한 번 — 다시 눌러도 '접수됨'(두 줄 안 생김)
  v_contact := l.id::text || '|' || lower(coalesce(nullif(regexp_replace(v_phone, '[^0-9]', '', 'g'), ''), v_email));
  if exists (select 1 from public.public_intake_log g
              where g.kind = 'intake_link_contact' and g.key_hash = public.hash_access_token(v_contact)
                and g.at > now() - interval '1 day') then
    return 'ok';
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

commit;
-- 확인: 'again' 이 없으면 되돌려진 것
select position('다시 보낸 글' in pg_get_functiondef('public.public_intake_submit(text, jsonb)'::regprocedure)) = 0 as rolled_back;
