const { execSync } = require('child_process');
const out = execSync(
  'powershell -NoProfile -Command "Get-Process minitok -ErrorAction SilentlyContinue | Select-Object Id,MainWindowTitle,MainWindowHandle,Responding | Format-List"',
  { encoding: 'utf8' }
);
console.log(out);
