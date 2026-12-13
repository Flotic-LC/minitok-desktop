Get-CimInstance Win32_Process -Filter "Name='electron.exe'" | ForEach-Object {
  $cmd = $_.CommandLine
  if ($null -eq $cmd) { $cmd = '' }
  if ($cmd.Length -gt 180) { $cmd = $cmd.Substring(0, 180) }
  Write-Output ("PID={0} CMD={1}" -f $_.ProcessId, $cmd)
}
