// Reference Gradle dependencies to merge into android/app/build.gradle.kts
// after running: npx cap add android
//
// In root android/settings.gradle.kts, add JitPack under dependencyResolutionManagement.repositories:
//   maven { url = uri("https://jitpack.io") }

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.jagrotodigital.studio"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.jagrotodigital.studio"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "2.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Native hardware-accelerated RTMP / RTMPS encoder (Facebook Live + YouTube Live)
    // Open-source library — no paid VPS or relay server required
    implementation("com.github.pedroSG94.RootEncoder:library:2.5.4")
}
