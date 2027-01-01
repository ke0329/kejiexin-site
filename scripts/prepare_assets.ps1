$ErrorActionPreference = "Stop"

$srcDir = "C:\Users\Administrator\Desktop\KE\expressions"
$outDir = "C:\Users\Administrator\Desktop\KE\assets\expressions"
$debugDir = "C:\Users\Administrator\Desktop\KE\assets\debug"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
New-Item -ItemType Directory -Force -Path $debugDir | Out-Null

$code = @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;

public class AssetProcessor
{
    public struct BBox {
        public int MinX, MinY, MaxX, MaxY;
        public int Width { get { return MaxX - MinX + 1; } }
        public int Height { get { return MaxY - MinY + 1; } }
        public float CenterX { get { return (MinX + MaxX) * 0.5f; } }
        public float CenterY { get { return (MinY + MaxY) * 0.5f; } }
    }

    static float GreenExcess(byte r, byte g, byte b) {
        float rf = r / 255f, gf = g / 255f, bf = b / 255f;
        float maxRB = rf > bf ? rf : bf;
        return gf - maxRB;
    }

    static float Clamp01(float v) {
        return v < 0f ? 0f : (v > 1f ? 1f : v);
    }

    static float SmoothStep(float e0, float e1, float x) {
        float t = Clamp01((x - e0) / (e1 - e0));
        return t * t * (3f - 2f * t);
    }

    public static byte[] GetRgbBytes(Bitmap bmp, out int stride) {
        Rectangle rect = new Rectangle(0, 0, bmp.Width, bmp.Height);
        BitmapData data = bmp.LockBits(rect, ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        stride = data.Stride;
        byte[] buf = new byte[stride * bmp.Height];
        Marshal.Copy(data.Scan0, buf, 0, buf.Length);
        bmp.UnlockBits(data);
        return buf;
    }

    public static BBox ComputeForegroundBBox(byte[] bgra, int w, int h, int stride) {
        int minX = w, minY = h, maxX = -1, maxY = -1;
        for (int y = 0; y < h; y++) {
            int row = y * stride;
            for (int x = 0; x < w; x++) {
                int idx = row + x * 4;
                byte b = bgra[idx], g = bgra[idx + 1], r = bgra[idx + 2];
                if (GreenExcess(r, g, b) < 0.25f) {
                    if (x < minX) minX = x;
                    if (x > maxX) maxX = x;
                    if (y < minY) minY = y;
                    if (y > maxY) maxY = y;
                }
            }
        }
        return new BBox { MinX = minX, MinY = minY, MaxX = maxX, MaxY = maxY };
    }

    // Build a small grayscale + mask feature grid for rigid upper-head alignment (top of hair through glasses)
    static void BuildFeatureGrid(byte[] bgra, int w, int h, int stride,
        float cx, float cy, float scale, int gw, int gh, out float[] lum, out float[] mask)
    {
        lum = new float[gw * gh];
        mask = new float[gw * gh];
        // Sample window in source around (cx, cy), covering width ~ 1.15*scale, height ~ 0.72*scale (upper 65% of head)
        // We map grid u in [-0.6, 0.6], v in [-0.62, 0.16] relative to reference head center & height
        for (int j = 0; j < gh; j++) {
            float v = -0.60f + (j / (float)(gh - 1)) * 0.78f; // from top of hair to just below glasses
            float sy = cy + v * scale;
            int iy = (int)Math.Round(sy);
            for (int i = 0; i < gw; i++) {
                float u = -0.58f + (i / (float)(gw - 1)) * 1.16f;
                float sx = cx + u * scale;
                int ix = (int)Math.Round(sx);
                int k = j * gw + i;
                if (ix < 0 || ix >= w || iy < 0 || iy >= h) {
                    lum[k] = 0f;
                    mask[k] = 0f;
                    continue;
                }
                int idx = iy * stride + ix * 4;
                byte b = bgra[idx], g = bgra[idx + 1], r = bgra[idx + 2];
                float ge = GreenExcess(r, g, b);
                float a = 1f - SmoothStep(0.08f, 0.32f, ge);
                mask[k] = a;
                lum[k] = a * (0.299f * r + 0.587f * g + 0.114f * b) / 255f;
            }
        }
    }

    static float[] ComputeGradMag(float[] f, int gw, int gh) {
        float[] g = new float[gw * gh];
        for (int j = 1; j < gh - 1; j++) {
            for (int i = 1; i < gw - 1; i++) {
                float dx = f[j * gw + (i + 1)] - f[j * gw + (i - 1)];
                float dy = f[(j + 1) * gw + i] - f[(j - 1) * gw + i];
                g[j * gw + i] = (float)Math.Sqrt(dx * dx + dy * dy);
            }
        }
        return g;
    }

    static float ScoreFeatures(float[] refMask, float[] refGrad, float[] tgtMask, float[] tgtGrad, int n) {
        // Combined silhouette L1 agreement + edge gradient correlation (locks both hair outline & glasses rims!)
        double maskDiff = 0;
        double dot = 0, n1 = 0, n2 = 0;
        for (int i = 0; i < n; i++) {
            maskDiff += Math.Abs(refMask[i] - tgtMask[i]);
            double g1 = refGrad[i];
            double g2 = tgtGrad[i];
            dot += g1 * g2;
            n1 += g1 * g1;
            n2 += g2 * g2;
        }
        double maskScore = 1.0 - (maskDiff / n);
        double gradCorr = (n1 > 1e-6 && n2 > 1e-6) ? (dot / Math.Sqrt(n1 * n2)) : 0.0;
        return (float)(0.55 * maskScore + 0.45 * gradCorr);
    }

    static void AlignToMaster(
        float[] refMask, float[] refGrad, int gw, int gh,
        byte[] tgtBgra, int w, int h, int stride,
        float initCx, float initCy, float initScale,
        out float bestCx, out float bestCy, out float bestScale, out float bestScore)
    {
        bestCx = initCx;
        bestCy = initCy;
        bestScale = initScale;
        bestScore = -999f;

        // 3-stage coarse-to-fine search
        float[] dScales = { 0.025f, 0.008f, 0.002f };
        float[] dPos = { 12f, 4f, 1.0f };
        int[] steps = { 4, 3, 3 };

        for (int stage = 0; stage < 3; stage++) {
            float curCx = bestCx, curCy = bestCy, curScale = bestScale;
            float ds = dScales[stage];
            float dp = dPos[stage];
            int st = steps[stage];
            for (int isc = -st; isc <= st; isc++) {
                float sc = curScale * (1f + isc * ds);
                for (int iy = -st; iy <= st; iy++) {
                    float cy = curCy + iy * dp;
                    for (int ix = -st; ix <= st; ix++) {
                        float cx = curCx + ix * dp;
                        float[] tLum, tMask;
                        BuildFeatureGrid(tgtBgra, w, h, stride, cx, cy, sc, gw, gh, out tLum, out tMask);
                        float[] tGrad = ComputeGradMag(tLum, gw, gh);
                        float score = ScoreFeatures(refMask, refGrad, tMask, tGrad, gw * gh);
                        if (score > bestScore) {
                            bestScore = score;
                            bestCx = cx;
                            bestCy = cy;
                            bestScale = sc;
                        }
                    }
                }
            }
        }
    }

    // Bilinear sample + chroma key + despill into target 1024x1024 ARGB
    static byte[] RenderAlignedKeyed(byte[] srcBgra, int sw, int sh, int sStride,
        float cx, float cy, float headScale, int outSize, float targetHeadFrac)
    {
        byte[] dst = new byte[outSize * outSize * 4];
        float pixelsPerHead = outSize * targetHeadFrac;
        float srcPerDst = headScale / pixelsPerHead;
        float halfOut = (outSize - 1) * 0.5f;

        for (int y = 0; y < outSize; y++) {
            float sy = cy + (y - halfOut) * srcPerDst;
            int y0 = (int)Math.Floor(sy);
            int y1 = y0 + 1;
            float fy = sy - y0;

            for (int x = 0; x < outSize; x++) {
                float sx = cx + (x - halfOut) * srcPerDst;
                int x0 = (int)Math.Floor(sx);
                int x1 = x0 + 1;
                float fx = sx - x0;

                int oIdx = (y * outSize + x) * 4;
                if (x0 < 0 || y0 < 0 || x1 >= sw || y1 >= sh) {
                    dst[oIdx] = 0; dst[oIdx + 1] = 0; dst[oIdx + 2] = 0; dst[oIdx + 3] = 0;
                    continue;
                }

                int i00 = y0 * sStride + x0 * 4;
                int i10 = y0 * sStride + x1 * 4;
                int i01 = y1 * sStride + x0 * 4;
                int i11 = y1 * sStride + x1 * 4;

                float w00 = (1f - fx) * (1f - fy);
                float w10 = fx * (1f - fy);
                float w01 = (1f - fx) * fy;
                float w11 = fx * fy;

                float b = (srcBgra[i00] * w00 + srcBgra[i10] * w10 + srcBgra[i01] * w01 + srcBgra[i11] * w11) / 255f;
                float g = (srcBgra[i00 + 1] * w00 + srcBgra[i10 + 1] * w10 + srcBgra[i01 + 1] * w01 + srcBgra[i11 + 1] * w11) / 255f;
                float r = (srcBgra[i00 + 2] * w00 + srcBgra[i10 + 2] * w10 + srcBgra[i01 + 2] * w01 + srcBgra[i11 + 2] * w11) / 255f;

                float maxRB = r > b ? r : b;
                float ge = g - maxRB;

                // Soft chroma-key matte tuned for #00FF00 pure green background + dark wispy hair
                float alpha = 1f - SmoothStep(0.035f, 0.28f, ge);

                if (alpha <= 0.002f) {
                    dst[oIdx] = 0; dst[oIdx + 1] = 0; dst[oIdx + 2] = 0; dst[oIdx + 3] = 0;
                    continue;
                }

                // Un-premultiply green background contamination on semi-transparent boundary pixels
                float fr = r, fg = g, fb = b;
                if (alpha < 0.998f) {
                    float invA = 1f / Math.Max(alpha, 0.22f);
                    fr = Clamp01(r * invA);
                    fb = Clamp01(b * invA);
                    fg = Clamp01((g - (1f - alpha) * 0.98f) * invA);
                }

                // Green spill suppression (despill)
                float fMaxRB = fr > fb ? fr : fb;
                float avgRB = 0.5f * (fr + fb);
                float spillLimit = Math.Min(fMaxRB, avgRB + 0.03f);
                if (fg > spillLimit) {
                    float spill = fg - spillLimit;
                    fg = spillLimit;
                    fr = Clamp01(fr + spill * 0.05f);
                    fb = Clamp01(fb + spill * 0.03f);
                }

                dst[oIdx] = (byte)Math.Round(fb * 255f);
                dst[oIdx + 1] = (byte)Math.Round(fg * 255f);
                dst[oIdx + 2] = (byte)Math.Round(fr * 255f);
                dst[oIdx + 3] = (byte)Math.Round(alpha * 255f);
            }
        }

        // Clean any isolated interior alpha holes (like tiny green glint inside eyes/glasses) via flood-fill from border
        bool[] bgVisited = new bool[outSize * outSize];
        Queue<int> q = new Queue<int>();
        for (int x = 0; x < outSize; x++) {
            q.Enqueue(x);
            q.Enqueue((outSize - 1) * outSize + x);
        }
        for (int y = 0; y < outSize; y++) {
            q.Enqueue(y * outSize);
            q.Enqueue(y * outSize + (outSize - 1));
        }
        while (q.Count > 0) {
            int p = q.Dequeue();
            if (bgVisited[p]) continue;
            byte a = dst[p * 4 + 3];
            if (a > 245) continue; // solid foreground barrier
            bgVisited[p] = true;
            int px = p % outSize, py = p / outSize;
            if (px > 0 && !bgVisited[p - 1]) q.Enqueue(p - 1);
            if (px + 1 < outSize && !bgVisited[p + 1]) q.Enqueue(p + 1);
            if (py > 0 && !bgVisited[p - outSize]) q.Enqueue(p - outSize);
            if (py + 1 < outSize && !bgVisited[p + outSize]) q.Enqueue(p + outSize);
        }
        for (int p = 0; p < outSize * outSize; p++) {
            if (!bgVisited[p] && dst[p * 4 + 3] < 255) {
                dst[p * 4 + 3] = 255;
            }
        }

        return dst;
    }

    static void SaveBgraPng(byte[] bgra, int w, int h, string path) {
        using (Bitmap bmp = new Bitmap(w, h, PixelFormat.Format32bppArgb)) {
            Rectangle rect = new Rectangle(0, 0, w, h);
            BitmapData data = bmp.LockBits(rect, ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
            Marshal.Copy(bgra, 0, data.Scan0, bgra.Length);
            bmp.UnlockBits(data);
            bmp.Save(path, ImageFormat.Png);
        }
    }

    // Separable box blur (3 passes approximates Gaussian blur smoothly)
    static float[] BlurFloat(float[] src, int w, int h, int radius) {
        float[] cur = (float[])src.Clone();
        float[] tmp = new float[w * h];
        for (int pass = 0; pass < 3; pass++) {
            // Horizontal
            for (int y = 0; y < h; y++) {
                int row = y * w;
                float sum = 0;
                int count = 0;
                for (int x = -radius; x <= radius; x++) {
                    int cx = Math.Max(0, Math.Min(w - 1, x));
                    sum += cur[row + cx];
                    count++;
                }
                for (int x = 0; x < w; x++) {
                    tmp[row + x] = sum / count;
                    int xOut = Math.Max(0, Math.Min(w - 1, x - radius));
                    int xIn = Math.Max(0, Math.Min(w - 1, x + radius + 1));
                    sum += cur[row + xIn] - cur[row + xOut];
                }
            }
            // Vertical
            for (int x = 0; x < w; x++) {
                float sum = 0;
                int count = 0;
                for (int y = -radius; y <= radius; y++) {
                    int cy = Math.Max(0, Math.Min(h - 1, y));
                    sum += tmp[cy * w + x];
                    count++;
                }
                for (int y = 0; y < h; y++) {
                    cur[y * w + x] = sum / count;
                    int yOut = Math.Max(0, Math.Min(h - 1, y - radius));
                    int yIn = Math.Max(0, Math.Min(h - 1, y + radius + 1));
                    sum += tmp[yIn * w + x] - tmp[yOut * w + x];
                }
            }
        }
        return cur;
    }

    // Generate soft feathered skin mask (1 = real facial skin, 0 = hair/background/glasses frame/eyes/lips)
    static byte[] BuildSkinMask(byte[] masterBgra, int size) {
        float[] rawSkin = new float[size * size];
        for (int y = 0; y < size; y++) {
            float ny = y / (float)(size - 1);
            for (int x = 0; x < size; x++) {
                float nx = x / (float)(size - 1);
                int idx = (y * size + x) * 4;
                float a = masterBgra[idx + 3] / 255f;
                if (a < 0.25f) {
                    rawSkin[y * size + x] = 0f;
                    continue;
                }
                float b = masterBgra[idx] / 255f;
                float g = masterBgra[idx + 1] / 255f;
                float r = masterBgra[idx + 2] / 255f;

                // YCbCr skin detector tuned for East Asian neutral studio skin tone
                float Y  = 0.299f * r + 0.587f * g + 0.114f * b;
                float Cb = 0.5f - 0.168736f * r - 0.331264f * g + 0.5f * b;
                float Cr = 0.5f + 0.5f * r - 0.418688f * g - 0.081312f * b;

                // Skin has warm Cr (> 0.525), lower Cb (< 0.49), moderate-bright luminance (Y > 0.24), R > G > B
                float warmCr = SmoothStep(0.515f, 0.555f, Cr) * (1f - SmoothStep(0.66f, 0.72f, Cr));
                float coolCb = SmoothStep(0.32f, 0.38f, Cb) * (1f - SmoothStep(0.475f, 0.515f, Cb));
                float bright = SmoothStep(0.22f, 0.34f, Y); // excludes dark hair, dark frames, pupils, eyebrows
                float rOverG = SmoothStep(0.015f, 0.06f, r - g);
                float gOverB = SmoothStep(0.01f, 0.055f, g - b);
                // Exclude reddish-pink lips (high Cr - Cb with lower G relative to R and positioned in lower mouth zone)
                float lipLike = SmoothStep(0.14f, 0.22f, r - g) * SmoothStep(0.08f, 0.16f, r - b);
                // Spatial zone checks (approximate in 1024x1024 aligned head, centered at 0.5, 0.5, head height 0.72)
                float mouthDistX = (nx - 0.50f) / 0.105f;
                float mouthDistY = (ny - 0.725f) / 0.062f;
                float inMouthBox = 1f - SmoothStep(0.75f, 1.15f, (float)Math.Sqrt(mouthDistX * mouthDistX + mouthDistY * mouthDistY));
                float lipExclude = inMouthBox * Math.Max(lipLike, 0.55f);

                // Exclude eye openings (left & right eye ovals behind glasses)
                float leX = (nx - 0.415f) / 0.055f, leY = (ny - 0.505f) / 0.028f;
                float reX = (nx - 0.585f) / 0.055f, reY = (ny - 0.505f) / 0.028f;
                float inLE = 1f - SmoothStep(0.75f, 1.2f, (float)Math.Sqrt(leX * leX + leY * leY));
                float inRE = 1f - SmoothStep(0.75f, 1.2f, (float)Math.Sqrt(reX * reX + reY * reY));
                float eyeExclude = Math.Max(inLE, inRE);

                // Exclude top crown & temple side hair zones so warm brown hair highlights never get blushed
                float aboveForehead = 1f - SmoothStep(0.32f, 0.42f, ny);
                float sideHairL = (1f - SmoothStep(0.27f, 0.33f, nx)) * (1f - SmoothStep(0.45f, 0.52f, ny));
                float sideHairR = SmoothStep(0.67f, 0.73f, nx) * (1f - SmoothStep(0.45f, 0.52f, ny));
                float hairZone = Math.Max(aboveForehead, Math.Max(sideHairL, sideHairR));

                float skin = a * warmCr * coolCb * bright * rOverG * gOverB;
                skin *= (1f - hairZone);
                skin *= (1f - 0.88f * eyeExclude);
                skin *= (1f - 0.88f * lipExclude);
                rawSkin[y * size + x] = Clamp01(skin);
            }
        }

        // Smooth feathering for organic blush transitions
        float[] blurred = BlurFloat(rawSkin, size, size, 7);

        byte[] maskBgra = new byte[size * size * 4];
        for (int i = 0; i < size * size; i++) {
            // Re-multiply by master alpha so mask never extends outside the head silhouette
            float a = masterBgra[i * 4 + 3] / 255f;
            // Boost contrast gently so cheek/nose/forehead skin reaches clean ~1.0 while hair stays ~0.0
            float v = Clamp01(blurred[i] * 1.35f) * a;
            byte bv = (byte)Math.Round(v * 255f);
            maskBgra[i * 4] = bv;
            maskBgra[i * 4 + 1] = bv;
            maskBgra[i * 4 + 2] = bv;
            maskBgra[i * 4 + 3] = 255;
        }
        return maskBgra;
    }

    public static void ProcessAll(string srcDir, string outDir, string debugDir) {
        var mapping = new Dictionary<string, string> {
            { "自然表情", "neutral" },
            { "微笑", "smile" },
            { "大笑", "laugh" },
            { "惊讶O型嘴", "surprised" },
            { "害怕", "scared" },
            { "皱眉生气", "angry" },
            { "吃痛", "pain" },
            { "闭眼", "closed" },
            { "单眼眨眼", "wink" },
            { "视线朝上", "look_up" },
            { "视线朝下", "look_down" },
            { "视线朝左", "look_left" },
            { "视线朝右", "look_right" },
            { "视线朝左上", "look_up_left" },
            { "视线朝右上", "look_up_right" },
            { "视线朝左下", "look_down_left" },
            { "视线朝右下", "look_down_right" }
        };

        string[] files = Directory.GetFiles(srcDir, "*.jpg");
        var keyToFile = new Dictionary<string, string>();
        foreach (string f in files) {
            string name = Path.GetFileNameWithoutExtension(f);
            string cnKey = name.Split('_')[0];
            if (mapping.ContainsKey(cnKey)) {
                keyToFile[mapping[cnKey]] = f;
            }
        }

        if (!keyToFile.ContainsKey("neutral")) {
            throw new Exception("Master neutral image not found!");
        }

        int outSize = 1024;
        float targetHeadFrac = 0.72f;
        int gw = 96, gh = 68;

        // 1. Load master neutral
        byte[] masterSrc;
        int mw, mh, mStride;
        using (Bitmap mbmp = new Bitmap(keyToFile["neutral"])) {
            mw = mbmp.Width; mh = mbmp.Height;
            masterSrc = GetRgbBytes(mbmp, out mStride);
        }
        BBox mBox = ComputeForegroundBBox(masterSrc, mw, mh, mStride);
        float mCx = mBox.CenterX;
        float mCy = mBox.CenterY;
        float mScale = mBox.Height;
        Console.WriteLine(string.Format("MASTER neutral: bbox=({0},{1})-({2},{3}) w={4} h={5} center=({6:F1},{7:F1})",
            mBox.MinX, mBox.MinY, mBox.MaxX, mBox.MaxY, mBox.Width, mBox.Height, mCx, mCy));

        float[] refLum, refMask;
        BuildFeatureGrid(masterSrc, mw, mh, mStride, mCx, mCy, mScale, gw, gh, out refLum, out refMask);
        float[] refGrad = ComputeGradMag(refLum, gw, gh);

        // Render master neutral
        byte[] masterAligned = RenderAlignedKeyed(masterSrc, mw, mh, mStride, mCx, mCy, mScale, outSize, targetHeadFrac);
        SaveBgraPng(masterAligned, outSize, outSize, Path.Combine(outDir, "neutral.png"));

        // Compute skin mask from aligned master neutral
        byte[] skinMask = BuildSkinMask(masterAligned, outSize);
        SaveBgraPng(skinMask, outSize, outSize, Path.Combine(Path.GetDirectoryName(outDir), "skin_mask.png"));
        Console.WriteLine("Saved skin_mask.png");

        // Also build a contact-sheet & overlay diff check for verification!
        var alignedResults = new Dictionary<string, byte[]>();
        alignedResults["neutral"] = masterAligned;

        // 2. Align & key all other 16 images
        foreach (var kv in keyToFile) {
            string id = kv.Key;
            if (id == "neutral") continue;
            byte[] src;
            int w, h, stride;
            using (Bitmap bmp = new Bitmap(kv.Value)) {
                w = bmp.Width; h = bmp.Height;
                src = GetRgbBytes(bmp, out stride);
            }
            BBox box = ComputeForegroundBBox(src, w, h, stride);
            // Initial guess: align top of head & horizontal center using bbox width/height
            float initCx = box.CenterX;
            // Use box width ratio as safer initial scale (since open mouth lengthens height!)
            float initScale = mScale * (box.Width / (float)mBox.Width);
            float initCy = box.MinY + initScale * 0.5f;

            float bestCx, bestCy, bestScale, score;
            AlignToMaster(refMask, refGrad, gw, gh, src, w, h, stride, initCx, initCy, initScale,
                out bestCx, out bestCy, out bestScale, out score);

            Console.WriteLine(string.Format("ALIGN {0,-15}: rawBox=({1},{2} {3}x{4}) -> cx={5:F1} cy={6:F1} sc={7:F1} (ratio={8:F3}) score={9:F4}",
                id, box.MinX, box.MinY, box.Width, box.Height, bestCx, bestCy, bestScale, bestScale / mScale, score));

            byte[] aligned = RenderAlignedKeyed(src, w, h, stride, bestCx, bestCy, bestScale, outSize, targetHeadFrac);

            // Enforce consistent upper-head/hair/ear outer silhouette (top 68% of canvas) against master neutral alpha
            // so wispy hair edges NEVER flicker or jump when switching expressions, while allowing lower jaw to drop slightly on open mouth!
            for (int y = 0; y < outSize; y++) {
                float ny = y / (float)(outSize - 1);
                // Blending zone: y < 0.66 uses master silhouette lock; y in [0.66, 0.76] fades out lock so chin/jaw can move naturally
                float lockW = 1f - SmoothStep(0.64f, 0.76f, ny);
                if (lockW <= 0f) continue;
                int row = y * outSize * 4;
                for (int x = 0; x < outSize; x++) {
                    int idx = row + x * 4;
                    float aCur = aligned[idx + 3] / 255f;
                    float aMas = masterAligned[idx + 3] / 255f;
                    // Smoothly clamp outer alpha to master in upper head so silhouette is 100% consistent
                    float aMin = Math.Min(aCur, aMas);
                    float aFinal = aCur * (1f - lockW) + aMin * lockW;
                    // If master has hair pixel and current has slight gap right at edge, softly blend master pixel to prevent edge flicker
                    if (aMas > aCur + 0.05f && lockW > 0.5f) {
                        float fill = (aMas - aCur) * lockW;
                        float total = aFinal + fill;
                        if (total > 0.001f) {
                            aligned[idx]     = (byte)Math.Round((aligned[idx]     * aFinal + masterAligned[idx]     * fill) / total);
                            aligned[idx + 1] = (byte)Math.Round((aligned[idx + 1] * aFinal + masterAligned[idx + 1] * fill) / total);
                            aligned[idx + 2] = (byte)Math.Round((aligned[idx + 2] * aFinal + masterAligned[idx + 2] * fill) / total);
                            aFinal = total;
                        }
                    }
                    aligned[idx + 3] = (byte)Math.Round(Clamp01(aFinal) * 255f);
                }
            }

            SaveBgraPng(aligned, outSize, outSize, Path.Combine(outDir, id + ".png"));
            alignedResults[id] = aligned;
        }

        // 3. Generate a 4x5 visual QA contact sheet on a checkerboard + dark backdrop + skin mask preview!
        int cell = 256;
        int cols = 5, rows = 4;
        using (Bitmap sheet = new Bitmap(cols * cell, rows * cell, PixelFormat.Format32bppArgb))
        using (Graphics g = Graphics.FromImage(sheet)) {
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            string[] order = {
                "neutral", "smile", "laugh", "surprised", "scared",
                "angry", "pain", "closed", "wink", "look_up",
                "look_down", "look_left", "look_right", "look_up_left", "look_up_right",
                "look_down_left", "look_down_right"
            };
            for (int idx = 0; idx < order.Length; idx++) {
                int r = idx / cols, c = idx % cols;
                int x0 = c * cell, y0 = r * cell;
                // Draw subtle checkerboard to prove transparency & zero green fringe
                for (int by = 0; by < cell; by += 16) {
                    for (int bx = 0; bx < cell; bx += 16) {
                        bool dark = ((bx / 16 + by / 16) % 2) == 0;
                        using (Brush br = new SolidBrush(dark ? Color.FromArgb(40, 44, 52) : Color.FromArgb(56, 62, 74))) {
                            g.FillRectangle(br, x0 + bx, y0 + by, 16, 16);
                        }
                    }
                }
                string p = Path.Combine(outDir, order[idx] + ".png");
                using (Bitmap item = new Bitmap(p)) {
                    g.DrawImage(item, x0, y0, cell, cell);
                }
                // Draw subtle red alignment crosshairs at glasses bridge & top/bottom so we can visually verify zero jump!
                using (Pen pen = new Pen(Color.FromArgb(90, 255, 80, 80), 1f)) {
                    g.DrawLine(pen, x0, y0 + cell * 0.50f, x0 + cell, y0 + cell * 0.50f);
                    g.DrawLine(pen, x0 + cell * 0.50f, y0, x0 + cell * 0.50f, y0 + cell);
                }
                using (Font fnt = new Font("Consolas", 11, FontStyle.Bold))
                using (Brush tb = new SolidBrush(Color.White)) {
                    g.DrawString(order[idx], fnt, tb, x0 + 6, y0 + 6);
                }
            }
            // Also draw skin_mask in cell 17
            using (Bitmap sm = new Bitmap(Path.Combine(Path.GetDirectoryName(outDir), "skin_mask.png"))) {
                g.DrawImage(sm, 2 * cell, 3 * cell, cell, cell);
                using (Font fnt = new Font("Consolas", 11, FontStyle.Bold))
                using (Brush tb = new SolidBrush(Color.Cyan)) {
                    g.DrawString("skin_mask", fnt, tb, 2 * cell + 6, 3 * cell + 6);
                }
            }
            sheet.Save(Path.Combine(debugDir, "contact_sheet.png"), ImageFormat.Png);
        }
        Console.WriteLine("ALL 17 ASSETS PROCESSED + contact_sheet.png saved!");
    }
}
'@

Add-Type -TypeDefinition $code -ReferencedAssemblies System.Drawing
[AssetProcessor]::ProcessAll($srcDir, $outDir, $debugDir)
