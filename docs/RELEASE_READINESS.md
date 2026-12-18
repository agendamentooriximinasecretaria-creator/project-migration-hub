# CADvisita.app — pendências para liberação

**Atualizado:** 18/12/2026. Estado verificado na `main` e no Supabase até a última homologação transacional e CI aprovado.

Este documento separa o que pode ser resolvido no código do que exige acesso ao serviço externo, teste operacional ou autorização para modificar o banco. Não significa que o sistema esteja liberado para produção.

## Correções concluídas nesta rodada

- [x] **PWA:** Workbox agora procura em `.output/public`; CI gera 91 entradas no precache (aprox. 2,85 MiB) e executa `verify:pwa`.
- [x] **Histórico SQL:** as 21 migrations locais (2 iniciais, 18 SaaS e MFA/provisionamento) foram comparadas com o campo `statements` do histórico remoto e os 21 conteúdos coincidem.
- [x] **MFA Master:** `fn_is_super_admin()` exige AAL2 no JWT; teste transacional com a identidade Master confirmou `false` em AAL1 e `true` em AAL2. O Painel Master apresenta cadastro e verificação TOTP.
- [x] **Auditoria de provisionamento:** criação do perfil/atribuição de papel agora ocorre por `fn_provision_cad_user`, sob JWT do administrador autenticado, validando papel, identidade Auth e organização. Teste transacional confirmou que o trigger de auditoria preserva `actor_id = auth.uid()`.
- [x] **Sessão/cache:** o app revalida perfil e status da organização ao retomar, reconectar e a cada minuto; revoga a sessão local e apaga cache IndexedDB quando encontra conta inativa/organização suspensa. Logout também apaga cache.
- [x] **Isolamento A/B transacional:** tenant A viu 1 registro próprio e 0 do tenant B, não visualizou a organização B e uma escrita cruzada foi negada. A transação foi revertida e não deixou dados temporários.
- [x] **Fonte do código:** GitHub `main` é a fonte oficial; Lovable permanece para preview/homologação, sem publicação automática.

A fila offline de operações ainda não sincronizadas é preservada no logout para evitar perda de dados. Essa fila pode conter informações pessoais e continua exigindo política operacional de dispositivo compartilhado, retenção e descarte seguro. Enquanto o dispositivo estiver totalmente desconectado, uma suspensão feita no servidor só será detectada na próxima reconexão/retomada. A RLS continua bloqueando operações no banco.

## O que ainda impede a liberação em produção

### P0 — dependências externas/operacionais

- [ ] **SMTP de produção:** o log anterior confirma apenas que o Supabase aceitou o pedido de envio do convite pelo remetente padrão `noreply@mail.app.supabase.io`; entrega na caixa postal ainda não comprovada. Configurar SMTP próprio exige domínio/remetente e credenciais de um provedor.
- [ ] **Primeiro acesso Master e MFA:** a conta existe e o papel foi atribuído, mas `email_confirmed_at` e `last_sign_in_at` estavam vazios na última consulta, e não há fator TOTP verificado. O Master precisa confirmar o convite, entrar e cadastrar/verificar TOTP na tela nova. Não é seguro criar ou registrar um fator sem o próprio titular.
- [ ] **Domínio/URL e publicação:** ainda não há URL de produção confirmada nem Site URL/Redirect URLs Auth validadas. Publicar requer definir domínio/origem, registrar redirects e executar smoke tests no domínio real.
- [ ] **Backup/restauração:** o projeto está no plano Free, que não fornece backup automático diário. Ainda é necessário definir destino externo protegido, credenciais, retenção e realizar um teste de restauração.
- [ ] **Homologação multi-organização persistente:** a simulação A/B em transação passou; ainda falta homologação funcional com duas organizações/contas persistentes em ambiente de teste separado, incluindo navegação, fluxos e dados reais fictícios autorizados.

### P1 — qualidade, privacidade e governança

- [ ] Receber exports CSV/JSON oficiais com IDs originais, validar amostras/duplicidades/vínculos e realizar importação em homologação.
- [ ] Executar E2E reais de login, criação de organização/primeiro administrador, gestão de usuários, suspensão/reativação, PDF/Excel, recuperação de senha e sincronização offline.
- [ ] Testar a instalação PWA e abertura offline no domínio publicado; o CI comprovou o precache, não o funcionamento do navegador no dispositivo final.
- [ ] Definir política de dispositivo compartilhado, retenção e descarte do IndexedDB/fila offline e dos snapshots `old_data/new_data` da auditoria. Cache local não possui criptografia de aplicação.
- [ ] Habilitar proteção da branch `main` e exigir checks aprovados. A branch estava sem proteção; a conexão atual permite leitura e commits, mas não expõe uma ação de escrita de regras/proteção.
- [ ] Formalizar governança LGPD: finalidade, acesso, retenção, atendimento a titulares e resposta a incidentes.
- [ ] Configurar alertas/monitoramento operacional e testar recuperação de conta MFA, sem depender de bypass de produção.

## Estado atual confirmado

- Supabase: projeto ativo e saudável, região `sa-east-1`, PostgreSQL 17.12.
- Banco: 1 organização-modelo; 0 cidadãos, casos, agendamentos ou visitas na leitura anterior; nenhuma segunda organização de teste.
- Auth: conta Master com papel super_admin, mas confirmação de e-mail/primeiro login ainda não comprovados.
- MFA: política AAL2 e fluxo TOTP implementados; nenhum fator real está inscrito/verificado, pois o titular ainda não concluiu o primeiro acesso.
- Advisors: permanecem avisos de senha vazada desabilitada (limitação do plano atual) e funções SECURITY DEFINER executáveis por authenticated. O novo provisionamento é uma RPC protegida com validação de sessão, papel, organização e alvo; não revogar em lote funções usadas por RLS/fluxos.
- 37 índices `unused` são apenas informativos e foram preservados por falta de carga real para avaliar.
- Auth Site URL/Redirect URLs, signup público, política mínima de senha no servidor, SMTP e destino de backup ainda não foram verificados/definidos pelas ferramentas disponíveis.
- CI mais recente (#18): TypeScript, 5 arquivos de teste/27 testes, build e verificação do PWA aprovados; Workbox precache foi gerado e `verify:pwa` terminou com sucesso.
- Storage/Edge Functions: sem buckets ou funções Edge; só são bloqueadores caso anexos/processamento assíncrono sejam requisitos deste release.

**Conclusão:** o código/CI, PWA, histórico de migrations e controles de MFA/provisionamento avançaram e estão versionados. O sistema ainda não pode ser declarado pronto para produção até concluir os itens P0 e a homologação real. Nenhum convite novo, e-mail de terceiros, publicação ou alteração de plano foi realizado nesta rodada.
