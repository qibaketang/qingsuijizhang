$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\env.ps1"
$avdPath = Join-Path $env:ANDROID_AVD_HOME 'Qingsui36.avd'
New-Item -ItemType Directory -Force -Path $avdPath | Out-Null
@"
avd.ini.encoding=UTF-8
path=$avdPath
path.rel=avd\Qingsui36.avd
target=android-36
"@ | Set-Content -LiteralPath "$env:ANDROID_AVD_HOME\Qingsui36.ini" -Encoding utf8
@"
AvdId=Qingsui36
avd.ini.displayname=Qingsui36
avd.ini.encoding=UTF-8
abi.type=x86_64
hw.cpu.arch=x86_64
hw.cpu.ncore=4
hw.lcd.width=780
hw.lcd.height=1688
hw.lcd.density=320
hw.ramSize=3072
hw.gpu.enabled=yes
hw.gpu.mode=swiftshader_indirect
hw.keyboard=yes
hw.mainKeys=no
hw.audioInput=no
hw.camera.back=none
hw.camera.front=none
hw.device.name=pixel_5
hw.device.manufacturer=Google
disk.dataPartition.size=3G
hw.sdCard=no
fastboot.forceColdBoot=yes
fastboot.forceFastBoot=no
image.sysdir.1=system-images\android-36\default\x86_64\
runtime.network.latency=none
runtime.network.speed=full
tag.id=default
tag.display=Default
vm.heapSize=384
showDeviceFrame=no
"@ | Set-Content -LiteralPath "$avdPath\config.ini" -Encoding utf8
$env:ANDROID_EMULATOR_HOME=$env:ANDROID_USER_HOME
$env:ANDROID_EMULATOR_USE_SYSTEM_LIBS='1'
$env:ANDROID_SERIAL='emulator-5580'
$env:ANDROID_ADB_SERVER_PORT='5068'
$env:ADB_SERVER_SOCKET='tcp:127.0.0.1:5068'
& "$env:ANDROID_HOME\platform-tools\adb.exe" -P 5068 start-server
$log=Join-Path $Root '.tooling\avd.log'
$err=Join-Path $Root '.tooling\avd.err'
$emulator = Start-Process -FilePath "$env:ANDROID_HOME\emulator\emulator.exe" -WindowStyle Hidden -PassThru -ArgumentList @('-avd','Qingsui36','-no-window','-no-audio','-no-boot-anim','-no-snapshot','-port','5580','-gpu','swiftshader_indirect','-timezone','Asia/Shanghai','-no-metrics','-no-skin') -RedirectStandardError $err -RedirectStandardOutput $log
$emulator.Id | Set-Content "$Root\.tooling\emulator.pid"
Start-Sleep -Seconds 4
Get-Content -LiteralPath $log -Tail 30
Get-Content -LiteralPath $err -Tail 15
if($emulator.HasExited){exit $emulator.ExitCode}
Write-Output "Qingsui36 is running"
