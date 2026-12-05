' Makes the Trading Journal server start silently every time you log in to Windows.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
wscriptExe = sh.ExpandEnvironmentStrings("%SystemRoot%\System32\wscript.exe")
Set lnk = sh.CreateShortcut(sh.SpecialFolders("Startup") & "\Trading Journal Server.lnk")
lnk.TargetPath = wscriptExe
lnk.Arguments = """" & dir & "\start_journal.vbs"" quiet"
lnk.WorkingDirectory = dir
lnk.WindowStyle = 7
lnk.Save
sh.Run """" & wscriptExe & """ """ & dir & "\start_journal.vbs"" quiet", 0, False
MsgBox "Done. The journal server now starts automatically at every login and is running now." & vbCrLf & vbCrLf & "Open it any time at http://localhost:8765" & vbCrLf & "(If you move this folder, run this file again.)", 64, "Trading Journal"
