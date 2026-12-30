$ErrorActionPreference='Stop'
. "$PSScriptRoot\env.ps1"
Set-Location -LiteralPath $Root
$dir="$Root\.tooling\mock-dav"
New-Item -ItemType Directory -Force -Path "$dir\res\raw","$dir\res\xml" | Out-Null
# Fresh, ephemeral test certificate for the loopback fixture only, no system trust changes.
$rsa=[System.Security.Cryptography.RSA]::Create(2048)
try{
    $req=[System.Security.Cryptography.X509Certificates.CertificateRequest]::new('CN=localhost',$rsa,[System.Security.Cryptography.HashAlgorithmName]::SHA256,[System.Security.Cryptography.RSASignaturePadding]::Pkcs1)
    $ext=[System.Security.Cryptography.X509Certificates.SubjectAlternativeNameBuilder]::new()
    $ext.AddDnsName('localhost')
    $ext.AddIpAddress([System.Net.IPAddress]::Loopback)
    $req.CertificateExtensions.Add($ext.Build())
    $cert=$req.CreateSelfSigned([DateTimeOffset]::UtcNow.AddHours(-2),[DateTimeOffset]::UtcNow.AddDays(2))
    $cert.ExportCertificatePem() | Set-Content -LiteralPath "$dir\res\raw\local_certificate.pem" -Encoding ascii
    $rsa.ExportPkcs8PrivateKeyPem() | Set-Content -LiteralPath "$dir\server.key" -Encoding ascii
    $cert.Dispose()
}finally{$rsa.Dispose()}
@'
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/local_dav_test"/>
</manifest>
'@ | Set-Content -LiteralPath "$dir\AndroidManifest.xml" -Encoding utf8
@'
<network-security-config>
  <domain-config cleartextTrafficPermitted="false">
    <domain includeSubdomains="false">localhost</domain>
    <trust-anchors><certificates src="@raw/local_certificate"/></trust-anchors>
  </domain-config>
</network-security-config>
'@ | Set-Content -LiteralPath "$dir\res\xml\local_dav_test.xml" -Encoding utf8
gradle.bat :app:assembleDebug --project-cache-dir .tooling/dav-project-cache -PlocalDavTest --no-build-cache --offline --no-daemon --console=plain *> .tooling/dav-build.log
if($LASTEXITCODE -ne 0){Get-Content .tooling/dav-build.log -Tail 35;exit 1}
Get-Content .tooling/dav-build.log -Tail 4
