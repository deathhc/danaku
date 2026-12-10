using Android.Content;
using Android.Database;
using Android.OS;

namespace DanakuAndroid;

/// <summary>
/// ContentProvider ringan untuk foto kamera nota (ACTION_IMAGE_CAPTURE)
/// dan berbagi file laporan lokal (Excel, PNG, PDF, CSV) via Android Share Sheet.
/// </summary>
[ContentProvider(
    new[] { Authority },
    Exported = false,
    GrantUriPermissions = true)]
public sealed class ReceiptFileProvider : ContentProvider
{
    public const string Authority = "id.cvmurihmakmur.danaku.fileprovider";
    public const string CacheSubDir = "danaku_io";

    public static Android.Net.Uri GetUriForCacheFile(string fileName)
        => Android.Net.Uri.Parse($"content://{Authority}/{fileName}")!;

    public override bool OnCreate() => true;

    public override string? GetType(Android.Net.Uri uri)
    {
        string name = (uri.LastPathSegment ?? "").ToLowerInvariant();
        if (name.EndsWith(".apk", StringComparison.Ordinal)) return "application/vnd.android.package-archive";
        if (name.EndsWith(".xlsx", StringComparison.Ordinal)) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        if (name.EndsWith(".pdf", StringComparison.Ordinal)) return "application/pdf";
        if (name.EndsWith(".csv", StringComparison.Ordinal)) return "text/csv";
        if (name.EndsWith(".png", StringComparison.Ordinal)) return "image/png";
        return "image/jpeg";
    }

    public override ParcelFileDescriptor? OpenFile(Android.Net.Uri uri, string mode)
    {
        var cacheDir = Context?.CacheDir;
        if (cacheDir == null) return null;

        string safeName = System.IO.Path.GetFileName(uri.LastPathSegment ?? "nota.jpg");
        if (string.IsNullOrWhiteSpace(safeName)) safeName = "nota.jpg";

        var dir = new Java.IO.File(cacheDir, CacheSubDir);
        if (!dir.Exists()) dir.Mkdirs();

        var file = new Java.IO.File(dir, safeName);
        bool wantsWrite = mode.Contains('w') || mode.Contains('t');

        if (wantsWrite)
        {
            if (!file.Exists()) file.CreateNewFile();
            return ParcelFileDescriptor.Open(
                file,
                ParcelFileMode.ReadWrite | ParcelFileMode.Create | ParcelFileMode.Truncate);
        }

        if (!file.Exists())
            throw new Java.IO.FileNotFoundException("File tidak ditemukan: " + file.AbsolutePath);

        return ParcelFileDescriptor.Open(file, ParcelFileMode.ReadOnly);
    }

    public override ICursor? Query(
        Android.Net.Uri uri,
        string[]? projection,
        string? selection,
        string[]? selectionArgs,
        string? sortOrder)
    {
        var cacheDir = Context?.CacheDir;
        string safeName = System.IO.Path.GetFileName(uri.LastPathSegment ?? "nota.jpg");
        long size = 0;
        if (cacheDir != null)
        {
            var file = new Java.IO.File(new Java.IO.File(cacheDir, CacheSubDir), safeName);
            if (file.Exists()) size = file.Length();
        }

        var cols = new[]
        {
            Android.Provider.IOpenableColumns.DisplayName,
            Android.Provider.IOpenableColumns.Size
        };
        var cursor = new MatrixCursor(cols);
        cursor.AddRow(new Java.Lang.Object[]
        {
            new Java.Lang.String(safeName),
            new Java.Lang.Long(size)
        });
        return cursor;
    }

    public override Android.Net.Uri? Insert(Android.Net.Uri uri, ContentValues? values) => null;
    public override int Delete(Android.Net.Uri uri, string? selection, string[]? selectionArgs) => 0;
    public override int Update(Android.Net.Uri uri, ContentValues? values, string? selection, string[]? selectionArgs) => 0;
}
