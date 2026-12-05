# Renders every test case's source/*.html to <case>/<name>.pdf (all pages) and <name>.png (page 1)
# with headless Microsoft Edge. Run from anywhere: powershell -File docs/etransport/test-cases/render.ps1
$ErrorActionPreference = 'Stop'
$edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
if (-not (Test-Path $edge)) { $edge = "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe" }
if (-not (Test-Path $edge)) { throw "Microsoft Edge not found" }

Get-ChildItem -Path $PSScriptRoot -Filter *.html -Recurse | Where-Object { $_.Directory.Name -eq 'source' } | ForEach-Object {
  $out = Join-Path $_.Directory.Parent.FullName $_.BaseName
  $url = ([Uri]$_.FullName).AbsoluteUri
  $common = @('--headless', '--disable-gpu', '--no-pdf-header-footer', '--hide-scrollbars')
  & $edge @common "--print-to-pdf=$out.pdf" $url | Out-Null
  & $edge @common '--window-size=794,1123' "--screenshot=$out.png" $url | Out-Null
  Write-Output "$($_.Directory.Parent.Name)/$($_.BaseName): pdf + png"
}
