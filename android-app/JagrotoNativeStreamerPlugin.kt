package com.jagrotodigital.studio

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.core.content.ContextCompat
import com.pedro.common.ConnectChecker
import com.pedro.library.generic.GenericStream
import org.json.JSONArray
import org.json.JSONObject
import java.net.URI
import java.util.concurrent.ConcurrentHashMap

/**
 * Native Android RTMP/RTMPS bridge matching JAGROTO Digital's TypeScript `StreamingEngine` contract.
 *
 * Exposes all 7 exact methods to JS under `window.JagrotoNativeStreamer`:
 *   initialize(), connect(), startStreaming(), stopStreaming(), disconnect(),
 *   getStreamStatus(), updateBitrate()
 *
 * Uses RootEncoder (hardware MediaCodec H.264 + AAC) for direct encrypted RTMPS publishing
 * to Facebook Live and YouTube Live with zero relay server required.
 *
 * Security:
 *  - Stream Keys are kept strictly in RAM only and never written to SharedPreferences or Logcat.
 *  - Only allowlisted rtmps:// hosts for Facebook and YouTube are accepted.
 */
class JagrotoNativeStreamerPlugin(
    private val context: Context,
    private val webView: WebView
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val tag = "JagrotoStreamer"

    private var width = 1280
    private var height = 720
    private var fps = 30
    private var videoBitrateKbps = 3500
    private var audioBitrateKbps = 128
    private var initialized = false

    private data class Destination(
        val platform: String,
        val rtmpsUrl: String,
        val streamKey: String
    )

    private val destinations = ConcurrentHashMap<String, Destination>()
    private val streams = ConcurrentHashMap<String, GenericStream>()
    private val states = ConcurrentHashMap<String, String>()
    private val lastErrors = ConcurrentHashMap<String, String>()

    private fun redact(text: String): String {
        var clean = text.replace(Regex("rtmps?://\\S+", RegexOption.IGNORE_CASE), "[REDACTED_RTMPS]")
        destinations.values.forEach { d ->
            if (d.streamKey.isNotEmpty()) {
                clean = clean.replace(d.streamKey, "[REDACTED_KEY]")
            }
        }
        return clean
    }

    private fun emitEvent(platform: String, state: String, message: String, bitrateKbps: Int? = null) {
        val payload = JSONObject().apply {
            put("platform", platform)
            put("state", state)
            put("message", redact(message))
            if (bitrateKbps != null) put("bitrateKbps", bitrateKbps)
            put("timestamp", System.currentTimeMillis())
        }
        val js = "window.dispatchEvent(new CustomEvent('jagroto:native-stream-event', { detail: $payload }));"
        mainHandler.post {
            webView.evaluateJavascript(js, null)
        }
    }

    private fun isAllowedRtmpsUrl(platform: String, rawUrl: String): Boolean {
        return try {
            val uri = URI(rawUrl.trim())
            if (!uri.scheme.equals("rtmps", ignoreCase = true)) return false
            if (uri.userInfo != null) return false
            val host = (uri.host ?: return false).lowercase()
            when (platform) {
                "facebook" -> host == "live-api-s.facebook.com" ||
                    host == "rtmps-api.facebook.com" ||
                    host.endsWith(".facebook.com")
                "youtube" -> host == "a.rtmps.youtube.com" ||
                    host == "b.rtmps.youtube.com" ||
                    host == "x.rtmps.youtube.com" ||
                    host.endsWith(".youtube.com")
                else -> false
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun hasMediaPermissions(): Boolean {
        val cam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
            PackageManager.PERMISSION_GRANTED
        val mic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        return cam && mic
    }

    @JavascriptInterface
    fun initialize(configJson: String) {
        try {
            val obj = JSONObject(configJson)
            val resParts = obj.optString("resolution", "1280x720").split("x")
            if (resParts.size == 2) {
                width = resParts[0].toIntOrNull() ?: 1280
                height = resParts[1].toIntOrNull() ?: 720
            }
            fps = obj.optInt("fps", 30).coerceIn(24, 60)
            videoBitrateKbps = obj.optInt("videoBitrateKbps", 3500).coerceIn(500, 12000)
            audioBitrateKbps = obj.optInt("audioBitrateKbps", 128).coerceIn(64, 320)
            initialized = true
            Log.i(tag, "Initialized native streamer ${width}x${height} @ ${fps}fps")
        } catch (e: Exception) {
            Log.e(tag, "initialize error: ${redact(e.message ?: "unknown")}")
        }
    }

    @JavascriptInterface
    fun connect(destinationJson: String): String {
        return try {
            val obj = JSONObject(destinationJson)
            val platform = obj.optString("platform", "").lowercase()
            val rtmpsUrl = obj.optString("rtmpsUrl", "").trim().trimEnd('/')
            val streamKey = obj.optString("streamKey", "").trim()

            if (platform != "facebook" && platform != "youtube") {
                return JSONObject().put("ok", false).put("message", "অবৈধ প্ল্যাটফর্ম।").toString()
            }
            if (!isAllowedRtmpsUrl(platform, rtmpsUrl)) {
                return JSONObject().put("ok", false)
                    .put("message", "নিরাপত্তার জন্য শুধুমাত্র অনুমোদিত rtmps:// URL ব্যবহার করুন।").toString()
            }
            val keyLower = streamKey.lowercase()
            if (keyLower.startsWith("rtmp://") || keyLower.startsWith("rtmps://") ||
                keyLower.startsWith("http://") || keyLower.startsWith("https://")
            ) {
                return JSONObject().put("ok", false)
                    .put("message", "Stream Key-এর ঘরে Server/Backup URL নয়—শুধু আসল Stream Key দিন।").toString()
            }
            if (streamKey.length < 4 || streamKey.startsWith("-") || streamKey.contains(" ")) {
                return JSONObject().put("ok", false)
                    .put("message", "Stream Key ফরম্যাট সঠিক নয়।").toString()
            }

            destinations[platform] = Destination(platform, rtmpsUrl, streamKey)
            states[platform] = "ready-validated"
            lastErrors.remove(platform)
            JSONObject()
                .put("ok", true)
                .put("message", "${platform.replaceFirstChar { it.uppercase() }} RTMPS সংযোগের জন্য প্রস্তুত।")
                .toString()
        } catch (_: Exception) {
            JSONObject().put("ok", false).put("message", "কনফিগারেশন পড়া যায়নি।").toString()
        }
    }

    @JavascriptInterface
    fun startStreaming(targetsJson: String): String {
        if (!hasMediaPermissions()) {
            return JSONObject()
                .put("ok", false)
                .put("message", "ক্যামেরা ও মাইক্রোফোন অনুমতি দেওয়া হয়নি।")
                .toString()
        }

        return try {
            val obj = JSONObject(targetsJson)
            val targetsArr = obj.optJSONArray("targets") ?: JSONArray()
            var anyLaunched = false
            val messages = mutableListOf<String>()

            for (i in 0 until targetsArr.length()) {
                val platform = targetsArr.getString(i).lowercase()
                val dest = destinations[platform]
                if (dest == null) {
                    messages.add("$platform কনফিগার করা হয়নি।")
                    continue
                }
                launchRtmpsStream(dest)
                anyLaunched = true
                messages.add("$platform স্ট্রিম শুরু হচ্ছে...")
            }

            JSONObject()
                .put("ok", anyLaunched)
                .put("message", messages.joinToString(" · "))
                .toString()
        } catch (e: Exception) {
            JSONObject()
                .put("ok", false)
                .put("message", redact(e.message ?: "নেটিভ স্ট্রিম শুরু ব্যর্থ হয়েছে।"))
                .toString()
        }
    }

    private fun launchRtmpsStream(dest: Destination) {
        val checker = object : ConnectChecker {
            override fun onConnectionStarted(url: String) {
                states[dest.platform] = "connecting"
                emitEvent(dest.platform, "connecting", "${dest.platform} RTMPS সার্ভারে সংযুক্ত হচ্ছে...")
            }

            override fun onConnectionSuccess() {
                states[dest.platform] = "live"
                lastErrors.remove(dest.platform)
                emitEvent(dest.platform, "live", "${dest.platform} সরাসরি সম্প্রচার চলছে (ON AIR)")
            }

            override fun onConnectionFailed(reason: String) {
                states[dest.platform] = "error"
                val safeReason = redact(reason)
                lastErrors[dest.platform] = safeReason
                emitEvent(dest.platform, "error", "সংযোগ ব্যর্থ: $safeReason")
            }

            override fun onNewBitrate(bitrate: Long) {
                emitEvent(
                    dest.platform,
                    states[dest.platform] ?: "live",
                    "বিটরেট সক্রিয়",
                    (bitrate / 1000).toInt()
                )
            }

            override fun onDisconnect() {
                states[dest.platform] = "disconnected"
                emitEvent(dest.platform, "disconnected", "${dest.platform} স্ট্রিম বিচ্ছিন্ন হয়েছে।")
            }

            override fun onAuthError() {
                states[dest.platform] = "error"
                val msg = "Stream Key যাচাই ব্যর্থ হয়েছে (Auth Error)।"
                lastErrors[dest.platform] = msg
                emitEvent(dest.platform, "error", msg)
            }

            override fun onAuthSuccess() {
                Log.i(tag, "${dest.platform} RTMPS auth succeeded")
            }
        }

        mainHandler.post {
            try {
                val stream = streams.getOrPut(dest.platform) { GenericStream(context, checker) }
                if (!stream.isStreaming) {
                    val preparedVideo = stream.prepareVideo(
                        width = width,
                        height = height,
                        bitrate = videoBitrateKbps * 1000,
                        fps = fps,
                        iFrameInterval = 2,
                        rotation = 0
                    )
                    val preparedAudio = stream.prepareAudio(
                        sampleRate = 48000,
                        isStereo = true,
                        bitrate = audioBitrateKbps * 1000
                    )
                    if (preparedVideo && preparedAudio) {
                        val fullRtmpsUrl = "${dest.rtmpsUrl}/${dest.streamKey}"
                        stream.startStream(fullRtmpsUrl)
                    } else {
                        states[dest.platform] = "error"
                        emitEvent(dest.platform, "error", "ডিভাইসের ভিডিও/অডিও এনকোডার প্রস্তুত হয়নি।")
                    }
                }
            } catch (e: Exception) {
                states[dest.platform] = "error"
                emitEvent(dest.platform, "error", redact(e.message ?: "RTMPS চালু করা যায়নি।"))
            }
        }
    }

    @JavascriptInterface
    fun stopStreaming(targetsJson: String) {
        val arr = try {
            JSONObject(targetsJson).optJSONArray("targets") ?: JSONArray()
        } catch (_: Exception) {
            JSONArray()
        }
        mainHandler.post {
            for (i in 0 until arr.length()) {
                val platform = arr.getString(i).lowercase()
                streams[platform]?.let {
                    if (it.isStreaming) it.stopStream()
                }
                states[platform] = "disconnected"
                emitEvent(platform, "disconnected", "$platform স্ট্রিম বন্ধ করা হয়েছে।")
            }
        }
    }

    @JavascriptInterface
    fun disconnect(targetsJson: String) {
        stopStreaming(targetsJson)
        val arr = try {
            JSONObject(targetsJson).optJSONArray("targets") ?: JSONArray()
        } catch (_: Exception) {
            JSONArray()
        }
        for (i in 0 until arr.length()) {
            val platform = arr.getString(i).lowercase()
            destinations.remove(platform)
            states[platform] = "unconfigured"
            lastErrors.remove(platform)
        }
    }

    @JavascriptInterface
    fun getStreamStatus(): String {
        val isLive = states.values.any { it == "live" }
        return JSONObject()
            .put("mode", "android-native")
            .put("initialized", initialized)
            .put("isLive", isLive)
            .put("videoBitrateKbps", videoBitrateKbps)
            .put("audioBitrateKbps", audioBitrateKbps)
            .put("states", JSONObject(states as Map<*, *>))
            .put("errors", JSONObject(lastErrors as Map<*, *>))
            .toString()
    }

    @JavascriptInterface
    fun updateBitrate(videoKbps: Int, audioKbps: Int) {
        videoBitrateKbps = videoKbps.coerceIn(500, 12000)
        audioBitrateKbps = audioKbps.coerceIn(64, 320)
        mainHandler.post {
            streams.values.forEach { stream ->
                try {
                    if (stream.isStreaming) {
                        stream.setVideoBitrateOnFly(videoBitrateKbps * 1000)
                    }
                } catch (_: Exception) {
                    // Device codec rejected on-the-fly bitrate change
                }
            }
        }
    }

    fun release() {
        mainHandler.post {
            streams.values.forEach {
                try {
                    if (it.isStreaming) it.stopStream()
                    it.release()
                } catch (_: Exception) {
                    // ignore
                }
            }
            streams.clear()
            destinations.clear()
        }
    }
}
