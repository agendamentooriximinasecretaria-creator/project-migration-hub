# CADvisita.app — contrato de schema SaaS multi-organização

> **Estado:** especificação para aplicação pelo fluxo de banco gerenciado do projeto. Nenhuma migration foi criada ou executada neste trabalho. O `AGENTS.md` reserva alterações em `supabase/migrations/` e `drizzle/` ao Lovable.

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
