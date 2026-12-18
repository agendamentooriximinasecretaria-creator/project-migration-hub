# CADvisita.app — contrato de schema SaaS multi-organização

> **Estado em 18/12/2026:** esquema SaaS aplicado ao Supabase externo. As 18 migrations `cadvisita_saas_01` a `cadvisita_saas_18` foram recuperadas do campo `statements` do histórico remoto e restauradas em `supabase/migrations/` com as versões originais. As duas migrations iniciais e a migration `20261218141513_cadvisita_master_mfa_and_audited_user_provisioning.sql` também estão versionadas. Confira `docs/REMOTE_MIGRATION_HISTORY.md`. Não reaplique migrations ao projeto já existente; compare a lista remota antes de qualquer `db push`.

## 1. Compatibilidade e preservação

- Não apagar, recriar ou renomear tabelas, colunas, enums, funções, policies ou registros existentes.
- Preservar integralmente a organização atual (UUID `00000000-0000-4000-8000-000000000001`), seus dados de referência e registros de auditoria.
- Adicionar campos de forma compatível. Se algum campo for posteriormente tornado obrigatório, preencher primeiro todos os registros existentes.
- Não confiar em `raw_user_meta_data`, campos editáveis pelo cliente, domínio de e-mail ou nome para atribuir papel ou organização.
- O papel global deve existir explicitamente em `user_roles`; não inferir privilégios.
- Operações offline devem ser vinculadas ao usuário e à organização autenticados; nunca sincronizar uma fila local de um tenant sob a sessão de outro.

## 2. Estrutura de organizações

Adicionar em `organizations`:
- `slug text`, com índice único, normalizado em minúsculas e hífens;
- `status text`, com valores permitidos `active` e `suspended`, default `active`.

Preencher a organização atual com slug estável (por exemplo, `terra-santa-semas`) e status `active`. Não alterar seu UUID, nome, sigla, município, UF ou registros associados.

## 3. Papel global e vínculo do perfil

Adicionar `super_admin` ao enum `app_role`. Manter os seis papéis municipais atuais: `admin`, `coordenador`, `recepcao`, `entrevistador`, `consulta` e `auditor`.

Criar `fn_is_super_admin()`:
- retorna verdadeiro somente para `auth.uid()` com perfil ativo e papel `super_admin`;
- consulta `profiles` e `user_roles`, sem depender de metadata;
- não aceita parâmetros controlados pelo cliente;
- define `search_path = public` se usar `SECURITY DEFINER`;
- nega execução a `anon` e `PUBLIC`; concede a `authenticated` apenas na medida necessária para RLS e validação da sessão.

O perfil do `super_admin` deve ter `organization_id = NULL`. Cada usuário municipal ativo deve ter exatamente uma organização vinculada. O trigger de criação de perfil não pode continuar atribuindo automaticamente a primeira organização cadastrada. Convites e provisionamentos devem vincular a organização explicitamente no servidor.

## 4. Isolamento e permissões RLS

Aplicar políticas de menor privilégio, considerando também tabelas filhas que não possuem `organization_id` próprio.

- **organizations:** usuários municipais leem apenas sua própria organização; somente `super_admin` lista, cria, edita e suspende organizações.
- **profiles:** manter leitura do próprio perfil e dos usuários da própria organização conforme os papéis atuais. O Master pode consultar os perfis necessários à administração. Uma atualização comum de perfil não pode alterar `organization_id`, `active` ou e-mail.
- **user_roles:** administradores municipais gerenciam papéis somente dentro da própria organização e nunca atribuem `super_admin`. A atribuição do papel global deve ser um procedimento de bootstrap controlado, fora do cadastro comum.
- **Tabelas operacionais com `organization_id`:** manter filtro por `fn_current_org()` para operações municipais. Não conceder ao Master escrita operacional global. Para indicadores globais, preferir funções agregadas que não exponham dados pessoais desnecessários.
- **Tabelas filhas sem `organization_id`** (por exemplo, endereços, eventos e resultados): verificar a organização pelo registro pai em cada policy. Não criar policies amplas com `USING (true)`.
- Revisar as policies de `audit_logs`, `notifications`, `import_batches`, `appointments`, `visits` e demais tabelas do schema completo.

Separar leitura global de organizações e indicadores de qualquer acesso operacional municipal. O Master não deve utilizar as telas de operação de uma prefeitura.

## 5. Funções privilegiadas

Revisar cada função `SECURITY DEFINER` individualmente. Não converter todas em lote para `SECURITY INVOKER`, pois helpers existentes podem depender desse modelo para evitar recursão de RLS.

Corrigir a exposição identificada pelo advisor: revogar execução direta de `public.rls_auto_enable()` de `PUBLIC`, `anon` e `authenticated`. A função de event trigger não precisa ser chamada diretamente por usuários da aplicação.

## 6. Fluxo seguro de criação

- **Administrador municipal:** só pode criar usuários na organização retornada por `fn_current_org()`. O payload não recebe `organization_id` e não oferece papel `super_admin`.
- **Super Admin:** o servidor valida `fn_is_super_admin()` usando a sessão autenticada; só depois utiliza a chave de serviço para criar organização e primeiro usuário `admin`.
- A chave `service_role` nunca pode ser entregue ao navegador.
- Se a criação da organização, perfil ou papel falhar, remover os recursos parciais criados pela operação, registrar a falha e não deixar usuário órfão.
- Desabilitar signup público que atribua automaticamente novos usuários à organização existente.

## 7. Bootstrap e homologação obrigatória

1. Aplicar o schema e as policies em ambiente de desenvolvimento pelo fluxo gerenciado do projeto.
2. Provisionar o primeiro `super_admin` por procedimento administrativo controlado, com perfil ativo e `organization_id = NULL`. Não criar bootstrap público.
3. Confirmar que o painel Master lista organizações e cria uma organização com seu primeiro administrador municipal.
4. Confirmar que o administrador municipal só lista e gerencia usuários da própria organização.
5. Testar duas organizações com tentativas de leitura, inserção, atualização e exclusão cruzadas, incluindo as tabelas filhas.
6. Confirmar que um usuário municipal não consegue listar, editar, suspender ou criar outra organização.
7. Confirmar que um usuário municipal não consegue atribuir `super_admin`, mudar o próprio `organization_id` ou ativar o próprio perfil.
8. Confirmar que o Super Admin não entra nas telas operacionais municipais e que login/logout redirecionam para a área correta.
9. Rodar os advisors de segurança e analisar individualmente os alertas residuais de `SECURITY DEFINER`.
10. Confirmar que operações offline ficam vinculadas ao usuário e à organização e que filas antigas sem vínculo não são sincronizadas automaticamente.
11. Somente após homologar, aplicar ao banco de produção.


## 8. Execução aplicada e estado real (18/12/2026)

As migrations foram aplicadas ao Supabase externo, em etapas aditivas e sem editar os diretórios de migration do repositório:

1. `cadvisita_saas_01_add_super_admin_role` — adiciona `super_admin` ao enum existente.
2. `cadvisita_saas_02_organization_slug_status` — adiciona `slug` e `status`; a organização Terra Santa mantém o UUID original e recebeu o slug `terra-santa-semas`.
3. `cadvisita_saas_03_tenant_guard_functions` — ajusta o perfil automático, cria a autorização global e valida vínculos entre registros operacionais.
4. `cadvisita_saas_04_rls_roles_audit_and_profile_guards` — restringe organizações, papéis, perfis, auditoria e geração de notificações.
5. `cadvisita_saas_05_revoke_bypass_rls_table_privileges` — remove `TRUNCATE`, `REFERENCES` e `TRIGGER` de `anon` e `authenticated`, além de revogar privilégios de `anon`.
6. `cadvisita_saas_06_safe_default_function_privileges` — revoga o EXECUTE público padrão para funções futuras criadas por `postgres`.
7. `cadvisita_saas_07_child_author_organization_guards` — valida também autoria e organização em endereços e resultados de visita.
8. `cadvisita_saas_08_allow_own_suspended_org_identity` — permite que o usuário veja somente a identificação de sua própria organização suspensa para exibir a mensagem de bloqueio; as operações continuam negadas por `fn_current_org()`.

**Contagens verificadas após as alterações:** 1 organização, 0 perfis, 0 papéis, 3 anos de referência, 35 opções de configuração e 39 registros de auditoria. Nenhum registro de referência ou auditoria foi apagado. A organização original mantém nome, sigla, município, UF e UUID.

**Bootstrap global ainda pendente:** nenhuma conta `super_admin` foi criada. O provisionamento deve ocorrer somente após identificar o usuário autorizado no Supabase Auth. O usuário precisa possuir um perfil recém-criado, inativo, sem organização e sem papéis. No SQL Editor, executar com o UUID de Auth confirmado e somente após conferir que ainda não existe `super_admin`:

```sql
DO $$
DECLARE
  v_user_id uuid := 'SUBSTITUIR_PELO_UUID_AUTH_CONFIRMADO';
BEGIN
  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'super_admin') THEN
    RAISE EXCEPTION 'Já existe um Super Administrador cadastrado.';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_user_id
      AND organization_id IS NULL
      AND active = false
  ) THEN
    RAISE EXCEPTION 'O usuário deve possuir perfil pendente, inativo e sem organização.';
  END IF;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = v_user_id) THEN
    RAISE EXCEPTION 'O usuário já possui papel atribuído.';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_user_id, 'super_admin');

  UPDATE public.profiles
  SET active = true, organization_id = NULL
  WHERE id = v_user_id;
END
$$;
```

Não executar esse bloco com um UUID não verificado. A conta inicial não foi provisionada durante esta implementação.

## 9. Validação que ainda depende de uma segunda organização

O projeto Lovable informa o preview como pronto e sincronizado com o último commit. Entretanto, como ainda há somente uma organização e nenhum perfil/usuário, os testes reais de isolamento A/B, login de Super Admin, criação do primeiro administrador e suspensão/reativação com sessões reais **não foram executados**. A matriz da seção 7 deve ser rodada em ambiente de homologação após o bootstrap controlado e a criação de uma organização de teste. Os testes automatizados de código também precisam ser executados em um runner com Bun/Node; não há execução CI reportada para o commit atual.


## 10. Controles operacionais antes de produção

- Desabilitar o auto cadastro público de usuários nas configurações de Auth do Supabase externo. A aplicação não expõe mais o formulário de cadastro; o trigger cria por segurança um perfil inativo, sem organização e sem papel caso algum cadastro direto ainda seja tentado. Esse perfil não deve receber acesso.
- Confirmar que a variável de ambiente de chave de serviço permanece somente no servidor e nunca está exposta em bundle/client.
- Testar a troca entre duas sessões no mesmo navegador. O cache IndexedDB agora é restaurado somente após carregar a sessão e o perfil e o buster inclui usuário, organização, papel e status da organização.
- A fila offline identifica usuário e organização; filas antigas sem vínculo permanecem no armazenamento local, sem sincronização automática para uma sessão diferente.
- A criação do primeiro usuário municipal e a criação de novas organizações ativam o perfil somente depois que o papel administrativo foi gravado com sucesso.
- O histórico da organização e os eventos de auditoria de criação/edição/suspensão devem ser conferidos com o usuário executor. As ações Master de organização usam a sessão autenticada para preservar o ator da auditoria.


## 12. Migrações adicionais de isolamento, desempenho e auditoria (18/12/2026)

9. `cadvisita_saas_09_make_role_helper_invoker` — alterou `fn_has_role()` para `SECURITY INVOKER`, mantendo a consulta restrita ao `auth.uid()`.
10. `cadvisita_saas_10_optimize_rls_policy_evaluation` — substituiu policies de gestão `FOR ALL` por políticas separadas de INSERT/UPDATE/DELETE, evitando duplicidade na leitura; também otimizou a avaliação de sessão nas policies de perfil e notificações.
11. `cadvisita_saas_11_mark_reference_catalog_template` — adicionou `organizations.is_template` e marcou a organização original como modelo, com índice único parcial para permitir apenas uma organização-modelo.
12. `cadvisita_saas_12_prevent_super_admin_tenant_scope` — impede que qualquer perfil com papel `super_admin` receba escopo operacional municipal, mesmo diante de um vínculo de organização inconsistente.
13. `cadvisita_saas_13_superadmin_global_audit_visibility` — permite ao Super Admin consultar eventos globais sem organização e eventos de gestão de organizações; auditores municipais continuam limitados ao próprio `organization_id`.

A trilha de auditoria registrou eventos automáticos de DDL das organizações; nenhuma tabela de dados ou referência foi truncada ou apagada. Após a otimização, os advisors não apontam mais policies de leitura sobrepostas nem reavaliação por linha de `auth.uid()` nas policies ajustadas. Permanecem avisos de `SECURITY DEFINER` para funções que continuam expostas intencionalmente por dependência de RLS/RPC; `fn_has_role()` deixou de ser uma delas. Índices sem uso foram preservados porque a base ainda não tem carga operacional suficiente para medir sua utilização em produção.


14. `cadvisita_saas_14_protect_org_slug_and_template_columns` — revogou INSERT/UPDATE de tabela inteira para `authenticated` e concedeu somente INSERT dos campos do formulário de nova organização e UPDATE dos campos institucionais/status. `slug` e `is_template` não podem ser alterados pelo cliente, nem mesmo pelo Super Admin via API. A coluna `is_template` é gerida por procedimento SQL administrativo; o client não pode trocar a organização-modelo.

**Contagens após a etapa de proteção de colunas:** 1 organização, 0 perfis, 0 papéis, 3 exercícios, 35 opções de catálogo e 40 registros de auditoria. O crescimento da auditoria acompanha as alterações institucionais/DDL; nenhum dado de negócio foi apagado.


15. `cadvisita_saas_15_child_audit_actor_tenant_guards` — valida que o criador de cada lote de importação pertence à organização indicada e que o autor de cada evento de caso pertence à organização do caso relacionado.

O estado atual confirmado após as migrations é: 1 organização (Terra Santa, ativa e marcada como modelo), 0 perfis, 0 papéis, 3 exercícios de referência, 35 opções e 40 registros de auditoria. Não houve exclusão de dados de negócio.


## 13. Indicadores globais do Master (18/12/2026)

16. `cadvisita_saas_16_master_metrics_server_only` — cria `fn_master_metrics()`, que retorna somente contagens agregadas por organização (usuários, usuários ativos, cidadãos ativos, casos não excluídos e visitas com status `realizado`). A função não retorna nomes de pessoas, documentos ou registros individuais. A execução direta foi revogada de `PUBLIC`, `anon` e `authenticated`, sendo concedida somente a `service_role`.

O servidor da aplicação valida primeiro a sessão chamadora com `fn_is_super_admin()`; somente após autorização usa a chave de serviço, exclusivamente no backend, para consultar a função agregada. O navegador nunca recebe a chave de serviço e não chama `fn_master_metrics()` diretamente. O Painel Master apresenta os totais gerais sem liberar acesso às tabelas operacionais dos municípios.

A migration foi aplicada ao Supabase externo. A verificação de autorização por usuário real e a conferência visual dos indicadores ainda dependem do bootstrap do primeiro Super Admin.


17. `cadvisita_saas_17_count_actual_visits_in_master_metrics` — ajusta o indicador "Visitas realizadas" para contar registros em `public.visits` com `status = 'realizado'`, em vez de inferir a realização pelo status do caso. Mantém o retorno somente agregado e as mesmas restrições de execução: apenas `service_role`.

O painel mostra os indicadores globais e o resumo de usuários, cidadãos, casos e visitas por organização. O rollback do provisionamento também foi reforçado: exclusão do usuário Auth (com cascata para perfil e papel) e exclusão da organização (com cascata para catálogos copiados), com alerta explícito quando a reversão automática falha.


## 14. Reforço de integridade de perfis, notificações e importações (18/12/2026)

18. `cadvisita_saas_18_harden_profile_notification_and_legacy_scope` — reforça o trigger de proteção de perfis para impedir alteração do UUID e mudanças administrativas de acesso pelo próprio usuário; restringe privilégios de UPDATE por coluna em `profiles` e `user_roles`; limita UPDATE de notificações ao campo `read_at`, preservando a leitura própria e a gestão da própria organização; e altera a unicidade do identificador legado de casos para ser composta por organização + tipo de caso + identificador legado.

A migration foi aplicada com sucesso no projeto Supabase VISITA. A verificação confirmou que `profiles.id` e `profiles.organization_id` não aceitam UPDATE por authenticated; `user_roles.user_id` não aceita UPDATE; notificações permitem atualizar `read_at`, mas não seu conteúdo. A policy `notifications_update` preserva apenas o escopo da própria organização. O teste A/B foi executado com duas organizações e dois usuários temporários dentro de uma transação revertida: o usuário A visualizou somente o próprio cidadão, perfil e notificações, e não visualizou os registros do tenant B. Nenhum dado de teste permaneceu no banco.

## 15. Bootstrap inicial do Master Global

O bootstrap inicial está registrado no banco: existe exatamente uma conta Super Admin, com perfil ativo, sem organização e vinculada a uma conta Auth. A função `fn_is_super_admin()` reconheceu essa sessão simulada de forma positiva, e `fn_current_org()` retornou NULL para ela. Isso valida o estado do banco e a regra de autorização, mas não substitui o teste de login com as credenciais do titular. Não repetir o procedimento SQL da seção 8 enquanto esse registro existir.

Próximas verificações do titular da conta:
1. Entrar pela tela normal de login com as credenciais já provisionadas.
2. Confirmar que o redirecionamento abre `/admin`.
3. Confirmar que a listagem de organizações e os indicadores carregam.
4. Confirmar que as rotas operacionais municipais redirecionam para fora do Master.
5. Guardar as credenciais fora do repositório e habilitar MFA no provedor de identidade quando disponível.

Não inserir senha, token, service-role key, UUID inventado ou dado pessoal de administrador em commit, log ou arquivo de configuração versionado.


## 16. Validação automatizada do repositório

A execução do CI em 18/12/2026 confirmou que o TypeScript compila e os 20 testes unitários existentes passam após corrigir o mock de sessão/organização do teste de edição de cidadão. O lint global do repositório permanece com milhares de avisos de formatação Prettier preexistentes, distribuídos em arquivos fora do escopo desta etapa; por isso, ele não é usado como gate desta preparação para evitar uma reformatação ampla e arriscada. O CI mantém TypeScript, testes unitários e build de produção como verificações obrigatórias. O resultado do build da última execução ainda deve ser confirmado.
