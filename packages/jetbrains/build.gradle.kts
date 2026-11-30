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

    // Plugin Verifier targets: the first release of the 2024.2 line (the sinceBuild floor) and the
    // latest stable IntelliJ IDEA Community release. Versions are exact; bump them deliberately.
    pluginVerification {
        ides {
            create(org.jetbrains.intellij.platform.gradle.IntelliJPlatformType.IntellijIdeaCommunity, "2024.2")
            // IC stopped publishing at 2025.3, so the latest IntelliJ IDEA release is the Ultimate build.
            create(org.jetbrains.intellij.platform.gradle.IntelliJPlatformType.IntellijIdeaUltimate, "2025.3")
        }
    }
}

tasks.test {
    // Entry points: the Cucumber runner and the jcef unit tests; PlatformFixture is a helper, not a test.
    include("**/RunCucumberTest.class")
    // Plain JUnit unit tests for the JCEF-independent helpers (JS builder, URL policy).
    include("**/jcef/*Test.class")
    // Cucumber features live at the repo root so the traceability checker sees them.
    // Override with the CUCUMBER_FEATURES env var (or -Dcucumber.features) to run other features.
    inputs.files(fileTree(layout.projectDirectory.dir("../../features/jetbrains-plugin")) { include("**/*.feature") })
    inputs.property("cucumberFeaturesEnv", providers.environmentVariable("CUCUMBER_FEATURES").orElse(""))

}

// Copies the renderer's browser bundle into plugin resources under boardy/.
// The copies are gitignored build inputs; build the renderer first:
//   pnpm --filter @boardy/renderer build
val rendererDist = layout.projectDirectory.dir("../renderer/dist")
val checkRendererBundle by tasks.registering {
    description = "Fails with a clear message when the renderer bundle has not been built."
    val bundle = listOf("boardy-renderer.iife.js", "boardy-renderer.css")
    doLast {
        val missing = bundle.filter { !rendererDist.file(it).asFile.exists() }
        if (missing.isNotEmpty()) {
            throw GradleException(
                "Renderer bundle missing (${missing.joinToString()} in ${rendererDist.asFile}). " +
                    "Run `pnpm --filter @boardy/renderer build` first.",
            )
        }
    }
}
val copyRendererBundle by tasks.registering(Copy::class) {
    description = "Copies boardy-renderer.iife.js and boardy-renderer.css from packages/renderer/dist into resources/boardy/."
    val bundle = listOf("boardy-renderer.iife.js", "boardy-renderer.css")
    dependsOn(checkRendererBundle)
    from(rendererDist) { include(bundle) }
    into(layout.projectDirectory.dir("src/main/resources/boardy"))
}

tasks.processResources {
    dependsOn(copyRendererBundle)
}
