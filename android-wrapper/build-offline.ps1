param(
    [string]$UpdateFeedUrl = '',
    [string]$OutputPath = (Join-Path (Split-Path -Parent $PSScriptRoot) 'Trex-Goal-Tracker.apk'),
    [string]$SigningKeyPath = (Join-Path $PSScriptRoot 'trex-goal-tracker-release.keystore'),
    [string]$SigningKeyPassword
)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$sdkRoot = 'C:\Users\user\AppData\Local\Android\Sdk'
$buildTools = Join-Path $sdkRoot 'build-tools\36.0.0'
$androidJar = Join-Path $sdkRoot 'platforms\android-37.0\android.jar'
$javaHome = 'C:\Program Files\Android\Android Studio\jbr'
foreach ($required in @((Join-Path $buildTools 'aapt2.exe'), (Join-Path $buildTools 'lib\d8.jar'), (Join-Path $buildTools 'lib\apksigner.jar'), (Join-Path $buildTools 'zipalign.exe'), $androidJar, (Join-Path $javaHome 'bin\javac.exe'))) {
    if (-not (Test-Path -LiteralPath $required)) { throw "Required offline Android build tool is missing: $required" }
}
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ('trex-goal-tracker-' + [guid]::NewGuid().ToString('N'))
try {
    $null = New-Item -ItemType Directory -Force -Path $tempRoot
    $assetsRoot = Join-Path $tempRoot 'assets'
    $webRoot = Join-Path $assetsRoot 'www'
    $resCompiled = Join-Path $tempRoot 'compiled-resources.zip'
    $generated = Join-Path $tempRoot 'generated'
    $classes = Join-Path $tempRoot 'classes'
    $dex = Join-Path $tempRoot 'dex'
    $null = New-Item -ItemType Directory -Force -Path $webRoot, $generated, $classes, $dex
    Copy-Item -Path (Join-Path $projectRoot 'dist\*') -Destination $webRoot -Recurse -Force
    if ($UpdateFeedUrl -and -not $UpdateFeedUrl.StartsWith('https://', [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Update feed URL must use HTTPS.' }
    Set-Content -LiteralPath (Join-Path $assetsRoot 'update-feed-url.txt') -Value $UpdateFeedUrl -NoNewline

    & (Join-Path $buildTools 'aapt2.exe') compile --dir (Join-Path $PSScriptRoot 'res') -o $resCompiled
    if ($LASTEXITCODE -ne 0) { throw 'Android resource compilation failed.' }
    $unsigned = Join-Path $tempRoot 'trex-unsigned.apk'
    & (Join-Path $buildTools 'aapt2.exe') link -o $unsigned -I $androidJar --manifest (Join-Path $PSScriptRoot 'AndroidManifest.xml') --java $generated --min-sdk-version 23 --target-sdk-version 35 --version-code 3 --version-name 1.2.0 -R $resCompiled --auto-add-overlay
    if ($LASTEXITCODE -ne 0) { throw 'Android manifest and resource packaging failed.' }

    $classFiles = @(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Filter '*.java' -Recurse | ForEach-Object FullName)
    & (Join-Path $javaHome 'bin\javac.exe') -source 8 -target 8 -bootclasspath $androidJar -d $classes $classFiles
    if ($LASTEXITCODE -ne 0) { throw 'Android wrapper compilation failed.' }
    $compiledClasses = @(Get-ChildItem -LiteralPath $classes -Filter '*.class' -Recurse | ForEach-Object FullName)
    & (Join-Path $javaHome 'bin\java.exe') -cp (Join-Path $buildTools 'lib\d8.jar') com.android.tools.r8.D8 --lib $androidJar --min-api 23 --output $dex $compiledClasses
    if ($LASTEXITCODE -ne 0) { throw 'Android bytecode conversion failed.' }
    & (Join-Path $javaHome 'bin\jar.exe') uf $unsigned -C $dex classes.dex -C $tempRoot assets
    if ($LASTEXITCODE -ne 0) { throw 'Web assets could not be added to the APK.' }

    $aligned = Join-Path $tempRoot 'trex-aligned.apk'
    & (Join-Path $buildTools 'zipalign.exe') -f 4 $unsigned $aligned
    if ($LASTEXITCODE -ne 0) { throw 'APK alignment failed.' }
    if (-not $SigningKeyPassword) {
        $securePassword = Read-Host 'Enter a strong password for the Trex signing key' -AsSecureString
        $passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
        try { $SigningKeyPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer) }
    }
    if ($SigningKeyPassword.Length -lt 12) { throw 'Signing-key password must be at least 12 characters.' }
    $passwordFile = Join-Path $tempRoot 'signing-password.txt'
    [System.IO.File]::WriteAllText($passwordFile, $SigningKeyPassword + [Environment]::NewLine + $SigningKeyPassword + [Environment]::NewLine)
    if (-not (Test-Path -LiteralPath $SigningKeyPath)) {
        $keyDirectory = Split-Path -Parent $SigningKeyPath
        $null = New-Item -ItemType Directory -Force -Path $keyDirectory
        & (Join-Path $javaHome 'bin\keytool.exe') -genkeypair -keystore $SigningKeyPath -storepass:file $passwordFile -keypass:file $passwordFile -alias trexrelease -dname 'CN=Trex Goal Tracker, OU=Personal Release, O=Trex, C=UG' -keyalg RSA -keysize 3072 -validity 10000
        if ($LASTEXITCODE -ne 0) { throw 'Persistent APK signing key creation failed.' }
    }

    $outputDirectory = Split-Path -Parent $OutputPath
    $null = New-Item -ItemType Directory -Force -Path $outputDirectory
    $signerJar = Join-Path $buildTools 'lib\apksigner.jar'
    & (Join-Path $javaHome 'bin\java.exe') -jar $signerJar sign --ks $SigningKeyPath --ks-pass "file:$passwordFile" --key-pass "file:$passwordFile" --ks-key-alias trexrelease --out $OutputPath $aligned
    if ($LASTEXITCODE -ne 0) { throw 'APK signing failed.' }
    & (Join-Path $javaHome 'bin\java.exe') -jar $signerJar verify --verbose $OutputPath
    if ($LASTEXITCODE -ne 0) { throw 'Signed APK verification failed.' }
    Write-Output "Created and verified: $OutputPath"
}
finally {
    if (Test-Path -LiteralPath $tempRoot) { Remove-Item -LiteralPath $tempRoot -Recurse -Force }
}
