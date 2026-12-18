# CADvisita.app — pendências para liberação

**Referência da auditoria:** estado observado em 18/12/2026, commit-base `684a62725dcda9cb08ef16130c6bbfca801cc289`.

Este documento separa o que pode ser resolvido no código do que exige acesso ao serviço externo, teste operacional ou autorização para modificar o banco. Não significa que o sistema esteja liberado para produção.

## Correção implementada no código nesta revisão

- [x] Corrigir o diretório do Workbox: o build TanStack Start coloca os arquivos públicos em `.output/public`; a configuração anterior apontava para `dist/client`, que produzia um precache vazio.
- [x] Incluir uma verificação pós-build no CI para falhar quando o Service Worker não existir ou não contiver nenhum bundle estático real do aplicativo.
- [x] Alinhar as instruções do repositório ao fluxo GitHub como fonte oficial e Lovable somente como preview/homologação.

A correção do PWA só deve ser considerada validada após o GitHub Actions terminar com sucesso e após um teste no domínio publicado. O preview Lovable não habilita o Service Worker offline do aplicativo.

## Bloqueadores externos ou que exigem aprovação

### P0 — antes de uso real

- [ ] **Histórico de migrations:** o banco remoto registra 20 entradas (2 iniciais e 18 etapas SaaS), enquanto `supabase/migrations` contém somente os 2 SQL iniciais. A documentação descreve as 18 etapas, mas não substitui seus arquivos executáveis. Reconciliar o schema remoto e recuperar uma representação reproduzível antes de provisionar outro ambiente. Não executar `db push`, não reaplicar migrations e não marcar baseline como aplicada sem um plano revisado.
- [ ] **Auditoria de provisionamento:** as operações de criação de perfil/papel feitas com a credencial de serviço podem gerar eventos de auditoria com ator `Sistema`/nulo. Corrigir isso requer um procedimento confiável no banco que valide a sessão do Super Admin/Admin e preserve `auth.uid()`; não aceitar um `actor_id` arbitrário enviado pelo navegador.
- [ ] **E-mail de produção:** o log confirmou que o Supabase aceitou o envio do convite, mas usa o remetente padrão `noreply@mail.app.supabase.io`. Isso não comprova entrega na caixa postal. Configurar SMTP próprio ou provedor equivalente, testar convite e recuperação de senha e confirmar o primeiro acesso.
- [ ] **Publicação e domínio:** o projeto estava sem publicação/domínio final. Definir o domínio oficial, configurar Site URL e Redirect URLs do Supabase Auth e validar login, confirmação e redefinição de senha a partir da origem publicada.

### P1 — segurança, continuidade e homologação

- [ ] **MFA do Master:** não havia fator MFA cadastrado nem política de exigência de segundo fator. Definir inscrição TOTP, recuperação e exigência para operações globais.
- [ ] **Backup e restauração:** o projeto Supabase estava no plano Free, sem backup automático diário. Definir backup externo agendado, retenção, proteção do arquivo e realizar ao menos um teste documentado de restauração; ou avaliar plano com backup automático.
- [ ] **Dados offline:** cache IndexedDB e fila local guardam dados de cidadãos/casos no dispositivo. Definir política de dispositivo compartilhado, retenção, descarte e comportamento ao sair da conta. Não apagar fila pendente automaticamente sem um fluxo que evite perda de operações não sincronizadas.
- [ ] **Suspensão de organização:** testar com sessão real que a suspensão retira o acesso aos dados em cache e impede sincronização. A RLS bloqueia operações no banco, mas o comportamento de cache precisa ser homologado na aplicação publicada.
- [ ] **Isolamento entre organizações:** ainda não havia uma segunda organização e usuários municipais reais no banco. Criar ambiente/tenant de teste autorizado e executar a matriz A/B em leitura, escrita, exclusão, relações filhas, usuários e auditoria.
- [ ] **Importação de dados:** receber os arquivos CSV/JSON oficiais, validar IDs, duplicidades, vínculos e totais, importar em homologação e conferir amostras antes da produção.
- [ ] **Exportações e fluxos reais:** repetir PDF, Excel, CRUD, convite, suspensão/reativação e recuperação de senha com usuários autenticados de teste; os testes automatizados atuais não substituem E2E.
- [ ] **Governança do repositório:** habilitar proteção da branch `main` e exigir CI aprovado antes de aceitar alterações. A branch estava sem proteção na auditoria.
- [ ] **LGPD e auditoria:** revisar retenção, finalidade e acesso aos snapshots `old_data/new_data` dos logs, que podem conter dados pessoais. Documentar responsáveis, atendimento a titulares e resposta a incidentes.

## Estado observado da base na auditoria

- Supabase: projeto ativo e saudável, região `sa-east-1`, PostgreSQL 17.12.
- Organizações: 1 organização-modelo; nenhuma organização municipal de teste adicional.
- Dados operacionais: sem cidadãos, casos, agendamentos ou visitas.
- Master: conta criada e convite aceito pelo endpoint de envio; confirmação e primeiro login ainda não comprovados.
- MFA: nenhum fator cadastrado na leitura realizada.
- Storage e Edge Functions: sem buckets/policies ou funções Edge; só são pendências se a implantação exigir anexos ou processamento assíncrono.
- Auth Site URL, allowlist de Redirect URLs, política final de signup e senha no servidor: não foram verificadas pelas ferramentas disponíveis.

## Regra de segurança para conclusão

Não considerar o CADvisita.app pronto para produção até concluir os bloqueadores P0, executar homologação multi-organização real e comprovar backup/restauração, envio de e-mail e acesso Master. Nenhuma migration, alteração de RLS, mudança de plano ou configuração externa foi executada nesta revisão.
