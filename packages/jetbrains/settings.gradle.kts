plugins {
    // Auto-provisions the JDK 21 toolchain when the local JDK differs (e.g. JDK 17).
    id("org.gradle.toolchains.foojay-resolver-convention") version "1.0.0"
}

rootProject.name = "boardy-jetbrains"
