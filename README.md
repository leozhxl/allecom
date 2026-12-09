# Allecom Time

Gestão de ponto e jornada da Allecom. Next.js 15 (App Router) com TypeScript strict, Tailwind 4, Supabase (Postgres, Auth, RLS e Realtime) e Zod.

## Instalação

1. Crie um projeto no Supabase.
2. Copie `.env.example` para `.env.local` e preencha as chaves.
3. Aplique o esquema:
   ```
   npx supabase link --project-ref <ref>
   npx supabase db push
   ```
   Se preferir, cole `supabase/migrations/0001_schema.sql` no SQL Editor do Supabase.
4. Inicialize a empresa e o superadministrador com `node scripts/seed.mjs email@empresa.com "Nome Completo"`. O script pode rodar de novo sem duplicar dados e cria departamentos, a unidade Matriz e a jornada comercial 40h.
5. Rode os comandos:
   ```
   npm install
   npm test
   npm run dev
   ```

**Agendamentos:** o `vercel.json` agenda `/api/cron?job=reminders` a cada 15 minutos e `/api/cron?job=daily` às 06:00 de Brasília. Defina `CRON_SECRET`.

**Testes:** `npm test` roda os testes unitários. `npx playwright install chromium && npm run e2e` roda os E2E; os fluxos com banco precisam de `E2E_EMAIL` e `E2E_PASSWORD`.

**Deploy:** use a Vercel (ou outro host Node) com as mesmas variáveis. A `SUPABASE_SERVICE_ROLE_KEY` só pode ficar no servidor.

## Regras de negócio já implementadas

- **Registrador separado do tratamento.** A tabela `time_records` só aceita acréscimos. Gatilhos bloqueiam UPDATE e DELETE, e não existe política RLS de escrita. A única forma de gravar é a função `register_punch`.
- **Horário do servidor.** O registro usa o `now()` do Postgres. O cliente nunca envia a data e a hora.
- **Idempotência.** O cliente gera uma chave UUID e a reaproveita em cada nova tentativa até receber confirmação. A restrição `unique (employee_id, idempotency_key)` impede duplicatas.
- **Comprovante.** Cada registro recebe um NSR sequencial e um hash SHA-256 encadeado ao anterior, na tabela `time_receipts`, que também é imutável.
- **Sequência sugerida, nunca imposta.** Qualquer tipo de marcação é aceito, e o sistema não bloqueia por horário.
- **Geolocalização opcional.** Ela só gera o sinal `ok`, `fora_da_area` ou `sem_gps` e nunca bloqueia a marcação. Não há rastreamento contínuo.
- **Ajustes.** Ficam em `attendance_adjustments` e saem de solicitações aprovadas por `decide_request`, sempre com responsável, data e justificativa. Ninguém aprova a própria solicitação.
- **Permissões.** As funções `can_see_employee()` e RLS cobrem todas as tabelas: o funcionário vê só os próprios dados, o gestor vê a equipe direta e o RH e o superadministrador veem a empresa. Atestados ficam ocultos para o gestor.
- **Motor de cálculo** (`src/lib/engine/journey.ts`). É determinístico e não usa IA. Pareia as marcações em ordem, trata vários intervalos e a virada da meia-noite, calcula o noturno das 22h às 5h, aplica a tolerância diária da CLT (art. 58 §1º) e não gera saldo para dias incompletos.
- **Banco de horas.** É um livro de movimentações somente de acréscimo, na tabela `hour_bank_transactions`.
- **MFA.** Exigido para o superadministrador e o RH (fator TOTP do Supabase), na rota `/login/mfa`.

## Etapas

| Etapa | Situação |
|---|---|
| 1. Arquitetura e design system | Base pronta (tokens, cards, inputs, modo escuro) |
| 2. Banco e autenticação | Pronta: 30 tabelas, RLS, MFA |
| 3. Cadastro de funcionários | Pronto: lista com busca, filtros e paginação, cadastro e edição, convite de acesso, PIN do terminal, importação CSV, desativação sem apagar dados, histórico de alterações |
| 4. Registro de ponto e comprovantes | Pronta (web e mobile, PWA) |
| 5. Gestão de jornadas | Pronta: departamentos, unidades e locais autorizados; jornadas semanais e cíclicas (40h, 44h, 12x36, 6x1, noturno, personalizada) versionadas por vigência; atribuição por departamento ou individual; feriados; férias e afastamentos; calendário mensal |
| 6. Motor de cálculo e banco de horas | Pronto: recálculo por período gera `attendance_summaries` e lança só as diferenças no livro do banco de horas; meses fechados não são recalculados |
| 7. Dashboard | Pronto (KPIs, gráfico, tempo real) |
| 8. Solicitações e aprovações | Prontas |
| 9. Relatórios e fechamento | Pronto: espelho de ponto (marcações originais e tratadas, histórico de ajustes, ciência do funcionário com hash); exportação em PDF (impressão), XLSX e CSV; relatório mensal por funcionário e departamento; fechamento versionado e imutável, com snapshot dos totais, pendências, reabertura justificada e bloqueio no banco para meses fechados |
| Modo terminal | Pronto: ativação do dispositivo por código exibido uma única vez (guardado como hash), matrícula + PIN com bloqueio de 5 min após 5 erros, ticket de 60 s com assinatura HMAC, confirmação visual e sonora, retorno automático e nenhum dado de outros funcionários exposto |
| 10. Allecom Intelligence | Pronto: alertas por regras auditáveis (registros incompletos, intervalo intrajornada, interjornada inferior a 11 h, tendência de extras e atrasos por departamento, localização, pendências antes do fechamento, sugestão de revisão de escala), resumos diário, semanal e mensal e assistente de perguntas restrito ao que o RLS permite. Sem IA generativa nos cálculos e sem alterar dados |
| 11. Notificações e integrações | Pronto: notificações internas automáticas (solicitação nova ou decidida, escala alterada), cron com lembrete de entrada e saída, registro incompleto, férias próximas, resumo diário aos gestores, alerta de extras e pendência de fechamento; e-mail via Resend e WhatsApp via webhook, conforme as preferências; nenhuma notificação registra ponto |
| Extras e descargas | O funcionário lança horas extras e carretas descarregadas (valor por carreta configurável, padrão R$100). Gestor ou RH aprova ao lado das marcações do dia; relatório mensal exportável para a folha. Os lançamentos não alteram o ponto |
| 12. Segurança e validação | Auditoria filtrável, verificação da cadeia de comprovantes, exportação dos registros originais (base para AFD), configurações auditadas (tolerâncias usadas no cálculo), 28 testes unitários e 4 testes E2E. **Pendente:** AFD e AEJ nos leiautes oficiais, assinatura ICP-Brasil, QR Code, testes E2E com banco e validação jurídica |

## Aviso legal

O sistema foi projetado com base na CLT, na LGPD e na Portaria MTP nº 671/2021, mas **não tem conformidade declarada**. O uso como REP-P depende de registro no INPI, geração de AFD e AEJ nos leiautes oficiais, assinatura ICP-Brasil, Atestado Técnico e validação jurídica especializada.

## ALL.ECOMM Smart Check-in

Registro de ponto pelo celular sem digitar e-mail e senha todos os dias.

**Fluxo**
1. **Ativação (uma vez)** — por *convite* (RH gera em Admin → Dispositivos autorizados um QR exclusivo, uso único, 5 min) ou por *autocadastro* (`/ativar`: nome + CPF → RH aprova → o aparelho exibe o QR exclusivo). O funcionário confirma o CPF (ou matrícula) antes do vínculo.
2. **Sessão persistente** — cookie `HttpOnly`/`Secure`/`SameSite=Lax` com `id.segredo`; o banco guarda só o SHA-256. Validade deslizante de 180 dias, rotação a cada 24h, revogação pelo RH.
3. **Passkey (WebAuthn)** — opcional, oferecida após a ativação. Restaura a sessão com biometria/PIN do aparelho; o servidor guarda apenas a chave pública.
4. **Registro** — `/app`: um toque em “Registrar ponto” (tipo sugerido) → horário oficial = `now()` do banco → animação de sucesso + comprovante (`/app/comprovante/[id]`).
5. **Terminal** — `/terminal` (tablet/TV) mostra QR dinâmico renovado a cada 30s. Ler o QR **só comprova presença**: a identidade vem da sessão do aparelho. Sem celular: botão “matrícula e PIN” (modo anterior).

**Regras**: QR expirado, GPS ausente ou fora da área nunca bloqueiam; a marcação é preservada e recebe `inconsistencies` (`localizacao`, `relogio_dispositivo`, `sequencia`) para análise em Dispositivos autorizados. Toque duplo/reenvio não duplica (chave de idempotência + janela de 60s). Nenhuma marcação automática. QR Codes contêm apenas uma URL com token aleatório — sem CPF ou matrícula.

**Tabelas** (migration `0009`/`0010`): `device_enrollments`, `employee_devices`, `activation_tokens`, `employee_sessions`, `passkey_credentials`, `terminal_sessions`, `qr_challenges`, `security_audit_logs` (somente acréscimo), além de colunas novas em `time_records`. RLS: leitura para RH/superadmin da empresa e para o próprio funcionário; escrita apenas pelo servidor.

**Produção**: exige HTTPS (passkeys e cookies `Secure`), `APP_URL` e, se usar domínio próprio, `WEBAUTHN_RP_ID`. Telas de terminal já ativadas antes desta versão precisam ser reativadas uma vez.

> Antes da implantação oficial, valide com assessoria jurídica/contábil os requisitos aplicáveis da Portaria MTP nº 671/2021 (REP-P, comprovantes, AFD/AEJ) e da LGPD (base legal, aviso de privacidade, retenção). Este sistema não declara conformidade legal.
