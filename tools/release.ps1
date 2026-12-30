param([switch]$Offline)
$ErrorActionPreference = 'Stop'
. "$PSScriptRoot\env.ps1"
Set-Location -LiteralPath $Root
$folder = Join-Path $Root '.tooling\signing'
$privateFile = Join-Path $folder 'qingsui.p12'
$sealedFile = Join-Path $folder 'password.dpapi'
$log = Join-Path $Root '.tooling\release.log'
$apk = Join-Path $Root 'app\build\outputs\apk\release\app-release.apk'
$bin = Join-Path $env:ANDROID_HOME 'build-tools\35.0.0'
$deliver = Join-Path $Root '交付'
$ErrorActionPreference='Stop'
if(!($IsWindows -and $PSVersionTable.PSVersion.Major -ge 7)){throw 'Use PowerShell 7 on Windows for DPAPI protection.'}
if(!(Test-Path -LiteralPath "$env:JAVA_HOME\bin\keytool.exe")){throw 'Set JAVA_HOME to a JDK 21 installation.'}
New-Item -ItemType Directory -Force -Path $folder,$deliver | Out-Null
if((Test-Path -LiteralPath $privateFile) -and !(Test-Path -LiteralPath $sealedFile)){throw 'Original signing password unavailable. Do not replace the key.'}
try {
    if(!(Test-Path -LiteralPath $sealedFile)){
        $secret = [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
        ConvertTo-SecureString -AsPlainText -Force $secret | ConvertFrom-SecureString | Set-Content -LiteralPath $sealedFile -Encoding ascii -NoNewline
        $secret = $null
    }
    $secure = (Get-Content -LiteralPath $sealedFile -Raw).Trim() | ConvertTo-SecureString
    $env:QINGSUI_KEY_STORE = $privateFile
    $env:QINGSUI_KEY_PASSWORD = [System.Net.NetworkCredential]::new('qingsui',$secure).Password
    if(!(Test-Path -LiteralPath $privateFile)){
        & "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -alias qingsui -keystore $privateFile -storetype PKCS12 -storepass:env QINGSUI_KEY_PASSWORD -keypass:env QINGSUI_KEY_PASSWORD -keyalg RSA -keysize 3072 -sigalg SHA256withRSA -validity 12000 -dname "CN=Qingsui Personal, O=Qingsui" -noprompt
        if($LASTEXITCODE){throw 'Failed to generate personal signing key.'}
    }
    $tasks = @(':app:assembleRelease',':app:lintRelease',':app:testReleaseUnitTest','--no-daemon','--console=plain')
    if($Offline){$tasks+='--offline'}
    $runner = if(Test-Path -LiteralPath "$Root\.tooling\gradle-8.11.1\bin\gradle.bat"){"$Root\.tooling\gradle-8.11.1\bin\gradle.bat"}else{"$Root\gradlew.bat"}
    & $runner @tasks *> $log
    if($LASTEXITCODE){Get-Content -LiteralPath $log -Tail 40;throw 'Release build failed.'}
    Get-Content -LiteralPath $log -Tail 4
}finally{
    $env:QINGSUI_KEY_STORE = $null
    $env:QINGSUI_KEY_PASSWORD = $null
    $secure = $null
}
& "$env:JAVA_HOME\bin\java.exe" -jar "$bin\lib\apksigner.jar" verify --print-certs --verbose $apk
if($LASTEXITCODE){throw 'Invalid APK signature.'}
$oldFile=Join-Path $deliver '青穗记账-v1.1.4.apk'
if(!(Test-Path -LiteralPath $oldFile)){$oldFile=Join-Path $deliver '历史版本\1.1.4\青穗记账-v1.1.4.apk'}
if(Test-Path -LiteralPath $oldFile){
    $signatureOld=& "$env:JAVA_HOME\bin\java.exe" -jar "$bin\lib\apksigner.jar" verify --print-certs $oldFile
    if($LASTEXITCODE){throw 'Could not verify previous APK.'}
    $signatureNew=& "$env:JAVA_HOME\bin\java.exe" -jar "$bin\lib\apksigner.jar" verify --print-certs $apk
    $prior=($signatureOld | Where-Object {$_ -like '*certificate SHA-256 digest:*'} | Select-Object -First 1)
    $current=($signatureNew | Where-Object {$_ -like '*certificate SHA-256 digest:*'} | Select-Object -First 1)
    if(!$prior -or !$current -or $prior -ne $current -or $LASTEXITCODE){throw 'Upgrade signing certificate mismatch.'}
    Write-Output 'Upgrade signing certificate matches v1.1.4.'
}
& "$bin\zipalign.exe" -c -P 16 4 $apk
if($LASTEXITCODE){throw 'Invalid APK page alignment.'}
$archive = [System.IO.Compression.ZipFile]::OpenRead($apk)
try{
    if($archive.Entries.FullName -match 'qingsui_fixture|local_dav_test|local_certificate'){throw 'Test-only resources must not be in the APK.'}
    $reader = [System.IO.StreamReader]::new($archive.GetEntry('assets/sources.json').Open())
    $raw = $reader.ReadToEnd()
    $reader.Dispose()
    if(($raw | ConvertFrom-Json).Count -ne 12 -or $raw.Contains('ledger.test') -or $raw.Contains('wxtest')){throw 'Invalid set of release apps.'}
    foreach($a in @('assets/app.css','assets/app.js','assets/ledger.js','assets/index.html','assets/sources.json','assets/receipt.js','assets/receipt.html')){
        $stream=$archive.GetEntry($a).Open()
        $inside=(Get-FileHash -InputStream $stream).Hash
        $stream.Dispose()
        if($inside -ne (Get-FileHash -LiteralPath "app/src/main/$a").Hash){throw "Stale release asset $a"}
    }
}finally{$archive.Dispose()}
# aapt on Windows accepts non-ASCII working directories with relative file arguments.
$info=& "$bin\aapt.exe" dump badging 'app\build\outputs\apk\release\app-release.apk'
if($LASTEXITCODE -or ($info -match 'application-debuggable') -or !($info -match "package: name='cn.qingsui.ledger' versionCode='16' versionName='1.1.14'")){throw 'Unexpected manifest or debuggable APK.'}
$info | Where-Object {$_ -match '^package:|^sdkVersion:|^targetSdkVersion:|^native-code:'}
$file=Join-Path $deliver '青穗记账-v1.1.14.apk'
Copy-Item -LiteralPath $apk -Destination $file -Force
Write-Output ('APK SHA-256  ' + (Get-FileHash -LiteralPath $file).Hash)
