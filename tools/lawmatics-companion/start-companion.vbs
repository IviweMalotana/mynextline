' Laurel Companion launcher.
' Runs the local Node bridge with no console window, appending output to
' companion.log next to this file. Double-clicking this, the Start Menu
' shortcut created by install-startup.ps1, or the admin "Launch companion"
' button all land here.
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = fso.GetParentFolderName(WScript.ScriptFullName)
sh.Run "cmd /c node server.mjs >> companion.log 2>&1", 0, False
