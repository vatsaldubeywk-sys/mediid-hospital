# Only run in a private terminal under the Windows user who provisioned the hosted demo.
$ErrorActionPreference='Stop'
$file = Join-Path $PSScriptRoot '..\.local\mediid-staff.dpapi'
$sealed = Get-Content -LiteralPath $file | ConvertTo-SecureString
$accounts = ([System.Net.NetworkCredential]::new('', $sealed).Password | ConvertFrom-Json)
$accounts.PSObject.Properties | ForEach-Object {
  [pscustomobject]@{Email=($_.Name+'@mediid.test'); Password=$_.Value}
} | Format-Table -AutoSize
