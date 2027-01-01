$ErrorActionPreference = "Stop"

$src = "C:\Users\Administrator\Desktop\KE\cs2素材\27654e44-output.mp4"
$dstDir = "C:\Users\Administrator\Desktop\KE\assets\videos"
New-Item -ItemType Directory -Force -Path $dstDir | Out-Null
$dst = Join-Path $dstDir "clip3_faststart.mp4"

$code = @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

public class QtFastStart
{
    struct Atom {
        public string Type;
        public long Offset;
        public long Size;
    }

    static uint ReadU32BE(byte[] buf, int off) {
        return ((uint)buf[off] << 24) | ((uint)buf[off + 1] << 16) | ((uint)buf[off + 2] << 8) | buf[off + 3];
    }

    static ulong ReadU64BE(byte[] buf, int off) {
        return ((ulong)ReadU32BE(buf, off) << 32) | ReadU32BE(buf, off + 4);
    }

    static void WriteU32BE(byte[] buf, int off, uint val) {
        buf[off]     = (byte)((val >> 24) & 0xFF);
        buf[off + 1] = (byte)((val >> 16) & 0xFF);
        buf[off + 2] = (byte)((val >> 8) & 0xFF);
        buf[off + 3] = (byte)(val & 0xFF);
    }

    static void WriteU64BE(byte[] buf, int off, ulong val) {
        WriteU32BE(buf, off, (uint)(val >> 32));
        WriteU32BE(buf, off + 4, (uint)(val & 0xFFFFFFFF));
    }

    // Recursively walk container atoms inside moov and shift stco / co64 chunk offsets by delta
    static readonly HashSet<string> Containers = new HashSet<string> {
        "moov", "trak", "mdia", "minf", "stbl", "edts", "udta"
    };

    static void PatchOffsets(byte[] moov, int start, int end, long delta, ref int stcoPatched, ref int co64Patched) {
        int pos = start;
        while (pos + 8 <= end) {
            long size = ReadU32BE(moov, pos);
            string type = Encoding.ASCII.GetString(moov, pos + 4, 4);
            int headerSize = 8;
            if (size == 1 && pos + 16 <= end) {
                size = (long)ReadU64BE(moov, pos + 8);
                headerSize = 16;
            } else if (size == 0) {
                size = end - pos;
            }
            if (size < headerSize || pos + size > end) break;

            int bodyStart = pos + headerSize;
            int bodyEnd = (int)(pos + size);

            if (Containers.Contains(type)) {
                PatchOffsets(moov, bodyStart, bodyEnd, delta, ref stcoPatched, ref co64Patched);
            } else if (type == "stco") {
                // FullBox: 4 bytes version/flags + 4 bytes entry_count + entry_count * 4 bytes
                uint count = ReadU32BE(moov, bodyStart + 4);
                int p = bodyStart + 8;
                for (uint i = 0; i < count; i++, p += 4) {
                    long oldOff = ReadU32BE(moov, p);
                    long newOff = oldOff + delta;
                    if (newOff > uint.MaxValue) throw new Exception("32-bit stco overflow!");
                    WriteU32BE(moov, p, (uint)newOff);
                    stcoPatched++;
                }
            } else if (type == "co64") {
                uint count = ReadU32BE(moov, bodyStart + 4);
                int p = bodyStart + 8;
                for (uint i = 0; i < count; i++, p += 8) {
                    ulong oldOff = ReadU64BE(moov, p);
                    ulong newOff = (ulong)((long)oldOff + delta);
                    WriteU64BE(moov, p, newOff);
                    co64Patched++;
                }
            }

            pos = bodyEnd;
        }
    }

    public static void Convert(string srcPath, string dstPath) {
        var atoms = new List<Atom>();
        using (var fs = File.OpenRead(srcPath)) {
            byte[] hdr = new byte[16];
            long len = fs.Length;
            while (fs.Position + 8 <= len) {
                long off = fs.Position;
                fs.Read(hdr, 0, 8);
                long size = ReadU32BE(hdr, 0);
                string type = Encoding.ASCII.GetString(hdr, 4, 4);
                if (size == 1) {
                    fs.Read(hdr, 8, 8);
                    size = (long)ReadU64BE(hdr, 8);
                } else if (size == 0) {
                    size = len - off;
                }
                atoms.Add(new Atom { Type = type, Offset = off, Size = size });
                fs.Position = off + size;
            }
        }

        Atom? ftyp = null;
        Atom? moov = null;
        var rest = new List<Atom>();
        foreach (var a in atoms) {
            if (a.Type == "ftyp" && !ftyp.HasValue) ftyp = a;
            else if (a.Type == "moov" && !moov.HasValue) moov = a;
            else rest.Add(a);
        }

        if (!ftyp.HasValue || !moov.HasValue) {
            throw new Exception("Missing ftyp or moov atom!");
        }

        // Compute exact byte shift for all data boxes moved after moov:
        // Original layout: ftyp, [rest...], moov
        // New layout:      ftyp, moov, [rest...]
        // => Every box in rest shifts forward by exactly +moov.Size!
        long delta = moov.Value.Size;

        byte[] ftypBytes = new byte[ftyp.Value.Size];
        byte[] moovBytes = new byte[moov.Value.Size];
        using (var fs = File.OpenRead(srcPath)) {
            fs.Seek(ftyp.Value.Offset, SeekOrigin.Begin);
            fs.Read(ftypBytes, 0, ftypBytes.Length);
            fs.Seek(moov.Value.Offset, SeekOrigin.Begin);
            fs.Read(moovBytes, 0, moovBytes.Length);
        }

        int stcoPatched = 0, co64Patched = 0;
        PatchOffsets(moovBytes, 0, moovBytes.Length, delta, ref stcoPatched, ref co64Patched);
        Console.WriteLine(string.Format("Patched stco={0}, co64={1}, delta=+{2} bytes", stcoPatched, co64Patched, delta));

        using (var srcFs = File.OpenRead(srcPath))
        using (var dstFs = File.Create(dstPath)) {
            dstFs.Write(ftypBytes, 0, ftypBytes.Length);
            dstFs.Write(moovBytes, 0, moovBytes.Length);
            byte[] buf = new byte[1024 * 1024];
            foreach (var a in rest) {
                srcFs.Seek(a.Offset, SeekOrigin.Begin);
                long rem = a.Size;
                while (rem > 0) {
                    int r = srcFs.Read(buf, 0, (int)Math.Min(buf.Length, rem));
                    if (r <= 0) break;
                    dstFs.Write(buf, 0, r);
                    rem -= r;
                }
            }
        }
        Console.WriteLine("FASTSTART COMPLETE -> " + dstPath);
    }
}
'@

Add-Type -TypeDefinition $code
[QtFastStart]::Convert($src, $dst)
