$Root = (Resolve-Path "$PSScriptRoot\..").Path
$DevRoot = "$Root\.tooling"
$DevConfig = Join-Path $DevRoot 'dev-root.txt'
if (Test-Path -LiteralPath $DevConfig) {
    $DevRoot = (Get-Content -Raw -LiteralPath $DevConfig -Encoding utf8).Trim()
    if (!(Test-Path -LiteralPath "$DevRoot\sdk\platforms\android-35\android.jar")) {
        throw "Android SDK unavailable. Check $DevConfig"
    }
    $env:npm_config_cache = "$DevRoot\npm-cache"
}
if (Test-Path -LiteralPath "$DevRoot\sdk\platforms\android-35\android.jar") {
    $env:ANDROID_HOME = "$DevRoot\sdk"
} elseif (!$env:ANDROID_HOME) {
    $env:ANDROID_HOME = if ($env:ANDROID_SDK_ROOT) {$env:ANDROID_SDK_ROOT} else {"$env:LOCALAPPDATA\Android\Sdk"}
}
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:ANDROID_USER_HOME = "$DevRoot\android-user"
$env:ANDROID_AVD_HOME = "$DevRoot\avd"
$env:GRADLE_USER_HOME = "$DevRoot\gradle-home"
$env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:ANDROID_HOME\build-tools\35.0.0;$DevRoot\gradle-8.11.1\bin;$env:PATH"
$env:JAVA_TOOL_OPTIONS = '-Dfile.encoding=COMPAT'
$env:GRADLE_OPTS = '-Dorg.gradle.vfs.watch=false'
New-Item -ItemType Directory -Force $env:ANDROID_USER_HOME,$env:ANDROID_AVD_HOME,$env:GRADLE_USER_HOME | Out-Null
