<#
.SYNOPSIS
  Portable encrypted PostgreSQL backup (pg_dump + AES-256-GCM via .NET Rfc2898DeriveBytes)
  for Agenda Sorriso (post-migration 0013). Does NOT depend on Windows DPAPI CurrentUser.
.DESCRIPTION
  Prompts for the Supabase PostgreSQL connection URI and a backup passphrase (never stored
  in Git or printed), runs pg_dump in custom format, encrypts the dump to a portable .enc
  file outside the repository, writes a SHA-256 checksum, and removes the unencrypted dump.
.EXAMPLE
  .\scripts\backup-supabase-encrypted.ps1 -OutDir "$HOME\Backups\agenda-sorriso"
#>
[CmdletBinding()]
param(
  [string]$OutDir = (Join-Path $HOME "Backups\agenda-sorriso"),
  [switch]$Decrypt,
  [string]$InputFile
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

function Derive-Key {
  param([string]$Passphrase, [byte[]]$Salt)
  $kdf = [System.Security.Cryptography.Rfc2898DeriveBytes]::new(
    $Passphrase,
    $Salt,
    600000,
    [System.Security.Cryptography.HashAlgorithmName]::SHA256
  )
  try { return $kdf.GetBytes(32) } finally { $kdf.Dispose() }
}

function Read-PlainSecret {
  param([string]$Prompt)
  $secure = Read-Host -Prompt $Prompt -AsSecureString
  $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

if ($Decrypt) {
  if (-not $InputFile -or -not (Test-Path $InputFile)) {
    throw "Informe -InputFile apontando para um arquivo .enc existente."
  }
  $pass = Read-PlainSecret "Senha de descriptografia do backup"
  $raw = [System.IO.File]::ReadAllBytes($InputFile)
  if ($raw.Length -lt 44) { throw "Arquivo de backup inválido." }
  $salt = $raw[0..15]
  $nonce = $raw[16..27]
  $tag = $raw[28..43]
  $cipher = $raw[44..($raw.Length - 1)]
  $plain = New-Object byte[] $cipher.Length
  $key = Derive-Key -Passphrase $pass -Salt $salt
  $aes = [System.Security.Cryptography.AesGcm]::new($key, 16)
  try { $aes.Decrypt($nonce, $cipher, $tag, $plain) } finally { $aes.Dispose() }
  $restored = $InputFile -replace '\.enc$', '.restored.dump'
  [System.IO.File]::WriteAllBytes($restored, $plain)
  Write-Host "Backup descriptografado em: $restored"
  Write-Host "Valide com: pg_restore --list `"$restored`""
  exit 0
}

if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
  throw "pg_dump não encontrado no PATH. Instale PostgreSQL client tools antes de executar."
}

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$dbUrl = if ($env:SUPABASE_DB_URL) { $env:SUPABASE_DB_URL } else { Read-PlainSecret "URL PostgreSQL do Supabase (postgresql://...)" }
$pass1 = Read-PlainSecret "Defina uma senha forte para criptografar este backup"
$pass2 = Read-PlainSecret "Confirme a senha"
if ($pass1 -ne $pass2 -or $pass1.Length -lt 12) {
  throw "As senhas não conferem ou têm menos de 12 caracteres."
}

$stamp = Get-Date -Format "yyyy-MM-dd_HHmmss"
$tmpDump = Join-Path $OutDir "agenda-sorriso_$stamp.dump"
$encFile = Join-Path $OutDir "agenda-sorriso_$stamp.dump.enc"

try {
  Write-Host "Executando pg_dump (formato custom)..."
  & pg_dump --format=custom --no-owner --no-privileges --file="$tmpDump" "$dbUrl"
  if ($LASTEXITCODE -ne 0) { throw "pg_dump falhou com código $LASTEXITCODE." }

  $plain = [System.IO.File]::ReadAllBytes($tmpDump)
  $salt = New-Object byte[] 16
  $nonce = New-Object byte[] 12
  [System.Security.Cryptography.RandomNumberGenerator]::Fill($salt)
  [System.Security.Cryptography.RandomNumberGenerator]::Fill($nonce)
  $key = Derive-Key -Passphrase $pass1 -Salt $salt
  $cipher = New-Object byte[] $plain.Length
  $tag = New-Object byte[] 16
  $aes = [System.Security.Cryptography.AesGcm]::new($key, 16)
  try { $aes.Encrypt($nonce, $plain, $cipher, $tag) } finally { $aes.Dispose() }

  $ms = [System.IO.MemoryStream]::new()
  try {
    $ms.Write($salt, 0, $salt.Length)
    $ms.Write($nonce, 0, $nonce.Length)
    $ms.Write($tag, 0, $tag.Length)
    $ms.Write($cipher, 0, $cipher.Length)
    [System.IO.File]::WriteAllBytes($encFile, $ms.ToArray())
  } finally { $ms.Dispose() }

  $hash = (Get-FileHash -Algorithm SHA256 -Path $encFile).Hash
  Set-Content -Path "$encFile.sha256" -Value "$hash  $(Split-Path -Leaf $encFile)"
  Write-Host "Backup cifrado (AES-256-GCM portátil) salvo em: $encFile"
  Write-Host "SHA-256 salvo em: $encFile.sha256"
  Write-Host "Copie ambos os arquivos para uma nuvem privada e guarde a senha em gerenciador seguro."
} finally {
  if (Test-Path $tmpDump) { Remove-Item -Force $tmpDump }
}
