# OCR

Double-click ocr.cmd and select an image, or drag an image onto ocr.cmd.
The recognized text appears in the console.

Run these examples from this folder in PowerShell.

    .\ocr.cmd "C:\Photos\invoice.png"
    .\ocr.cmd -ListLanguages
    .\ocr.cmd "C:\Photos\invoice.png" -Language de-DE -Json
    .\ocr.cmd "C:\Photos\invoice.png" | Set-Content -Encoding utf8 result.txt

The tool uses the OCR languages installed in Windows and processes images locally.
JSON includes the recognized text, processed image dimensions, and each word's rectangle.
Coordinates are in pixels from the top left of the processed image. If the image was
resized, use the JSON dimensions to scale the coordinates to an aligned image.

Check exact numbers and identifiers against the source photo. The word rectangles
can help reconstruct a table in a later step.
