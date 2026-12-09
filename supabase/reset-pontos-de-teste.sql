-- ZERA TODOS OS PONTOS DE TESTE — usar SOMENTE antes da implantação oficial.
-- Depois que o sistema começar a valer, NUNCA rode isto: o registro de ponto deve ser imutável.
-- Cadastros, contas, jornadas e aparelhos são mantidos.
begin;
truncate table
  time_receipts,
  attendance_adjustments,
  time_records,
  attendance_summaries,
  hour_bank_transactions
restart identity cascade;   -- NSR volta a começar do 1
commit;

-- Conferência (deve mostrar 0):
select count(*) as marcacoes from time_records;
