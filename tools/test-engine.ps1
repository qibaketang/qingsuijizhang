$ErrorActionPreference="Stop"
. "$PSScriptRoot\env.ps1"
$cache="$env:GRADLE_USER_HOME\caches\modules-2\files-2.1"
$entries=@("junit\junit\4.13.2\*\junit-*.jar","org.mozilla\rhino\1.7.15.1\*\rhino-*.jar","org.hamcrest\hamcrest-core\1.3\*\hamcrest-core-*.jar","org.json\json\20250107\*\json-*.jar")
$libs=foreach($pattern in $entries){(Get-ChildItem "$cache\$pattern" | Select-Object -First 1).FullName}
$target="$Root\.tooling\engine-tests"
New-Item -ItemType Directory -Path $target -Force | Out-Null
$cp=($libs+@($target))-join ';'
Push-Location "$Root\app"
try{
    & "$env:JAVA_HOME\bin\javac.exe" -encoding UTF-8 -cp $cp -d $target src/main/java/cn/qingsui/ledger/RuleEngine.java src/main/java/cn/qingsui/ledger/ReceiptGate.java src/main/java/cn/qingsui/ledger/ReceiptDiagnostics.java src/test/java/cn/qingsui/ledger/ReceiptDiagnosticsTest.java src/test/java/cn/qingsui/ledger/RuleEngineTest.java src/test/java/cn/qingsui/ledger/ReceiptGateTest.java
    if($LASTEXITCODE -ne 0){throw "Compile failed"}
    & "$env:JAVA_HOME\bin\java.exe" -cp $cp org.junit.runner.JUnitCore cn.qingsui.ledger.RuleEngineTest cn.qingsui.ledger.ReceiptGateTest cn.qingsui.ledger.ReceiptDiagnosticsTest
    if($LASTEXITCODE -ne 0){throw "Unit tests failed"}
} finally {Pop-Location}
