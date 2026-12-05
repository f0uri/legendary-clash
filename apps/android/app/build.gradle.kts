import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

val releaseProperties = Properties().apply {
    val file = rootProject.file("release.properties")
    if (file.exists()) file.inputStream().use(::load)
}
fun releaseProperty(name: String): String? =
    providers.gradleProperty(name).orNull ?: releaseProperties.getProperty(name)

android {
    namespace = "ma.legendaryclash.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "ma.legendaryclash.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
        val apiBaseUrl = (releaseProperty("legendaryApiBaseUrl") ?: "https://api.example.com").trimEnd('/')
        buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
    }
    signingConfigs {
        if (listOf("releaseStoreFile", "releaseStorePassword", "releaseKeyAlias", "releaseKeyPassword").all { releaseProperty(it) != null }) {
            create("release") {
                storeFile = file(releaseProperty("releaseStoreFile")!!)
                storePassword = releaseProperty("releaseStorePassword")
                keyAlias = releaseProperty("releaseKeyAlias")
                keyPassword = releaseProperty("releaseKeyPassword")
            }
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = true
            signingConfig = signingConfigs.findByName("release")
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
        debug { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true; buildConfig = true }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.10.01"))
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("io.coil-kt:coil-compose:2.7.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
