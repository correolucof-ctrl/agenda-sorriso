Add-Type -AssemblyName System.Drawing

$outPath = Join-Path (Split-Path $PSScriptRoot -Parent) 'public/meta-app-icon.png'
$bitmap = [System.Drawing.Bitmap]::new(1024, 1024)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.Clear([System.Drawing.Color]::Transparent)

function New-RoundedPath([int]$x, [int]$y, [int]$width, [int]$height, [int]$radius) {
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $diameter = $radius * 2
  $path.AddArc($x, $y, $diameter, $diameter, 180, 90)
  $path.AddArc($x + $width - $diameter, $y, $diameter, $diameter, 270, 90)
  $path.AddArc($x + $width - $diameter, $y + $height - $diameter, $diameter, $diameter, 0, 90)
  $path.AddArc($x, $y + $height - $diameter, $diameter, $diameter, 90, 90)
  $path.CloseFigure()
  return $path
}

$background = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#245B69'))
$white = [System.Drawing.Pen]::new([System.Drawing.Color]::White, 56)
$green = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#62D3B0'), 62)
$white.StartCap = $white.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
$green.StartCap = $green.EndCap = [System.Drawing.Drawing2D.LineCap]::Round

try {
  $tile = New-RoundedPath 24 24 976 976 240
  $calendar = New-RoundedPath 219 282 586 490 86
  try {
    $graphics.FillPath($background, $tile)
    $graphics.DrawPath($white, $calendar)
    $graphics.DrawLine($white, 355, 230, 355, 338)
    $graphics.DrawLine($white, 669, 230, 669, 338)
    $graphics.DrawBezier($green, 344, 560, 425, 711, 599, 711, 680, 560)
  } finally {
    $tile.Dispose()
    $calendar.Dispose()
  }
  $bitmap.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
} finally {
  $background.Dispose()
  $white.Dispose()
  $green.Dispose()
  $graphics.Dispose()
  $bitmap.Dispose()
}
