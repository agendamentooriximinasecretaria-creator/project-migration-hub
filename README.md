# CADvisita.app

Sistema de gestão de visitas domiciliares e acompanhamento cadastral, migrado para TanStack Start e conectado a um projeto Supabase externo.

## Fonte oficial do código

O repositório GitHub e a branch `main` são a fonte oficial do código.

1. Inspecione a implementação atual e os testes antes de alterar.
2. Faça as alterações no código deste repositório, preservando o comportamento existente.
3. Valide TypeScript, testes e build pelo GitHub Actions.
4. Use o projeto Lovable conectado somente para visualizar a prévia sincronizada e homologar. Não edite o código pelo editor Lovable.
5. Publicação, domínio e configuração de produção são etapas separadas; um commit na `main` não deve ser tratado como publicação concluída.

## Desenvolvimento local

Requer Bun compatível com a versão usada pelo CI.

```sh
bun install --frozen-lockfile
bun run dev
```

Validações:

```sh
bunx tsc --noEmit
bun run test
bun run build
bun run verify:pwa
```

O passo `verify:pwa` confirma que o Service Worker foi criado no diretório público do build e que ele contém ao menos um arquivo estático do aplicativo no precache.

## Supabase e segredos

O banco conectado é externo e não deve ser recriado ou alterado casualmente. Alterações de schema, policies, funções, triggers, grants ou dados de produção exigem autorização explícita e reconciliação prévia do histórico remoto de migrations.

A chave publishable pode aparecer no cliente. A chave `SUPABASE_SERVICE_ROLE_KEY` é privilegiada e deve existir somente como segredo de runtime no servidor; nunca use o prefixo `VITE_` para ela e nunca a inclua no repositório.


## Configuração manual de produção
Consulte [docs/CONFIGURACAO_MANUAL_PRODUCAO.md](docs/CONFIGURACAO_MANUAL_PRODUCAO.md). Não coloque credenciais nem dados pessoais no repositório.
