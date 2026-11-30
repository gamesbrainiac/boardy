plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.intellij.platform)
}

group = "dev.boardy"
version = "0.0.0"

// Gradle itself runs on the local JDK; the code compiles against a JDK 21 toolchain.
kotlin {
    jvmToolchain(21)
}

repositories {
    mavenCentral()
    intellijPlatform {
        defaultRepositories()
    }
}

dependencies {
    intellijPlatform {
        intellijIdeaCommunity("2024.2")
        bundledPlugin("org.intellij.plugins.markdown")
        testFramework(org.jetbrains.intellij.platform.gradle.TestFrameworkType.Platform)
    }
    testImplementation(libs.cucumber.java)
    testImplementation(libs.cucumber.junit)
    testImplementation(libs.junit4)
}

intellijPlatform {
    pluginConfiguration {
        ideaVersion {
            sinceBuild = "242"
        }
    }
}

tasks.test {
    // Only the Cucumber runner is an entry point; PlatformFixture is a helper, not a test.
    include("**/RunCucumberTest.class")
    // Cucumber features live at the repo root so the traceability checker sees them.
    // Override with the CUCUMBER_FEATURES env var (or -Dcucumber.features) to run other features.
    inputs.files(fileTree(layout.projectDirectory.dir("../../features/jetbrains-plugin")) { include("**/*.feature") })
    inputs.property("cucumberFeaturesEnv", providers.environmentVariable("CUCUMBER_FEATURES").orElse(""))

}
