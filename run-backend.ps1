# Script khoi chay Backend Spring Boot voi JDK 25 (tu dong tim JDK va nap .env)
$jdk = $null

# 1. Dung JAVA_HOME hien tai neu la JDK 25+
if ($env:JAVA_HOME -and (Test-Path "$env:JAVA_HOME\bin\javac.exe")) {
    $ver = & "$env:JAVA_HOME\bin\java.exe" -version 2>&1 | Out-String
    if ($ver -match 'version "(2[5-9]|[3-9]\d)') { $jdk = $env:JAVA_HOME }
}

# 2. Tim JDK 25 trong extension Java cua IDE, uu tien ban moi nhat
if (-not $jdk) {
    $roots = @("$env:USERPROFILE\.antigravity-ide\extensions", "$env:USERPROFILE\.vscode\extensions")
    $found = Get-ChildItem $roots -Filter "javac.exe" -Recurse -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -match '\\jre\\25\.' } |
        Sort-Object FullName -Descending | Select-Object -First 1
    if ($found) { $jdk = $found.Directory.Parent.FullName }
}

if (-not $jdk) {
    Write-Host "Khong tim thay JDK 25. Hay cai JDK 25 hoac dat JAVA_HOME." -ForegroundColor Red
    exit 1
}

$env:JAVA_HOME = $jdk
$env:Path = "$env:JAVA_HOME\bin;" + $env:Path

# 3. Nap bien moi truong tu file .env (neu co)
$envFile = Join-Path $PSScriptRoot ".env"
if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
        $line = $_.Trim()
        if ($line -and -not $line.StartsWith("#")) {
            $eqIndex = $line.IndexOf("=")
            if ($eqIndex -gt 0) {
                $key = $line.Substring(0, $eqIndex).Trim()
                $val = $line.Substring($eqIndex + 1).Trim()
                [System.Environment]::SetEnvironmentVariable($key, $val, "Process")
            }
        }
    }
    Write-Host "Da nap bien moi truong tu .env" -ForegroundColor DarkCyan
}

Write-Host "Dang khoi chay Spring Boot voi Java: $jdk" -ForegroundColor Cyan
& "$env:JAVA_HOME\bin\java.exe" -version

Write-Host "Dang khoi dong Backend tai port 8080..." -ForegroundColor Green
./mvnw spring-boot:run
