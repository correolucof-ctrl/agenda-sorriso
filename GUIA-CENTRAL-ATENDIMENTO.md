# Central de Atendimento e Plantão

## Configuração

Em **Configurações → Plantão**, o responsável informa dois contatos distintos, seus telefones e e-mails, identifica o profissional que revisou a orientação geral e registra a aprovação declarada. A plataforma registra a conta que salvou a aprovação. A identidade e o registro profissional precisam ser conferidos pela operação da clínica.

Em **Conversas**, a equipe acompanha alertas, verifica o estado do envio, confirma recebimento e pode assumir ou devolver a conversa ao agente. Confirmar recebimento preserva o atendimento atual. Assumir a conversa pausa as respostas automáticas até a devolução ao agente. Um aviso fixo de segurança para possível emergência continua disponível mesmo quando há atendimento humano.

## Regras de encaminhamento

- Normal: segue o fluxo administrativo e de agendamento.
- Moderada: orientação geral aprovada, quando disponível, e alerta ao contato secundário.
- Urgente: orientação para avaliação rápida e alerta ao principal. Sem confirmação em cinco minutos, a fila tenta o secundário.
- Emergência: aviso fixo para buscar atendimento imediato e, no Brasil, SAMU 192 quando necessário. O alerta vai ao principal e é escalonado ao secundário após dois minutos sem confirmação.

As regras são heurísticas conservadoras de encaminhamento, sem diagnóstico. O responsável odontológico deve revisar os critérios e as orientações antes de uso clínico. A classificação pode errar ou não reconhecer relatos; valide casos reais anonimizados e mantenha supervisão humana. Não há acionamento automático do SAMU.

## Publicação e dependências

1. Validar o protocolo com o responsável clínico e testar em homologação.
2. Comparar o esquema remoto e aplicar `standalone/0013_clinical_on_call.sql` antes do aplicativo. A reversão fornecida interrompe a execução se houver registros.
3. Configurar `BREVO_API_KEY` e `CLINICAL_ALERT_SENDER_EMAIL` como segredos do Worker. O remetente precisa estar autorizado na Brevo. A configuração SMTP do Supabase não fornece automaticamente uma chave da API Brevo.
4. Publicar o aplicativo e o Worker de tarefas de `workers/jobs`, com o cron de um minuto e o segredo compartilhado `JOBS_CRON_SECRET` já configurado.
5. Testar envio e confirmação com destinatários controlados, inclusive falha e escalonamento. Um envio aceito pelo provedor não comprova leitura. Os links de confirmação expiram em 24 horas e não dão acesso a dados de pacientes.

O e-mail contém um link para o painel e um link de confirmação, sem texto clínico do paciente. Os telefones são para contato manual. Falhas de envio têm até cinco tentativas; o painel conserva o alerta para tratamento humano. O canal de WhatsApp depende de sua própria habilitação.

## Verificação local

Execute `npm test`, `npx tsc --noEmit` e `npm run build`. O teste SQL isolado em `scripts/test-clinical-sql.mjs` requer `@electric-sql/pglite` instalado separadamente. Ele usa dados sintéticos e valida configuração, isolamento, fila, escalonamento e confirmação.
