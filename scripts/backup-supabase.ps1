$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($env:SUPABASE_DB_URL)) { throw 'Defina SUPABASE_DB_URL apenas nesta sessão do PowerShell; não grave no Git.' }
if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) { throw 'Instale PostgreSQL Client (pg_dump).' }
if (-not (Get-Command pg_restore -ErrorAction SilentlyContinue)) { throw 'Instale PostgreSQL Client (pg_restore).' }
$dir = if ($env:CADVISITA_BACKUP_DIR) { $env:CADVISITA_BACKUP_DIR } else { Join-Path (Get-Location) 'backups' }
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$stamp=(Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$file=Join-Path $dir "cadvisita-$stamp.dump"
if (Test-Path $file) { throw "Backup já existe: $file" }
& pg_dump --no-owner --no-acl --format=custom --file="$file" "$env:SUPABASE_DB_URL"
if ($LASTEXITCODE -ne 0) { Remove-Item -Force -ErrorAction SilentlyContinue $file; throw 'pg_dump falhou.' }
& pg_restore --list "$file" | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'pg_restore não conseguiu listar o backup.' }
Write-Host "Backup criado e validado estruturalmente: $file"
Write-Host 'Copie para armazenamento externo criptografado e registre a retenção.'
