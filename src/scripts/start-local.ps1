param(
  [int]$Port = 8765,
  [switch]$NoBrowser
)

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$Root = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$Listener = New-Object System.Net.HttpListener
$LocalPrefix = "http://localhost:$Port/"

try {
  $Listener.Prefixes.Add($LocalPrefix)
  $Listener.Start()
} catch {
  Write-Host "端口 $Port 已被占用或启动失败，尝试使用端口 8788..." -ForegroundColor Yellow
  $Port = 8788
  $LocalPrefix = "http://localhost:$Port/"
  $Listener = New-Object System.Net.HttpListener
  $Listener.Prefixes.Add($LocalPrefix)
  $Listener.Start()
}

$MimeTypes = @{
  ".html" = "text/html; charset=utf-8"
  ".css"  = "text/css; charset=utf-8"
  ".js"   = "application/javascript; charset=utf-8"
  ".json" = "application/json; charset=utf-8"
  ".svg"  = "image/svg+xml"
  ".png"  = "image/png"
  ".ico"  = "image/x-icon"
  ".webmanifest" = "application/manifest+json; charset=utf-8"
}

Write-Host ""
Write-Host "==========================================" -ForegroundColor Green
Write-Host "  森屿 (GroveDay) 本地服务已启动！" -ForegroundColor Green
Write-Host "  访问地址: $LocalPrefix" -ForegroundColor Cyan
Write-Host "  数据 100% 存储在浏览器本地，按 Ctrl+C 停止服务" -ForegroundColor Gray
Write-Host "==========================================" -ForegroundColor Green
Write-Host ""

if (-not $NoBrowser) {
  Start-Process $LocalPrefix
}

try {
  while ($Listener.IsListening) {
    $Context = $Listener.GetContext()
    $Request = $Context.Request
    $Response = $Context.Response

    $RelPath = $Request.Url.AbsolutePath.TrimStart('/')
    if ([string]::IsNullOrWhiteSpace($RelPath)) { $RelPath = "index.html" }
    $RelPath = [System.Uri]::UnescapeDataString($RelPath) -replace '/', '\'
    $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $RelPath))

    if (-not $FullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase)) {
      $Response.StatusCode = 403
      $Response.Close()
      continue
    }

    if (Test-Path $FullPath -PathType Leaf) {
      $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
      $ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
      $Bytes = [System.IO.File]::ReadAllBytes($FullPath)
      $Response.ContentType = $ContentType
      $Response.ContentLength64 = $Bytes.Length
      $Response.Headers.Add("Cache-Control", "no-cache")
      $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    } else {
      $Response.StatusCode = 404
      $NotFound = [System.Text.Encoding]::UTF8.GetBytes("Not Found")
      $Response.OutputStream.Write($NotFound, 0, $NotFound.Length)
    }
    $Response.Close()
  }
} finally {
  $Listener.Stop()
  $Listener.Close()
}
