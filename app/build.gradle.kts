plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Guncelleme sorunu olmamasi icin:
//  * imza anahtari her derlemede AYNI (KEYSTORE_* ortam degiskenleri yoksa depodaki sabit anahtar)
//  * versionCode her derlemede artar (GitHub run numarasi)
val runNumber = (System.getenv("GITHUB_RUN_NUMBER")?.toIntOrNull() ?: 1)

android {
    namespace = "com.boxphone"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.boxphone"
        minSdk = 24
        targetSdk = 34
        versionCode = 1000 + runNumber
        versionName = "2.0.$runNumber"
    }

    signingConfigs {
        create("stable") {
            storeFile = file(System.getenv("KEYSTORE_FILE") ?: "../boxphone-release.jks")
            storePassword = System.getenv("KEYSTORE_PASSWORD") ?: "boxphone123"
            keyAlias = System.getenv("KEY_ALIAS") ?: "boxphone"
            keyPassword = System.getenv("KEY_PASSWORD") ?: "boxphone123"
        }
    }

    buildTypes {
        debug { signingConfig = signingConfigs.getByName("stable") }
        release {
            signingConfig = signingConfigs.getByName("stable")
            isMinifyEnabled = false
        }
    }

    androidResources { noCompress += listOf("wasm", "iso", "bin", "img") }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.activity:activity-ktx:1.9.1")
    implementation("androidx.webkit:webkit:1.11.0")
}
