using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text.Json;
using Android.App;
using Android.Content;
using Android.Content.PM;
using Android.OS;
using Android.Provider;

namespace DanakuAndroid;

public sealed record ReleaseUpdateInfo(
    bool Ok,
    bool HasUpdate,
    string CurrentVersion,
    int CurrentVersionCode,
    string LatestVersion,
    string Changelog,
    string ApkUrl,
    string ApkFileName,
    long ApkSizeBytes,
    string ReleasePageUrl,
    string Source,
    string Error);

/// <summary>
/// Auto-Updater APK berbasis GitHub Releases (deathhc/danaku) dengan fallback update.json,
/// mengunduh APK ke cache dan membuka Android Package Installer (Android 7 sampai 15+).
/// </summary>
public static class AppUpdater
{
    public const string RepoOwner = "deathhc";
    public const string RepoName = "danaku";
    public const string LatestReleaseApi = $"https://api.github.com/repos/{RepoOwner}/{RepoName}/releases/latest";
    public const string FallbackUpdateJson = $"https://raw.githubusercontent.com/{RepoOwner}/{RepoName}/main/update.json";
    public const string ReleasesPageUrl = $"https://github.com/{RepoOwner}/{RepoName}/releases/latest";

    private static readonly HttpClient UpdateHttp = new(new HttpClientHandler
    {
        AllowAutoRedirect = true,
        MaxAutomaticRedirections = 8,
        AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate
    })
    {
        Timeout = TimeSpan.FromSeconds(180)
    };

    public static (int Code, string Name) GetLocalVersion(Context context)
    {
        try
        {
            var pm = context.PackageManager;
            var pkg = context.PackageName;
            if (pm != null && pkg != null)
            {
#pragma warning disable CA1422
                var pInfo = OperatingSystem.IsAndroidVersionAtLeast(33)
                    ? pm.GetPackageInfo(pkg, PackageManager.PackageInfoFlags.Of(0L))
                    : pm.GetPackageInfo(pkg, 0);
#pragma warning restore CA1422
                if (pInfo != null)
                {
                    int code = OperatingSystem.IsAndroidVersionAtLeast(28)
                        ? (int)pInfo.LongVersionCode
#pragma warning disable CA1422
                        : pInfo.VersionCode;
#pragma warning restore CA1422
                    return (code, pInfo.VersionName ?? "1.2.0");
                }
            }
        }
        catch { }

        return (3, "1.2.0");
    }

    public static async Task<ReleaseUpdateInfo> CheckForUpdateAsync(Context context)
    {
        var (localCode, localName) = GetLocalVersion(context);

        var candidate = await FetchFromGitHubApiAsync(localName).ConfigureAwait(false)
                        ?? await FetchFromUpdateJsonAsync(localName).ConfigureAwait(false);

        if (candidate == null)
        {
            return new ReleaseUpdateInfo(
                Ok: false,
                HasUpdate: false,
                CurrentVersion: localName,
                CurrentVersionCode: localCode,
                LatestVersion: "",
                Changelog: "",
                ApkUrl: "",
                ApkFileName: "",
                ApkSizeBytes: 0,
                ReleasePageUrl: ReleasesPageUrl,
                Source: "",
                Error: "Tidak dapat terhubung ke GitHub Releases atau belum ada rilis APK dipublikasikan.");
        }

        bool hasUpdate = IsNewerVersion(candidate.LatestVersion, localName);
        return candidate with
        {
            Ok = true,
            HasUpdate = hasUpdate,
            CurrentVersion = localName,
            CurrentVersionCode = localCode,
            Error = ""
        };
    }

    private static async Task<ReleaseUpdateInfo?> FetchFromGitHubApiAsync(string localVersion)
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, LatestReleaseApi);
            req.Headers.UserAgent.ParseAdd($"DANAKU-Android/{localVersion}");
            req.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/vnd.github+json"));

            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(12));
            using var resp = await UpdateHttp.SendAsync(req, cts.Token).ConfigureAwait(false);
            if (!resp.IsSuccessStatusCode) return null;

            string body = await resp.Content.ReadAsStringAsync(cts.Token).ConfigureAwait(false);
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            string tag = root.TryGetProperty("tag_name", out var tagEl) ? (tagEl.GetString() ?? "").Trim() : "";
            string versionClean = tag.TrimStart('v', 'V').Trim();
            if (string.IsNullOrWhiteSpace(versionClean)) return null;

            string changelog = root.TryGetProperty("body", out var bodyEl) ? (bodyEl.GetString() ?? "").Trim() : "";
            if (string.IsNullOrWhiteSpace(changelog))
                changelog = "Pembaruan performa dan perbaikan terbaru.";

            string htmlUrl = root.TryGetProperty("html_url", out var urlEl) ? (urlEl.GetString() ?? ReleasesPageUrl) : ReleasesPageUrl;
            if (string.IsNullOrWhiteSpace(htmlUrl)) htmlUrl = ReleasesPageUrl;

            string apkUrl = "";
            string apkName = $"DANAKU-v{versionClean}.apk";
            long apkSize = 0;

            if (root.TryGetProperty("assets", out var assetsEl) && assetsEl.ValueKind == JsonValueKind.Array)
            {
                foreach (var asset in assetsEl.EnumerateArray())
                {
                    string name = asset.TryGetProperty("name", out var nEl) ? (nEl.GetString() ?? "") : "";
                    if (name.EndsWith(".apk", StringComparison.OrdinalIgnoreCase))
                    {
                        apkUrl = asset.TryGetProperty("browser_download_url", out var dlEl) ? (dlEl.GetString() ?? "") : "";
                        apkName = name;
                        apkSize = asset.TryGetProperty("size", out var szEl) && szEl.TryGetInt64(out long sz) ? sz : 0;
                        break;
                    }
                }
            }

            if (string.IsNullOrWhiteSpace(apkUrl)) return null;

            return new ReleaseUpdateInfo(
                Ok: true,
                HasUpdate: false,
                CurrentVersion: localVersion,
                CurrentVersionCode: 0,
                LatestVersion: versionClean,
                Changelog: changelog,
                ApkUrl: apkUrl,
                ApkFileName: apkName,
                ApkSizeBytes: apkSize,
                ReleasePageUrl: htmlUrl,
                Source: "github-api",
                Error: "");
        }
        catch
        {
            return null;
        }
    }

    private static async Task<ReleaseUpdateInfo?> FetchFromUpdateJsonAsync(string localVersion)
    {
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, FallbackUpdateJson);
            req.Headers.UserAgent.ParseAdd($"DANAKU-Android/{localVersion}");

            using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(12));
            using var resp = await UpdateHttp.SendAsync(req, cts.Token).ConfigureAwait(false);
            if (!resp.IsSuccessStatusCode) return null;

            string body = await resp.Content.ReadAsStringAsync(cts.Token).ConfigureAwait(false);
            using var doc = JsonDocument.Parse(body);
            var root = doc.RootElement;

            string verRaw = root.TryGetProperty("versionName", out var vEl) ? (vEl.GetString() ?? "") : "";
            string versionClean = verRaw.Trim().TrimStart('v', 'V').Trim();
            string apkUrl = root.TryGetProperty("apkUrl", out var uEl) ? (uEl.GetString() ?? "").Trim() : "";
            if (string.IsNullOrWhiteSpace(versionClean) || string.IsNullOrWhiteSpace(apkUrl)) return null;

            string changelog = root.TryGetProperty("changelog", out var cEl) ? (cEl.GetString() ?? "").Trim() : "";
            if (string.IsNullOrWhiteSpace(changelog))
                changelog = "Pembaruan versi terbaru tersedia.";

            long apkSize = root.TryGetProperty("apkSizeBytes", out var szEl) && szEl.TryGetInt64(out long sz) ? sz : 0;
            string apkName = System.IO.Path.GetFileName(new Uri(apkUrl).LocalPath);
            if (string.IsNullOrWhiteSpace(apkName) || !apkName.EndsWith(".apk", StringComparison.OrdinalIgnoreCase))
                apkName = $"DANAKU-v{versionClean}.apk";

            return new ReleaseUpdateInfo(
                Ok: true,
                HasUpdate: false,
                CurrentVersion: localVersion,
                CurrentVersionCode: 0,
                LatestVersion: versionClean,
                Changelog: changelog,
                ApkUrl: apkUrl,
                ApkFileName: apkName,
                ApkSizeBytes: apkSize,
                ReleasePageUrl: ReleasesPageUrl,
                Source: "update-json",
                Error: "");
        }
        catch
        {
            return null;
        }
    }

    public static async Task<string> DownloadApkToCacheAsync(
        Context context,
        string apkUrl,
        string apkFileName,
        long expectedSizeBytes,
        Action<long, long, int> onProgress,
        CancellationToken ct)
    {
        var cacheDir = context.CacheDir ?? throw new InvalidOperationException("Direktori cache tidak tersedia.");
        var dir = new Java.IO.File(cacheDir, ReceiptFileProvider.CacheSubDir);
        if (!dir.Exists()) dir.Mkdirs();

        // Bersihkan file APK update lama agar hemat penyimpanan
        var oldFiles = dir.ListFiles();
        if (oldFiles != null)
        {
            foreach (var f in oldFiles)
            {
                try
                {
                    if (f.Name.EndsWith(".apk", StringComparison.OrdinalIgnoreCase))
                        f.Delete();
                }
                catch { }
            }
        }

        string safeName = SanitizeApkName(apkFileName);
        var outFile = new Java.IO.File(dir, safeName);

        var (_, localVersion) = GetLocalVersion(context);
        using var req = new HttpRequestMessage(HttpMethod.Get, apkUrl);
        req.Headers.UserAgent.ParseAdd($"DANAKU-Android/{localVersion}");

        using var resp = await UpdateHttp.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct).ConfigureAwait(false);
        if (!resp.IsSuccessStatusCode)
            throw new InvalidOperationException($"Server mengembalikan kode HTTP {(int)resp.StatusCode}.");

        long total = resp.Content.Headers.ContentLength ?? expectedSizeBytes;
        long downloaded = 0;

        await using var input = await resp.Content.ReadAsStreamAsync(ct).ConfigureAwait(false);
        await using (var output = System.IO.File.Create(outFile.AbsolutePath))
        {
            byte[] buffer = new byte[16 * 1024];
            long lastReportTicks = 0;
            int read;
            while ((read = await input.ReadAsync(buffer, ct).ConfigureAwait(false)) > 0)
            {
                await output.WriteAsync(buffer.AsMemory(0, read), ct).ConfigureAwait(false);
                downloaded += read;

                long nowTicks = System.Environment.TickCount64;
                if (nowTicks - lastReportTicks >= 120)
                {
                    lastReportTicks = nowTicks;
                    int pct = total > 0 ? Math.Clamp((int)(downloaded * 100 / total), 0, 100) : 0;
                    onProgress(downloaded, total, pct);
                }
            }
        }

        long finalTotal = Math.Max(total, downloaded);
        onProgress(downloaded, finalTotal, 100);
        return safeName;
    }

    public static bool CanRequestPackageInstalls(Context context)
    {
        if (OperatingSystem.IsAndroidVersionAtLeast(26))
        {
            try
            {
                return context.PackageManager?.CanRequestPackageInstalls() ?? true;
            }
            catch
            {
                return true;
            }
        }
        return true;
    }

    public static void OpenUnknownSourcesSettings(Activity activity)
    {
        if (!OperatingSystem.IsAndroidVersionAtLeast(26)) return;
        var uriPkg = Android.Net.Uri.Parse("package:" + activity.PackageName);
        var intent = new Intent(Settings.ActionManageUnknownAppSources, uriPkg);
        intent.AddFlags(ActivityFlags.NewTask);
        activity.StartActivity(intent);
    }

    public static void LaunchApkInstaller(Activity activity, string cacheFileName)
    {
        var apkUri = ReceiptFileProvider.GetUriForCacheFile(cacheFileName);
        var intent = new Intent(Intent.ActionView);
        intent.SetDataAndType(apkUri, "application/vnd.android.package-archive");
        intent.AddFlags(ActivityFlags.GrantReadUriPermission | ActivityFlags.NewTask);
        activity.StartActivity(intent);
    }

    public static bool IsNewerVersion(string remote, string current)
    {
        static int[] ParseParts(string v)
        {
            var segments = (v ?? "").Trim().TrimStart('v', 'V').Split('.');
            var list = new int[segments.Length];
            for (int i = 0; i < segments.Length; i++)
            {
                string digits = new string(segments[i].TakeWhile(char.IsDigit).ToArray());
                list[i] = int.TryParse(digits, out int n) ? n : 0;
            }
            return list;
        }

        var r = ParseParts(remote);
        var c = ParseParts(current);
        int max = Math.Max(r.Length, c.Length);
        for (int i = 0; i < max; i++)
        {
            int rv = i < r.Length ? r[i] : 0;
            int cv = i < c.Length ? c[i] : 0;
            if (rv != cv) return rv > cv;
        }
        return false;
    }

    private static string SanitizeApkName(string raw)
    {
        string baseName = System.IO.Path.GetFileName(string.IsNullOrWhiteSpace(raw) ? "danaku_update.apk" : raw);
        var chars = baseName.Select(ch => char.IsLetterOrDigit(ch) || ch == '.' || ch == '_' || ch == '-' ? ch : '_').ToArray();
        string cleaned = new string(chars);
        if (!cleaned.EndsWith(".apk", StringComparison.OrdinalIgnoreCase))
            cleaned += ".apk";
        return cleaned;
    }
}
