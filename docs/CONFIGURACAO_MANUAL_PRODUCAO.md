# CADvisita.app — configuração manual para produção

Estrutura preparada; valores e credenciais devem ser inseridos pelo responsável diretamente nos serviços. Não guarde senhas, tokens, connection strings ou dados pessoais neste repositório.

## 1. Segredos do runtime
No cofre privado do ambiente de hospedagem, configurar:
- SUPABASE_URL: URL do projeto.
- SUPABASE_SERVICE_ROLE_KEY: somente server-side; nunca VITE_* nem navegador.
O arquivo .env.example mostra os nomes. SUPABASE_DB_URL é somente para backup manual na sessão local do operador. Não inserir secrets neste arquivo.

## 2. Domínio e Auth
Após escolher domínio:
1. Configurar DNS e HTTPS.
2. Supabase → Authentication → URL Configuration.
3. Site URL = origem oficial HTTPS.
4. Redirect URLs explícitas para origem e /reset-password; evitar curingas amplos.
5. Testar confirmação de convite, login e recuperação no domínio real.
Domínio: __________ Site URL: __________ Redirect: __________ Data/testador: __________

## 3. SMTP
Supabase → Authentication → SMTP Settings: ativar provedor SMTP próprio, verificar domínio e SPF/DKIM.
Provedor: ______ Host: ______ Porta/TLS: ______ Usuário: ______ Remetente: ______
Senha somente no painel privado do provedor/Supabase, nunca no Git. Confirmar recebimento real de convite e recuperação; mail.send/HTTP 200 não prova entrega.
Convite recebido: [ ] Recuperação recebida: [ ] Data: ______

## 4. Primeiro acesso Master
Titular confirma convite, entra pelo domínio homologado e testa recuperação. TOTP é opcional; pode ser ativado voluntariamente e não bloqueia o acesso.
Convite confirmado: [ ] Primeiro login: [ ] Titular/data: ______ TOTP opcional: [ ] Ativado [ ] Não desejado

## 5. Backup/restauração
Scripts:
- Linux/macOS: scripts/backup-supabase.sh
- Windows: scripts/backup-supabase.ps1
Requer PostgreSQL Client (pg_dump/pg_restore). Connection string só na sessão local segura:
Linux/macOS:
    export SUPABASE_DB_URL='postgresql://...'
    export CADVISITA_BACKUP_DIR="$HOME/cadvisita-backups"
    bash scripts/backup-supabase.sh
    unset SUPABASE_DB_URL
PowerShell:
    $env:SUPABASE_DB_URL='postgresql://...'
    $env:CADVISITA_BACKUP_DIR="$HOME\cadvisita-backups"
    .\scripts\backup-supabase.ps1
    Remove-Item Env:SUPABASE_DB_URL
O script valida o formato com pg_restore --list, mas isso não substitui restauração real. Copiar para destino externo criptografado e testar restauração em projeto isolado, nunca sobre produção.
Frequência: ______ Destino criptografado: ______ Retenção: ______ Último backup: ______ Restauração isolada/data: ______

## 6. Importação
Modelos sem dados:
- docs/templates/INCLUSAO_TEMPLATE.csv
- docs/templates/ATUALIZACAO_TEMPLATE.csv
Preservar IDs legados. CSV UTF-8; enviar um arquivo por vez com INCLUSAO/ATUALIZACAO no nome. Excel usa abas Inclusao/Atualizacao. CPF/NIS/IDs como texto; datas AAAA-MM-DD. Importar primeiro em homologação, conferir amostras, duplicidades, totais e vínculos. Não publicar planilhas com dados pessoais.
Arquivos oficiais recebidos: [ ] Amostras conferidas: [ ] Homologação aprovada: [ ]

## 7. Homologação multi-organização/E2E
Em ambiente isolado com dados fictícios:
- [ ] Criar organizações e contas de teste A e B.
- [ ] A não pesquisa, lê, altera, exporta nem importa dados de B; testar o inverso.
- [ ] Testar suspensão/reativação de organização e usuário.
- [ ] Testar login, convite, recuperação e sessão expirada.
- [ ] Testar importação, PDF, Excel e relatórios.
- [ ] Testar fila offline, sincronização e falha de rede.
- [ ] Instalar PWA, fechar navegador e testar reabertura offline no dispositivo real.
Ambiente/responsável/data: ______________________

## 8. Offline e LGPD
Cache de consultas tem validade de até 7 dias. Fila offline não sincronizada persiste no dispositivo após logout para evitar perda; não possui criptografia de aplicação. Definir antes de uso em dispositivos compartilhados:
- Dispositivos permitidos e bloqueio automático: ______
- Retenção de cache e fila pendente: ______
- Responsável por revisão/descarte sem perder dados: ______
- Processo para perda/roubo do dispositivo: ______
- Retenção/acesso aos logs de auditoria: ______
- Encarregado/canal de titulares e resposta a incidentes: ______
Não descarte filas pendentes antes de aprovar e testar recuperação.

## 9. GitHub, monitoramento e governança
GitHub Settings → Rules/Rulesets:
- Alvo main; bloquear exclusão e force-push.
- Exigir check CI do job validate.
- Decidir bypass administrativo se mantiver commits diretos na main; não exigir PR sem adaptar o fluxo.
Regra/ID: ______ Check: ______ Data: ______
Escolher monitoramento e configurar alertas de login anormal, falha de backup, API/indisponibilidade e erros de sincronização. Provedor/destinatários/teste: ______
Formalizar finalidade, acesso, retenção, atendimento a titulares e resposta a incidentes.

## 10. Liberação final
- [ ] Master entrou.
- [ ] SMTP e entrega testados.
- [ ] Domínio/HTTPS/Auth redirects testados.
- [ ] Secrets server-side conferidos.
- [ ] Backup externo e restauração isolada comprovados.
- [ ] Importação oficial validada em homologação.
- [ ] Dois tenants persistentes homologados sem acesso cruzado.
- [ ] PWA/offline testado em dispositivo final.
- [ ] Regras LGPD/offline e alertas aprovados.
- [ ] Branch main protegida e CI obrigatório.
- [ ] Responsável autorizou publicação.

Preencher campos não significa concluir: registrar evidência e teste. TOTP é opcional.
