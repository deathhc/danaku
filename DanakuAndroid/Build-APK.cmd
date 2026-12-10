@echo off
title Build DANAKU Android APK (CV. MURIH MAKMUR)
cd /d "%~dp0"
echo Membersihkan cache build Release sebelumnya...
if exist "obj\Release" rmdir /s /q "obj\Release"
if exist "bin\Release" rmdir /s /q "bin\Release"
echo Membangun DANAKU v1.2.0 Release APK (ARM64 - Signed)...
dotnet build DanakuAndroid.csproj -c Release -t:SignAndroidPackage -p:RuntimeIdentifier=android-arm64 -p:AndroidSdkDirectory="C:\Program Files (x86)\Android\android-sdk" -p:JavaSdkDirectory="C:\Program Files\Android\openjdk\jdk-21.0.8"
if %errorlevel% equ 0 (
    copy /y "bin\Release\net10.0-android\android-arm64\id.cvmurihmakmur.danaku-Signed.apk" "DANAKU.apk" >nul
    copy /y "bin\Release\net10.0-android\android-arm64\id.cvmurihmakmur.danaku-Signed.apk" "DANAKU-v1.2.0.apk" >nul
    echo.
    echo [SUKSES] APK DANAKU siap dipasang di HP Android:
    echo %~dp0DANAKU.apk
    echo %~dp0DANAKU-v1.2.0.apk
)
pause
