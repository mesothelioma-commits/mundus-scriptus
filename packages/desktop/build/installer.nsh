; Custom NSIS hooks for the Mundus Scriptus installer (electron-builder includes this file).
;
; Before any files are copied, Setup removes copies that would otherwise be left behind:
;   - Worldbuilder, the app's old name, installed for this user or for all users. It has a
;     different install identity (appId app.worldbuilder.desktop), so electron-builder's own
;     "remove the old version" step doesn't know about it.
;   - An older Mundus Scriptus installed for all users when this install is "Only for me".
;     electron-builder already removes older copies in every other combination.
;
; It runs from customCheckAppRunning because that is the first step of the install section,
; after the user has chosen the install mode and clicked Install, and before files are copied.
; Worlds (in Documents) and app settings (in AppData) are never touched: old uninstallers run
; with /KEEP_APP_DATA, and Mundus Scriptus brings Worldbuilder's settings and worlds across
; itself the first time it starts.

; Defining customCheckAppRunning makes electron-builder skip loading what its own check needs.
!include "getProcessInfo.nsh"
Var pid

!macro customCheckAppRunning
  ; Keep electron-builder's own "close Mundus Scriptus first" check.
  !insertmacro IS_POWERSHELL_AVAILABLE
  !insertmacro _CHECK_APP_RUNNING

  !ifndef BUILD_UNINSTALLER
    Call wbRemoveWorldbuilder
    ${if} $installMode == "CurrentUser"
      Call wbRemovePerMachineCopy
    ${endif}
  !endif
!macroend

!ifndef BUILD_UNINSTALLER
!include "LogicLib.nsh"

; This file is included before electron-builder's own templates, so build the registry paths
; from the defines it passes on the command line instead of its later !defines.
!define WB_UNINSTALL_ROOT "Software\Microsoft\Windows\CurrentVersion\Uninstall"
!define WB_UNINSTALL_KEY "${WB_UNINSTALL_ROOT}\${UNINSTALL_APP_KEY}"
!define WB_INSTALL_KEY "Software\${APP_GUID}"
; electron-builder's GUID for appId app.worldbuilder.desktop (UUID v5 in its namespace).
!define WB_OLD_GUID "fc436fd5-0443-5495-ab5d-6306b2a2e452"
!define WB_OLD_UNINSTALL_KEY "${WB_UNINSTALL_ROOT}\${WB_OLD_GUID}"
!define WB_OLD_INSTALL_KEY "Software\${WB_OLD_GUID}"

Var wbOldNoticeShown

; Split an UninstallString ('"C:\...\Uninstall X.exe" /allusers') into the uninstaller path
; ($R1) and its install folder ($R2, from InstallLocation if the caller found one there).
; In: $R0 = UninstallString, $R2 = InstallLocation or "".
Function wbParseUninstaller
  StrCpy $R1 $R0 1
  ${if} $R1 == '"'
    StrCpy $R1 $R0 "" 1
    StrCpy $R5 0
    ${do}
      StrCpy $R6 $R1 1 $R5
      ${if} $R6 == '"'
      ${orIf} $R6 == ""
        ${break}
      ${endif}
      IntOp $R5 $R5 + 1
    ${loop}
    StrCpy $R1 $R1 $R5
  ${else}
    StrCpy $R1 $R0
  ${endif}

  ${if} $R2 == ""
    StrLen $R5 $R1
    ${do}
      IntOp $R5 $R5 - 1
      StrCpy $R6 $R1 1 $R5
      ${if} $R6 == "\"
      ${orIf} $R5 <= 0
        ${break}
      ${endif}
    ${loop}
    StrCpy $R2 $R1 $R5
  ${endif}
FunctionEnd

; Run the uninstaller $R1 for the folder $R2 silently, from a copy outside that folder and in
; place (_?=) so Setup can wait for it. $R7 = extra arguments, $R8 = "runas" to elevate.
Function wbRunUninstaller
  InitPluginsDir
  StrCpy $R4 "$PLUGINSDIR\old-uninstaller.exe"
  Delete "$R4"
  CopyFiles /SILENT "$R1" "$R4"
  ${ifNot} ${FileExists} "$R4"
    StrCpy $R4 "$R1"
  ${endif}
  ${if} $R8 == "runas"
    ExecShellWait "runas" "$R4" '/S /KEEP_APP_DATA $R7 _?=$R2' SW_HIDE
  ${else}
    ExecWait '"$R4" /S /KEEP_APP_DATA $R7 _?=$R2'
  ${endif}
FunctionEnd

; Wait until Worldbuilder isn't running, so its uninstaller can remove its files.
; Keeps $R0/$R1: callers hold the uninstaller's path in them.
Function wbWaitForWorldbuilderToClose
  Push $R0
  Push $R1
  ${do}
    ; CSV output starts with a quote only when a matching process was found ("INFO: ..." if not).
    nsExec::ExecToStack '"$SYSDIR\tasklist.exe" /FI "IMAGENAME eq Worldbuilder.exe" /FO CSV /NH'
    Pop $R0 ; exit code
    Pop $R1 ; output
    StrCpy $R1 $R1 1
    ${if} $R1 != '"'
      ${break}
    ${endif}
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION \
      "Worldbuilder is open. Close it, then click Retry.$\r$\n$\r$\n(Mundus Scriptus is its new name; your worlds are kept.)" \
      /SD IDCANCEL IDRETRY wbRetry
    Quit
    wbRetry:
  ${loop}
  Pop $R1
  Pop $R0
FunctionEnd

Function wbOldNotice
  ${if} $wbOldNoticeShown != "1"
    StrCpy $wbOldNoticeShown "1"
    MessageBox MB_OK|MB_ICONINFORMATION \
      "Worldbuilder (the old name of this app) will be removed so you don't have two copies.$\r$\n$\r$\nYour worlds and settings are kept: Mundus Scriptus brings them across when it first starts." \
      /SD IDOK
    Call wbWaitForWorldbuilderToClose
  ${endif}
FunctionEnd

; Remove Worldbuilder, installed for this user and/or for all users.
Function wbRemoveWorldbuilder
  ; For this user: no elevation needed.
  ReadRegStr $R0 HKCU "${WB_OLD_UNINSTALL_KEY}" UninstallString
  ${if} $R0 != ""
    ReadRegStr $R3 HKCU "${WB_OLD_UNINSTALL_KEY}" DisplayVersion
    ReadRegStr $R2 HKCU "${WB_OLD_INSTALL_KEY}" InstallLocation
    Call wbParseUninstaller
    ${if} ${FileExists} "$R1"
      Call wbOldNotice
      DetailPrint "Removing Worldbuilder $R3..."
      StrCpy $R7 "/currentuser"
      StrCpy $R8 ""
      Call wbRunUninstaller
      ReadRegStr $R0 HKCU "${WB_OLD_UNINSTALL_KEY}" UninstallString
      ${if} $R0 != ""
        MessageBox MB_OK|MB_ICONEXCLAMATION \
          "Worldbuilder $R3 could not be removed. Setup will continue; you can remove it later from Settings > Apps." \
          /SD IDOK
      ${else}
        RMDir "$R2"
      ${endif}
    ${endif}
  ${endif}

  ; For all users: Windows asks for permission.
  ReadRegStr $R0 HKLM "${WB_OLD_UNINSTALL_KEY}" UninstallString
  ${if} $R0 != ""
    ReadRegStr $R3 HKLM "${WB_OLD_UNINSTALL_KEY}" DisplayVersion
    ReadRegStr $R2 HKLM "${WB_OLD_INSTALL_KEY}" InstallLocation
    Call wbParseUninstaller
    ${if} ${FileExists} "$R1"
      Call wbOldNotice
      DetailPrint "Removing Worldbuilder $R3 installed for all users..."
      StrCpy $R7 "/allusers"
      StrCpy $R8 "runas"
      Call wbRunUninstaller
      ReadRegStr $R0 HKLM "${WB_OLD_UNINSTALL_KEY}" UninstallString
      ${if} $R0 != ""
        MessageBox MB_OK|MB_ICONEXCLAMATION \
          "Worldbuilder $R3 (installed for all users) could not be removed. Setup will continue; you can remove it later from Settings > Apps." \
          /SD IDOK
      ${else}
        RMDir "$R2"
      ${endif}
    ${endif}
  ${endif}
FunctionEnd

; An "Only for me" install over an older all-users Mundus Scriptus.
Function wbRemovePerMachineCopy
  ReadRegStr $R0 HKLM "${WB_UNINSTALL_KEY}" UninstallString
  ${if} $R0 == ""
    Return
  ${endif}
  ReadRegStr $R3 HKLM "${WB_UNINSTALL_KEY}" DisplayVersion
  ReadRegStr $R2 HKLM "${WB_INSTALL_KEY}" InstallLocation
  Call wbParseUninstaller
  ${ifNot} ${FileExists} "$R1"
    Return
  ${endif}

  DetailPrint "Removing Mundus Scriptus $R3 installed for all users..."
  MessageBox MB_OKCANCEL|MB_ICONINFORMATION \
    "Mundus Scriptus $R3 is installed for all users of this computer. It will be removed first, so you don't end up with two copies.$\r$\n$\r$\nWindows will ask for permission. Your worlds and settings are kept." \
    /SD IDOK IDOK wbDoRemove
  Return

  wbDoRemove:
  StrCpy $R7 "/allusers"
  StrCpy $R8 "runas"
  Call wbRunUninstaller

  ; The uninstaller deletes its registry key on success; if it is still there, it didn't run.
  ReadRegStr $R0 HKLM "${WB_UNINSTALL_KEY}" UninstallString
  ${if} $R0 != ""
    MessageBox MB_OK|MB_ICONEXCLAMATION \
      "The all-users copy of Mundus Scriptus $R3 could not be removed. Setup will continue; you can remove the old copy later from Settings > Apps." \
      /SD IDOK
  ${else}
    ; Running in place leaves the old folder behind if it is empty; tidy it.
    RMDir "$R2"
  ${endif}
FunctionEnd
!endif
