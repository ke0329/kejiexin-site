$ErrorActionPreference = "Stop"

$root = "C:\Users\Administrator\Desktop\KE"
$photoOut = Join-Path $root "assets\photos"
$socialOut = Join-Path $root "assets\social"
New-Item -ItemType Directory -Force -Path $photoOut | Out-Null
New-Item -ItemType Directory -Force -Path $socialOut | Out-Null

$code = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;

public class MediaPrep
{
    static void FixExifOrientation(Image img) {
        const int ExifOrientationId = 0x0112;
        if (!img.PropertyIdList.Contains(ExifOrientationId)) return;
        var prop = img.GetPropertyItem(ExifOrientationId);
        int val = BitConverter.ToUInt16(prop.Value, 0);
        RotateFlipType rft = RotateFlipType.RotateNoneFlipNone;
        switch (val) {
            case 2: rft = RotateFlipType.RotateNoneFlipX; break;
            case 3: rft = RotateFlipType.Rotate180FlipNone; break;
            case 4: rft = RotateFlipType.Rotate180FlipX; break;
            case 5: rft = RotateFlipType.Rotate90FlipX; break;
            case 6: rft = RotateFlipType.Rotate90FlipNone; break;
            case 7: rft = RotateFlipType.Rotate270FlipX; break;
            case 8: rft = RotateFlipType.Rotate270FlipNone; break;
        }
        if (rft != RotateFlipType.RotateNoneFlipNone) {
            img.RotateFlip(rft);
            try { img.RemovePropertyItem(ExifOrientationId); } catch {}
        }
    }

    static ImageCodecInfo GetJpegCodec() {
        return ImageCodecInfo.GetImageEncoders().First(c => c.FormatID == ImageFormat.Jpeg.Guid);
    }

    static void SaveJpeg(Bitmap bmp, string path, long quality) {
        var enc = GetJpegCodec();
        var ep = new EncoderParameters(1);
        ep.Param[0] = new EncoderParameter(Encoder.Quality, quality);
        bmp.Save(path, enc, ep);
    }

    public static void ResizePhoto(string srcPath, string dstPath, int maxDim) {
        using (var src = Image.FromFile(srcPath)) {
            FixExifOrientation(src);
            double scale = Math.Min(1.0, (double)maxDim / Math.Max(src.Width, src.Height));
            int nw = Math.Max(1, (int)Math.Round(src.Width * scale));
            int nh = Math.Max(1, (int)Math.Round(src.Height * scale));
            using (var dst = new Bitmap(nw, nh, PixelFormat.Format24bppRgb))
            using (var g = Graphics.FromImage(dst)) {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.DrawImage(src, 0, 0, nw, nh);
                SaveJpeg(dst, dstPath, 88L);
            }
            Console.WriteLine(string.Format("PHOTO {0} -> {1} ({2}x{3} => {4}x{5})",
                Path.GetFileName(srcPath), Path.GetFileName(dstPath), src.Width, src.Height, nw, nh));
        }
    }

    // Crop normalized box [x0, y0, x1, y1] from source screenshot and resize cleanly
    public static void CropSocial(string srcPath, string dstPath, float x0, float y0, float x1, float y1, int targetW) {
        using (var src = Image.FromFile(srcPath)) {
            FixExifOrientation(src);
            int sx = (int)Math.Round(src.Width * x0);
            int sy = (int)Math.Round(src.Height * y0);
            int sw = Math.Max(1, (int)Math.Round(src.Width * (x1 - x0)));
            int sh = Math.Max(1, (int)Math.Round(src.Height * (y1 - y0)));
            int tw = Math.Min(targetW, sw);
            int th = Math.Max(1, (int)Math.Round(sh * (tw / (double)sw)));
            using (var dst = new Bitmap(tw, th, PixelFormat.Format32bppArgb))
            using (var g = Graphics.FromImage(dst)) {
                g.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g.SmoothingMode = SmoothingMode.HighQuality;
                g.PixelOffsetMode = PixelOffsetMode.HighQuality;
                g.DrawImage(src, new Rectangle(0, 0, tw, th), new Rectangle(sx, sy, sw, sh), GraphicsUnit.Pixel);
                dst.Save(dstPath, ImageFormat.Png);
            }
            Console.WriteLine(string.Format("SOCIAL {0} -> {1} (src {2}x{3}, crop {4}x{5} => {6}x{7})",
                Path.GetFileName(srcPath), Path.GetFileName(dstPath), src.Width, src.Height, sw, sh, tw, th));
        }
    }
}
'@

Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing

$photos = @(
    @{ src = "微信图片_20261231210933_92_21.jpg";  dst = "photo_01_hk_peninsula.jpg" },
    @{ src = "微信图片_20261231210937_93_21.jpg";  dst = "photo_02_hk_victoria.jpg" },
    @{ src = "微信图片_20261231210945_94_21.jpg";  dst = "photo_03_bj_corner_tower.jpg" },
    @{ src = "微信图片_20261231210952_95_21.jpg";  dst = "photo_04_bj_temple_heaven.jpg" },
    @{ src = "微信图片_20261231210957_96_21.jpg";  dst = "photo_05_bj_tiananmen.jpg" },
    @{ src = "微信图片_20261231211000_97_21.jpg";  dst = "photo_06_bj_grand_hall.jpg" },
    @{ src = "微信图片_20261231211001_98_21.jpg";  dst = "photo_07_griffin_statue.jpg" },
    @{ src = "微信图片_20261231211003_99_21.jpg";  dst = "photo_08_park_dusk.jpg" },
    @{ src = "微信图片_20261231211023_100_21.jpg"; dst = "photo_09_park_sunbeams.jpg" }
)

foreach ($p in $photos) {
    [MediaPrep]::ResizePhoto((Join-Path $root $p.src), (Join-Path $photoOut $p.dst), 1600)
}

# Beautified / cleaned crops of the 4 social screenshots:
# Instagram QR card (105_21): centered symmetrically
[MediaPrep]::CropSocial((Join-Path $root "微信图片_20261231211111_105_21.jpg"), (Join-Path $socialOut "ig_card.png"), 0.0, 0.145, 1.0, 0.815, 760)

# X Profile card (107_21): clean profile banner + avatar + handle + bio stats
[MediaPrep]::CropSocial((Join-Path $root "微信图片_20261231211203_107_21.jpg"), (Join-Path $socialOut "x_card.png"), 0.0, 0.185, 1.0, 0.625, 760)

# Douyin QR card (108_21): remove bottom instruction footer ("保存图片到相册 -> 打开抖音扫一扫")
[MediaPrep]::CropSocial((Join-Path $root "微信图片_20261231211311_108_21.jpg"), (Join-Path $socialOut "douyin_card.png"), 0.0, 0.0, 1.0, 0.76, 760)

# Xiaohongshu card (109_21): keep full crisp card
[MediaPrep]::CropSocial((Join-Path $root "微信图片_20261231211329_109_21.jpg"), (Join-Path $socialOut "xhs_card.png"), 0.0, 0.0, 1.0, 1.0, 760)
