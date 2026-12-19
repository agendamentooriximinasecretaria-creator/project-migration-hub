# Subdomínios institucionais do CADvisita.app

## Estado da aplicação

O CADvisita resolve subdomínios no formato `<slug>.cadvisita.app`. Na tela de login, consulta a função pública `fn_get_public_organization_branding(slug)`, que retorna exclusivamente nome, sigla, cidade, UF e URL do logotipo de organizações ativas que não sejam modelos. Após a autenticação, o slug do perfil é comparado com o subdomínio solicitado; um usuário de outra organização não continua nesse endereço.

A resolução atual cobre subdomínios de `cadvisita.app`. Domínios personalizados (por exemplo, `sua-prefeitura.gov.br`) exigem cadastro/verificação de domínio e associação segura com a organização; não são ativados automaticamente por este código.

## Configuração na Vercel

1. No projeto Vercel que serve o CADvisita, abra **Settings → Domains**.
2. Adicione o domínio raiz `cadvisita.app` e o wildcard `*.cadvisita.app`.
3. Siga exatamente os registros e valores exibidos pela Vercel para este projeto. Não copie valores CNAME de outros projetos: os destinos podem variar.
4. Para certificados TLS de wildcard, a documentação da Vercel exige validação via DNS-01 e recomenda/ exige o uso dos nameservers da Vercel no domínio. Configure no registrador do domínio os nameservers exatos que a Vercel indicar.
5. Aguarde a verificação do domínio e a emissão do certificado wildcard. Valide os subdomínios de teste depois que o painel mostrar a configuração como válida.
6. Use a CLI atual, quando necessário, para verificar: `vercel domains verify cadvisita.app` e `vercel domains verify '*.cadvisita.app'`.

## DNS e operação

- A aplicação deve continuar sendo servida pelo mesmo projeto Vercel; o DNS wildcard não substitui o mapeamento de tenant no banco.
- O slug do subdomínio deve ser idêntico a `organizations.slug`, sem acentos ou pontos.
- Apenas organizações ativas e não-template recebem branding público.
- Uma organização suspensa não aparece como destino institucional ativo, mas seus usuários autenticados podem continuar entrando pelo endereço principal para consulta em modo somente leitura, conforme as regras de acesso.
- Teste domínio raiz, wildcard, TLS, login de tenant correto e tentativa de login de outro tenant antes da ativação pública.

## Referências oficiais

- Vercel, Domains: https://vercel.com/docs/domains/working-with-domains
- Vercel, Troubleshooting domains: https://vercel.com/docs/domains/troubleshooting
- Vercel CLI, domains verify: https://vercel.com/docs/cli/domains
