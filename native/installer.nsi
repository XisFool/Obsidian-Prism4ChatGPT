Unicode true
Name "Prism for ChatGPT"
OutFile "${OUTPUT}"
InstallDir "$LOCALAPPDATA\Programs\PrismNativeChatGPT"
RequestExecutionLevel user
SetCompressor /SOLID lzma
ShowInstDetails show
ShowUninstDetails show
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Prism for ChatGPT"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Prism for ChatGPT installer"
VIAddVersionKey "LegalCopyright" "Obsidian Prism (C) 2026 RMvdesi and contributors. See NOTICE."

!include "LogicLib.nsh"
!include "FileFunc.nsh"
!define UNINSTALL_KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PrismNativeChatGPT"

LicenseData "${PAYLOAD}\LICENSE.txt"
UninstallText "If you opened ChatGPT from Prism, fully quit ChatGPT and reopen it normally after uninstalling to turn off its debugging listener."
Page license
Page instfiles
UninstPage uninstConfirm
UninstPage instfiles

Var Isolated

Function .onInit
  SetShellVarContext current
  ${GetParameters} $0
  ClearErrors
  ${GetOptions} $0 "/ISOLATED" $1
  ${IfNot} ${Errors}
    StrCpy $Isolated 1
    GetFullPathName $1 $INSTDIR
    ${If} $1 != ""
      StrCpy $INSTDIR $1
    ${EndIf}
    ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
    ${If} $0 != ""
      GetFullPathName $1 $0
      ${If} $1 != ""
        StrCpy $0 $1
      ${EndIf}
    ${EndIf}
    ${If} $INSTDIR == "$LOCALAPPDATA\Programs\PrismNativeChatGPT"
    ${OrIf} $INSTDIR == $0
    ${OrIf} ${FileExists} "$INSTDIR\Prism.Native.exe"
    ${OrIf} ${FileExists} "$INSTDIR\Uninstall.exe"
      SetErrorLevel 2
      Abort
    ${EndIf}
  ${Else}
    ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
    ${If} $0 != ""
      StrCpy $INSTDIR $0
    ${EndIf}
  ${EndIf}
FunctionEnd

!macro StopPrism
  ${If} ${FileExists} "$INSTDIR\Prism.Native.exe"
    ClearErrors
    ExecWait '"$INSTDIR\Prism.Native.exe" --stop' $0
    ${If} ${Errors}
    ${OrIf} $0 != 0
      SetErrorLevel 1
      Abort "Could not stop the installed Prism background process."
    ${EndIf}
  ${EndIf}
!macroend

Section
  !insertmacro StopPrism
  SetOutPath "$INSTDIR"
  File "${PAYLOAD}\Prism.Native.exe"
  File "${PAYLOAD}\LICENSE.txt"
  File "${PAYLOAD}\NOTICE"
  File "${PAYLOAD}\THIRD_PARTY_NOTICES.md"
  File "${PAYLOAD}\dotnet-LICENSE.txt"
  File "${PAYLOAD}\dotnet-ThirdPartyNotices.txt"
  File "${PAYLOAD}\Prism-Native-Source.zip"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} $Isolated != 1
    CreateShortCut "$SMPROGRAMS\Prism for ChatGPT.lnk" "$INSTDIR\Prism.Native.exe"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayName" "Prism for ChatGPT"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "DisplayVersion" "${VERSION}"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "InstallLocation" "$INSTDIR"
    WriteRegStr HKCU "${UNINSTALL_KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
    WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoModify" 1
    WriteRegDWORD HKCU "${UNINSTALL_KEY}" "NoRepair" 1
  ${EndIf}
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  !insertmacro StopPrism
  StrCpy $1 0
  ${Do}
    Delete "$INSTDIR\Prism.Native.exe"
    ${IfNot} ${FileExists} "$INSTDIR\Prism.Native.exe"
      ${ExitDo}
    ${EndIf}
    IntOp $1 $1 + 1
    ${If} $1 >= 30
      SetErrorLevel 1
      Abort "Windows is still holding the Prism executable. Try uninstalling again."
    ${EndIf}
    Sleep 100
  ${Loop}
  ReadRegStr $0 HKCU "${UNINSTALL_KEY}" "InstallLocation"
  ${If} $0 == $INSTDIR
    Delete "$SMPROGRAMS\Prism for ChatGPT.lnk"
    DeleteRegKey HKCU "${UNINSTALL_KEY}"
  ${EndIf}
  Delete "$INSTDIR\LICENSE.txt"
  Delete "$INSTDIR\NOTICE"
  Delete "$INSTDIR\THIRD_PARTY_NOTICES.md"
  Delete "$INSTDIR\dotnet-LICENSE.txt"
  Delete "$INSTDIR\dotnet-ThirdPartyNotices.txt"
  Delete "$INSTDIR\Prism-Native-Source.zip"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
