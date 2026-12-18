# Migration tasks
- [x] Preserve CAD Visita screens and source design on TanStack Start.
- [x] Apply the complete schema to the connected external Supabase with protected roles and organization isolation.
- [x] Verify screens, case create/edit/remove/restore, PDF/Excel downloads, and permissions; remove temporary records.
- [x] Preserve user-management API as authenticated web endpoint; verify unauthorized rejection.
- [ ] Existing application/user imports: waiting on source CSV/JSON exports with original IDs and emails.
- [ ] Imported-user email setup and owner account authorization: waiting on exports and owner verification.
- [ ] Verify authorized account creation: waiting on owner account access.
- [ ] Published installation/offline verification and API/email cutover: waiting on publication and external-caller information.
- [ ] Master Global: conta e papel criados; o log confirma que o provedor aceitou o envio do convite, mas a confirmação do e-mail e o primeiro login ainda não foram comprovados.


## Pendências adicionais para liberação (18/12/2026)

- [ ] Reconciliar as 20 entradas de migrations do banco remoto com os arquivos SQL versionados no repositório.
- [ ] Corrigir a atribuição do ator nos logs de auditoria do provisionamento feito por credencial de serviço, mediante procedimento seguro no banco e aprovação específica.
- [ ] Configurar e validar SMTP próprio, convite e recuperação de senha.
- [ ] Confirmar Site URL e Redirect URLs do Auth para o domínio de produção.
- [ ] Habilitar e exigir MFA para o Super Admin.
- [ ] Definir backup externo, retenção e teste de restauração.
- [ ] Homologar isolamento A/B, suspensão, sincronização offline, PDF e Excel com usuários reais de teste.
- [ ] Publicar em domínio final e validar instalação e uso offline no dispositivo-alvo.
- [ ] Receber e validar os arquivos oficiais para importação dos usuários e dados existentes.
- [ ] Proteger a branch `main` e exigir aprovação dos checks de CI.
- [ ] Formalizar retenção e acesso aos dados pessoais mantidos em cache offline e auditoria.

Consulte `docs/RELEASE_READINESS.md` para evidências e critérios de conclusão.
