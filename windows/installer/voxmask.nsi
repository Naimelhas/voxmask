Unicode true
!include "MUI2.nsh"
!define APPNAME "VoxMask"
!define VERSION "1.0.1"
!define UNKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\VoxMask"
Name "${APPNAME}"
OutFile "..\dist\VoxMask-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\VoxMask"
InstallDirRegKey HKCU "Software\VoxMask" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
!define MUI_ICON "..\build\icon.ico"
!define MUI_UNICON "..\build\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\VoxMask.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Open VoxMask now"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "VoxMask"
VIAddVersionKey "FileDescription" "VoxMask Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "VoxMask"

Section "Install"
  ; Close a running copy so files can be replaced.
  nsExec::Exec 'taskkill /F /IM VoxMask.exe'
  Sleep 800
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  WriteUninstaller "$INSTDIR\Uninstall VoxMask.exe"
  CreateShortcut "$SMPROGRAMS\VoxMask.lnk" "$INSTDIR\VoxMask.exe"
  CreateShortcut "$DESKTOP\VoxMask.lnk" "$INSTDIR\VoxMask.exe"
  WriteRegStr HKCU "Software\VoxMask" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "DisplayName" "VoxMask"
  WriteRegStr HKCU "${UNKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNKEY}" "Publisher" "VoxMask"
  WriteRegStr HKCU "${UNKEY}" "DisplayIcon" "$INSTDIR\VoxMask.exe"
  WriteRegStr HKCU "${UNKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNKEY}" "UninstallString" '"$INSTDIR\Uninstall VoxMask.exe"'
  WriteRegDWORD HKCU "${UNKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNKEY}" "NoRepair" 1
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /F /IM VoxMask.exe'
  Sleep 800
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "app.voxmask.desktop"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VoxMask"
  Delete "$SMPROGRAMS\VoxMask.lnk"
  Delete "$DESKTOP\VoxMask.lnk"
  RMDir /r "$INSTDIR"
  DeleteRegKey HKCU "${UNKEY}"
  DeleteRegKey HKCU "Software\VoxMask"
SectionEnd
