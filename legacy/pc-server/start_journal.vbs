' Starts the Trading Journal server with NO window.
' Normal double-click: also opens the journal in your browser.
' With the argument "quiet" (used by auto-start): runs silently, no browser tab.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
quiet = ""
If WScript.Arguments.Count > 0 Then
  If LCase(WScript.Arguments(0)) = "quiet" Then quiet = " --no-browser"
End If
cmd = ""
If sh.Run("cmd /c where pythonw >nul 2>nul", 0, True) = 0 Then
  cmd = "pythonw"
ElseIf sh.Run("cmd /c where pyw >nul 2>nul", 0, True) = 0 Then
  cmd = "pyw"
End If
If cmd = "" Then
  MsgBox "Python was not found." & vbCrLf & "Install it from https://www.python.org/downloads/" & vbCrLf & "(tick 'Add python.exe to PATH'), then run this again.", 48, "Trading Journal"
Else
  sh.Run cmd & " """ & dir & "\server.py""" & quiet, 0, False
End If
