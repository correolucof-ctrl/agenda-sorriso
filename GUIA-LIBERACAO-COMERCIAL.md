# Liberação comercial do Agenda Sorriso

Este guia cobre a frente comercial independente de WhatsApp. A migração 0011 está preparada no código e ainda precisa de validação no projeto Supabase de homologação. Não execute migrações ou publique termos sem conferir o ambiente e o texto aprovado.

## 1. Segurança e e-mail

1. No Brevo, gerar uma nova credencial SMTP. Atualizar a credencial no Supabase em Authentication → SMTP Settings, testar cadastro e recuperação de senha, e revogar a antiga no Brevo. Se houver exposição ativa, priorizar a revogação e a troca imediatas. Manter Confirm email ligado.
2. Testar duas contas de clínicas fictícias distintas, com e-mails confirmados e acesso aprovado. Criar ao menos um paciente fictício em cada clínica. Conferir que uma clínica não lê a outra e que o administrador não lê pacientes.
3. Em homologação, executar `scripts/verify-clinic-isolation.sql` com psql e os parâmetros `owner_a`, `owner_b`, `clinic_a`, `clinic_b` e `admin_id` correspondentes aos usuários de teste. O script usa transação somente leitura e termina em rollback. Validar também o bloqueio após suspensão e a exportação autenticada da clínica suspensa pela interface.

## 2. Termos e solicitações

1. Revisar `TERMOS-CONTRATACAO-RASCUNHO.md`, `ANEXO-TRATAMENTO-DADOS-RASCUNHO.md` e a política de privacidade com o responsável e profissional jurídico. Definir prazos de retenção por categoria, hipóteses de preservação, cancelamento e reembolso.
2. Comparar o esquema remoto com as migrações existentes, fazer backup e aplicar `standalone/0011_terms_privacy_requests.sql` primeiro em homologação. Validar com duas clínicas e um administrador. Aplicar no ambiente principal somente após a conferência.
3. Após aprovação jurídica, inserir uma versão com o texto integral em `commercial_terms_versions` por acesso administrativo protegido, com `approved_at` e `active=true`. Para trocar de versão, desativar a anterior e ativar a nova na mesma transação. Nenhum texto de rascunho é publicado automaticamente.
4. Em Conta da clínica, conferir leitura e aceite explícito. A contratação e a compra de créditos exigem aceite da versão ativa. A alteração de versão exige novo aceite para novas compras.
5. Solicitações de acesso, correção e exclusão ficam na fila administrativa. Verificar a identidade e a autorização antes de tratar cada pedido. A exclusão exige procedimento aprovado, revisão das obrigações de retenção e execução controlada. Registrar a conclusão somente após comprovar a providência. Não incluir informações clínicas nas justificativas. A fila não apaga dados automaticamente.

## 3. Stripe

1. Configurar chaves e preços de teste nos segredos do Worker, com `STRIPE_LIVE_ENABLED=false`. Nunca incluir chaves no Git. Os preços precisam estar em BRL e coincidir com o catálogo, inclusive periodicidade.
2. Configurar o webhook de teste e o segredo de assinatura. Validar compra, renovação, falha, cancelamento, créditos e eventos repetidos. Conferir no Supabase o plano e a vigência após cada evento.
3. A ativação de preços e chaves reais exige aprovação do titular e teste específico antes de abrir a venda.

## 4. Google Agenda

Concluir a verificação OAuth no Google Cloud para o escopo `calendar.events`. Testar conexão, reconexão, criação, remarcação e cancelamento em duas clínicas. Confirmar que títulos externos não contêm nome ou telefone de paciente.

## 5. Operação e reversão

Confirmar backups do Supabase, testar restauração em ambiente separado e definir frequência e responsáveis. Configurar alertas do Worker e dos jobs, e registrar incidentes sem dados clínicos. Antes de publicar, executar `npm test`, `npx tsc --noEmit`, `npm run build` e `npm run verify:production-build` com a configuração pública correta. Guardar o identificador da versão anterior do Worker.

Em caso de falha, reverter primeiro o Worker para a versão anterior. Preservar as tabelas e registros de aceite e solicitações para auditoria. Se a migração precisar ser desativada, usar o procedimento de reversão não destrutivo documentado no arquivo SQL correspondente. Não executar exclusão em massa para reverter.
