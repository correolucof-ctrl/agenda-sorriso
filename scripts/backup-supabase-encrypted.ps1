<#
.SYNOPSIS
  Portable encrypted PostgreSQL backup (pg_dump + AES-256-GCM via Node.js crypto)
  for Agenda Sorriso (post-migration 0013). Works on Windows PowerShell 5.1+ and pwsh.
.DESCRIPTION
  Prompts for the Supabase PostgreSQL connection URI and a backup passphrase (never stored
  in Git or printed), runs pg_dump in custom format, encrypts the dump to a portable .enc
  file outside the repository, writes a SHA-256 checksum, and removes the unencrypted dump.
.EXAMPLE
  .\scripts\backup-supabase-encrypted.ps1 -OutDir "$HOME\Backups\agenda-sorriso"
  .\scripts\backup-supabase-encrypted.ps1 -Decrypt -InputFile "$HOME\Backups\agenda-sorriso\arquivo.dump.enc"
#>
[CmdletBinding()]
param(
  [string]$OutDir = (Join-Path $HOME "Backups\agenda-sorriso"),
  [switch]$Decrypt,
  [string]$InputFile
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Resolve-PgTool {
  param([string]$Name)
  $cmd = Get-Command $Name -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $candidates = @(Get-ChildItem -Path "C:\Program Files\PostgreSQL\*\bin\$Name.exe" -ErrorAction SilentlyContinue |
    Sort-Object FullName -Descending)
  if ($candidates.Count -gt 0) { return $candidates[0].FullName }
  return $null
}

function Read-PlainSecret {
  param([string]$Prompt)
  $secure = Read-Host -Prompt $Prompt -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Invoke-NodeAesGcm {
  param(
    [ValidateSet("encrypt", "decrypt")]
    [string]$Mode,
    [string]$InPath,
    [string]$OutPath,
    [string]$Passphrase
  )
  $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCmd) { throw "Node.js não encontrado no PATH." }
  $cryptoScript = Join-Path $PSScriptRoot "backup-crypto.cjs"
  if (-not (Test-Path $cryptoScript)) { throw "Script auxiliar não encontrado: $cryptoScript" }

  $prevPass = $env:BACKUP_PASS
  try {
    $env:BACKUP_PASS = $Passphrase
    & $nodeCmd.Source $cryptoScript $Mode $InPath $OutPath
    if ($LASTEXITCODE -ne 0) { throw "Falha na operação criptográfica ($Mode)." }
  } finally {
    if ($null -eq $prevPass) { Remove-Item Env:BACKUP_PASS -ErrorAction SilentlyContinue }
    else { $env:BACKUP_PASS = $prevPass }
  }
}

if ($Decrypt) {
  if (-not $InputFile -or -not (Test-Path $InputFile)) {
    throw "Informe -InputFile apontando para um arquivo .enc existente."
  }
  $pass = Read-PlainSecret "Senha de descriptografia do backup"
  $restored = $InputFile -replace '\.enc$', '.restored.dump'
  Invoke-NodeAesGcm -Mode "decrypt" -InPath $InputFile -OutPath $restored -Passphrase $pass
  Write-Host "Backup descriptografado em: $restored"
  $pgRestore = Resolve-PgTool "pg_restore"
  if ($pgRestore) {
    Write-Host "Validando integridade com pg_restore --list..."
    $toc = @(& $pgRestore --list "$restored")
    if ($LASTEXITCODE -ne 0) { throw "pg_restore --list falhou com código $LASTEXITCODE." }
    Write-Host "Integridade OK ($($toc.Count) entradas no índice do dump)."
  } else {
    Write-Host "Valide com: pg_restore --list `"$restored`""
  }
  exit 0
}

$pgDump = Resolve-PgTool "pg_dump"
if (-not $pgDump) {
  throw "pg_dump não encontrado. Instale PostgreSQL command line tools antes de executar."
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$dbUrl = if ($env:SUPABASE_DB_URL) { $env:SUPABASE_DB_URL } else { Read-PlainSecret "URL PostgreSQL do Supabase (postgresql://...)" }
$pass1 = Read-PlainSecret "Defina uma senha forte para criptografar este backup (mín. 12 caracteres)"
$pass2 = Read-PlainSecret "Confirme a senha"
if ($pass1 -ne $pass2 -or $pass1.Length -lt 12) {
  throw "As senhas não conferem ou têm menos de 12 caracteres."
}

$stamp = Get-Date -Format "yyyy-MM-dd_HHmmss"
$tmpDump = Join-Path $OutDir "agenda-sorriso_$stamp.dump"
$encFile = Join-Path $OutDir "agenda-sorriso_$stamp.dump.enc"

try {
  Write-Host "Executando pg_dump (formato custom)..."
  & $pgDump --format=custom --no-owner --no-privileges --file="$tmpDump" "$dbUrl"
  if ($LASTEXITCODE -ne 0) { throw "pg_dump falhou com código $LASTEXITCODE." }

  Write-Host "Criptografando dump com AES-256-GCM..."
  Invoke-NodeAesGcm -Mode "encrypt" -InPath $tmpDump -OutPath $encFile -Passphrase $pass1

  $hash = (Get-FileHash -Algorithm SHA256 -Path $encFile).Hash
  Set-Content -Path "$encFile.sha256" -Value "$hash  $(Split-Path -Leaf $encFile)"
  Write-Host "Backup cifrado (AES-256-GCM portátil) salvo em: $encFile"
  Write-Host "SHA-256 salvo em: $encFile.sha256"
  Write-Host "Copie ambos os arquivos para uma nuvem privada e guarde a senha em gerenciador seguro."
} finally {
  if (Test-Path $tmpDump) { Remove-Item -Force $tmpDump }
}
