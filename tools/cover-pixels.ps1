# Compare the mint-colored summary band on the four 780x1688 Android captures.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$results = foreach ($scenario in @('empty','sample','many','reopened')) {
    $file = Resolve-Path -LiteralPath "$PSScriptRoot\..\test-results\avd-cover-$scenario.png"
    $image = [System.Drawing.Bitmap]::new($file.Path)
    try {
        if ($image.Width -ne 780 -or $image.Height -ne 1688) { throw 'Unexpected AVD size' }
        $ys = foreach ($y in 280..795) {
            $mint = 0
            for ($x=55; $x -lt 730; $x+=10) {
                $p = $image.GetPixel($x,$y)
                if ($p.R -gt 150 -and $p.B-$p.R -gt 6 -and $p.G-$p.R -gt 6) { $mint++ }
            }
            if ($mint -gt 17) { $y }
        }
        if ($ys.Count -lt 230 -or $ys[-1]-$ys[0] -gt 390) { throw "Summary not detected on $scenario" }
        [pscustomobject]@{scenario=$scenario;top=$ys[0];bottom=$ys[-1];height=1+$ys[-1]-$ys[0]}
    } finally { $image.Dispose() }
}
$results | Format-Table
if (@($results | Group-Object -Property top,bottom).Count -ne 1) { throw 'Inconsistent summary position or height' }
$results | ConvertTo-Json | Set-Content -LiteralPath "$PSScriptRoot\..\test-results\cover-pixels.json" -Encoding utf8