Get-CimInstance Win32_Process -Filter "Name='electron.exe'" | ForEach-Object {
  $cl = $_.CommandLine
  if ($null -ne $cl -and $cl.Length -gt 160) { $cl = $cl.Substring(0, 160) }
  Write-Output ("{0} :: {1}" -f $_.ProcessId, $cl)
}
