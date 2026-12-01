package dev.boardy.steps

import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import java.io.File

/**
 * Reads the reports written by `./gradlew verifyPlugin` (the IntelliJ Plugin Verifier) rather than
 * running the verifier again, because it downloads IDEs and takes minutes.
 *
 * The reports must be newer than the built plugin zip. Without them, CI (CI=true, where verifyPlugin
 * runs before tests) fails. Locally the scenario is skipped, so `test` stays green without IDE downloads.
 */
class PluginVerifierSteps {
    private var reports: List<File> = emptyList()

    @When("the IntelliJ Plugin Verifier checks the plugin against IntelliJ IDEA 2024.2 and the latest release")
    fun verifierChecked() {
        val found = File("build/reports/pluginVerifier").listFiles { f -> f.isDirectory }.orEmpty()
            .map { File(it, "report.html") }
            .filter { it.isFile }
        val zip = File("build/distributions").listFiles()?.firstOrNull { it.name.endsWith(".zip") }
        val stale = zip != null && found.any { it.lastModified() < zip.lastModified() }
        val targets = found.map { it.parentFile.name }
        val complete = targets.any { it.startsWith("IC-242.") } && targets.any { it.startsWith("IU-253.") }
        if (!complete || stale) {
            val reason = "no fresh verifier report for IC 2024.2 and IU 2025.3; run ./gradlew verifyPlugin"
            if (System.getenv("CI") == "true") throw AssertionError(reason)
            assumeTrue(reason, false)
        }
        reports = found
    }

    @Then("it reports no compatibility problems")
    fun noCompatibilityProblems() {
        for (report in reports) {
            val verdict = Regex("dev\\.boardy\\.jetbrains:[^<]*</small><small>([^<]*)</small>")
                .find(report.readText())?.groupValues?.get(1)
            assertNotNull("${report.parentFile.name}: verdict not found", verdict)
            assertTrue(
                "${report.parentFile.name}: $verdict",
                verdict!!.startsWith("Compatible") && !verdict.contains("problem", ignoreCase = true),
            )
        }
    }

    // The verifier writes deprecated-usages.txt only when it found some, so a missing file counts as
    // empty. The verdict file next to it proves the plugin was verified against that IDE.
    @Then("^its `deprecated-usages.txt` report is empty for both IDEs$")
    fun noDeprecatedUsages() {
        assertTrue("no verifier reports loaded", reports.isNotEmpty())
        for (report in reports) {
            val ide = report.parentFile
            val versions = File(ide, "plugins/dev.boardy.jetbrains").listFiles { f -> f.isDirectory }.orEmpty()
                .filter { File(it, "verification-verdict.txt").isFile }
            assertTrue("${ide.name}: no verified dev.boardy.jetbrains report directory", versions.isNotEmpty())
            for (dir in versions) {
                val file = File(dir, "deprecated-usages.txt")
                val text = if (file.isFile) file.readText() else ""
                assertTrue("${ide.name}: deprecated-usages.txt is not empty:\n$text", text.isBlank())
            }
        }
    }
}
