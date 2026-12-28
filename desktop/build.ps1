$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    node costruisci.cjs
    if ($LASTEXITCODE) { throw 'Build HTML fallita' }
    $webVersion = '1.0.3650.58'
    $sha = '911a472128c82ac8baa0c486c23342cc9dd6e7dc50d754e676726642ca065c60'
    $sdk = "$root\build\webview2.nupkg"
    $out = "$root\dist\Voice-Lab"
    New-Item -ItemType Directory -Path "$root\build", $out -Force | Out-Null
    if (!(Test-Path $sdk)) {
        $uri = "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$webVersion/microsoft.web.webview2.$webVersion.nupkg"
        Invoke-WebRequest -UseBasicParsing -Uri $uri -OutFile $sdk
    }
    if ((Get-FileHash -Algorithm SHA256 $sdk).Hash -ne $sha) { throw 'SDK WebView2 non verificato' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $package = [System.IO.Compression.ZipFile]::OpenRead($sdk)
    $files = @{
        'lib/net462/Microsoft.Web.WebView2.Core.dll' = 'Microsoft.Web.WebView2.Core.dll'
        'lib/net462/Microsoft.Web.WebView2.WinForms.dll' = 'Microsoft.Web.WebView2.WinForms.dll'
        'build/native/x64/WebView2Loader.dll' = 'WebView2Loader.dll'
        'LICENSE.txt' = 'WebView2-LICENSE.txt'
        'NOTICE.txt' = 'WebView2-NOTICE.txt'
    }
    try {
        foreach ($file in $files.Keys) {
            [System.IO.Compression.ZipFileExtensions]::ExtractToFile($package.GetEntry($file), "$out\$($files[$file])", $true)
        }
    } finally { $package.Dispose() }
    $compiler = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    $options = @(
        '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
        '/reference:System.Windows.Forms.dll', '/reference:System.Drawing.dll',
        "/reference:$out\Microsoft.Web.WebView2.WinForms.dll", "/reference:$out\Microsoft.Web.WebView2.Core.dll",
        '/win32icon:desktop\Voice-Lab.ico', '/win32manifest:desktop\app.manifest',
        '/resource:dist\Voice-Lab.html,interface.html', "/out:$out\Voice-Lab.exe", 'desktop\VoiceLab.cs'
    )
    & $compiler @options
    if ($LASTEXITCODE) { throw 'Compilazione Windows fallita' }
    Copy-Item LICENSE, desktop\LEGGIMI.txt, licenze\OFL-Atkinson-Hyperlegible-Next.txt -Destination $out
    $include = @('Voice-Lab.exe', 'LICENSE', 'LEGGIMI.txt', 'OFL-Atkinson-Hyperlegible-Next.txt') + @($files.Values)
    $paths = $include | ForEach-Object { Join-Path $out $_ }
    Compress-Archive -LiteralPath $paths -DestinationPath dist\Voice-Lab-Windows-x64.zip -Force
    Write-Host "Pronto: $out\Voice-Lab.exe"
} finally { Pop-Location }
