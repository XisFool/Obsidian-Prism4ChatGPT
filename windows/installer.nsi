Unicode true
Name "ChatGPT + Prism (${PREVIEW})"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\PrismChatGPTWindows"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUninstDetails show
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "ChatGPT + Prism"
VIAddVersionKey "FileVersion" "${PREVIEW}"
VIAddVersionKey "FileDescription" "Prism for ChatGPT preview installer"
VIAddVersionKey "LegalCopyright" "Obsidian Prism (C) 2026 RMvdesi and contributors. See NOTICE."

!include "LogicLib.nsh"
!include "FileFunc.nsh"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PrismChatGPTWindows"

LicenseData "${PAYLOAD}\LICENSE.txt"
UninstallText "Prism settings and your Tavern lineup are kept. Quit and reopen ChatGPT normally to end the debug listener for the current ChatGPT process."
Page license
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Var TestProfile

Function .onInit
  SetShellVarContext current
  ${GetParameters} $0
  ${GetOptions} $0 "/ISOLATED=" $TestProfile
  ReadRegStr $1 HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $TestProfile != ""
    GetFullPathName $2 $INSTDIR
    ${If} $2 != ""
      StrCpy $INSTDIR $2
    ${EndIf}
    ${If} $INSTDIR == ""
    ${OrIf} $INSTDIR == "$LOCALAPPDATA\Programs\PrismChatGPTWindows"
    ${OrIf} $INSTDIR == $1
    ${OrIf} ${FileExists} "$INSTDIR\*.*"
      SetErrorLevel 2
      Abort "Use a dedicated, empty installation folder for the isolated copy."
    ${EndIf}
  ${ElseIf} $1 != ""
    StrCpy $INSTDIR $1
  ${EndIf}
FunctionEnd

Section
  ${If} ${FileExists} "$INSTDIR\Prism.Windows.exe"
    ClearErrors
    ExecWait '"$INSTDIR\Prism.Windows.exe" --stop' $0
    ${If} ${Errors}
    ${OrIf} $0 != 0
      SetErrorLevel 1
      Abort "Prism is still running. Close it and try again."
    ${EndIf}
  ${EndIf}
  SetOutPath "$INSTDIR"
  File "${PAYLOAD}\Prism.Windows.exe"
  File "${PAYLOAD}\LICENSE.txt"
  File "${PAYLOAD}\NOTICE"
  File "${PAYLOAD}\THIRD_PARTY_NOTICES.md"
  File "${PAYLOAD}\dotnet-LICENSE.txt"
  File "${PAYLOAD}\dotnet-ThirdPartyNotices.txt"
  File "${PAYLOAD}\Prism-Windows-Source.zip"
  File /r "${PAYLOAD}\marketplace"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ClearErrors
  ${If} $TestProfile != ""
    ExecWait '"$INSTDIR\Prism.Windows.exe" --install --isolated "$TestProfile"' $0
  ${Else}
    ExecWait '"$INSTDIR\Prism.Windows.exe" --install' $0
  ${EndIf}
  ${If} ${Errors}
  ${OrIf} $0 != 0
    SetErrorLevel 1
    Abort "Could not set up Prism Tavern and its launcher. See $INSTDIR\install-error.txt."
  ${EndIf}
  ${If} $TestProfile == ""
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "ChatGPT + Prism (Preview)"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${PREVIEW}"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
    WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  ${EndIf}
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  ${If} ${FileExists} "$INSTDIR\Prism.Windows.exe"
    ClearErrors
    ExecWait '"$INSTDIR\Prism.Windows.exe" --uninstall' $0
    ${If} ${Errors}
    ${OrIf} $0 != 0
      SetErrorLevel 1
      Abort "Could not remove Prism Tavern or the launcher. See $INSTDIR\install-error.txt."
    ${EndIf}
  ${EndIf}
  ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $0 == $INSTDIR
    DeleteRegKey HKCU "${UNINSTALL_KEY}"
  ${EndIf}
  Delete "$INSTDIR\Prism.Windows.exe"
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\NOTICE"
  Delete "$INSTDIR\THIRD_PARTY_NOTICES.md"
  Delete "$INSTDIR\dotnet-LICENSE.txt"
  Delete "$INSTDIR\dotnet-ThirdPartyNotices.txt"
  Delete "$INSTDIR\Prism-Windows-Source.zip"
  Delete "$INSTDIR\install-error.txt"
  Delete "$INSTDIR\prism-install.json.tmp"
  Delete "$INSTDIR\marketplace\.agents\plugins\marketplace.json"
  RMDir "$INSTDIR\marketplace\.agents\plugins"
  RMDir "$INSTDIR\marketplace\.agents"
  Delete "$INSTDIR\marketplace\plugins\prism\.codex-plugin\plugin.json"
  RMDir "$INSTDIR\marketplace\plugins\prism\.codex-plugin"
  Delete "$INSTDIR\marketplace\plugins\prism\plugin.json"
  Delete "$INSTDIR\marketplace\plugins\prism\mcp.json"
  Delete "$INSTDIR\marketplace\plugins\prism\dist\server.cjs"
  Delete "$INSTDIR\marketplace\plugins\prism\dist\tavern.html"
  Delete "$INSTDIR\marketplace\plugins\prism\dist\npm-notices.txt"
  RMDir "$INSTDIR\marketplace\plugins\prism\dist"
  Delete "$INSTDIR\marketplace\plugins\prism\runtime\node.exe"
  Delete "$INSTDIR\marketplace\plugins\prism\runtime\LICENSE"
  RMDir "$INSTDIR\marketplace\plugins\prism\runtime"
  RMDir "$INSTDIR\marketplace\plugins\prism"
  RMDir "$INSTDIR\marketplace\plugins"
  RMDir "$INSTDIR\marketplace"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
