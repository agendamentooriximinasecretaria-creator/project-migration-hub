# Histórico de migrations — CADvisita.app

Fonte: conteúdo de `supabase_migrations.schema_migrations` recuperado do projeto Supabase `sgvibloxpterrlfyzist` em 18/12/2026.

Os dezoito arquivos `cadvisita_saas_01` a `cadvisita_saas_18` abaixo foram recuperados do campo `statements` do histórico remoto, preservando os identificadores de versão originais. Eles não foram reaplicados ao banco durante a recuperação.

## Sequência registrada

| Versão | Migration |
|---|---|
| `20261218115918` | `cadvisita_saas_01_add_super_admin_role` |
| `20261218120110` | `cadvisita_saas_02_organization_slug_status` |
| `20261218120353` | `cadvisita_saas_03_tenant_guard_functions` |
| `20261218120643` | `cadvisita_saas_04_rls_roles_audit_and_profile_guards` |
| `20261218121145` | `cadvisita_saas_05_revoke_bypass_rls_table_privileges` |
| `20261218121624` | `cadvisita_saas_06_safe_default_function_privileges` |
| `20261218122003` | `cadvisita_saas_07_child_author_organization_guards` |
| `20261218122450` | `cadvisita_saas_08_allow_own_suspended_org_identity` |
| `20261218123200` | `cadvisita_saas_09_make_role_helper_invoker` |
| `20261218123315` | `cadvisita_saas_10_optimize_rls_policy_evaluation` |
| `20261218123719` | `cadvisita_saas_11_mark_reference_catalog_template` |
| `20261218124148` | `cadvisita_saas_12_prevent_super_admin_tenant_scope` |
| `20261218124357` | `cadvisita_saas_13_superadmin_global_audit_visibility` |
| `20261218124516` | `cadvisita_saas_14_protect_org_slug_and_template_columns` |
| `20261218124619` | `cadvisita_saas_15_child_audit_actor_tenant_guards` |
| `20261218125356` | `cadvisita_saas_16_master_metrics_server_only` |
| `20261218125831` | `cadvisita_saas_17_count_actual_visits_in_master_metrics` |
| `20261218132507` | `cadvisita_saas_18_harden_profile_notification_and_legacy_scope` |
| `20261218141513` | `cadvisita_master_mfa_and_audited_user_provisioning` |

As duas migrations iniciais também estão versionadas em `supabase/migrations/` com seus identificadores UUID originais.

## Importante para novos ambientes

- A sequência local deve ser comparada com `supabase migration list` antes de qualquer `db push`.
- O banco já existente tem as versões acima aplicadas. Não reaplicar, resetar nem marcar versões manualmente.
- O histórico remoto guarda as instruções SQL, mas não as variáveis/segredos de Auth, SMTP, domínio, storage ou configurações do projeto.
- Esta recuperação é para reprodutibilidade e revisão. Não executa alterações no banco.
