' Stops the hidden Trading Journal server.
Set sh = CreateObject("WScript.Shell")
sh.Run "powershell -NoProfile -WindowStyle Hidden -Command ""try{Invoke-WebRequest -UseBasicParsing -Method Post http://localhost:8765/api/shutdown | Out-Null}catch{}""", 0, True
MsgBox "Trading Journal server stopped.", 64, "Trading Journal"
