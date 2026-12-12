# serve.ps1 - tiny dependency-free static server so the ES-module game can
# run over http (file:// blocks module imports). No admin rights needed.
#
# Usage:  powershell -ExecutionPolicy Bypass -File serve.ps1 [-Port 8765]
param([int]$Port = 8765)

$ErrorActionPreference = "Stop"
# Root = the imgur-to-game arcade folder (two levels up from this script).
$Root = [System.IO.Path]::GetFullPath((Split-Path -Parent (Split-Path -Parent $PSScriptRoot)))

$types = @{
  ".html" = "text/html"; ".js" = "text/javascript"; ".mjs" = "text/javascript";
  ".css" = "text/css"; ".json" = "application/json"; ".png" = "image/png";
  ".jpg" = "image/jpeg"; ".svg" = "image/svg+xml"; ".ico" = "image/x-icon";
  ".txt" = "text/plain"; ".md" = "text/plain"; ".woff2" = "font/woff2";
}

$listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
$listener.Start()
Write-Host "Serving $Root"
Write-Host "Game:  http://localhost:$Port/games/tampa-rally-turbo/index.html"
Write-Host "Arcade: http://localhost:$Port/index.html"
Write-Host "Press Ctrl+C to stop."

function Send-Bytes($stream, [byte[]]$bytes, [string]$status, [string]$ctype) {
  $head = "HTTP/1.1 $status`r`nContent-Type: $ctype`r`nContent-Length: $($bytes.Length)`r`nConnection: close`r`n`r`n"
  $hb = [System.Text.Encoding]::ASCII.GetBytes($head)
  $stream.Write($hb, 0, $hb.Length)
  if ($bytes.Length) { $stream.Write($bytes, 0, $bytes.Length) }
  $stream.Flush()
}

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $stream = $client.GetStream()
      $stream.ReadTimeout = 8000
      $buf = New-Object byte[] 8192
      $n = $stream.Read($buf, 0, $buf.Length)
      if ($n -le 0) { continue }
      $req = [System.Text.Encoding]::ASCII.GetString($buf, 0, $n)
      $line1 = ($req -split "`r`n")[0]
      $path = ($line1 -split " ")[1]
      if ([string]::IsNullOrEmpty($path)) { $path = "/" }
      $path = ($path -split "\?")[0]
      $path = [System.Uri]::UnescapeDataString($path)
      if ($path -eq "/") { $path = "/index.html" }
      $rel = $path.TrimStart("/") -replace "/", "\"
      $file = [System.IO.Path]::GetFullPath([System.IO.Path]::Combine($Root, $rel))
      if ($file.StartsWith($Root) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
        $ext = [System.IO.Path]::GetExtension($file).ToLowerInvariant()
        $ctype = if ($types.ContainsKey($ext)) { $types[$ext] } else { "application/octet-stream" }
        $bytes = [System.IO.File]::ReadAllBytes($file)
        Send-Bytes $stream $bytes "200 OK" $ctype
      } else {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found: $path")
        Send-Bytes $stream $bytes "404 Not Found" "text/plain"
      }
    } catch {
      # ignore per-connection errors (browser preflight resets etc.)
    } finally {
      $client.Close()
    }
  }
} finally {
  $listener.Stop()
}