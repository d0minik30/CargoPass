[CmdletBinding()]
param(
    [Parameter(Position = 0)]
    [string] $ImagePath,

    [string] $Language,

    [switch] $ListLanguages,

    # The photo is scaled up to at least this long edge before OCR (0 = keep its size).
    # The backend runs invoice photos at several sizes: small print reads better at some.
    [ValidateRange(0, 10000)]
    [int] $MinimumLongEdge = 2200,

    [switch] $Json
)

$ErrorActionPreference = 'Stop'

if ($PSVersionTable.PSEdition -ne 'Desktop') {
    throw 'Run this script with Windows PowerShell (powershell.exe).'
}

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapTransform, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType = WindowsRuntime]
$null = [Windows.Globalization.Language, Windows.Globalization, ContentType = WindowsRuntime]

if ($ListLanguages) {
    [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object {
        '{0}  {1}' -f $_.LanguageTag, $_.DisplayName
    }
    return
}

if ($Language) {
    $ocrLanguage = [Windows.Globalization.Language]::new($Language)
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($ocrLanguage)
} else {
    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if (-not $engine -and [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages.Count -gt 0) {
        $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages[0])
    }
}
if (-not $engine) {
    throw 'No suitable Windows OCR language is installed. Run ocr -ListLanguages to see available languages.'
}

if (-not $ImagePath) {
    Add-Type -AssemblyName System.Windows.Forms
    $dialog = [System.Windows.Forms.OpenFileDialog]::new()
    try {
        $dialog.Title = 'Select a photo for OCR'
        $dialog.Filter = 'Images (*.png;*.jpg;*.jpeg;*.bmp;*.tif;*.tiff)|*.png;*.jpg;*.jpeg;*.bmp;*.tif;*.tiff|All files (*.*)|*.*'
        if ($dialog.ShowDialog() -ne [System.Windows.Forms.DialogResult]::OK) { return }
        $ImagePath = $dialog.FileName
    } finally {
        $dialog.Dispose()
    }
}

$file = Get-Item -LiteralPath $ImagePath
if ($file.PSIsContainer) {
    throw 'Select an image file.'
}

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethodDefinition -and
        $_.GetParameters().Length -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1

function Wait-WinRt($Operation, [Type] $ResultType) {
    $task = $asTask.MakeGenericMethod($ResultType).Invoke($null, @($Operation))
    $task.GetAwaiter().GetResult()
}

$storageFile = Wait-WinRt ([Windows.Storage.StorageFile]::GetFileFromPathAsync($file.FullName)) ([Windows.Storage.StorageFile])
$stream = Wait-WinRt ($storageFile.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
$bitmap = $null
try {
    $decoder = Wait-WinRt ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $transform = [Windows.Graphics.Imaging.BitmapTransform]::new()
    $limit = [Windows.Media.Ocr.OcrEngine]::MaxImageDimension
    $longEdge = [Math]::Max($decoder.PixelWidth, $decoder.PixelHeight)
    $targetEdge = [Math]::Min($limit, [Math]::Max($MinimumLongEdge, $longEdge))
    if ($longEdge -ne $targetEdge) {
        $ratio = $targetEdge / $longEdge
        $transform.ScaledWidth = [uint32][Math]::Max(1, [Math]::Floor($decoder.PixelWidth * $ratio))
        $transform.ScaledHeight = [uint32][Math]::Max(1, [Math]::Floor($decoder.PixelHeight * $ratio))
    }
    $decode = $decoder.GetSoftwareBitmapAsync(
        [Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8,
        [Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore,
        $transform,
        [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation,
        [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage
    )
    $bitmap = Wait-WinRt $decode ([Windows.Graphics.Imaging.SoftwareBitmap])
    $result = Wait-WinRt ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])

    $recognizedText = ($result.Lines | ForEach-Object { $_.Text }) -join [Environment]::NewLine
    if (-not $Json) {
        $recognizedText
        return
    }

    $lines = @(foreach ($line in $result.Lines) {
        [ordered]@{
            text = $line.Text
            words = @(foreach ($word in $line.Words) {
                $box = $word.BoundingRect
                [ordered]@{
                    text = $word.Text
                    x = $box.X
                    y = $box.Y
                    width = $box.Width
                    height = $box.Height
                }
            })
        }
    })
    [ordered]@{
        image = $file.Name
        language = $engine.RecognizerLanguage.LanguageTag
        width = $bitmap.PixelWidth
        height = $bitmap.PixelHeight
        text = $recognizedText
        lines = $lines
    } | ConvertTo-Json -Depth 6
} finally {
    if ($bitmap) { $bitmap.Dispose() }
    $stream.Dispose()
}

