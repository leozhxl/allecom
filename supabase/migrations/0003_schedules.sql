-- Resumos diários são gravados pelo recálculo (RH/superadmin)
create policy sum_write on attendance_summaries for insert with check (can_see_employee(employee_id) and my_role() in ('superadmin','rh'));
create policy sum_update on attendance_summaries for update using (can_see_employee(employee_id) and my_role() in ('superadmin','rh'));

-- Versões de jornada são imutáveis: alterar = nova versão com nova vigência
create trigger schedule_versions_immutable before update or delete on schedule_versions for each row execute function forbid_change();

-- Banco de horas: referência do dia para recálculo por diferença (o livro nunca é reescrito)
create index if not exists hbt_reference on hour_bank_transactions (employee_id, reference);

create extension if not exists btree_gist;
alter table vacations add constraint vacations_no_overlap exclude using gist (employee_id with =, daterange(starts_on, ends_on, '[]') with &&);
