param(
    [int]$Port = 8765,
    [string]$Root = "C:\Users\Administrator\Desktop\KE"
)

$ErrorActionPreference = "Stop"

# High-performance C# static server with HTTP 206 Range streaming for large MP4 video playback
$serverCode = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;

public class RangeStaticServer
{
    static readonly Dictionary<string, string> MimeMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase) {
        { ".html", "text/html; charset=utf-8" },
        { ".css",  "text/css; charset=utf-8" },
        { ".js",   "application/javascript; charset=utf-8" },
        { ".png",  "image/png" },
        { ".jpg",  "image/jpeg" },
        { ".jpeg", "image/jpeg" },
        { ".webp", "image/webp" },
        { ".svg",  "image/svg+xml" },
        { ".json", "application/json; charset=utf-8" },
        { ".ico",  "image/x-icon" },
        { ".mp4",  "video/mp4" },
        { ".webm", "video/webm" },
        { ".mov",  "video/quicktime" }
    };

    public static void Start(int port, string root) {
        string rootFull = Path.GetFullPath(root);
        var listener = new HttpListener();
        string prefix = "http://127.0.0.1:" + port + "/";
        listener.Prefixes.Add(prefix);
        listener.Start();
        Console.WriteLine("STATIC_SERVER_READY " + prefix + " (root=" + rootFull + ", range=enabled)");
        Console.Out.Flush();

        try {
            while (listener.IsListening) {
                var ctx = listener.GetContext();
                ThreadPool.QueueUserWorkItem(_ => Handle(ctx, rootFull));
            }
        } finally {
            listener.Stop();
        }
    }

    static void Handle(HttpListenerContext ctx, string rootFull) {
        var req = ctx.Request;
        var res = ctx.Response;
        try {
            string relPath = Uri.UnescapeDataString(req.Url.AbsolutePath.TrimStart('/'));
            if (string.IsNullOrWhiteSpace(relPath)) relPath = "index.html";
            relPath = relPath.Replace('/', Path.DirectorySeparatorChar);
            string fullPath = Path.GetFullPath(Path.Combine(rootFull, relPath));

            if (!fullPath.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase) || !File.Exists(fullPath)) {
                res.StatusCode = 404;
                byte[] b = Encoding.UTF8.GetBytes("404 Not Found");
                res.ContentLength64 = b.Length;
                res.OutputStream.Write(b, 0, b.Length);
                return;
            }

            string ext = Path.GetExtension(fullPath);
            string mime;
            res.ContentType = MimeMap.TryGetValue(ext, out mime) ? mime : "application/octet-stream";
            res.Headers["Accept-Ranges"] = "bytes";
            res.Headers["Cache-Control"] = (ext.Equals(".mp4", StringComparison.OrdinalIgnoreCase) || ext.Equals(".jpg", StringComparison.OrdinalIgnoreCase) || ext.Equals(".png", StringComparison.OrdinalIgnoreCase))
                ? "public, max-age=300" : "no-cache";

            var fi = new FileInfo(fullPath);
            long totalLen = fi.Length;
            long start = 0;
            long end = totalLen - 1;
            bool isPartial = false;

            string rangeHeader = req.Headers["Range"];
            if (!string.IsNullOrEmpty(rangeHeader) && rangeHeader.StartsWith("bytes=", StringComparison.OrdinalIgnoreCase)) {
                string spec = rangeHeader.Substring(6).Split(',')[0].Trim();
                string[] parts = spec.Split('-');
                if (parts.Length == 2) {
                    bool hasStart = !string.IsNullOrEmpty(parts[0]);
                    bool hasEnd = !string.IsNullOrEmpty(parts[1]);
                    if (hasStart) long.TryParse(parts[0], out start);
                    if (hasEnd) {
                        long parsedEnd;
                        if (long.TryParse(parts[1], out parsedEnd)) end = parsedEnd;
                    }
                    if (!hasStart && hasEnd) {
                        long suffix;
                        if (long.TryParse(parts[1], out suffix)) {
                            start = Math.Max(0, totalLen - suffix);
                            end = totalLen - 1;
                        }
                    }
                    if (start < 0) start = 0;
                    if (end >= totalLen) end = totalLen - 1;
                    // Cap open-ended Range chunks (e.g. bytes=0-) to 4 MB so browser video playback
                    // and rapid seeking never stall or trigger 200+ MB aborted disk reads!
                    if (hasStart && !hasEnd) {
                        const long MaxChunk = 4L * 1024 * 1024;
                        if (end - start + 1 > MaxChunk) {
                            end = start + MaxChunk - 1;
                        }
                    }
                    if (start <= end) {
                        isPartial = true;
                    }
                }
            }

            long contentLen = (end - start) + 1;
            if (isPartial) {
                res.StatusCode = 206;
                res.Headers["Content-Range"] = string.Format("bytes {0}-{1}/{2}", start, end, totalLen);
            } else {
                res.StatusCode = 200;
            }
            res.ContentLength64 = contentLen;

            if (req.HttpMethod.Equals("HEAD", StringComparison.OrdinalIgnoreCase)) {
                return;
            }

            using (var fs = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 262144, FileOptions.SequentialScan)) {
                fs.Seek(start, SeekOrigin.Begin);
                byte[] buffer = new byte[262144];
                long remaining = contentLen;
                while (remaining > 0) {
                    int toRead = (int)Math.Min(buffer.Length, remaining);
                    int read = fs.Read(buffer, 0, toRead);
                    if (read <= 0) break;
                    res.OutputStream.Write(buffer, 0, read);
                    remaining -= read;
                }
            }
        } catch {
            // Client aborted range request (normal during video seeking)
        } finally {
            try { res.OutputStream.Close(); } catch {}
        }
    }
}
'@

Add-Type -TypeDefinition $serverCode
[RangeStaticServer]::Start($Port, $Root)
