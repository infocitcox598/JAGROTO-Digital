# JAGROTO Digital — Phase 2 Android APK & Native RTMP/RTMPS Build Guide

এই ফোল্ডারে **JAGROTO Digital** ওয়েব স্টুডিওকে একটি **রিয়েল Android APK**-তে রূপান্তর করে কোনো পেইড VPS বা রিলে সার্ভার ছাড়াই সরাসরি **Facebook Live** এবং **YouTube Live (RTMPS)**-এ সম্প্রচার করার জন্য সম্পূর্ণ নেটিভ Kotlin ফাইল ও **কম্পিউটার ছাড়া ক্লাউড APK বিল্ড ফাইল** প্রস্তুত করা হয়েছে।

---

## পদ্ধতি ১: কম্পিউটার ছাড়া শুধু মোবাইল দিয়েই APK তৈরি (সবচেয়ে সহজ ও ফ্রি)

Google AI Studio-র ভেতরে Android SDK না থাকায় সরাসরি এখানে `.apk` ডাউনলোড করা যায় না। কিন্তু এই প্রজেক্টে **`.github/workflows/build-apk.yml`** যোগ করা আছে—যার মাধ্যমে **GitHub**-এর ফ্রি ক্লাউড সার্ভার নিজে থেকেই আপনার ফোন থেকেই `.apk` বানিয়ে দেবে:

1. **Google AI Studio** থেকে **GitHub** বাটনে ট্যাপ করে এই প্রজেক্টটি আপনার ফ্রি GitHub অ্যাকাউন্টে পুশ (Save/Sync) করুন।
2. মোবাইলের ব্রাউজার (Chrome) বা GitHub অ্যাপে আপনার নতুন রিপোজিটরিটি খুলুন।
3. উপরের **`Actions`** ট্যাবে যান → **`Build JAGROTO Digital Android APK`** ক্লিক করুন।
4. প্রথমবার পুশ করলেই বিল্ড অটো শুরু হবে (না হলে **`Run workflow`** বাটনে চাপ দিন)।
5. আনুমানিক ৪–৬ মিনিট পর সবুজ টিক ✅ আসলে পেজের নিচে **`Artifacts`** অংশ থেকে **`JAGROTO-Digital-APK`** ডাউনলোড করুন।
6. ডাউনলোড হওয়া ZIP ফাইলটি ফোনে আনজিপ করে ভেতরের **`app-debug.apk`** আপনার Android ফোনে ইনস্টল করুন।

---

## পদ্ধতি ২: কম্পিউটার ছাড়াই এখনই স্টুডিও ফোনে ইনস্টল (PWA)

APK ছাড়াই তাৎক্ষণিকভাবে অ্যাপ হিসেবে ব্যবহার করতে চাইলে:
1. Google AI Studio-র শেয়ার/পাবলিশ লিংকটি Android **Chrome**-এ খুলুন।
2. উপরের ৩-ডট মেনু (`⋮`) থেকে **`Add to Home screen` / `Install app`** চাপুন।
3. হোম স্ক্রিনে **JAGROTO Digital** অ্যাপ আইকন চলে আসবে।

---

## পদ্ধতি ৩: কম্পিউটারে Android Studio দিয়ে APK তৈরি (ঐচ্ছিক)

1. `npm install && npm run build`
2. `/android-app/MainActivity.kt`, `/android-app/JagrotoNativeStreamerPlugin.kt`, `/android-app/AndroidManifest.xml` ও `/android-app/build.gradle.kts` Android Studio প্রজেক্টে যুক্ত করুন।
3. `settings.gradle.kts`-এ `maven { url = uri("https://jitpack.io") }` যোগ করুন।
4. `./gradlew assembleDebug` চালিয়ে `app-debug.apk` নিন।

---

## প্রস্তুত ফাইলসমূহ
- `/.github/workflows/build-apk.yml` — কম্পিউটার ছাড়া GitHub ক্লাউডে ফ্রি `.apk` বিল্ড ফাইল।
- `/capacitor.config.json` — অ্যাপ আইডি (`com.jagrotodigital.studio`), নাম ও HTTPS-সুরক্ষিত WebView সেটিংস।
- `/android-app/AndroidManifest.xml` — ক্যামেরা, মাইক্রোফোন, ওয়েক লক ও ফোরগ্রাউন্ড সার্ভিস পারমিশন।
- `/android-app/build.gradle.kts` — ওপেন-সোর্স **RootEncoder 2.5.4** (`MediaCodec H.264 + AAC` + সরাসরি RTMPS) ডিপেনডেন্সি।
- `/android-app/MainActivity.kt` — `WebViewAssetLoader`-সহ নিরাপদ HTTPS WebView হোস্ট এবং `window.JagrotoNativeStreamer` রেজিস্ট্রেশন।
- `/android-app/JagrotoNativeStreamerPlugin.kt` — ওয়েব স্টুডিওর `StreamingEngine`-এর ৭টি মেথডের সম্পূর্ণ Kotlin ইমপ্লিমেন্টেশন।

---

## মোবাইল থেকে Facebook ও YouTube লাইভ টেস্ট
1. `app-debug.apk` আপনার Android ফোনে ইনস্টল করে খুলুন (Camera ও Microphone অনুমতি দিন)।
2. **স্ট্রিমিং সেটআপ → ব্রাউজার রিপোর্ট ও APK প্রস্তুতি** ট্যাবে দেখুন **`Android Native Bridge (Phase 2 APK)`** সবুজ **সমর্থিত** দেখাচ্ছে কি না।
3. **গন্তব্য ও কোয়ালিটি** ট্যাবে Facebook Live / YouTube Live-এর **RTMPS Server URL** ও **Stream Key** দিন এবং **সংযোগ যাচাই** চাপুন।
4. **START STREAM** চাপলে ফোন থেকে সরাসরি এনক্রিপ্টেড **RTMPS** লাইভ শুরু হবে এবং নেটিভ এনকোডার সংযুক্ত হলে লাল **ON AIR** সিগন্যাল চালু হবে।

> **নিরাপত্তা নোট:** Stream Key কখনোই `SharedPreferences`, ডিস্ক বা Logcat-এ সংরক্ষিত হয় না—কেবলমাত্র চলমান সেশনের RAM-এ থাকে।
