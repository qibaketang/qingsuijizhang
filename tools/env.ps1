$Root = (Resolve-Path "$PSScriptRoot\..").Path
if (Test-Path -LiteralPath "$Root\.tooling\sdk\platforms\android-35\android.jar") {
    $env:ANDROID_HOME = "$Root\.tooling\sdk"
} elseif (!$env:ANDROID_HOME) {
    $env:ANDROID_HOME = if ($env:ANDROID_SDK_ROOT) {$env:ANDROID_SDK_ROOT} else {"$env:LOCALAPPDATA\Android\Sdk"}
}
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = "$Root\.tooling\android-user"
$env:ANDROID_AVD_HOME = "$Root\.tooling\avd"
$env:GRADLE_USER_HOME = "$Root\.tooling\gradle-home"
$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\build-tools\35.0.0;$Root\.tooling\gradle-8.11.1\bin;$env:PATH"
$env:JAVA_TOOL_OPTIONS = '-Dfile.encoding=COMPAT'
$env:GRADLE_OPTS = '-Dorg.gradle.vfs.watch=false'
New-Item -ItemType Directory -Force $env:ANDROID_USER_HOME,$env:ANDROID_AVD_HOME,$env:GRADLE_USER_HOME | Out-Null
