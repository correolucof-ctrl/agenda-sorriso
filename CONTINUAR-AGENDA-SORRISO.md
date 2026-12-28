# Agenda Sorriso — guia de continuidade

**Atualizado em 22/12/2026** · [Histórico](#historico) · [Pendências](#pendencias) · [Validação do painel](#painel) · [Publicação](#publicacao)

A Central de Atendimento, a validação autenticada do painel (Etapa 2), o isolamento RLS + teste gratuito de 14 dias (Etapa 3), a concorrência de agenda (Etapa 4), os cabeçalhos HTTP de segurança, a sincronização real do Google Agenda, o **Provedor de Tecnologia + Cadastro Incorporado (Coexistência) na Meta** e o fluxo completo da **Stripe em Modo Teste** (`STRIPE_LIVE_ENABLED=false`) foram concluídos e validados. As pendências finais antes de abrir cobranças reais são: aprovar e revisar juridicamente os **Termos Comerciais definitivos (`v1.0`)**, aguardar a **aprovação OAuth pública do Google Agenda**, testar **áudio/lembretes/coexistência ao vivo** quando autorizado, executar 1 **ensaio de backup/restauração portátil** e só então ativar a **Stripe em Modo Live (`STRIPE_LIVE_ENABLED=true`)**.

**A branch [main](https://github.com/correolucof-ctrl/agenda-sorriso/tree/main) contém o código atualizado em 22/12/2026.** A Central, os Workers, a migração 0013, a reversão, os cabeçalhos de segurança e os testes automatizados estão no repositório. O ZIP é dispensável. Credenciais e backups permanecem privados.

## Como retomar em outra IA

Clone o repositório e leia [AGENTS.md](./AGENTS.md). Nunca envie dados de pacientes, backups, arquivos de ambiente privados, senhas ou códigos de acesso.

```sh
git clone https://github.com/correolucof-ctrl/agenda-sorriso.git
cd agenda-sorriso
git rev-parse HEAD
```

### Mensagem inicial sugerida para a próxima IA

> Leia este guia e AGENTS.md na branch main. Comece pela validação autenticada do painel em uma clínica de teste. Use dados sintéticos, registre os resultados e indique o que ainda depende do titular. Não reaplique a migração 0013. Não solicite segredos no chat. Peça autorização específica antes de envios externos, alterações em produção ou cobranças. Não trate as autorizações de sessões anteriores como permissões permanentes.

<a id="historico"></a>

## 1. Objetivo do produto

O Agenda Sorriso é uma plataforma por assinatura para clínicas odontológicas. A clínica organiza agenda, equipe, serviços, pacientes e conversas. Um assistente consulta disponibilidade real, ajuda a agendar e encaminha situações que exigem atendimento humano. O objetivo comercial é permitir demonstração, cadastro, aprovação, teste gratuito e contratação com operação segura para várias clínicas.

O produto começou no Lovable e passou a ter código independente. Não se deve presumir sincronização automática com o projeto original. A prioridade definida pelo titular foi avançar nas outras funcionalidades enquanto a Meta estiver pendente. **A Central está publicada. A liberação comercial completa ainda depende das verificações da seção de pendências.**

| Perfil | Experiência e regras |
| --- | --- |
| Visitante | Acessa `/demonstracao` sem login. Dados simulados em memória, limite de uma hora e encerramento manual. |
| Responsável pela clínica | Confirma o e-mail, cadastra a clínica e aguarda aprovação e acesso vigente. Uma nova clínica começa com agenda vazia. |
| Equipe | Organiza horários e atendimentos, acompanha prioridades e assume ou devolve conversas ao agente. |
| Administrador da plataforma | Aprova, suspende e gerencia planos e vigência sem funcionar como clínica. |
| Pessoa atendida | Recebe atendimento pelo canal habilitado. O WhatsApp oficial depende de configuração por clínica e autorização do titular. |

O teste comercial de 14 dias é separado da demonstração pública. Começa quando o administrador o libera, sem cartão ou cobrança automática. O fluxo prevê suspensão, reativação e prorrogação com saldo remanescente. Ao vencer, deve bloquear a agenda e manter cadastro e exportação disponíveis. A validação integral dessas regras ainda consta da lista de trabalho.

## 2. Onde o sistema funciona

| Componente | Referência |
| --- | --- |
| Site | https://agenda.winp.com.br |
| Repositório | https://github.com/correolucof-ctrl/agenda-sorriso |
| Aplicação | Cloudflare Worker `agenda-sorriso`, com React, TypeScript, TanStack Router/Start, Vite e Nitro |
| Agendamento técnico | Cloudflare Worker `agenda-sorriso-jobs`, código em `workers/jobs/` |
| Banco e identidade | Supabase, projeto Agenda Sorriso. PostgreSQL 17, Auth, RLS e funções SQL. |
| E-mail | Brevo. A aplicação usa a API transacional para alertas. O Supabase Auth usa SMTP para mensagens de conta. |
| Outros serviços | Meta WhatsApp, Google Calendar, Stripe e transcrição com OpenAI. A presença de código não comprova ativação. |

### Publicação e reversão

Em 17/12 foi verificada a publicação integral da aplicação. Antes de uma nova publicação, consulte a versão ativa e o histórico nos dois Workers. Se precisar reverter, escolha uma versão compatível com a ligação direta entre serviços e a correção de redirecionamento. Confira horários, variáveis e permissões sem exibir segredos. Preserve os dados do Supabase.

## 3. Inventário do que existe

| Área | Implementação existente e limites de validação |
| --- | --- |
| Agenda | Cadastro de profissionais, serviços, horários e regras, pacientes e consultas. Disponibilidade validada no servidor e proteção contra conflito no banco. Repetir testes concorrentes antes da venda. |
| Atendimento | Simulador, histórico, estados do agente, intervenção humana e retomada. A lógica determinística funciona sem a reformulação opcional por modelo. Não inventar horários, preços ou orientações. |
| Plantão | Configuração de dois contatos distintos, identificação do profissional, texto aprovado, níveis de prioridade, fila, confirmação e escalonamento. Declaração por clínica. |
| Acesso | Cadastro, confirmação de e-mail, aprovação, administração, suspensão, teste de 14 dias e regras de acesso por clínica. Há testes parciais de isolamento. |
| Comercial e privacidade | Catálogo, carteira de créditos, integração Stripe, rascunhos de termos, aceite, exportação e registro de pedidos de privacidade. Faltam homologação e decisões do titular. |
| Integrações | Módulos de Google Agenda, WhatsApp por clínica, áudio e lembretes. Os ciclos técnicos foram publicados. A validação externa de cada serviço continua pendente. |

### Mapa do código

- `src/routes/_authenticated/` reúne painel, agenda, cadastro, configurações, pacientes, conversas, simulador, lembretes e administração.
- `src/lib/agent-core.ts`, `src/server/agent.server.ts` e `src/server/booking.server.ts` controlam estados, atendimento e reservas.
- `src/lib/clinical-triage.ts`, `src/lib/clinical-on-call.functions.ts` e `src/server/clinical-alerts.server.ts` tratam prioridade, configuração, alertas e e-mails.
- `src/components/app/OnCallSettings.tsx`, `ClinicalAlertCenter.tsx` na mesma pasta e `src/routes/confirmar-alerta.tsx` formam a interface de plantão.
- `src/server/` contém os módulos de WhatsApp, Meta, Google Agenda, lembretes, Stripe, exportação e IA. As rotas ficam em `src/routes/api/`.
- `standalone/` contém os scripts numerados de 0001 a 0013 e as reversões correspondentes. `scripts/` reúne verificações SQL e do build. `src/test/` contém a suíte Vitest.

## 4. Como o plantão funciona

O titular informou que o cirurgião-dentista revisou e aprovou o protocolo. Cada clínica ainda precisa registrar seus contatos e a declaração do responsável. O sistema não verifica automaticamente a identidade profissional. A classificação é heurística e exige supervisão humana. Não há diagnóstico, prescrição ou acionamento automático de emergência.

| Prioridade | Comportamento previsto |
| --- | --- |
| Normal | Fluxo regular do assistente. |
| Moderada | Orientação geral aprovada quando disponível e notificação ao secundário. |
| Urgente | Encaminhamento humano e contato principal. Secundário após cinco minutos sem confirmação. |
| Emergência | Resposta fixa e contato principal. Secundário após dois minutos sem confirmação. |

O prazo conta da criação do alerta. O próximo ciclo do cron pode acrescentar até aproximadamente um minuto em operação normal. O recebimento precisa ser confirmado explicitamente. A aceitação pelo Brevo ou a abertura da mensagem não substitui a confirmação.

A fila exige conversa com canal WhatsApp e configuração de plantão. Conversas do simulador não devem disparar e-mails externos. O e-mail contém referências operacionais e links, sem texto clínico do paciente. A página `/confirmar-alerta` lê o código do fragmento da URL e o retira da barra de endereço. O banco exige notificação enviada e código dentro da validade de 24 horas. O código não dá acesso à conversa. Falhas podem gerar até cinco tentativas.

| Frequência | Rota interna POST | Trabalho |
| --- | --- | --- |
| A cada minuto | `/api/internal/clinical/run` | Fila de plantão, novas tentativas e escalonamento |
| A cada cinco minutos | `/api/internal/jobs/run` | Google Agenda e lembretes |

O agendador usa a ligação de serviço `AGENDA` para o Worker principal e o segredo compartilhado `JOBS_CRON_SECRET`. A fila clínica foi retirada do ciclo de cinco minutos para evitar processamento duplicado. O agendador detecta falhas de entrega mesmo em respostas HTTP 200. O redirecionamento é manual para impedir o repasse de credenciais. As duas rotas recusaram POST sem autenticação com HTTP 401.

## 5. Mudanças executadas e evidências

### Banco de dados e backup em 16/12

- Foi comparado o esquema remoto antes da migração. A credencial temporária da CLI foi revogada. O plano consultado não incluía backups agendados.
- Um `pg_dump` anterior à 0013 foi criptografado com Windows DPAPI CurrentUser. O conteúdo recuperado coincidiu byte a byte com o original. O `pg_restore` leu o arquivo. Foram restauradas em memória as 35 tabelas públicas com conferência das contagens. O catálogo incluiu também 27 tabelas de autenticação e 10 de armazenamento.
- A migração `standalone/0013_clinical_on_call.sql` foi ensaiada com reversão e depois confirmada em produção. Criou `clinic_on_call`, `clinical_alerts` e `clinical_notifications` com RLS e oito funções. Não reaplicar. A reversão SQL foi testada localmente e bloqueia a remoção se houver dados.
- Funções criadas: `get_my_on_call`, `save_my_on_call`, `my_clinical_alerts`, `record_clinical_alert`, `claim_clinical_notifications`, `finish_clinical_notification`, `ack_clinical_alert` e `ack_clinical_notification`.

O backup, o verificador de integridade e a ferramenta de recuperação ficam em armazenamento privado, separados do código. A recuperação depende do perfil Windows original. A cópia é anterior ao plantão e não cobre os arquivos físicos dos buckets, configurações externas, papéis globais nem toda a infraestrutura gerenciada. Não foi realizado um ensaio integral de recuperação de desastre.

### E-mail, publicação e teste sintético

1. O erro HTTP 401 do Brevo foi resolvido com uma chave API restrita ao escopo de e-mails transacionais. O teste sem entrega retornou 201. O teste direto posterior chegou às duas caixas de entrada.
2. A página de confirmação que devolvia 404 foi publicada. O banco passou a responder à função de confirmação. Um código fictício retornou falso e a página exibiu link inválido. Uma falha do serviço tem mensagem distinta e permite nova tentativa.
3. A Central e os dois horários foram publicados. Após corrigir o redirecionamento incompatível com o ambiente, o Cloudflare registrou execuções bem-sucedidas. A cópia de `BREVO_API_KEY` do agendador foi removida após a comprovação do envio. A chave continua no Worker principal com `CLINICAL_ALERT_SENDER_EMAIL`.
4. Em 17/12 foi criada uma nova chave SMTP para o Supabase, com servidor `smtp-relay.brevo.com` na porta 587. A chave anterior foi desativada no Brevo. Foram recebidos e-mails de recuperação às 09h35 e às 09h38, este último após a desativação. Uma tentativa intermediária recebeu HTTP 429. Nenhuma senha de usuário foi alterada. Acompanhe a validade e a inatividade das credenciais no painel protegido.

**Teste da fila em produção em 16/12, horário de Brasília**

| Evento observado | Horário |
| --- | --- |
| Alerta sintético de emergência criado | 17h21min05s |
| Primeiro envio registrado, uma tentativa | 17h21min33s |
| Escalonamento registrado | 147 segundos após a criação |
| Segundo envio registrado, uma tentativa | 17h23min33s |
| Confirmação pelo secundário no navegador e no banco | 17h25min01s |

As duas mensagens chegaram à caixa de entrada. A clínica temporária foi removida e seis contagens de controle voltaram a zero. O teste começou com a inserção do alerta e da primeira notificação na fila, usando conversa sintética marcada como WhatsApp. Não houve mensagem real da Meta, paciente real, classificação automática da entrada nem teste do disparo imediato pelo agente.

### Painel, integrações e verificações de 18/12 a 21/12

- **Cadastro e build standalone (18/12):** corrigida detecção de e-mail já cadastrado (`identities` vazio no `signUp`), adicionado botão **Reenviar e-mail de confirmação** (pós-cadastro e login não confirmado) e adicionada trava em `scripts/verify-production-build.mjs` exigindo `VITE_STANDALONE=true` (removendo o botão antigo `/~oauth/initiate` do Lovable).
- **Demonstração pública `/demonstracao` (18/12):** adicionada escolha inicial do nome da clínica (padrão `Clínica Sorriso`, 100% em memória), reconhecimento de pedidos de horários disponíveis/livres e dúvidas de preço/convênio, botões clicáveis de serviço e validação desktop + celular (`390×844`).
- **Validação autenticada do painel — Etapa 2 concluída (18/12):** validada em clínica fictícia aprovada com 2 conversas sintéticas (`simulador`) e 1 alerta clínico (`urgent`, sem disparo externo). Confirmados: carregamento e persistência de **Configurações → Plantão**, rejeição de contatos repetidos/telefone inválido/texto com dose/ausência de aprovação, confirmação e persistência de alertas, **Assumir atendimento**, isolamento de rascunho entre conversas A e B, **Devolver ao agente**, **Encerrar**, layout desktop e celular (`390×844`) e limpeza pós-teste.
- **Meta WhatsApp — App aprovado e Etapa 1 validada ao vivo (18/12):** app `Agenda Sorriso` (`2008764296485390`) em modo **Live**, empresa verificada e permissões `whatsapp_business_messaging`, `whatsapp_business_management` e `public_profile` aprovadas. Domínio `agenda.winp.com.br` salvo; webhook assinado validado recebendo mensagem real e entregando resposta automática no WhatsApp autorizado em modo restrito (incluindo correção do 9º dígito brasileiro em `whatsapp-processor.server.ts`). Em 21/12, configurados `Facebook Login for Business` (SDK JS ligado, domínio e URI de redirecionamento) e assinados os campos de Coexistence `smb_message_echoes` e `smb_app_state_sync`. O onboarding **Provedor de Tecnologia Independente** apresentou erro temporário da Meta ao aceitar termos e segue pendente.
- **Segurança e isolamento RLS — Etapa 3 validada (21/12):** `npm audit --omit=dev` com **0 vulnerabilidades** em produção (`cross-spawn` crítico em dev corrigido); cabeçalhos HTTP de segurança (`Strict-Transport-Security`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) publicados no Worker `agenda-sorriso` (versão `a27944be`, `agenda-sorriso-jobs` em `6cc90555`) e confirmados ao vivo. Validados **12/12 cenários** em transação `BEGIN; ... ROLLBACK;` no PostgreSQL real do Supabase: RLS ativo nas 7 tabelas clínicas/plantão, isolamento total A ↔ B (inclusive bloqueio `42501` em alertas cruzados), admin e usuário sem vínculo com `0` leitura clínica, e ciclo do teste gratuito de 14 dias (`start`, rejeição de duplicata, `suspend` derrubando `is_clinic_owner = false`, `resume` e `extend +14d`).
- **Google Agenda (21/12):** conexão OAuth validada (`Conectado`, `token_encrypted = true` no servidor), criação e cancelamento de consulta fictícia sincronizados automaticamente pelo cron de 5 minutos (`state = done`, `version = 1 → 2`, `synced_version = 2`, `last_error = null`, sem nome ou telefone do paciente) e registros sintéticos limpos. Verificação pública do escopo `.../auth/calendar.events` **protocolada no Google Cloud Console** (justificativa salva + vídeo não-listado `https://youtu.be/ef00lBz_NAI` + questionário concluído); aguardando retorno do Google.
- **Concorrência de agenda — Etapa 4 validada (21/12):** confirmada no PostgreSQL real a constraint `appointment_no_overlap` (`EXCLUDE USING gist`, `SQLSTATE 23P01`) em **6/6 cenários** (`BEGIN; ... ROLLBACK;`): conflito exato, sobreposição parcial, horário adjacente permitido, mesmo horário em outro profissional permitido, liberação após cancelamento e remarcação para horário ocupado vs livre.
- **Stripe em Modo Teste e Preços Promocionais (21/12):** catálogo atualizado para oferta de lançamento (**Essencial** ~~R$ 97~~ **R$ 69/mês** ou ~~R$ 970~~ **R$ 690/ano**, **Crescimento** ~~R$ 197~~ **R$ 129/mês** ou ~~R$ 1.970~~ **R$ 1.290/ano**, **Profissional** ~~R$ 347~~ **R$ 249/mês** ou ~~R$ 3.470~~ **R$ 2.490/ano**; pacotes avulsos **100/500/1.000 créditos** por **R$ 29/99/169**), validado ao vivo em `/planos`. `STRIPE_LIVE_ENABLED=false`, `STRIPE_SECRET_KEY` (`sk_test_...`), `STRIPE_WEBHOOK_SECRET`, webhook de teste (7 eventos, rejeitando POST sem assinatura com `HTTP 400`) e os **9 novos Price IDs BRL de teste** atualizados e verificados no Cloudflare. Checkout permanece bloqueado pela trava de **Termos Comerciais** até publicação da versão aprovada pelo titular.
- **Operação, Monitoramento e Backup portátil (21/12):** criado e ativado monitor gratuito **`Agenda Sorriso — Erros nos Workers`** no Cloudflare (`Observability → Monitors`, checagem a cada 1 min para `status != success` em `agenda-sorriso` e `agenda-sorriso-jobs`, sem dados clínicos). Criado script portátil cifrado `scripts/backup-supabase-encrypted.ps1` (AES-256-GCM + PBKDF2-SHA256, independente do Windows DPAPI) para backups pós-migração `0013` no plano Free do Supabase (planejando migrar para Supabase Pro ao entrar clínicas pagantes).
- **Meta Provedor de Tecnologia (21/12):** nova tentativa confirmou erro interno no backend GraphQL da Meta (`code 1675030`, `field_exception`, *"Não foi possível aceitar os Termos de Serviço. Tente novamente mais tarde."*). Acompanhar normalização ou abrir chamado em `developers.facebook.com/support/bugs` (App ID `2008764296485390`).
- **Suíte automatizada (21/12):** **122 testes em 23 arquivos passaram**, além de `tsc --noEmit`, `npm run build` e `verify:production-build`.

### Meta Provedor de Tecnologia, Coexistência e Stripe Modo Teste (22/12)

- **Meta Provedor de Tecnologia destravado e aprovado (22/12):** diagnosticado bloqueio de 2FA obrigatório no portfólio empresarial (`business.facebook.com/settings/info`). Após ativação da 2FA pelo titular, o onboarding **Independent Tech Provider** (`onboard-v2`) concluiu imediatamente (**2 de 2 etapas concluídas**, empresa verificada e Análise do App aprovada).
- **Cadastro Incorporado (Embedded Signup / Coexistência) validado ao vivo (22/12):** criada configuração `Agenda Sorriso Coexistencia` (`config_id = 29428856460096915`, variação Cadastro incorporado do WhatsApp, token de usuário do sistema com expiração `Nunca`, permissões `whatsapp_business_management` e `whatsapp_business_messaging`). Configuradas no Cloudflare `META_APP_ID=2008764296485390`, `META_MULTI_CLINIC_ENABLED=true` e o segredo `META_TOKEN_ENCRYPTION_KEY`; publicado build com `VITE_META_APP_ID` e `VITE_META_EMBEDDED_SIGNUP_CONFIG_ID`. Conexão testada ponta a ponta na clínica de teste via botão **Conectar WhatsApp Business pela Meta**: servidor validou `is_on_biz_app = true` + `platform_type = CLOUD_API`, assinou o webhook na WABA e gravou token cifrado em `whatsapp_clinic_numbers` (`status = pending`, `sending_paused = true` por segurança).
- **Stripe Modo Teste validada ponta a ponta (`STRIPE_LIVE_ENABLED=false`, 22/12):** inserida versão de validação técnica `v0.1-teste` em `commercial_terms_versions`. Validados ao vivo na clínica de teste: (1) aceite auditado em `commercial_terms_acceptances`, (2) assinatura **Essencial mensal (R$ 69/mês)** com cartão de teste → webhook ativou `billing_subscriptions` (`status = active`, `price_1UpDZICzxqHxGPuINE6Q4Et2`) e liberou `300` créditos em `credit_wallets`, (3) compra de pacote avulso (**100 créditos — R$ 29**) → webhook somou `+100` créditos extras com lançamento idempotente em `credit_movements`, (4) **Portal de cobrança e cancelamento** na Stripe. Durante o teste do Portal, detectado e corrigido em `src/server/stripe-billing.server.ts` o reconhecimento de cancelamento agendado via `subscription.cancel_at` (além de `cancel_at_period_end`), com novo teste unitário em `src/test/stripe-billing.test.ts` (6/6 passaram + `tsc --noEmit`).

### IA Gemini (texto + áudio), Coexistência ao vivo, Demonstração 2 lados, Termos v1.0 e Backup (23/12)

- **WhatsApp Coexistência + IA Google Gemini (`@google/genai`, `gemini-3.5-flash-lite`, `store: false`):** implementado eco humano `smb_message_echoes` (pausa automática do bot quando a clínica responde pelo celular), filtro de assuntos não odontológicos (`classifyContactTopic`), tom casual-profissional sem duplicidade e **transcrição de áudio via Gemini** (com fallback OpenAI) — testados ao vivo na clínica de homologação e pausados de volta por segurança (`status = paused`, `sending_paused = true`).
- **Demonstração interativa pré-moldada (`/demonstracao`):** reconstruída como clínica odontológica somente-leitura personalizável apenas com nome e logo local, com chat simultâneo em 2 lados (Paciente × Clínica), coleta automática do nome completo e IA Gemini limitada por IP/hora (`/api/public/demo/polish`). Removidos vestígios legados da Lovable (favicon SVG próprio do Agenda Sorriso).
- **Termos de Uso `v1.0` e Política de Privacidade (Google Limited Use):** página pública `/termos-de-uso` no ar (`HTTP 200`), versão `v1.0` ativada em `public.commercial_terms_versions` (desativando `v0.1-teste`), URL dos Termos salva no App Meta (`2008764296485390`) e seção **4.1** adicionada em `/politica-de-privacidade` declarando explicitamente o compartilhamento/transferência de dados Google (`calendar.events`) conforme solicitado pelo Google Trust & Safety em 23/12.
- **Ensaio de backup local cifrado validado (23/12):** `pg_dump` 17.12 + `scripts/backup-supabase-encrypted.ps1` + `scripts/backup-crypto.cjs` (AES-256-GCM portátil via Node.js) executados ponta a ponta com descriptografia e `pg_restore --list` (**Integridade OK — 761 entradas no índice do dump**).
- **Conversão, UX e responsividade Android/iOS (23/12):** atualizadas `/` e `/planos` com oferta promocional de lançamento (`R$ 69/mês`), adicionados modelos rápidos de serviços odontológicos em Configurações, badges de notificação no `AppShell` (conversas aguardando equipe + novos pacientes 24h) e ajustes de responsividade/safe-area/anti-zoom iOS Safari.

## 6. Referências e limites

Leia no repositório `AGENTS.md`, `CONTINUAR-AGENDA-SORRISO.md`, `PLANO-PRODUTO.md`, `GUIA-CENTRAL-ATENDIMENTO.md`, `GUIA-TESTE-GRATUITO.md` e `GUIA-LIBERACAO-COMERCIAL.md`. Os documentos antigos são históricos. Quando indicarem que a 0013, a substituição do SMTP ou o teste da fila estão pendentes, use as evidências posteriores deste documento e confira o ambiente atual.

As sessões, integrações e autorizações anteriores não são transferidas para outra IA. A sequência de trabalho está abaixo.

---

<a id="pendencias"></a>

## Pendências e critérios de conclusão

**Próximos resultados a entregar antes de abrir vendas reais (atualizado em 28/12/2026):**
1. **Google Agenda (OAuth Verification — e-mail `[Action Needed] OAuth Verification Request Acknowledgement` de 23/12, projeto `agenda-sorriso-515621`):**
   - **Política de Privacidade + Limited Use / AI:** já corrigido e publicado em `https://agenda.winp.com.br/politica-de-privacidade` (seção **4.1**).
   - **Conta de teste ativa sem bloqueios:** criar/preparar uma conta de clínica de teste ativa (`payment_required = false`, e-mail confirmado, sem bloqueio de cartão ou telefone) e enviar login/senha + passo a passo de navegação em inglês na resposta ao e-mail do Google.
   - **Novo vídeo curto (~1 min, Não listado no YouTube):** regravar mostrando (a) barra de endereço visível em `accounts.google.com` e tela de permissões OAuth com `calendar.events` totalmente expandida e legível, (b) consulta criada no Agenda Sorriso aparecendo em `calendar.google.com` (*Source Account Impact*), e (c) consulta cancelada no Agenda Sorriso desaparecendo de `calendar.google.com`. Atualizar o link no Google Cloud Verification Center e responder diretamente ao fio do e-mail do **API OAuth Dev Verification**.
2. **Stripe Modo Live (somente após aprovação do titular):** concluir as 6 etapas de **Ativar Payments** na Stripe (CNPJ/KYC/conta bancária), criar os 9 Price IDs BRL em Modo Live (`R$ 69/129/249` mensal, `R$ 690/1.290/2.490` anual, `R$ 29/99/169` créditos) + webhook Live + Portal do Cliente Live, atualizar variáveis/segredos no Cloudflare, limpar a assinatura de teste da clínica de homologação e virar `STRIPE_LIVE_ENABLED=true`.
3. **Revisão jurídica final (recomendada antes de cobrar em Live):** validar a versão `v1.0` publicada em `/termos-de-uso` com advogado(a) se desejado.
4. **Opcional pós-lançamento:** aprovar template de lembrete 24h na Meta para envio fora da janela gratuita de 24h.

Não refaça tarefas encerradas sem evidência de regressão. Já estão concluídos e validados: migração 0013 em produção, entrega da fila clínica em duas caixas com confirmação do secundário, troca da chave SMTP Brevo, remoção de `BREVO_API_KEY` do agendador, validação autenticada do painel (Etapa 2), cabeçalhos HTTP de segurança + `npm audit` de produção limpo, prova transacional de isolamento RLS A ↔ B e teste de 14 dias no PostgreSQL remoto (12/12), teste ao vivo de recebimento e resposta do WhatsApp na Etapa 1 da Meta, sincronização real de criação e cancelamento no Google Agenda e configuração de chaves/webhook de teste da Stripe. Cada clínica continua responsável por declarar sua própria configuração de plantão.

**Limites de operação**

- Use homologação isolada com contas e registros fictícios. A demonstração pública em memória não substitui uma clínica autenticada. A clínica temporária do teste anterior foi excluída.
- Confirme com o titular o ambiente, as contas e as caixas autorizadas para novos testes reais. Não use pacientes, números reais ou dados de outras clínicas. Não assuma o atendimento de uma conversa real para testar.
- O titular quer avançar nas outras frentes enquanto aguarda a Meta. Não ative envio real de WhatsApp, cobranças reais ou recursos que gerem custos sem autorização específica. Não reutilize autorizações de publicação anteriores.
- Não envie credenciais ou dados clínicos a uma IA. Não inclua em Git, logs ou relatórios chaves, tokens, links de recuperação ou confirmação, mensagens, endereços dos destinatários ou dados de pacientes. Faça o login nos painéis oficiais.
- Caso falte acesso externo, registre o bloqueio e continue com testes locais e itens independentes. Não declare um recurso concluído só porque o build passou ou porque uma variável está presente.

## 1. Preparar uma base reproduzível

- [ ] Clonar a branch main em uma pasta nova ou verificar o estado da cópia existente com `git status` antes de atualizar.
- [ ] Registrar o commit de partida com `git rev-parse HEAD` e preservar qualquer trabalho local.
- [ ] Criar uma branch de continuidade, revisar o diff e preparar commits por assunto. Excluir backups, arquivos de ambiente privados, builds, arquivos ZIP antigos, credenciais e evidências pessoais. Obter autorização antes de enviar ao repositório remoto.
- [ ] Confirmar os projetos e configurações de homologação. Não apontar um ambiente de desenvolvimento para o banco de produção por conveniência.

### Verificação local

Na raiz do projeto, usar Node.js compatível com o projeto. A sessão anterior usou Node.js 24.22.0 em Windows. Em PowerShell, executar cada etapa e verificar o resultado antes da próxima.

```powershell
npm.cmd ci
npm.cmd test -- --maxWorkers=2
npx.cmd tsc --noEmit
npm.cmd run build
npm.cmd run verify:production-build
```

Para desenvolvimento, usar `npm.cmd run dev`. Em computadores com pouca memória, repetir a suíte com `--maxWorkers=1`. A referência mais recente é de **117 testes em 22 arquivos**. O build pode mostrar avisos de depreciação de `inputValidator`. Tratar em alteração separada com regressão.

A verificação de produção exige que o build tenha sido feito com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` do projeto certo. O verificador atual exige a referência de produção. Em homologação, validar separadamente a referência do ambiente. Não remover a proteção para obter um resultado verde. Segredos de servidor nunca vão em `VITE_*`.

O teste SQL isolado usa `@electric-sql/pglite`. Instalar à parte ou informar em `PGLITE_MODULE` o caminho absoluto do módulo instalado. Executar `node scripts/test-clinical-sql.mjs`. O script cria uma base temporária e testa configuração, isolamento, fila, reenvio, escalonamento, confirmação e proteção contra reversão com dados. Ele não comprova o esquema remoto.

**Conclusão da etapa:** uma cópia limpa consegue reproduzir as verificações, há identificação da versão utilizada e nenhum segredo foi incorporado ao código ou ao histórico Git.

<a id="painel"></a>

## 2. Validar o painel autenticado e a intervenção humana

Usar uma clínica aprovada de homologação e ao menos duas conversas sintéticas. Preferir um servidor de e-mail de teste enquanto não houver autorização para entrega externa.

| Cenário | Executar e observar |
| --- | --- |
| Plantão | Abrir Configurações → Plantão. Verificar carregamento, estado de notificações e dados da própria clínica. Simular falha de leitura. A edição deve ficar bloqueada até uma nova tentativa bem-sucedida. |
| Aprovação | Testar contatos repetidos, telefone inválido, texto fora do padrão e ausência de aprovação. Nenhum deve salvar. Com dados de teste válidos, salvar, recarregar e conferir persistência. Não registrar aprovação fictícia em nome de profissional real. |
| Assumir | Em uma conversa simulada, escolher “Assumir atendimento”. Verificar estado humano e registro de sistema. Enviar nova entrada de teste e conferir que o agente não disputa a resposta. Verificar também se a sinalização de urgência continua funcionando. |
| Trocar de conversa | Digitar um rascunho em A e abrir B. Não deve aparecer texto de A em B. Repetir após mudança de clínica e novo login. |
| Retomar | Escolher “Devolver ao agente”. Validar estado do bot, remoção do contexto anterior e comportamento da próxima mensagem, sem duplicação. Testar também encerramento e falha de gravação. |
| Alertas | Conferir ordenação por prioridade, conversa associada, estado de entrega e confirmação. Testar por link e por painel. Recarregar e confirmar persistência. |
| Celular e computador | Verificar lista, detalhes, botão voltar, formulário e mensagens de erro. Não salvar mudanças em uma clínica real. |

**Limite funcional a decidir:** no canal WhatsApp o campo da equipe está identificado como anotação interna. Se o produto precisar que o atendente responda ao paciente pelo painel, projetar envio oficial com controle de acesso, histórico e confirmação de entrega. Não apresentar uma anotação interna como mensagem enviada.

**Conclusão da etapa:** registrar resultados observados com usuário autenticado e dados sintéticos. Os testes simulados em `src/test/clinical-panel.test.tsx` são a base de regressão.

## 3. Acesso, cadastro e isolamento de clínicas

- [ ] Testar cadastro novo pelo site, entrega de confirmação, retorno pelo domínio correto e bloqueio antes da confirmação e da aprovação. A entrega de recuperação comprovada em 17/12 não testa o cadastro.
- [ ] Completar a recuperação de senha apenas em conta descartável autorizada. Testar link válido, expirado, reutilizado, nova senha e login. Conferir que o formulário não aceita uma sessão comum em vez da sessão de recuperação. Respeitar limites de envio após HTTP 429.
- [x] Criar duas clínicas fictícias aprovadas A e B (validado em transação `BEGIN; ... ROLLBACK;` no PostgreSQL remoto em 21/12, com registros sintéticos nos quatro módulos + plantão + alertas, admin e identidade sem vínculo).
- [x] Validar isolamento RLS de leitura e gravação cruzadas (12/12 asserções passaram em 21/12; confirmar também exportação de clínica suspensa na interface).
- [x] Validar o teste gratuito de 14 dias (`start`, rejeição de duplicata, `suspend` derrubando `is_clinic_owner = false`, `resume` e `extend +14d` validados no banco em 21/12; falta validar expiração na UI e preservação de cadastro/exportação após vencimento).

**Conclusão da etapa:** A e B só veem e alteram os próprios dados. A suspensão é efetiva mesmo com sessão aberta. A exportação contém apenas a clínica correta. O prazo do teste é controlado pelo servidor.

## 4. Agenda, agente e alertas

- [ ] Testar dois pedidos simultâneos para o mesmo profissional e horário. Apenas um deve ser confirmado. Repetir com remarcação, cancelamento, fuso, antecedência, limites de agenda, duração, bloqueios e regras de cada profissional.
- [ ] Testar o agente com horários indisponíveis, informações inexistentes, pedido de atendimento humano e mensagens ambíguas. Verificar que confirma operações somente após sucesso no servidor. Avaliar custo e privacidade antes de habilitar reformulação opcional por IA.
- [ ] Reproduzir em homologação o percurso que faltou no teste anterior. Entrada controlada → validação de canal e clínica → classificação → gravação da mensagem → `record_clinical_alert` → despacho imediato → fila → e-mail → confirmação.
- [ ] Cobrir prioridade moderada diretamente no secundário, urgente no principal com cinco minutos e emergência com dois minutos. Em cada caso aplicável, testar confirmação antes do prazo, ausência de confirmação e confirmação tardia. Não esperar pontualidade de segundo em um cron de um minuto.
- [ ] Verificar que ausência de configuração ou conversa simulada não gera envio real. Confirmar comportamento de clínica suspensa e de troca de configuração com alertas já pendentes. Tratar qualquer envio a destinatário incorreto como impeditivo para liberação.
- [ ] Simular falha de rede, retorno 302, 401, 403, 429 e erro temporário do provedor. Conferir tentativas, recuperação após falha, limite de cinco tentativas e aviso à equipe. Simular envio aceito seguido de falha ao gravar o resultado e verificar risco de duplicidade.
- [ ] Conferir que a confirmação por link expirado ou inválido não altera o banco e que a confirmação válida interrompe novas tentativas. Verificar se os links permanecem íntegros e se logs e rastreamento não expõem os códigos.

**Conclusão da etapa:** evidência de cada percurso, especialmente do disparo imediato e da interrupção do escalonamento. Nenhuma mensagem real a pacientes. O assistente nunca substitui a avaliação odontológica nem aciona serviços de emergência automaticamente.

## 5. Integrações que podem avançar independentemente da Meta

### Google Agenda

- [ ] Confirmar o estado da verificação OAuth no Google Cloud e o escopo `calendar.events`. Enquanto estiver em teste, usar somente contas autorizadas. Conferir o retorno `/api/public/google-calendar/callback`.
- [ ] Validar em duas clínicas a escolha do calendário, criação, remarcação, cancelamento, renovação de token, revogação e reconexão. Verificar repetição de eventos, falhas de rede e ausência de títulos com identificação do paciente ou conteúdo clínico.
- [ ] Guardar tokens e chave de criptografia somente no servidor. Conferir o processamento do ciclo de cinco minutos com eventos sintéticos reais de calendário. Um cron com fila vazia não valida sincronização.

### Contratação, créditos e Stripe

- [ ] Titular e profissionais responsáveis devem definir catálogo, preços, periodicidade em reais, franquias, pacotes, suporte, cancelamento, reembolso e retenção. Revisar `TERMOS-CONTRATACAO-RASCUNHO.md` e `ANEXO-TRATAMENTO-DADOS-RASCUNHO.md`. Ativar somente a versão aprovada e testar o registro de aceite.
- [ ] Revalidar os bindings. No último levantamento não foi comprovada a presença de `STRIPE_SECRET_KEY` nem de termos ativos. IDs de preços e segredo de webhook isolados são insuficientes.
- [ ] Usar exclusivamente ambiente de teste e `STRIPE_LIVE_ENABLED=false`. Conferir planos Essencial, Crescimento, Profissional e pacotes do catálogo. Validar assinatura do evento em `/api/public/stripe/webhook`.
- [ ] Simular compra, renovação, falha, cancelamento, evento repetido e fora de ordem. Conferir plano, vigência, saldo, consumo e bloqueios no banco. Um evento repetido não pode duplicar crédito ou assinatura.
- [ ] Conferir que a página pública descreve apenas recursos disponíveis, informa limites e diferencia a demonstração do teste de 14 dias. A oferta comercial definitiva depende da homologação e decisão do titular.

**Conclusão da etapa:** OAuth e cobrança de teste funcionam em cenários positivos e negativos, com dados separados por clínica e sem cobrança real.

## 6. Meta, áudio e lembretes

- [ ] Confirmar aprovação e configuração do aplicativo Meta, número oficial de teste, cadastro por clínica, assinatura do webhook e permissões. Conferir as variáveis de `.env.example`, a criptografia dos tokens e a rota `/api/public/whatsapp/webhook`.
- [ ] Validar em homologação entradas assinadas, rejeição de assinatura inválida, identificação por número, clínica inativa, eventos duplicados, mídia e falhas. O mesmo evento só pode produzir uma ação.
- [ ] Para áudio, usar gravações sintéticas autorizadas. Testar transcrição, arquivo inválido, limite de tamanho, falha do provedor, créditos e encaminhamento humano. Não registrar áudio ou transcrição de pacientes em relatórios.
- [ ] Para lembretes, conferir janela de atendimento, modelo aprovado quando necessário, consulta alterada ou cancelada, fuso, suspensão, concorrência e repetição do job. Testar com envio simulado antes de qualquer destinatário externo.
- [ ] Manter `META_WHATSAPP_SEND_ENABLED` desativado até autorização. Verificar separadamente `META_MULTI_CLINIC_ENABLED` e os pré-requisitos do ambiente. Só testar envio externo com escopo, número e destinatário autorizados pelo titular.

**Conclusão da etapa:** entrada e resposta oficiais, áudio, lembretes e encaminhamento validados com escopo autorizado. Sem essa evidência, manter a integração identificada como pendente.

## 7. Continuidade, segurança e operação

- [ ] Preparar backup atualizado após a migração 0013. Definir frequência, retenção, destino cifrado e responsáveis. A cópia de 16/12 depende do perfil Windows original. Planejar uma segunda estratégia de recuperação, testar restauração isolada e cobrir separadamente arquivos de Storage e configurações externas.
- [ ] Monitorar os dois Workers, jobs sem execução, falhas consecutivas, alertas sem confirmação, e-mails rejeitados e filas acumuladas. Configurar avisos operacionais sem conteúdo clínico. Definir responsáveis e procedimento para incidentes.
- [ ] Revisar o inventário de segredos nos painéis. O Worker principal usa a chave API transacional. O Supabase Auth usa SMTP. O agendador não precisa de chave Brevo. Programar revisão antes dos vencimentos indicados nos painéis e considerar a expiração SMTP por inatividade.
- [ ] Revisar com o titular a política de privacidade, o fluxo de acesso, exportação e solicitações de exclusão. A fila registra pedidos. A execução da exclusão exige um procedimento controlado, com avaliação das obrigações de conservação.
- [ ] Atualizar os documentos de continuidade, versionar o código revisado e guardar o histórico de versões de produção e reversão. Manter o backup e informações de contas fora dos arquivos destinados a outras IAs.

<a id="publicacao"></a>

## 8. Como publicar e encerrar a entrega

1. Verificar o diff, as migrações remotas e os testes. Registrar a versão ativa dos dois Workers e confirmar o plano de reversão. Se houver alteração de banco, criar e validar nova cópia antes de executar SQL.
2. Conferir o build e o nome de destino explicitamente. A configuração gerada em `.output/server/wrangler.json` pode sugerir outro nome. O destino é `agenda-sorriso`. Preservar as variáveis existentes, comparar bindings e verificar o domínio. O agendador usa `workers/jobs/wrangler.jsonc`.
3. Publicar somente o escopo autorizado. Validar primeiro a aplicação e as rotas internas protegidas. Se houver mudanças no agendador, conferir a ligação `AGENDA`, o segredo compartilhado e os ciclos de um e cinco minutos. Observar execuções reais.
4. Fazer verificação no navegador em computador e celular. Cobrir página pública, demonstração, login, painel autenticado, conversas, alertas e funcionalidades alteradas. Em caso de regressão, reverter o código compatível e preservar os dados. A reversão da 0013 exige tabelas vazias.
5. Entregar registro de testes com data, ambiente, versão, cenário, resultado esperado, resultado observado e pendências. Diferenciar simulação, homologação e produção. Não incluir identificadores de usuários ou segredos.

**Critério de liberação comercial:** cadastro e recuperação, aprovação, isolamento, suspensão, agenda, plantão, cobrança, WhatsApp, áudio, lembretes, calendário, privacidade e recuperação operacional devem ter resultados documentados para o escopo oferecido. O titular decide a ativação comercial. Se uma integração continuar pendente, explicitar a limitação e manter o recurso correspondente desativado.
