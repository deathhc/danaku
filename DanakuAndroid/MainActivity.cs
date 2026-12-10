using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using Android;
using Android.App;
using Android.Content;
using Android.Content.PM;
using Android.Graphics;
using Android.Net;
using Android.OS;
using Android.Provider;
using Android.Views;
using Android.Webkit;
using Android.Widget;
using Java.Interop;

namespace DanakuAndroid;

[Activity(
    Label = "@string/app_name",
    MainLauncher = true,
    ConfigurationChanges = ConfigChanges.Orientation | ConfigChanges.ScreenSize | ConfigChanges.KeyboardHidden,
    WindowSoftInputMode = SoftInput.AdjustResize)]
public sealed class MainActivity : Activity
{
    private const string VirtualHost = "danaku.local";
    private const string StartUrl = $"https://{VirtualHost}/index.html";
    private const int ReqRuntimePermissions = 1001;
    private const int ReqFileChooser = 2001;
    private const int ReqNativeCamera = 2002;

    private static readonly HttpClient SharedHttp = new(new HttpClientHandler
    {
        AllowAutoRedirect = true,
        MaxAutomaticRedirections = 10,
        AutomaticDecompression = DecompressionMethods.GZip | DecompressionMethods.Deflate
    })
    {
        Timeout = TimeSpan.FromSeconds(60)
    };

    private FrameLayout? _rootContainer;
    private WebView? _webView;
    private IValueCallback? _pendingFileCallback;
    private Android.Net.Uri? _pendingCameraUri;
    private ConnectivityManager? _connectivityManager;
    private NetworkRestoreCallback? _networkCallback;
    private bool _pageLoaded;
    private CancellationTokenSource? _updateDownloadCts;
    private string _downloadedApkFileName = "";
    private string _pendingInstallApkFileName = "";

    protected override void OnCreate(Bundle? savedInstanceState)
    {
        base.OnCreate(savedInstanceState);

        _rootContainer = new FrameLayout(this)
        {
            LayoutParameters = new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MatchParent,
                ViewGroup.LayoutParams.MatchParent)
        };
        _rootContainer.SetBackgroundColor(Color.ParseColor("#0F2440"));
        _rootContainer.SetOnApplyWindowInsetsListener(new SystemBarsInsetListener());

        _webView = new WebView(this)
        {
            LayoutParameters = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MatchParent,
                ViewGroup.LayoutParams.MatchParent)
        };
        _webView.SetBackgroundColor(Color.ParseColor("#F4F5F8"));

        var settings = _webView.Settings;
        settings.JavaScriptEnabled = true;
        settings.DomStorageEnabled = true;
        settings.DatabaseEnabled = true;
        settings.AllowFileAccess = true;
        settings.AllowContentAccess = true;
        settings.MixedContentMode = MixedContentHandling.AlwaysAllow;
        settings.CacheMode = CacheModes.Default;

        _webView.AddJavascriptInterface(new AndroidJsBridge(this), "AndroidBridge");
        _webView.SetWebViewClient(new LocalAssetWebViewClient(this));
        _webView.SetWebChromeClient(new KasWebChromeClient(this));

        _rootContainer.AddView(_webView);
        SetContentView(_rootContainer);

        ConfigureSystemBars();
        _rootContainer.RequestApplyInsets();

        RegisterNetworkWatcher();
        RequestCameraPermissionIfNeeded();
        _webView.LoadUrl(StartUrl);
    }

    protected override void OnResume()
    {
        base.OnResume();
        if (_pageLoaded)
        {
            EvaluateJsSafe("if(window.__onAndroidResume) window.__onAndroidResume();");
        }
        TryResumePendingApkInstall();
    }

    public override void OnConfigurationChanged(Android.Content.Res.Configuration newConfig)
    {
        base.OnConfigurationChanged(newConfig);
        _rootContainer?.RequestApplyInsets();
    }

    protected override void OnDestroy()
    {
        try
        {
            if (_connectivityManager != null && _networkCallback != null)
            {
                _connectivityManager.UnregisterNetworkCallback(_networkCallback);
            }
        }
        catch { }

        try { _updateDownloadCts?.Cancel(); } catch { }
        _updateDownloadCts?.Dispose();
        _updateDownloadCts = null;
        _networkCallback = null;
        _webView?.Destroy();
        _webView = null;
        base.OnDestroy();
    }

    private void ConfigureSystemBars(bool isDark = false)
    {
        if (Window == null) return;
        try
        {
#pragma warning disable CA1422
            Window.SetStatusBarColor(Color.ParseColor(isDark ? "#0B1320" : "#0F2440"));
            Window.SetNavigationBarColor(Color.ParseColor(isDark ? "#131E30" : "#ffffff"));
#pragma warning restore CA1422

            if (Build.VERSION.SdkInt >= BuildVersionCodes.R)
            {
                Window.DecorView?.Post(() =>
                {
                    try
                    {
                        var controller = Window?.InsetsController;
                        int appearance = isDark ? 0 : (int)WindowInsetsControllerAppearance.LightNavigationBars;
                        controller?.SetSystemBarsAppearance(
                            appearance,
                            (int)(WindowInsetsControllerAppearance.LightStatusBars |
                                  WindowInsetsControllerAppearance.LightNavigationBars));
                    }
                    catch { }
                });
            }
        }
        catch { }
    }

    internal void SetThemeMode(bool isDark)
    {
        RunOnUiThread(() =>
        {
            _rootContainer?.SetBackgroundColor(Color.ParseColor(isDark ? "#0B1320" : "#0F2440"));
            _webView?.SetBackgroundColor(Color.ParseColor(isDark ? "#0B1320" : "#F4F6F9"));
            ConfigureSystemBars(isDark);
        });
    }

    private void RequestCameraPermissionIfNeeded()
    {
        if (CheckSelfPermission(Manifest.Permission.Camera) != Permission.Granted)
        {
            RequestPermissions(new[] { Manifest.Permission.Camera }, ReqRuntimePermissions);
        }
    }

    private void RegisterNetworkWatcher()
    {
        try
        {
            _connectivityManager = GetSystemService(ConnectivityService) as ConnectivityManager;
            if (_connectivityManager == null) return;
            _networkCallback = new NetworkRestoreCallback(this);
            _connectivityManager.RegisterDefaultNetworkCallback(_networkCallback);
        }
        catch { }
    }

    internal bool IsNetworkAvailable()
    {
        try
        {
            var cm = _connectivityManager ?? (GetSystemService(ConnectivityService) as ConnectivityManager);
            if (cm == null) return true;
            var active = cm.ActiveNetwork;
            if (active == null) return false;
            var caps = cm.GetNetworkCapabilities(active);
            return caps != null && caps.HasCapability(NetCapability.Internet);
        }
        catch
        {
            return true;
        }
    }

    internal void EvaluateJsSafe(string script)
    {
        RunOnUiThread(() =>
        {
            try
            {
                _webView?.EvaluateJavascript(script, null);
            }
            catch { }
        });
    }

    // ==================== CAMERA & GALLERY FILE CHOOSER ====================
    internal bool HandleFileChooser(IValueCallback? filePathCallback, WebChromeClient.FileChooserParams? chooserParams)
    {
        _pendingFileCallback?.OnReceiveValue(null);
        _pendingFileCallback = filePathCallback;

        try
        {
            bool captureCamera = chooserParams?.IsCaptureEnabled == true;
            if (captureCamera)
            {
                if (CheckSelfPermission(Manifest.Permission.Camera) != Permission.Granted)
                {
                    RequestPermissions(new[] { Manifest.Permission.Camera }, ReqRuntimePermissions);
                }

                string tempName = $"nota_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}.jpg";
                _pendingCameraUri = ReceiptFileProvider.GetUriForCacheFile(tempName);

                var camIntent = new Intent(MediaStore.ActionImageCapture);
                camIntent.PutExtra(MediaStore.ExtraOutput, _pendingCameraUri);
                camIntent.AddFlags(ActivityFlags.GrantReadUriPermission | ActivityFlags.GrantWriteUriPermission);

                StartActivityForResult(camIntent, ReqNativeCamera);
                return true;
            }

            if (Build.VERSION.SdkInt >= BuildVersionCodes.Tiramisu)
            {
                try
                {
                    var pickerIntent = new Intent(MediaStore.ActionPickImages);
                    pickerIntent.SetType("image/*");
                    StartActivityForResult(pickerIntent, ReqFileChooser);
                    return true;
                }
                catch { }
            }

            var pickIntent = new Intent(Intent.ActionGetContent);
            pickIntent.AddCategory(Intent.CategoryOpenable);
            pickIntent.SetType("image/*");
            StartActivityForResult(Intent.CreateChooser(pickIntent, "Pilih Foto Nota"), ReqFileChooser);
            return true;
        }
        catch (Exception ex)
        {
            Toast.MakeText(this, "Gagal membuka kamera/galeri: " + ex.Message, ToastLength.Short)?.Show();
            _pendingFileCallback?.OnReceiveValue(null);
            _pendingFileCallback = null;
            return false;
        }
    }

    protected override void OnActivityResult(int requestCode, Result resultCode, Intent? data)
    {
        base.OnActivityResult(requestCode, resultCode, data);
        if (_pendingFileCallback == null) return;

        Android.Net.Uri[]? results = null;
        if (resultCode == Result.Ok)
        {
            if (requestCode == ReqNativeCamera && _pendingCameraUri != null)
            {
                results = new[] { _pendingCameraUri };
            }
            else if (requestCode == ReqFileChooser && data != null)
            {
                var uri = data.Data ?? data.ClipData?.GetItemAt(0)?.Uri;
                if (uri != null)
                {
                    var cached = CopyUriToCache(uri, $"pick_{DateTimeOffset.UtcNow.ToUnixTimeMilliseconds()}.jpg");
                    results = new[] { cached ?? uri };
                }
            }
        }

        _pendingFileCallback.OnReceiveValue(results);
        _pendingFileCallback = null;
        _pendingCameraUri = null;
    }

    private Android.Net.Uri? CopyUriToCache(Android.Net.Uri sourceUri, string cacheName)
    {
        try
        {
            var resolver = ContentResolver;
            if (resolver == null || CacheDir == null) return null;

            using var input = resolver.OpenInputStream(sourceUri);
            if (input == null) return null;

            var dir = new Java.IO.File(CacheDir, ReceiptFileProvider.CacheSubDir);
            if (!dir.Exists()) dir.Mkdirs();

            var existing = dir.ListFiles();
            if (existing != null && existing.Length > 25)
            {
                foreach (var old in existing)
                {
                    try { old.Delete(); } catch { }
                }
            }

            var target = new Java.IO.File(dir, cacheName);
            using (var output = System.IO.File.Create(target.AbsolutePath))
            {
                input.CopyTo(output);
            }
            return ReceiptFileProvider.GetUriForCacheFile(cacheName);
        }
        catch
        {
            return null;
        }
    }

    internal void ShareCsvText(string filename, string csvText)
    {
        try
        {
            string safeName = System.IO.Path.GetFileName(string.IsNullOrWhiteSpace(filename) ? "laporan.csv" : filename);
            var dir = new Java.IO.File(CacheDir, ReceiptFileProvider.CacheSubDir);
            if (!dir.Exists()) dir.Mkdirs();
            var file = new Java.IO.File(dir, safeName);
            System.IO.File.WriteAllText(file.AbsolutePath, csvText, Encoding.UTF8);

            var uri = ReceiptFileProvider.GetUriForCacheFile(safeName);
            var intent = new Intent(Intent.ActionSend);
            intent.SetType("text/csv");
            intent.PutExtra(Intent.ExtraStream, uri);
            intent.PutExtra(Intent.ExtraSubject, safeName);
            intent.AddFlags(ActivityFlags.GrantReadUriPermission);

            RunOnUiThread(() => StartActivity(Intent.CreateChooser(intent, "Bagikan Laporan CSV")));
        }
        catch (Exception ex)
        {
            RunOnUiThread(() => Toast.MakeText(this, "Gagal ekspor CSV: " + ex.Message, ToastLength.Short)?.Show());
        }
    }

    internal void ShareBase64File(string filename, string mimeType, string base64Data)
    {
        try
        {
            string safeName = System.IO.Path.GetFileName(string.IsNullOrWhiteSpace(filename) ? "laporan.pdf" : filename);
            byte[] bytes = Convert.FromBase64String(base64Data);

            // Simpan salinan ke folder Download/DANAKU pada Android 10+ (MediaStore)
            if (Build.VERSION.SdkInt >= BuildVersionCodes.Q)
            {
                try
                {
                    var resolver = ContentResolver;
                    if (resolver != null)
                    {
                        var values = new ContentValues();
                        values.Put(MediaStore.IMediaColumns.DisplayName, safeName);
                        values.Put(MediaStore.IMediaColumns.MimeType, mimeType);
                        values.Put(MediaStore.IMediaColumns.RelativePath, Android.OS.Environment.DirectoryDownloads + "/DANAKU");
                        var dlUri = resolver.Insert(MediaStore.Downloads.ExternalContentUri!, values);
                        if (dlUri != null)
                        {
                            using var os = resolver.OpenOutputStream(dlUri);
                            os?.Write(bytes, 0, bytes.Length);
                            os?.Flush();
                        }
                    }
                }
                catch { }
            }

            var dir = new Java.IO.File(CacheDir, ReceiptFileProvider.CacheSubDir);
            if (!dir.Exists()) dir.Mkdirs();
            var file = new Java.IO.File(dir, safeName);
            System.IO.File.WriteAllBytes(file.AbsolutePath, bytes);

            var uri = ReceiptFileProvider.GetUriForCacheFile(safeName);
            var intent = new Intent(Intent.ActionSend);
            intent.SetType(string.IsNullOrWhiteSpace(mimeType) ? "*/*" : mimeType);
            intent.PutExtra(Intent.ExtraStream, uri);
            intent.PutExtra(Intent.ExtraSubject, safeName);
            intent.AddFlags(ActivityFlags.GrantReadUriPermission);

            string title = safeName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase)
                ? "Bagikan / Buka Laporan Excel (.xlsx)"
                : safeName.EndsWith(".pdf", StringComparison.OrdinalIgnoreCase)
                    ? "Bagikan / Buka Laporan PDF"
                    : "Bagikan / Simpan Laporan PNG";
            RunOnUiThread(() => StartActivity(Intent.CreateChooser(intent, title)));
        }
        catch (Exception ex)
        {
            RunOnUiThread(() => Toast.MakeText(this, "Gagal ekspor file: " + ex.Message, ToastLength.Short)?.Show());
        }
    }

    internal void OpenExternalUrl(string url)
    {
        try
        {
            var uri = Android.Net.Uri.Parse(url);
            if (uri == null) return;
            var intent = new Intent(Intent.ActionView, uri);
            RunOnUiThread(() => StartActivity(intent));
        }
        catch (Exception ex)
        {
            RunOnUiThread(() => Toast.MakeText(this, "Gagal membuka tautan: " + ex.Message, ToastLength.Short)?.Show());
        }
    }

#pragma warning disable CA1422
    public override void OnBackPressed()
    {
        if (_webView != null)
        {
            _webView.EvaluateJavascript(
                "(function(){ return window.__handleAndroidBack ? window.__handleAndroidBack() : false; })()",
                new JsBoolCallback(handled =>
                {
                    if (!handled)
                    {
                        RunOnUiThread(() => base.OnBackPressed());
                    }
                }));
            return;
        }
        base.OnBackPressed();
    }
#pragma warning restore CA1422

    // ==================== NATIVE HTTP POST (BEBAS CORS UNTUK APPS SCRIPT) ====================
    internal void PostJsonAsync(string reqId, string url, string jsonBody)
    {
        Task.Run(async () =>
        {
            object resultObj;
            try
            {
                using var content = new StringContent(jsonBody, Encoding.UTF8, "text/plain");
                using var resp = await SharedHttp.PostAsync(url, content).ConfigureAwait(false);
                string body = await resp.Content.ReadAsStringAsync().ConfigureAwait(false);

                resultObj = new
                {
                    ok = resp.IsSuccessStatusCode,
                    status = (int)resp.StatusCode,
                    body,
                    error = resp.IsSuccessStatusCode ? "" : $"HTTP {(int)resp.StatusCode} ({resp.ReasonPhrase})"
                };
            }
            catch (Exception ex)
            {
                resultObj = new
                {
                    ok = false,
                    status = 0,
                    body = "",
                    error = ex.Message
                };
            }

            string reqIdJson = JsonSerializer.Serialize(reqId);
            string payloadJson = JsonSerializer.Serialize(resultObj);
            EvaluateJsSafe($"if(window.__onNativeHttpResult) window.__onNativeHttpResult({reqIdJson}, {payloadJson});");
        });
    }

    // ==================== GITHUB RELEASES AUTO-UPDATE ====================
    internal string GetAppVersionJson()
    {
        var (code, name) = AppUpdater.GetLocalVersion(this);
        return JsonSerializer.Serialize(new
        {
            versionName = name,
            versionCode = code,
            isAndroid = true,
            repo = $"{AppUpdater.RepoOwner}/{AppUpdater.RepoName}"
        });
    }

    internal void CheckForUpdateAsync(bool manual)
    {
        Task.Run(async () =>
        {
            var info = await AppUpdater.CheckForUpdateAsync(this).ConfigureAwait(false);
            string payloadJson = JsonSerializer.Serialize(new
            {
                ok = info.Ok,
                hasUpdate = info.HasUpdate,
                currentVersion = info.CurrentVersion,
                currentVersionCode = info.CurrentVersionCode,
                latestVersion = info.LatestVersion,
                changelog = info.Changelog,
                apkUrl = info.ApkUrl,
                apkFileName = info.ApkFileName,
                apkSizeBytes = info.ApkSizeBytes,
                releasePageUrl = info.ReleasePageUrl,
                source = info.Source,
                error = info.Error
            });
            string manualLit = manual ? "true" : "false";
            EvaluateJsSafe($"if(window.__onAppUpdateChecked) window.__onAppUpdateChecked({manualLit}, {payloadJson});");
        });
    }

    internal void DownloadAndInstallUpdateAsync(string apkUrl, string apkFileName, long apkSizeBytes)
    {
        try { _updateDownloadCts?.Cancel(); } catch { }
        _updateDownloadCts?.Dispose();
        _updateDownloadCts = new CancellationTokenSource();
        var ct = _updateDownloadCts.Token;

        Task.Run(async () =>
        {
            try
            {
                string savedFileName = await AppUpdater.DownloadApkToCacheAsync(
                    this,
                    apkUrl,
                    apkFileName,
                    apkSizeBytes,
                    (downloaded, total, pct) =>
                    {
                        string progJson = JsonSerializer.Serialize(new
                        {
                            downloadedBytes = downloaded,
                            totalBytes = total,
                            percent = pct
                        });
                        EvaluateJsSafe($"if(window.__onAppUpdateProgress) window.__onAppUpdateProgress({progJson});");
                    },
                    ct).ConfigureAwait(false);

                _downloadedApkFileName = savedFileName;

                if (!AppUpdater.CanRequestPackageInstalls(this))
                {
                    _pendingInstallApkFileName = savedFileName;
                    string permJson = JsonSerializer.Serialize(new
                    {
                        ok = true,
                        cancelled = false,
                        needsPermission = true,
                        error = ""
                    });
                    EvaluateJsSafe($"if(window.__onAppUpdateDownloadDone) window.__onAppUpdateDownloadDone({permJson});");
                    return;
                }

                _pendingInstallApkFileName = "";
                RunOnUiThread(() =>
                {
                    try
                    {
                        AppUpdater.LaunchApkInstaller(this, savedFileName);
                    }
                    catch (Exception ex)
                    {
                        Toast.MakeText(this, "Gagal membuka pemasang APK: " + ex.Message, ToastLength.Long)?.Show();
                    }
                });

                string okJson = JsonSerializer.Serialize(new
                {
                    ok = true,
                    cancelled = false,
                    needsPermission = false,
                    error = ""
                });
                EvaluateJsSafe($"if(window.__onAppUpdateDownloadDone) window.__onAppUpdateDownloadDone({okJson});");
            }
            catch (System.OperationCanceledException)
            {
                string cancelJson = JsonSerializer.Serialize(new
                {
                    ok = false,
                    cancelled = true,
                    needsPermission = false,
                    error = "Unduhan dibatalkan."
                });
                EvaluateJsSafe($"if(window.__onAppUpdateDownloadDone) window.__onAppUpdateDownloadDone({cancelJson});");
            }
            catch (Exception ex)
            {
                string errJson = JsonSerializer.Serialize(new
                {
                    ok = false,
                    cancelled = false,
                    needsPermission = false,
                    error = ex.Message
                });
                EvaluateJsSafe($"if(window.__onAppUpdateDownloadDone) window.__onAppUpdateDownloadDone({errJson});");
            }
        });
    }

    internal void InstallDownloadedUpdate()
    {
        if (string.IsNullOrWhiteSpace(_downloadedApkFileName))
        {
            RunOnUiThread(() => Toast.MakeText(this, "File APK pembaruan belum tersedia.", ToastLength.Short)?.Show());
            return;
        }

        if (!AppUpdater.CanRequestPackageInstalls(this))
        {
            _pendingInstallApkFileName = _downloadedApkFileName;
            OpenInstallPermissionSettings();
            return;
        }

        _pendingInstallApkFileName = "";
        RunOnUiThread(() =>
        {
            try
            {
                AppUpdater.LaunchApkInstaller(this, _downloadedApkFileName);
            }
            catch (Exception ex)
            {
                Toast.MakeText(this, "Gagal membuka pemasang APK: " + ex.Message, ToastLength.Long)?.Show();
            }
        });
    }

    internal void OpenInstallPermissionSettings()
    {
        RunOnUiThread(() =>
        {
            try
            {
                AppUpdater.OpenUnknownSourcesSettings(this);
            }
            catch (Exception ex)
            {
                Toast.MakeText(this, "Gagal membuka pengaturan izin: " + ex.Message, ToastLength.Long)?.Show();
            }
        });
    }

    internal void CancelUpdateDownload()
    {
        try { _updateDownloadCts?.Cancel(); } catch { }
    }

    private void TryResumePendingApkInstall()
    {
        if (string.IsNullOrWhiteSpace(_pendingInstallApkFileName)) return;
        if (!AppUpdater.CanRequestPackageInstalls(this)) return;

        string fileName = _pendingInstallApkFileName;
        _pendingInstallApkFileName = "";
        try
        {
            AppUpdater.LaunchApkInstaller(this, fileName);
            string okJson = JsonSerializer.Serialize(new
            {
                ok = true,
                cancelled = false,
                needsPermission = false,
                error = ""
            });
            EvaluateJsSafe($"if(window.__onAppUpdateDownloadDone) window.__onAppUpdateDownloadDone({okJson});");
        }
        catch (Exception ex)
        {
            Toast.MakeText(this, "Gagal membuka pemasang APK: " + ex.Message, ToastLength.Long)?.Show();
        }
    }

    // ==================== JAVASCRIPT BRIDGE ====================
    private sealed class AndroidJsBridge : Java.Lang.Object
    {
        private readonly MainActivity _activity;
        public AndroidJsBridge(MainActivity activity) => _activity = activity;

        [JavascriptInterface]
        [Export("isAndroidApp")]
        public bool IsAndroidApp() => true;

        [JavascriptInterface]
        [Export("isNetworkAvailable")]
        public bool IsNetworkAvailable() => _activity.IsNetworkAvailable();

        [JavascriptInterface]
        [Export("setThemeMode")]
        public void SetThemeMode(bool isDark)
            => _activity.SetThemeMode(isDark);

        [JavascriptInterface]
        [Export("getAppVersionJson")]
        public string GetAppVersionJson()
            => _activity.GetAppVersionJson();

        [JavascriptInterface]
        [Export("checkForUpdateAsync")]
        public void CheckForUpdateAsync(bool manual)
            => _activity.CheckForUpdateAsync(manual);

        [JavascriptInterface]
        [Export("downloadAndInstallUpdateAsync")]
        public void DownloadAndInstallUpdateAsync(string apkUrl, string apkFileName, long apkSizeBytes)
            => _activity.DownloadAndInstallUpdateAsync(apkUrl, apkFileName, apkSizeBytes);

        [JavascriptInterface]
        [Export("installDownloadedUpdate")]
        public void InstallDownloadedUpdate()
            => _activity.InstallDownloadedUpdate();

        [JavascriptInterface]
        [Export("openInstallPermissionSettings")]
        public void OpenInstallPermissionSettings()
            => _activity.OpenInstallPermissionSettings();

        [JavascriptInterface]
        [Export("cancelUpdateDownload")]
        public void CancelUpdateDownload()
            => _activity.CancelUpdateDownload();

        [JavascriptInterface]
        [Export("postJsonAsync")]
        public void PostJsonAsync(string reqId, string url, string jsonBody)
            => _activity.PostJsonAsync(reqId, url, jsonBody);

        [JavascriptInterface]
        [Export("openExternalUrl")]
        public void OpenExternalUrl(string url)
            => _activity.OpenExternalUrl(url);

        [JavascriptInterface]
        [Export("shareCsvText")]
        public void ShareCsvText(string filename, string csvText)
            => _activity.ShareCsvText(filename, csvText);

        [JavascriptInterface]
        [Export("shareBase64File")]
        public void ShareBase64File(string filename, string mimeType, string base64Data)
            => _activity.ShareBase64File(filename, mimeType, base64Data);
    }

    // ==================== NETWORK CALLBACK ====================
    private sealed class NetworkRestoreCallback : ConnectivityManager.NetworkCallback
    {
        private readonly MainActivity _activity;
        public NetworkRestoreCallback(MainActivity activity) => _activity = activity;

        public override void OnAvailable(Network network)
        {
            base.OnAvailable(network);
            if (_activity._pageLoaded)
            {
                _activity.EvaluateJsSafe("if(window.__onAndroidNetworkOnline) window.__onAndroidNetworkOnline();");
            }
        }
    }

    // ==================== SYSTEM BARS / CUTOUT / IME INSET LISTENER ====================
    private sealed class SystemBarsInsetListener : Java.Lang.Object, View.IOnApplyWindowInsetsListener
    {
        public WindowInsets OnApplyWindowInsets(View v, WindowInsets insets)
        {
            int left = 0, top = 0, right = 0, bottom = 0;

            if (Build.VERSION.SdkInt >= BuildVersionCodes.R)
            {
                var bars = insets.GetInsets(
                    WindowInsets.Type.SystemBars() |
                    WindowInsets.Type.DisplayCutout() |
                    WindowInsets.Type.Ime());
                left = bars.Left;
                top = bars.Top;
                right = bars.Right;
                bottom = bars.Bottom;
            }
            else
            {
#pragma warning disable CA1422
                left = insets.SystemWindowInsetLeft;
                top = insets.SystemWindowInsetTop;
                right = insets.SystemWindowInsetRight;
                bottom = insets.SystemWindowInsetBottom;
#pragma warning restore CA1422
            }

            v.SetPadding(left, top, right, bottom);
            return insets;
        }
    }

    // ==================== LOCAL ASSET WEBVIEW CLIENT ====================
    private sealed class LocalAssetWebViewClient : WebViewClient
    {
        private readonly MainActivity _activity;
        public LocalAssetWebViewClient(MainActivity activity) => _activity = activity;

        public override WebResourceResponse? ShouldInterceptRequest(WebView? view, IWebResourceRequest? request)
        {
            var url = request?.Url;
            if (url == null || !string.Equals(url.Host, VirtualHost, StringComparison.OrdinalIgnoreCase))
                return base.ShouldInterceptRequest(view, request);

            string relPath = (url.Path ?? "/").TrimStart('/');
            if (string.IsNullOrEmpty(relPath)) relPath = "index.html";

            try
            {
                var stream = _activity.Assets?.Open("web/" + relPath);
                if (stream == null) return base.ShouldInterceptRequest(view, request);

                string mime = GetMimeType(relPath);
                string? encoding = mime.StartsWith("text/") || mime.Contains("json") || mime.Contains("svg")
                    ? "UTF-8"
                    : null;

                var headers = new Dictionary<string, string>
                {
                    ["Access-Control-Allow-Origin"] = "*",
                    ["Cache-Control"] = "no-cache"
                };

                return new WebResourceResponse(mime, encoding, 200, "OK", headers, stream);
            }
            catch
            {
                return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", null, new MemoryStream());
            }
        }

        public override void OnPageFinished(WebView? view, string? url)
        {
            base.OnPageFinished(view, url);
            _activity._pageLoaded = true;
        }

        public override bool ShouldOverrideUrlLoading(WebView? view, IWebResourceRequest? request)
        {
            var url = request?.Url;
            if (url != null && !string.Equals(url.Host, VirtualHost, StringComparison.OrdinalIgnoreCase))
            {
                try
                {
                    _activity.StartActivity(new Intent(Intent.ActionView, url));
                    return true;
                }
                catch { }
            }
            return false;
        }

        private static string GetMimeType(string path)
        {
            string ext = System.IO.Path.GetExtension(path).ToLowerInvariant();
            return ext switch
            {
                ".html" => "text/html",
                ".css" => "text/css",
                ".js" or ".mjs" => "text/javascript",
                ".json" => "application/json",
                ".svg" => "image/svg+xml",
                ".png" => "image/png",
                ".jpg" or ".jpeg" => "image/jpeg",
                ".webp" => "image/webp",
                _ => "application/octet-stream"
            };
        }
    }

    private sealed class KasWebChromeClient : WebChromeClient
    {
        private readonly MainActivity _activity;
        public KasWebChromeClient(MainActivity activity) => _activity = activity;

        public override bool OnShowFileChooser(WebView? webView, IValueCallback? filePathCallback, FileChooserParams? fileChooserParams)
            => _activity.HandleFileChooser(filePathCallback, fileChooserParams);
    }

    private sealed class JsBoolCallback : Java.Lang.Object, IValueCallback
    {
        private readonly Action<bool> _onResult;
        public JsBoolCallback(Action<bool> onResult) => _onResult = onResult;

        public void OnReceiveValue(Java.Lang.Object? value)
        {
            string s = value?.ToString()?.Trim().ToLowerInvariant() ?? "false";
            _onResult(s == "true");
        }
    }
}
