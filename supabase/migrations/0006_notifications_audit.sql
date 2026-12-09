-- Notificações automáticas de eventos (nunca registram ponto)
create or replace function notify_user(p_user uuid, p_kind text, p_title text, p_body text) returns void language sql security definer set search_path = public as $$
  insert into notifications (user_id, kind, title, body) select p_user, p_kind, p_title, p_body where p_user is not null
$$;

create or replace function on_request_created() returns trigger language plpgsql security definer set search_path = public as $$
declare v_mgr uuid; v_name text;
begin
  select m.user_id, e.full_name into v_mgr, v_name from employees e left join employees m on m.id = e.manager_id where e.id = new.employee_id;
  perform notify_user(v_mgr, 'solicitacao_nova', 'Nova solicitação recebida', v_name || ' · ' || replace(new.kind::text, '_', ' '));
  return new;
end $$;
create trigger request_created after insert on employee_requests for each row execute function on_request_created();

create or replace function on_request_decided() returns trigger language plpgsql security definer set search_path = public as $$
declare v_user uuid; v_kind text;
begin
  if new.decision not in ('aprovada', 'recusada') then return new; end if;
  select e.user_id, r.kind::text into v_user, v_kind from employee_requests r join employees e on e.id = r.employee_id where r.id = new.request_id;
  perform notify_user(v_user, 'solicitacao_' || new.decision, 'Solicitação ' || new.decision, replace(v_kind, '_', ' ') || ': ' || new.justification);
  return new;
end $$;
create trigger request_decided after insert on request_approvals for each row execute function on_request_decided();

create or replace function on_schedule_changed() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.schedule_id is distinct from old.schedule_id then
    perform notify_user(new.user_id, 'escala_alterada', 'Sua jornada foi alterada', 'Confira a nova escala no seu espelho de ponto.');
  end if;
  return new;
end $$;
create trigger schedule_changed after update of schedule_id on employees for each row execute function on_schedule_changed();

-- Evita lembretes duplicados no mesmo dia
alter table notifications add column dedupe_key text;
create unique index notifications_dedupe on notifications (user_id, dedupe_key) where dedupe_key is not null;
alter table notification_preferences add column in_app boolean not null default true, add column whatsapp_phone text;

-- Integridade da cadeia de comprovantes (recalcula cada hash)
create or replace function verify_receipt_chain() returns table (checked bigint, broken bigint, first_broken_nsr bigint)
language sql stable security definer set search_path = public, extensions as $$
  with c as (
    select t.nsr, r.hash, encode(digest(concat_ws('|', t.nsr, t.employee_id, t.recorded_at, t.punch, r.prev_hash), 'sha256'), 'hex') as expected,
           r.prev_hash, lag(r.hash) over (order by r.issued_at, r.id) as prev_actual
    from time_receipts r join time_records t on t.id = r.time_record_id
    where t.company_id = my_company() and my_role() = 'superadmin'
  )
  select count(*), count(*) filter (where hash <> expected or prev_hash is distinct from prev_actual), min(nsr) filter (where hash <> expected or prev_hash is distinct from prev_actual) from c
$$;
revoke all on function verify_receipt_chain from public, anon;
grant execute on function verify_receipt_chain to authenticated;

-- Auditoria de configurações
create or replace function audit_settings() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into audit_logs (company_id, actor, action, entity, entity_id, data) values (new.company_id, auth.uid(), 'update', 'company_settings', new.company_id::text, jsonb_build_object('de', to_jsonb(old), 'para', to_jsonb(new)));
  return new;
end $$;
create trigger settings_audit after update on company_settings for each row execute function audit_settings();
