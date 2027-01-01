$ErrorActionPreference = "Stop"

$root = "C:\Users\Administrator\Desktop\KE"
$assetsDir = Join-Path $root "assets"
$photoOut = Join-Path $root "assets\photos"
New-Item -ItemType Directory -Force -Path $photoOut | Out-Null

$code = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;

public class PhotoOptimizer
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
}
'@

Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing

$newPhotos = @(
    @{ src = "微信图片_20261231225651_111_21.jpg"; dst = "photo_10_sh_disney.jpg" },
    @{ src = "微信图片_20261231225652_112_21.jpg"; dst = "photo_11_sh_lujiazui.jpg" },
    @{ src = "微信图片_20261231225653_113_21.jpg"; dst = "photo_12_sh_bund.jpg" },
    @{ src = "微信图片_20261231225657_114_21.jpg"; dst = "photo_13_sh_sihang.jpg" },
    @{ src = "微信图片_20261231225658_115_21.jpg"; dst = "photo_14_nj_librairie.jpg" },
    @{ src = "微信图片_20261231225700_116_21.jpg"; dst = "photo_15_nj_wutong_road.jpg" },
    @{ src = "微信图片_20261231225701_117_21.jpg"; dst = "photo_16_nj_old_street.jpg" },
    @{ src = "微信图片_20261231225702_118_21.jpg"; dst = "photo_17_nj_wutong_bus.jpg" },
    @{ src = "微信图片_20261231225703_119_21.jpg"; dst = "photo_18_nj_pigeons.jpg" },
    @{ src = "微信图片_20261231225704_120_21.jpg"; dst = "photo_19_xm_calendar.jpg" },
    @{ src = "微信图片_20261231225705_121_21.jpg"; dst = "photo_20_xm_twintowers.jpg" },
    @{ src = "微信图片_20261231225707_122_21.jpg"; dst = "photo_21_xm_bookstore.jpg" },
    @{ src = "微信图片_20261231225932_123_21.jpg"; dst = "photo_22_bj_hogsmeade.jpg" },
    @{ src = "微信图片_20261231225933_124_21.jpg"; dst = "photo_23_bj_hogwarts.jpg" },
    @{ src = "微信图片_20261231225935_125_21.jpg"; dst = "photo_24_bj_universal_globe.jpg" },
    @{ src = "微信图片_20261231225937_126_21.jpg"; dst = "photo_25_bj_temple_front.jpg" },
    @{ src = "微信图片_20261231225938_127_21.jpg"; dst = "photo_26_bj_taihe_hall.jpg" }
)

foreach ($p in $newPhotos) {
    [PhotoOptimizer]::ResizePhoto((Join-Path $assetsDir $p.src), (Join-Path $photoOut $p.dst), 1600)
}
Write-Output "ALL 17 NEW CITY PHOTOS OPTIMIZED!"
