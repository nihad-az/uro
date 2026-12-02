; Uro's additions to Tauri's Windows installer (see bundle.windows.nsis.installerHooks in tauri.conf.json).
;
; 1. "Start Uro when Windows starts (in the tray)": the second checkbox on the last page, ticked by default.
;    It writes the "Uro" value in HKCU\...\Run, the same value Uro's Settings switch changes and Tauri's
;    uninstaller removes. Updates (quiet installs) never change it.
; 2. Moving over from the Electron version of Uro (0.11 and older): its data folder (%APPDATA%\Uro) is the
;    same one this version uses, so everything carries over. The old app is closed and uninstalled first,
;    with a copy of the data saved to Documents\Uro Backups beforehand and put back if anything removed it.
;
; This file is included near the top of Tauri's installer script, before most of it is defined, so all the
; work happens inside the macros below, which Tauri expands later at the right places.

Var UroOldDir ; folder of the old Electron Uro, empty if this computer doesn't have it

!macro NSIS_HOOK_PREINSTALL
  StrCpy $UroOldDir ""
  ; find the old Uro's uninstaller among this user's installed programs:
  ; its UninstallString is "C:\...\Uninstall Uro.exe" /currentuser (Tauri's own is uninstall.exe)
  StrCpy $R0 0
  uro_find_next:
    EnumRegKey $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    StrCmp $R1 "" uro_find_done
    IntOp $R0 $R0 + 1
    ReadRegStr $R2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "UninstallString"
    ${StrLoc} $R3 "$R2" "\Uninstall Uro.exe" ">"
    StrCmp $R3 "" uro_find_next
    StrCpy $R4 $R2 $R3 ; everything before "\Uninstall Uro.exe"
    StrCpy $R5 $R4 1
    StrCmp $R5 '"' 0 +2
      StrCpy $R4 $R4 "" 1 ; drop the opening quote
    IfFileExists "$R4\Uninstall Uro.exe" 0 uro_find_next
    StrCpy $UroOldDir $R4
  uro_find_done:

  ${If} $UroOldDir != ""
    DetailPrint "Moving over from the previous Uro. Your logs and settings stay."
    CreateDirectory "$DOCUMENTS\Uro Backups"
    IfFileExists "$APPDATA\Uro\uro-data.json" 0 +3
      CopyFiles /SILENT "$APPDATA\Uro\uro-data.json" "$DOCUMENTS\Uro Backups\uro-data before Uro ${VERSION}.json"
      CopyFiles /SILENT "$APPDATA\Uro\uro-data.json" "$TEMP\uro-data-before-${VERSION}.json"
    nsExec::Exec 'taskkill /F /IM "Uro.exe"'
    Pop $R6
    Sleep 800
    ; run the old uninstaller in place and wait for it (it removes its files, shortcuts and registry entry)
    ExecWait '"$UroOldDir\Uninstall Uro.exe" /S /currentuser _?=$UroOldDir'
    Delete "$UroOldDir\Uninstall Uro.exe"
    RMDir "$UroOldDir" ; only if it's empty now
    ; the data must still be there; if not, put the copy back
    IfFileExists "$APPDATA\Uro\uro-data.json" +4 0
    IfFileExists "$TEMP\uro-data-before-${VERSION}.json" 0 +3
      CreateDirectory "$APPDATA\Uro"
      CopyFiles /SILENT "$TEMP\uro-data-before-${VERSION}.json" "$APPDATA\Uro\uro-data.json"
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTINSTALL
  ${If} ${Silent}
  ${OrIf} $PassiveMode = 1
    ; quiet installs are updates: the start-with-Windows choice stays as it is, except when moving over
    ; from the Electron Uro, where it starts out on (like the ticked box), and can be turned off in Settings
    ${If} $UroOldDir != ""
      WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}" '"$INSTDIR\${MAINBINARYNAME}.exe" --tray'
    ${EndIf}
    ; the Electron updater starts the installer with --force-run: start the new Uro afterwards
    ${GetOptions} $CMDLINE "--force-run" $R7
    ${IfNot} ${Errors}
      nsis_tauri_utils::RunAsUser "$INSTDIR\${MAINBINARYNAME}.exe" ""
    ${EndIf}
  ${Else}
    ; the last page's second checkbox now means "start with Windows", so the desktop shortcut is always made here,
    ; and the Run value is cleared so that an unticked box really means off (a ticked box writes it again)
    Call CreateOrUpdateDesktopShortcut
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}"
  ${EndIf}
!macroend

!macro NSIS_HOOK_PREFINISHPAGE
  !undef MUI_FINISHPAGE_SHOWREADME_TEXT
  !undef MUI_FINISHPAGE_SHOWREADME_FUNCTION
  !define MUI_FINISHPAGE_SHOWREADME_TEXT "Start Uro when Windows starts (in the tray)"
  !define MUI_FINISHPAGE_SHOWREADME_FUNCTION UroStartWithWindows
  Function UroStartWithWindows
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${PRODUCTNAME}" '"$INSTDIR\${MAINBINARYNAME}.exe" --tray'
  FunctionEnd
!macroend
