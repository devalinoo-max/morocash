import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Clé de signature : hors du dépôt. La perdre empêche toute mise à jour de l'app.
val keyFile = rootProject.file("keystore.properties")
val key = Properties().apply { if (keyFile.exists()) keyFile.inputStream().use { load(it) } }

android {
    namespace = "net.morocash.pont"
    compileSdk = 35

    defaultConfig {
        applicationId = "net.morocash.pont"
        minSdk = 24
        // 34 : Android 15 (35) force l'affichage sous les barres du système.
        targetSdk = 34
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "START_URL", "\"https://www.morocash.net/accueil\"")
    }
    buildFeatures { buildConfig = true }

    signingConfigs {
        if (keyFile.exists()) create("release") {
            storeFile = rootProject.file(key.getProperty("storeFile"))
            storePassword = key.getProperty("storePassword")
            keyAlias = key.getProperty("keyAlias")
            keyPassword = key.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    testOptions { unitTests.isIncludeAndroidResources = true }
}

// Aucune dépendance dans l'app : c'est ce qui garde l'APK minuscule.
dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
}
