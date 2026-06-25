@echo off
title KI-Morgendashboard
echo.
echo  ============================================
echo    KI-Morgendashboard wird gestartet...
echo  ============================================
echo.

REM Pruefen, ob node_modules existiert; sonst installieren
if not exist "node_modules" (
  echo  Erste Einrichtung: Abhaengigkeiten werden installiert...
  call npm install
  echo.
)

REM .env anlegen, falls noch nicht vorhanden
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo  .env wurde aus der Vorlage erstellt.
  echo.
)

REM Browser nach kurzer Verzoegerung oeffnen
start "" cmd /c "timeout /t 2 >nul & start http://localhost:3000"

REM Server starten
node server.js

pause
