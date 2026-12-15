# Teste gratuito de 14 dias

1. O responsável confirma o e-mail e preenche o cadastro da clínica.
2. No painel administrativo, selecione o plano e clique em **Liberar teste de 14 dias**.
3. O prazo começa na liberação. A clínica vê a data de vencimento no painel e pode utilizar os recursos disponíveis para sua conta.
4. Ao vencer, o acesso à agenda é bloqueado pelo servidor e o responsável continua podendo consultar o cadastro e exportar seus dados.
5. O administrador pode suspender, reativar um teste ainda vigente ou prorrogá-lo por 14 dias. Uma prorrogação mantém a franquia de créditos restante.

O teste não solicita cartão, não inicia assinatura e não realiza cobrança automática. Contas com acesso vigente ou histórico de cobrança não recebem um novo teste por esse fluxo. A demonstração pública permanece independente.

## Banco e reversão

A migração `standalone/0012_clinic_trials.sql` deve ser aplicada antes da publicação do código. Ela não modifica os acessos já cadastrados. O arquivo `0012_clinic_trials_rollback.sql` permite reverter a estrutura enquanto não houver testes registrados. Se já houver testes, a reversão é interrompida para preservar o histórico. Nesse caso, faça uma migração de reversão específica antes de voltar o código.

Os recursos dependentes de serviços externos continuam sujeitos às respectivas configurações e autorizações. A liberação do teste não ativa pagamentos nem a integração real do WhatsApp.
