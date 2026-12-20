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

- [x] Recuperar as 18 migrations SaaS originais do histórico remoto, preservando versões e conteúdo SQL; validar o conjunto com as duas migrations iniciais e a migration MFA atual.
- [x] Provisionar usuários e primeiros administradores por RPC validada sob a sessão autenticada para preservar `auth.uid()` no log de auditoria.
- [ ] Configurar e validar SMTP próprio, convite e recuperação de senha.
- [ ] Confirmar Site URL e Redirect URLs do Auth para o domínio de produção.
- [x] Exigir AAL2 no banco para autorizar o Super Admin e implementar inscrição/verificação TOTP no Painel Master. Falta o titular concluir o primeiro acesso e cadastrar/verificar seu fator.
- [ ] Definir backup externo, retenção e teste de restauração.
- [ ] Homologar isolamento A/B, suspensão, sincronização offline, PDF e Excel com usuários reais de teste.
- [ ] Publicar em domínio final e validar instalação e uso offline no dispositivo-alvo.
- [ ] Receber e validar os arquivos oficiais para importação dos usuários e dados existentes.
- [ ] Proteger a branch `main` e exigir aprovação dos checks de CI.
- [ ] Formalizar retenção e acesso aos dados pessoais mantidos em cache offline e auditoria.

Consulte `docs/RELEASE_READINESS.md` para evidências e critérios de conclusão.


## Estado de segurança atualizado (18/12/2026)

- [x] A autorização global do Master exige JWT AAL2.
- [x] O Painel Master cadastra/verifica TOTP antes de liberar a área.
- [x] O provisionamento de usuários valida identidade Auth, papel e tenant na RPC protegida e registra a ação sob a sessão autenticada.
- [x] O cache de consultas é apagado no logout e quando a conta/organização deixa de estar ativa; a sessão é revalidada ao retomar/reconectar e a cada minuto.
- [ ] Fila offline não sincronizada permanece local para evitar perda; definir retenção e descarte para dispositivos compartilhados.
- [ ] Titular do Master confirmar o convite e concluir o primeiro login. TOTP é opcional e não bloqueia o acesso.

Consulte `docs/REMOTE_MIGRATION_HISTORY.md` e `docs/RELEASE_READINESS.md`.

- [x] Comparar os 21 arquivos SQL locais com os comandos armazenados em `supabase_migrations.schema_migrations`; conteúdo coincidente.
- [x] Simular isolamento A/B e bloqueio de escrita cruzada em transação revertida; nenhum dado de teste permaneceu.
- [x] Confirmar que a auditoria registra o ator autenticado (`auth.uid()`) em atualização transacional.
- [x] Confirmar `fn_is_super_admin()`: falso em AAL1 e verdadeiro em AAL2 para a identidade Master.
- [x] CI #18 aprovado: TypeScript, 27 testes em 5 arquivos, build e verificação PWA.


- [x] Preparar pacote de configuração manual, modelos CSV e scripts de backup sem credenciais.
- [ ] Preencher e validar manualmente as configurações externas.

## Investigação do travamento ao sair da conta (20/12/2026)

- [x] Corrigir os erros de compilação introduzidos pela regeneração de `src/integrations/supabase/types.ts` (commit `4e55b97`): estreitamento de `organization_type`/`billing_cycle` na fronteira do catálogo e preservação de `null` nos argumentos da RPC `fn_master_update_organization`.
- [x] Medir o teto real da fila offline no navegador: cota do localStorage é ~5 MB; a fila máxima possível (~5.000 operações, 4,5 MB) lê e interpreta em ~7 ms. A leitura síncrona está exonerada como causa do travamento.
- [x] Conferir o laço de redirecionamento: `sair()` limpa `sessao` de forma síncrona, `AuthGate` redireciona para `/login` e `LoginPage` retorna cedo quando não há sessão. O ping-pong está fechado.
- [x] Conferir a biblioteca de persistência: `PersistQueryClientProvider` guarda `persistOptions` em um ref e o efeito depende só de `[client, isRestoring]`, então não há re-assinatura em laço.
- [ ] Medir no aparelho real: tamanho de `CAD_VISITA_QUERY_CACHE_V1` no IndexedDB e tempo do clique em "Sair" (o sandbox não consegue sessão, pois o Supabase é gerenciado pelo usuário).
- [ ] Confirmar com o titular qual tela aparece durante o travamento: "Carregando…", "Validando acesso…" ou a interface congelada.
- [ ] Só depois de medir no aparelho: aplicar a correção da causa real.
