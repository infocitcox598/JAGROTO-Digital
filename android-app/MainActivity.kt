package com.jagrotodigital.studio

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.PackageManager
import android.os.Bundle
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader

/**
 * JAGROTO Digital — Phase 2 Android Host Activity.
 *
 * Hosts the built web studio from bundled assets inside a hardware-accelerated WebView
 * over a secure HTTPS origin (WebViewAssetLoader), grants camera/microphone permissions cleanly,
 * keeps the screen awake during broadcasts, and registers JagrotoNativeStreamerPlugin as
 * `window.JagrotoNativeStreamer`.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var streamerBridge: JagrotoNativeStreamerPlugin

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        // Individual permission states are re-checked before camera/stream start
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Keep screen awake so broadcasts do not drop when device idles
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        webView = WebView(this)
        setContentView(webView)

        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.allowFileAccess = false
        settings.allowContentAccess = true

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val handled = assetLoader.shouldInterceptRequest(request.url)
                if (handled != null) return handled

                // SPA fallback for bundled client-side routes on appassets origin
                val url = request.url
                if (url.host == "appassets.androidplatform.net" &&
                    url.lastPathSegment?.contains('.') != true
                ) {
                    return assetLoader.shouldInterceptRequest(
                        url.buildUpon().path("/index.html").build()
                    )
                }
                return super.shouldInterceptRequest(view, request)
            }
        }

        streamerBridge = JagrotoNativeStreamerPlugin(this, webView)
        webView.addJavascriptInterface(streamerBridge, "JagrotoNativeStreamer")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val requested = request.resources
                    val allow = mutableListOf<String>()
                    if (requested.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                        hasPermission(Manifest.permission.CAMERA)
                    ) {
                        allow.add(PermissionRequest.RESOURCE_VIDEO_CAPTURE)
                    }
                    if (requested.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                        hasPermission(Manifest.permission.RECORD_AUDIO)
                    ) {
                        allow.add(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                    }
                    if (allow.isNotEmpty()) {
                        request.grant(allow.toTypedArray())
                    } else {
                        request.deny()
                    }
                }
            }
        }

        requestRuntimeMediaPermissions()

        webView.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    private fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) ==
            PackageManager.PERMISSION_GRANTED
    }

    private fun requestRuntimeMediaPermissions() {
        val needed = mutableListOf<String>()
        if (!hasPermission(Manifest.permission.CAMERA)) {
            needed.add(Manifest.permission.CAMERA)
        }
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) {
            needed.add(Manifest.permission.RECORD_AUDIO)
        }
        if (needed.isNotEmpty()) {
            permissionLauncher.launch(needed.toTypedArray())
        }
    }

    override fun onDestroy() {
        streamerBridge.release()
        webView.destroy()
        super.onDestroy()
    }
}
