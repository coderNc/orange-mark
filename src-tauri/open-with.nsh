; Add an Open With candidate. Leave the user's default handler unchanged.
!macro NSIS_HOOK_POSTINSTALL
  WriteRegStr HKCU "Software\Classes\OrangeMark.Document" "" "OrangeMark Markdown"
  WriteRegStr HKCU "Software\Classes\OrangeMark.Document\DefaultIcon" "" '"$INSTDIR\orange-mark.exe",0'
  WriteRegStr HKCU "Software\Classes\OrangeMark.Document\shell\open\command" "" '"$INSTDIR\orange-mark.exe" "%1"'
  WriteRegStr HKCU "Software\Classes\.md\OpenWithProgids" "OrangeMark.Document" ""
  WriteRegStr HKCU "Software\Classes\.markdown\OpenWithProgids" "OrangeMark.Document" ""
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegValue HKCU "Software\Classes\.md\OpenWithProgids" "OrangeMark.Document"
  DeleteRegValue HKCU "Software\Classes\.markdown\OpenWithProgids" "OrangeMark.Document"
  DeleteRegKey HKCU "Software\Classes\OrangeMark.Document"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
!macroend
