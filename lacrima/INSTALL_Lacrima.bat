@echo off
setlocal
title Sister Lacrima installer
rem Put this file into "Warhammer 40,000 DARKTIDE\mods" and double-click it.
rem It downloads the parts from github.com/QIangIQ/Public-Mods, checks every file, and extracts them here.
set "REPO=https://github.com/QIangIQ/Public-Mods/raw/main"
set "MODS=%~dp0"
set "DL=%~dp0_lacrima_download"
if not "%LACRIMA_REPO%"=="" set "REPO=%LACRIMA_REPO%"

if not exist "%MODS%mod_load_order.txt" (
  echo This file is not in the Darktide mods folder.
  echo Move it into "Warhammer 40,000 DARKTIDE\mods" ^(the folder with mod_load_order.txt^) and run it again.
  goto fail
)
tasklist /fi "imagename eq Darktide.exe" 2>nul | find /i "Darktide.exe" >nul && ( echo Darktide is running. Close the game first. & goto fail )
where curl.exe >nul 2>nul || ( echo Windows 10 version 1803 or newer is needed. & goto fail )
where tar.exe >nul 2>nul || ( echo Windows 10 version 1803 or newer is needed. & goto fail )

set "PICK=%~1"
if not "%PICK%"=="" goto picked
echo  1  Lacrima, default colour (needed, about 465 MB)
echo  2  add LustRose  (about 430 MB)
echo  3  add BloodRose (about 430 MB)
echo  4  add WhiteRose (about 430 MB)
echo.
echo You can pick more than one, for example 12
set /p "PICK=Your choice: "
:picked
if not exist "%DL%" mkdir "%DL%"
curl.exe -fsSL -o "%DL%\files.txt" "%REPO%/lacrima/files.txt" || ( echo Could not reach GitHub. & goto fail )
set "DONE="
echo "%PICK%"| find "1" >nul && ( call :set Base || goto fail )
echo "%PICK%"| find "2" >nul && ( call :set LustRose || goto fail )
echo "%PICK%"| find "3" >nul && ( call :set BloodRose || goto fail )
echo "%PICK%"| find "4" >nul && ( call :set WhiteRose || goto fail )
if "%DONE%"=="" ( echo Nothing was picked. & goto fail )
rd /s /q "%DL%"
echo.
echo Done. Now:
echo  1. Check that mod_load_order.txt has a line QIangIQsNovitiate, below CustomAssets.
echo  2. Run CUSTOM_ASSETS_PATCH.bat in the "Warhammer 40,000 DARKTIDE" folder and wait until it finishes.
echo  3. Start the game.
if "%~1"=="" pause
exit /b 0

:fail
echo.
echo Stopped. Files that were already checked are kept, so you can run this again.
if "%~1"=="" pause
exit /b 1

:set
echo.
echo == %1
for /f "usebackq tokens=1-4" %%a in ("%DL%\files.txt") do if "%%a"=="%1" call :get %%b %%c %%d || exit /b 1
if exist "%DL%\joined.zip" del "%DL%\joined.zip"
for /f "usebackq tokens=1-4" %%a in ("%DL%\files.txt") do if "%%a"=="%1" call :put %%b %%d || exit /b 1
if not exist "%DL%\joined.zip" goto setdone
echo extracting the textures
tar.exe -xf "%DL%\joined.zip" -C "%MODS%." || ( echo Extracting failed. Is the disk full? & exit /b 1 )
del "%DL%\joined.zip"
:setdone
set "DONE=1"
exit /b 0

:get
rem %1 kind, %2 sha256, %3 path in the repository
call :check "%DL%\%~nx3" %2 && ( echo already here: %~nx3 & exit /b 0 )
echo downloading %~nx3
curl.exe -fL --retry 5 --retry-delay 3 --progress-bar -o "%DL%\%~nx3" "%REPO%/%~3" || ( echo Download failed: %~nx3 & exit /b 1 )
call :check "%DL%\%~nx3" %2 && exit /b 0
echo %~nx3 arrived damaged. Run this again to download it again.
del "%DL%\%~nx3"
exit /b 1

:check
if not exist "%~1" exit /b 1
certutil -hashfile "%~1" SHA256 | find /i "%2" >nul
exit /b %errorlevel%

:put
if "%1"=="part" goto part
echo extracting %~nx2
tar.exe -xf "%DL%\%~nx2" -C "%MODS%." || ( echo Extracting failed. & exit /b 1 )
exit /b 0
:part
if not exist "%DL%\joined.zip" ( copy /b "%DL%\%~nx2" "%DL%\joined.zip" >nul || exit /b 1 ) & exit /b 0
copy /b "%DL%\joined.zip"+"%DL%\%~nx2" "%DL%\joined2.zip" >nul || ( echo Joining failed. Is the disk full? & exit /b 1 )
move /y "%DL%\joined2.zip" "%DL%\joined.zip" >nul
exit /b %errorlevel%
