import org.jetbrains.intellij.platform.gradle.tasks.VerifyPluginTask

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
    // Kotlin-only plugin: no GUI forms and no Java @NotNull assertions to instrument. Disabling it also
    // avoids the instrumentCode task's deprecated Task.getAnt() call.
    instrumentCode = false

    pluginConfiguration {
        ideaVersion {
            sinceBuild = "242"
        }
    }

    // Plugin Verifier targets: the first release of the 2024.2 line (the sinceBuild floor) and the
    // latest stable IntelliJ IDEA Community release. Versions are exact; bump them deliberately.
    pluginVerification {
        // Fail on deprecated, scheduled-for-removal, internal and override-only API usage, not just
        // on compatibility problems, so a new deprecation breaks the build instead of shipping.
        failureLevel = listOf(
            VerifyPluginTask.FailureLevel.COMPATIBILITY_PROBLEMS,
            VerifyPluginTask.FailureLevel.DEPRECATED_API_USAGES,
            VerifyPluginTask.FailureLevel.SCHEDULED_FOR_REMOVAL_API_USAGES,
            VerifyPluginTask.FailureLevel.INTERNAL_API_USAGES,
            VerifyPluginTask.FailureLevel.OVERRIDE_ONLY_API_USAGES,
        )
        ides {
            create(org.jetbrains.intellij.platform.gradle.IntelliJPlatformType.IntellijIdeaCommunity, "2024.2")
            // IC stopped publishing at 2025.3, so the latest IntelliJ IDEA release is the Ultimate build.
            create(org.jetbrains.intellij.platform.gradle.IntelliJPlatformType.IntellijIdeaUltimate, "2025.3")
        }
    }
}

// Exposes the configured Plugin Verifier failure levels to the tests as a generated resource, so the
// "Deprecated usage fails verification" scenario checks the real build config, not a copy of it.
// Each line is `<FailureLevel name>\t<section heading verifyPlugin looks for in the verifier output>`.
val verifierFailureLevels = intellijPlatform.pluginVerification.failureLevel.map { levels ->
    levels.joinToString("") { "${it.name}\t${it.sectionHeading}\n" }
}
val writeVerifierFailureLevels = tasks.register("writeVerifierFailureLevels") {
    description = "Writes the configured pluginVerification failure levels to a generated test resource."
    val outputDir = layout.buildDirectory.dir("generated/verifier-failure-levels")
    inputs.property("failureLevels", verifierFailureLevels)
    outputs.dir(outputDir)
    doLast {
        val file = outputDir.get().file("verifier/failure-levels.tsv").asFile
        file.parentFile.mkdirs()
        file.writeText(verifierFailureLevels.get())
    }
}
sourceSets.test {
    resources.srcDir(writeVerifierFailureLevels)
}

tasks.test {
    // The compatibility scenarios read fresh Plugin Verifier reports, so always produce them first.
    // Without this, a rebuilt plugin leaves stale reports and those scenarios cannot genuinely run.
    // verifyPlugin is up-to-date (and turbo caches this task) when plugin inputs have not changed.
    dependsOn(tasks.named("verifyPlugin"))
    // Entry points: the Cucumber runner and the jcef unit tests; PlatformFixture is a helper, not a test.
    include("**/RunCucumberTest.class")
    // Plain JUnit unit tests for the JCEF-independent helpers (JS builder, URL policy).
    include("**/jcef/*Test.class")
    // Cucumber features live at the repo root so the traceability checker sees them.
    // Override with the CUCUMBER_FEATURES env var (or -Dcucumber.features) to run other features.
    inputs.files(fileTree(layout.projectDirectory.dir("../../features/jetbrains-plugin")) { include("**/*.feature") })
    inputs.property("cucumberFeaturesEnv", providers.environmentVariable("CUCUMBER_FEATURES").orElse(""))
    // A run restricted by features or filters writes reports/partial-bdd.json, never the full reports/bdd.json,
    // which the traceability checker reads. The report plugin is set here because the annotation is static.
    val cucumberFilterKeys = listOf("cucumber.features", "cucumber.filter.tags", "cucumber.filter.name")
    cucumberFilterKeys.forEach { key ->
        val env = key.uppercase().replace('.', '_')
        val value = System.getProperty(key) ?: System.getenv(env)
        if (!value.isNullOrEmpty()) {
            systemProperty(key, value)
        }
        inputs.property("$key.filter", value ?: "")
    }
    val cucumberFiltered = cucumberFilterKeys.any { key ->
        !(System.getProperty(key) ?: System.getenv(key.uppercase().replace('.', '_'))).isNullOrEmpty()
    }
    systemProperty("cucumber.plugin", "json:reports/" + if (cucumberFiltered) "partial-bdd.json" else "bdd.json")
    // Scenarios read the Plugin Verifier and Gradle problems reports and the plugin zip (for staleness),
    // so re-run the tests when any of them change instead of reporting UP-TO-DATE with old results.
    inputs.files(
        fileTree(layout.buildDirectory.dir("reports/pluginVerifier")),
        fileTree(layout.buildDirectory.dir("reports/problems")),
        fileTree(layout.buildDirectory.dir("distributions")),
    ).withPropertyName("bddReportInputs").optional()

}

// Copies the renderer's browser bundle into plugin resources under boardy/.
// The copies are gitignored build inputs; build the renderer first:
//   pnpm --filter @boardy/renderer build
val rendererDist = layout.projectDirectory.dir("../renderer/dist")
val checkRendererBundle = tasks.register("checkRendererBundle") {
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
val copyRendererBundle = tasks.register<Copy>("copyRendererBundle") {
    description = "Copies boardy-renderer.iife.js and boardy-renderer.css from packages/renderer/dist into resources/boardy/."
    val bundle = listOf("boardy-renderer.iife.js", "boardy-renderer.css")
    dependsOn(checkRendererBundle)
    from(rendererDist) { include(bundle) }
    into(layout.projectDirectory.dir("src/main/resources/boardy"))
}

tasks.processResources {
    dependsOn(copyRendererBundle)
}
