$targets = @(
  "C:\Users\J1\Documents\Qoder\2026-12-11\d0fbe53b\minitok-desktop\release\win-unpacked.tmp\resources\default_app.asar",
  "C:\Users\J1\Documents\Qoder\2026-12-11\d0fbe53b\minitok-desktop\release\win-unpacked\resources\app.asar"
)
foreach ($t in $targets) {
  Write-Output "=== $t ==="
  if (-not (Test-Path $t)) { Write-Output "NOT FOUND"; continue }
  $found = $false
  foreach ($proc in Get-Process) {
    try {
      foreach ($mod in $proc.Modules) {
        if ($mod.FileName -ieq $t) {
          Write-Output ("MODULE-HOLDER PID {0} {1}" -f $proc.Id, $proc.ProcessName)
          $found = $true
        }
      }
    } catch {}
    try {
      $cl = $proc.Path
      if ($null -ne $cl -and $cl -like "*minitok-desktop*") {
        Write-Output ("PATH-MATCH PID {0} {1} {2}" -f $proc.Id, $proc.ProcessName, $cl)
        $found = $true
      }
    } catch {}
  }
  if (-not $found) { Write-Output "no module/path holder found via Get-Process" }
}
Write-Output "=== openfiles test ==="
openfiles //query //v 2>&1 | Select-String -Pattern "minitok" | Select-Object -First 5
