package com.example.supermarket;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {
    private static final int REQ_IMPORT = 201, REQ_EXPORT = 202, REQ_IMAGE = 203;
    private WebView webView;
    private WebView printWebView;
    private String pendingExport;
    private ValueCallback<Uri[]> pendingFileCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        webView.setBackgroundColor(0xFFF1F5F9);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        webView.addJavascriptInterface(new NativeBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                    catch (Exception e) { Toast.makeText(MainActivity.this, "تعذر فتح الرابط", Toast.LENGTH_SHORT).show(); }
                    return true;
                }
                return false;
            }
            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                installStatementShareInterceptor(view);
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingFileCallback != null) pendingFileCallback.onReceiveValue(null);
                pendingFileCallback = callback;
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                try { startActivityForResult(intent, REQ_IMAGE); }
                catch (Exception e) { pendingFileCallback = null; callback.onReceiveValue(null); return false; }
                return true;
            }
        });
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    private void installStatementShareInterceptor(WebView view) {
        String script = "(function(){" +
            "if(window.__statementShareInterceptorInstalled)return;" +
            "window.__statementShareInterceptorInstalled=true;" +
            "document.addEventListener('click',function(event){" +
            "var target=event.target;" +
            "var button=target&&target.closest?target.closest('#shareStatement'):null;" +
            "if(!button)return;" +
            "event.preventDefault();event.stopImmediatePropagation();" +
            "try{" +
            "var customer=DB.customers.find(function(c){return Number(c.id)===Number(currentCustomer);});" +
            "if(!customer){window.alert('تعذر العثور على الزبون.');return;}" +
            "var statement=MarketCore.buildStatementText(customer,DB.settings,fmt);" +
            "AndroidBridge.showStatementShareDialog(statement,String(customer.phone||''));" +
            "}catch(error){window.alert('تعذر تجهيز كشف الحساب للمشاركة.');}" +
            "},true);})();";
        view.evaluateJavascript(script, null);
    }

    private class NativeBridge {
        @JavascriptInterface public void exportJson(String json) {
            runOnUiThread(() -> {
                pendingExport = json;
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_TITLE, "supermarket-backup.json");
                try { startActivityForResult(intent, REQ_EXPORT); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "تعذر فتح حفظ الملف", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void importJson() {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("application/json");
                intent.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/json", "text/json", "text/plain"});
                try { startActivityForResult(intent, REQ_IMPORT); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "تعذر فتح اختيار الملف", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void shareText(String subject, String text) {
            runOnUiThread(() -> {
                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("text/plain");
                intent.putExtra(Intent.EXTRA_SUBJECT, subject);
                intent.putExtra(Intent.EXTRA_TEXT, text);
                try { startActivity(Intent.createChooser(intent, "مشاركة")); }
                catch (Exception e) { Toast.makeText(MainActivity.this, "لا يوجد تطبيق متاح للمشاركة", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void openUrl(String url) {
            runOnUiThread(() -> {
                try {
                    Uri uri = Uri.parse(url);
                    if (!"https".equalsIgnoreCase(uri.getScheme())) return;
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (Exception e) { Toast.makeText(MainActivity.this, "تعذر فتح واتساب", Toast.LENGTH_SHORT).show(); }
            });
        }
        @JavascriptInterface public void printPage() {
            runOnUiThread(() -> {
                try {
                    PrintManager printManager = (PrintManager) getSystemService(android.content.Context.PRINT_SERVICE);
                    if (printManager == null) {
                        Toast.makeText(MainActivity.this, "خدمة الطباعة غير متاحة", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    String jobName = "مبيعات السوبرماركت " + new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(new Date());
                    PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
                    PrintAttributes attributes = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 600, 600))
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();
                    printManager.print(jobName, adapter, attributes);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "تعذر بدء الطباعة", Toast.LENGTH_SHORT).show();
                }
            });
        }
        @JavascriptInterface public void showStatementShareDialog(String text, String phone) {
            runOnUiThread(() -> showStatementShareDialogOnUi(text, phone));
        }
        @JavascriptInterface public void printHtml(String html) {
            runOnUiThread(() -> printHtmlOnUi(html));
        }
    }

    private void printHtmlOnUi(String html) {
        if (html == null || html.trim().isEmpty()) {
            Toast.makeText(this, "لا يوجد مستند قابل للطباعة", Toast.LENGTH_SHORT).show();
            return;
        }
        final WebView printView = new WebView(this);
        printView.setBackgroundColor(0xFFFFFFFF);
        WebSettings printSettings = printView.getSettings();
        printSettings.setJavaScriptEnabled(false);
        printSettings.setBlockNetworkLoads(true);
        printView.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    Toast.makeText(MainActivity.this, "خدمة الطباعة غير متاحة على هذا الجهاز", Toast.LENGTH_SHORT).show();
                    return;
                }
                String jobName = "مبيعات السوبرماركت " + new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(new Date());
                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(jobName);
                PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();
                try {
                    printManager.print(jobName, adapter, attributes);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "تعذر بدء الطباعة", Toast.LENGTH_SHORT).show();
                }
            }
        });
        if (printWebView != null) printWebView.destroy();
        printWebView = printView;
        printView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    @SuppressLint("SetTextI18n")
    private void showStatementShareDialogOnUi(String text, String rawPhone) {
        final String normalizedPhone = normalizeYemenPhone(rawPhone);
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        int padding = (int) (18 * getResources().getDisplayMetrics().density);
        content.setPadding(padding, padding, padding, padding);

        TextView phoneStatus = new TextView(this);
        phoneStatus.setTextDirection(View.TEXT_DIRECTION_RTL);
        phoneStatus.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START);
        phoneStatus.setGravity(Gravity.START | Gravity.TOP);
        phoneStatus.setTextSize(14);
        if (normalizedPhone == null) {
            phoneStatus.setText(rawPhone == null || rawPhone.trim().isEmpty()
                ? "لا يوجد رقم هاتف مسجل لهذا الزبون. أضف رقماً يمنياً صالحاً لتفعيل المشاركة."
                : "رقم الهاتف غير صالح. استخدم 7XXXXXXXX أو 9677XXXXXXXX أو +9677XXXXXXXX.");
        } else {
            phoneStatus.setText("رقم المستلم: +" + normalizedPhone);
        }

        TextView preview = new TextView(this);
        preview.setText(text == null ? "" : text);
        preview.setTextDirection(View.TEXT_DIRECTION_RTL);
        preview.setTextAlignment(View.TEXT_ALIGNMENT_VIEW_START);
        preview.setGravity(Gravity.START | Gravity.TOP);
        preview.setTextSize(16);
        preview.setTextIsSelectable(true);
        int innerPadding = (int) (8 * getResources().getDisplayMetrics().density);
        preview.setPadding(innerPadding, innerPadding, innerPadding, innerPadding);
        ScrollView scroll = new ScrollView(this) {
            @Override protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
                int maxHeight = (int) (getResources().getDisplayMetrics().heightPixels * 0.45);
                super.onMeasure(widthMeasureSpec, View.MeasureSpec.makeMeasureSpec(maxHeight, View.MeasureSpec.AT_MOST));
            }
        };
        scroll.addView(preview, new ScrollView.LayoutParams(ScrollView.LayoutParams.MATCH_PARENT, ScrollView.LayoutParams.WRAP_CONTENT));
        content.addView(phoneStatus, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        LinearLayout.LayoutParams scrollParams = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        scrollParams.topMargin = innerPadding;
        content.addView(scroll, scrollParams);

        AlertDialog dialog = new AlertDialog.Builder(this)
            .setTitle("معاينة كشف الحساب")
            .setView(content)
            .setPositiveButton("WhatsApp", (d, which) -> openWhatsApp(normalizedPhone, text))
            .setNeutralButton("SMS", (d, which) -> openSms(normalizedPhone, text))
            .setNegativeButton("إغلاق", (d, which) -> d.dismiss())
            .create();
        dialog.setOnShowListener(ignored -> {
            boolean valid = normalizedPhone != null;
            Button whatsApp = dialog.getButton(AlertDialog.BUTTON_POSITIVE);
            Button sms = dialog.getButton(AlertDialog.BUTTON_NEUTRAL);
            if (whatsApp != null) whatsApp.setEnabled(valid);
            if (sms != null) sms.setEnabled(valid);
        });
        dialog.show();
    }

    private String normalizeYemenPhone(String input) {
        if (input == null) return null;
        StringBuilder normalized = new StringBuilder();
        for (int offset = 0; offset < input.length();) {
            int codePoint = input.codePointAt(offset);
            int digit = Character.digit(codePoint, 10);
            if (digit >= 0) normalized.append((char) ('0' + digit));
            else if (codePoint == '+' || codePoint == '-' || codePoint == '.' || codePoint == '(' || codePoint == ')' || Character.isWhitespace(codePoint)) normalized.appendCodePoint(codePoint);
            else return null;
            offset += Character.charCount(codePoint);
        }
        String formatted = normalized.toString().trim();
        if (!formatted.matches("^\\+?[0-9\\s().-]+$")) return null;
        String digits = formatted.replaceAll("[^0-9]", "");
        if (digits.matches("^9677\\d{8}$")) return digits;
        if (digits.matches("^7\\d{8}$")) return "967" + digits;
        if (digits.matches("^07\\d{8}$")) return "967" + digits.substring(1);
        return null;
    }

    private void openWhatsApp(String phone, String text) {
        if (phone == null || !phone.matches("^9677\\d{8}$")) {
            Toast.makeText(this, "رقم الهاتف غير صالح", Toast.LENGTH_SHORT).show();
            return;
        }
        Uri uri = new Uri.Builder().scheme("https").authority("wa.me").appendPath(phone).appendQueryParameter("text", text == null ? "" : text).build();
        try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
        catch (Exception e) { Toast.makeText(this, "تعذر فتح WhatsApp", Toast.LENGTH_SHORT).show(); }
    }

    private void openSms(String phone, String text) {
        if (phone == null || !phone.matches("^9677\\d{8}$")) {
            Toast.makeText(this, "رقم الهاتف غير صالح", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:" + phone));
        intent.putExtra("sms_body", text == null ? "" : text);
        try { startActivity(intent); }
        catch (Exception e) { Toast.makeText(this, "لا يوجد تطبيق رسائل متاح", Toast.LENGTH_SHORT).show(); }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_IMAGE) {
            if (pendingFileCallback != null) {
                Uri[] result = resultCode == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null;
                pendingFileCallback.onReceiveValue(result);
                pendingFileCallback = null;
            }
            return;
        }
        if (resultCode != RESULT_OK || data == null || data.getData() == null) { pendingExport = null; return; }
        Uri uri = data.getData();
        if (requestCode == REQ_EXPORT) {
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                if (out == null || pendingExport == null) throw new IllegalStateException("تعذر إنشاء الملف");
                out.write(pendingExport.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "تم حفظ النسخة الاحتياطية", Toast.LENGTH_LONG).show();
            } catch (Exception e) { Toast.makeText(this, "تعذر حفظ النسخة الاحتياطية", Toast.LENGTH_LONG).show(); }
            finally { pendingExport = null; }
        } else if (requestCode == REQ_IMPORT) {
            try (InputStream in = getContentResolver().openInputStream(uri); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
                if (in == null) throw new IllegalStateException("تعذر قراءة الملف");
                byte[] buffer = new byte[8192]; int read;
                while ((read = in.read(buffer)) != -1) { if (out.size() + read > 10 * 1024 * 1024) throw new IllegalStateException("حجم النسخة أكبر من 10 ميغابايت"); out.write(buffer, 0, read); }
                String contentText = new String(out.toByteArray(), StandardCharsets.UTF_8);
                webView.evaluateJavascript("window.receiveImportText(" + JSONObject.quote(contentText) + ")", null);
            } catch (Exception e) { Toast.makeText(this, "تعذر قراءة ملف JSON", Toast.LENGTH_LONG).show(); }
        }
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack(); else super.onBackPressed();
    }

    @Override protected void onDestroy() {
        if (printWebView != null) { printWebView.destroy(); printWebView = null; }
        if (webView != null) { webView.removeJavascriptInterface("AndroidBridge"); webView.destroy(); }
        super.onDestroy();
    }
}
