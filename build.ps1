param(
    [ValidateSet('test', 'package', 'run')][string]$Task = 'test',
    [Parameter(ValueFromRemainingArguments = $true)][string[]]$ExtraArgs
)
$ErrorActionPreference = 'Stop'
$projectRoot = $PSScriptRoot
# Prefer JAVA_HOME, then try the JDK on PATH. Do not persist changes to the caller.
$originalJavaHome = $env:JAVA_HOME
$candidates = @($originalJavaHome)
foreach ($compiler in Get-Command javac.exe -CommandType Application -All -ErrorAction SilentlyContinue) {
    $candidates += Split-Path (Split-Path $compiler.Source)
}
$jdk = $null
foreach ($homePath in ($candidates | Select-Object -Unique)) {
    if (-not $homePath) { continue }
    $homePath = $homePath.Trim('"')
    if (!(Test-Path -LiteralPath $homePath -PathType Container)) { continue }
    $compiler = Join-Path $homePath 'bin\javac.exe'
    if (!(Test-Path -LiteralPath $compiler) -or !(Test-Path -LiteralPath (Join-Path $homePath 'bin\java.exe'))) { continue }
    $version = & $compiler -version 2>&1 | Out-String
    if ($LASTEXITCODE -eq 0 -and $version -match 'javac\s+(\d+)' -and [int]$Matches[1] -ge 17) {
        $jdk = $homePath
        break
    }
}
if (!$jdk) { throw 'JDK 17+ required. Set JAVA_HOME to the JDK directory or put its bin directory on PATH.' }
$mavenVersion = '3.9.9'
$toolsDirectory = Join-Path $projectRoot '.tools'
$mavenHome = Join-Path $toolsDirectory "apache-maven-$mavenVersion"
$mavenCommand = Join-Path $mavenHome 'bin\mvn.cmd'
if (-not (Test-Path -LiteralPath $mavenCommand)) {
    New-Item -ItemType Directory -Path $toolsDirectory -Force | Out-Null
    $archive = Join-Path $toolsDirectory "apache-maven-$mavenVersion-bin.zip"
    $downloadUrl = "https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/$mavenVersion/apache-maven-$mavenVersion-bin.zip"
    Write-Host "Downloading Maven $mavenVersion into project .tools ..."
    Invoke-WebRequest -Uri $downloadUrl -OutFile $archive
    $expectedHash = (Invoke-RestMethod -Uri "$downloadUrl.sha512").ToString().Trim().Split(' ')[0]
    $actualHash = (Get-FileHash -LiteralPath $archive -Algorithm SHA512).Hash
    if ($expectedHash -ne $actualHash) { throw 'Maven archive checksum mismatch.' }
    Expand-Archive -LiteralPath $archive -DestinationPath $toolsDirectory -Force
}
$mavenGoal = switch ($Task) { 'test' { 'test' }; 'package' { 'package' }; 'run' { 'spring-boot:run' } }
Push-Location $projectRoot
try {
    $env:JAVA_HOME = $jdk
    & $mavenCommand '-B' '-ntp' "-Dmaven.repo.local=$projectRoot\.m2" '-f' (Join-Path $projectRoot 'pom.xml') $mavenGoal @ExtraArgs
    if ($LASTEXITCODE -ne 0) { throw "Maven failed with exit code $LASTEXITCODE" }
} finally {
    $env:JAVA_HOME = $originalJavaHome
    Pop-Location
}
