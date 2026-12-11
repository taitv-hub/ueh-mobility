$ErrorActionPreference = 'Stop'
$rootPath = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$listener = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Parse('127.0.0.1')),4173
try { $listener.Start() } catch { Write-Host 'Cannot start port 4173. Close another UEH Mobility window and try again.'; exit 1 }
Write-Host 'UEH Mobility: http://127.0.0.1:4173/'
Write-Host 'Keep this window open. Press Ctrl+C to stop.'
Start-Process 'http://127.0.0.1:4173/'
try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $client.ReceiveTimeout = 3000
      $stream = $client.GetStream()
      $reader = New-Object IO.StreamReader($stream, [Text.Encoding]::ASCII, $false, 1024, $true)
      $request = $reader.ReadLine()
      if (-not $request) { continue }
      while (($line = $reader.ReadLine()) -ne '') { if ($null -eq $line) { break } }
      $parts = $request.Split(' ')
      if ($parts[0] -ne 'GET') { throw 'Method not allowed' }
      $urlPath = [Uri]::UnescapeDataString(($parts[1] -split '\?')[0]).TrimStart('/')
      if ($urlPath -eq '') { $urlPath = 'index.html' }
      $fullPath = [IO.Path]::GetFullPath((Join-Path $rootPath $urlPath.Replace('/', '\')))
      if (-not $fullPath.StartsWith($rootPath, [StringComparison]::OrdinalIgnoreCase) -or -not [IO.File]::Exists($fullPath)) { throw 'Not found' }
      $extension = [IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      if ($extension -notin @('.html','.js','.css','.svg','.png')) { throw 'Not found' }
      $mime = switch ($extension) { '.html' {'text/html; charset=utf-8'} '.js' {'text/javascript; charset=utf-8'} '.css' {'text/css; charset=utf-8'} '.svg' {'image/svg+xml'} '.png' {'image/png'} default {'application/octet-stream'} }
      $body = [IO.File]::ReadAllBytes($fullPath)
      $header = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 200 OK`r`nContent-Type: $mime`r`nContent-Length: $($body.Length)`r`nCache-Control: no-store`r`nConnection: close`r`n`r`n")
      $stream.Write($header,0,$header.Length); $stream.Write($body,0,$body.Length)
    } catch {
      try { $body = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 404 Not Found`r`nContent-Length: 0`r`nConnection: close`r`n`r`n"); $stream.Write($body,0,$body.Length) } catch {}
    } finally { $client.Close() }
  }
} finally { $listener.Stop() }
