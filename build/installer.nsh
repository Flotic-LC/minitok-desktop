!macro customInstall
  CreateDirectory "$LOCALAPPDATA\minitok\minitok Launcher"
  WriteINIStr "$LOCALAPPDATA\minitok\minitok Launcher\state.ini" "launcher" "schemaVersion" "3"
  WriteINIStr "$LOCALAPPDATA\minitok\minitok Launcher\state.ini" "launcher" "status" "healthy"
  WriteINIStr "$LOCALAPPDATA\minitok\minitok Launcher\state.ini" "launcher" "installDir" "$INSTDIR"
  WriteINIStr "$LOCALAPPDATA\minitok\minitok Launcher\state.ini" "launcher" "appExecutable" "minitok.exe"
  WriteINIStr "$LOCALAPPDATA\minitok\minitok Launcher\state.ini" "launcher" "targetVersion" "${version}"
  WriteINIStr "$LOCALAPPDATA\minitok\minitok Launcher\state.ini" "launcher" "updatedAt" "2026-12-16T13:00:00.000Z"
!macroend
