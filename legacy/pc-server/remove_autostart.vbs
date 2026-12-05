' Removes the Trading Journal auto-start entry.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
f = sh.SpecialFolders("Startup") & "\Trading Journal Server.lnk"
If fso.FileExists(f) Then fso.DeleteFile f
MsgBox "Auto-start removed. (Use stop_journal.vbs to stop the server that is running now.)", 64, "Trading Journal"
