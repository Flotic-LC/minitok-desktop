$paths = @(
  "C:\Users\J1\Documents\Qoder\2026-12-11\d0fbe53b\minitok-desktop\release\win-unpacked.tmp",
  "C:\Users\J1\Documents\Qoder\2026-12-11\d0fbe53b\minitok-desktop\release\win-unpacked"
)
foreach ($p in $paths) {
  Write-Output "=== try exclusive open of asar under $p ==="
  $asar = Join-Path $p "resources"
  Get-ChildItem $asar -Filter *.asar | ForEach-Object {
    try {
      $fs = [System.IO.File]::Open($_.FullName, 'Open', 'ReadWrite', 'None')
      $fs.Close()
      Write-Output ("FREE: " + $_.Name)
    } catch {
      Write-Output ("LOCKED: " + $_.Name)
    }
  }
}
Write-Output "=== services that commonly lock ==="
Get-Service | Where-Object { $_.Status -eq 'Running' -and $_.Name -match 'OneDrive|Search|Defender|Wesvc' } | Select-Object Name, Status | Format-Table -AutoSize
Write-Output "=== OneDrive process present? ==="
(Get-Process -Name OneDrive -ErrorAction SilentlyContinue | Measure-Object).Count
