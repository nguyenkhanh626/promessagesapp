param(
    [string]$LanIp = "",
    [string]$Domain = ""
)

$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
$CertDir = Join-Path $RepoRoot "docker\nginx\certs"
$CertPath = Join-Path $CertDir "server.crt"
$KeyPath = Join-Path $CertDir "server.key"

New-Item -ItemType Directory -Force -Path $CertDir | Out-Null

if ([string]::IsNullOrWhiteSpace($LanIp)) {
    try {
        $DetectedIp = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
            Where-Object {
                $_.IPAddress -notlike "127.*" -and
                $_.IPAddress -notlike "169.254.*" -and
                $_.PrefixOrigin -in @("Dhcp", "Manual")
            } |
            Select-Object -First 1 -ExpandProperty IPAddress
        if ($DetectedIp) {
            $LanIp = $DetectedIp
        }
    } catch {
        $LanIp = ""
    }
}

$MkcertCmd = Get-Command mkcert -ErrorAction SilentlyContinue
if ($MkcertCmd) {
    $Hosts = @("localhost", "127.0.0.1")
    if (-not [string]::IsNullOrWhiteSpace($LanIp)) { $Hosts += $LanIp }
    if (-not [string]::IsNullOrWhiteSpace($Domain)) { $Hosts += $Domain }

    Write-Host "[SSL] Generating trusted certificate with mkcert for: $($Hosts -join ', ')"
    & $MkcertCmd.Source -cert-file $CertPath -key-file $KeyPath @Hosts
    if ($LASTEXITCODE -ne 0) {
        throw "mkcert failed with exit code $LASTEXITCODE"
    }
    Write-Host "[SSL] Done: $CertPath & $KeyPath"
    exit 0
}

$OpenSslPath = $null
$OpenSslCmd = Get-Command openssl -ErrorAction SilentlyContinue
if ($OpenSslCmd) {
    $OpenSslPath = $OpenSslCmd.Source
} elseif (Test-Path "C:\Program Files\Git\usr\bin\openssl.exe") {
    $OpenSslPath = "C:\Program Files\Git\usr\bin\openssl.exe"
}

if (-not $OpenSslPath) {
    throw "Neither mkcert nor openssl was found. Install mkcert or Git for Windows (openssl.exe)."
}

$SanList = @("DNS:localhost", "IP:127.0.0.1")
if (-not [string]::IsNullOrWhiteSpace($LanIp)) { $SanList += "IP:$LanIp" }
if (-not [string]::IsNullOrWhiteSpace($Domain)) { $SanList += "DNS:$Domain" }
$SanString = $SanList -join ","

$TempConfig = [System.IO.Path]::GetTempFileName()
try {
    @"
[req]
default_bits = 2048
prompt = no
default_md = sha256
x509_extensions = v3_req
distinguished_name = dn

[dn]
C = VN
ST = HoChiMinh
L = HoChiMinh
O = ProMessagesApp
OU = Team17
CN = localhost

[v3_req]
subjectAltName = $SanString
"@ | Set-Content -Path $TempConfig -Encoding ASCII

    Write-Host "[SSL] Generating self-signed certificate with OpenSSL ($SanString)..."
    & $OpenSslPath req -x509 -nodes -days 365 -newkey rsa:2048 `
        -keyout $KeyPath `
        -out $CertPath `
        -config $TempConfig

    if ($LASTEXITCODE -ne 0) {
        throw "openssl failed with exit code $LASTEXITCODE"
    }
    Write-Host "[SSL] Done: $CertPath & $KeyPath"
} finally {
    if (Test-Path $TempConfig) {
        Remove-Item $TempConfig -Force
    }
}
