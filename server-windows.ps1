$ErrorActionPreference = 'Stop'
$rootPath = [IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\') + '\'
$listener = New-Object Net.Sockets.TcpListener ([Net.IPAddress]::Parse('127.0.0.1')),4173
try { $listener.Start() } catch { Write-Host 'Cannot start port 4173. Close another CampusLink window and try again.'; exit 1 }
Write-Host 'CampusLink: http://127.0.0.1:4173/'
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
      $range = ''
      while (($line = $reader.ReadLine()) -ne '') {
        if ($null -eq $line) { break }
        if ($line -match '^Range:\s*(.*)$') { $range = $Matches[1] }
      }
      $parts = $request.Split(' ')
      if ($parts[0] -ne 'GET' -and $parts[0] -ne 'HEAD') { throw 'Method not allowed' }
      $urlPath = [Uri]::UnescapeDataString(($parts[1] -split '\?')[0]).TrimStart('/')
      if ($urlPath -eq '') { $urlPath = 'index.html' }
      $fullPath = [IO.Path]::GetFullPath((Join-Path $rootPath $urlPath.Replace('/', '\')))
      if (-not $fullPath.StartsWith($rootPath, [StringComparison]::OrdinalIgnoreCase) -or -not [IO.File]::Exists($fullPath)) { throw 'Not found' }
      $extension = [IO.Path]::GetExtension($fullPath).ToLowerInvariant()
      if ($extension -notin @('.html','.js','.css','.svg','.png','.jpg','.webp','.woff2','.json','.glb','.mp4')) { throw 'Not found' }
      $mime = switch ($extension) { '.html' {'text/html; charset=utf-8'} '.js' {'text/javascript; charset=utf-8'} '.css' {'text/css; charset=utf-8'} '.svg' {'image/svg+xml'} '.png' {'image/png'} '.jpg' {'image/jpeg'} '.webp' {'image/webp'} '.woff2' {'font/woff2'} '.json' {'application/json'} '.glb' {'model/gltf-binary'} '.mp4' {'video/mp4'} default {'application/octet-stream'} }
      $body = [IO.File]::ReadAllBytes($fullPath)
      $from = 0; $count = $body.Length; $status = '200 OK'; $extra = ''
      if ($extension -eq '.mp4') {
        $extra = "Accept-Ranges: bytes`r`n"
        if ($range -match '^bytes=(\d+)-(\d*)$') {
          $from = [int64]$Matches[1]
          $last = $body.Length-1
          if ($Matches[2]) { $last = [Math]::Min($last,[int64]$Matches[2]) }
          if ($from -gt $last) {
            $header = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 416 Range Not Satisfiable`r`nContent-Range: bytes */$($body.Length)`r`nContent-Length: 0`r`nConnection: close`r`n`r`n")
            $stream.Write($header,0,$header.Length); continue
          }
          $count = $last-$from+1; $status = '206 Partial Content'
          $extra += "Content-Range: bytes $from-${last}/$($body.Length)`r`n"
        }
      }
      $header = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 $status`r`nContent-Type: $mime`r`nContent-Length: $count`r`n${extra}Cache-Control: no-store`r`nConnection: close`r`n`r`n")
      $stream.Write($header,0,$header.Length)
      if ($parts[0] -eq 'GET') { $stream.Write($body,$from,$count) }
    } catch {
      try { $body = [Text.Encoding]::ASCII.GetBytes("HTTP/1.1 404 Not Found`r`nContent-Length: 0`r`nConnection: close`r`n`r`n"); $stream.Write($body,0,$body.Length) } catch {}
    } finally { $client.Close() }
  }
} finally { $listener.Stop() }
