package dev.boardy.steps

import com.google.gson.JsonArray
import com.google.gson.JsonParser
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertTrue
import java.io.File

/**
 * Reads the Gradle problems report written by `./gradlew buildPlugin`. The report is an HTML page
 * that embeds its problems as a JSON array in `<script type="application/json" id="diagnostics">`.
 * Each problem lists its categories as `problemId` entries, and a deprecation has a `Deprecation` one.
 *
 * Gradle writes the report only when the build has problems, so a missing report after `buildPlugin`
 * produced the plugin zip means no problems. Parsing is defensive: an unrecognised layout fails with a
 * message that says so.
 */
class GradleHygieneSteps {
    private val reportPath = "build/reports/problems/problems-report.html"
    private var problems: JsonArray? = null

    @When("^`./gradlew buildPlugin` runs$")
    fun buildPluginRuns() {
        val report = File(reportPath)
        if (!report.isFile) {
            // Gradle writes the problems report only when a build has problems, so a clean build leaves
            // none. Then require proof that buildPlugin ran: the plugin zip.
            val zip = File("build/distributions").listFiles()?.firstOrNull { it.name.endsWith(".zip") }
            assertTrue(
                "no Gradle problems report at $reportPath and no plugin zip in build/distributions; run ./gradlew buildPlugin first",
                zip != null,
            )
            problems = JsonArray()
            return
        }
        problems = parseDiagnostics(report)
    }

    @Then("the Gradle problems report contains no entries in the `Deprecation` category")
    fun noDeprecations() {
        val list = checkNotNull(problems) { "buildPluginRuns did not load the problems report" }
        val deprecated = list.mapIndexedNotNull { index, element ->
            val categories = element.asJsonObject.getAsJsonArray("problemId").mapNotNull { id ->
                id.asJsonObject.get("name")?.asString
            }
            if ("Deprecation" in categories) "problem #$index: ${element.asJsonObject.get("contextualLabel")?.asString}" else null
        }
        assertTrue(
            "Gradle problems report has ${deprecated.size} Deprecation problem(s): ${deprecated.joinToString("; ")}",
            deprecated.isEmpty(),
        )
    }

    private fun parseDiagnostics(report: File): JsonArray {
        val html = report.readText()
        val block = Regex("<script type=\"application/json\" id=\"diagnostics\">(.*?)</script>", RegexOption.DOT_MATCHES_ALL)
            .find(html)?.groupValues?.get(1)
            ?: throw AssertionError("unrecognised Gradle problems report format: no diagnostics JSON block in $reportPath")
        val parsed = try {
            JsonParser.parseString(block.trim())
        } catch (e: RuntimeException) {
            throw AssertionError("unrecognised Gradle problems report format: diagnostics JSON does not parse in $reportPath", e)
        }
        if (!parsed.isJsonArray) {
            throw AssertionError("unrecognised Gradle problems report format: diagnostics is not a JSON array in $reportPath")
        }
        val array = parsed.asJsonArray
        val wellFormed = array.all { element ->
            element.isJsonObject && element.asJsonObject.get("problemId")?.isJsonArray == true
        }
        if (!wellFormed) {
            throw AssertionError("unrecognised Gradle problems report format: a diagnostic lacks a problemId array in $reportPath")
        }
        return array
    }
}
