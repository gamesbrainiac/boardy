package dev.boardy

import io.cucumber.junit.Cucumber
import io.cucumber.junit.CucumberOptions
import org.junit.runner.RunWith

/**
 * Runs the repo-root Gherkin features for this capability.
 * Override the location with the CUCUMBER_FEATURES env var or -Dcucumber.features.
 * The json report plugin is not declared here: build.gradle.kts passes `cucumber.plugin`, writing
 * reports/bdd.json for a full run and reports/partial-bdd.json for a filtered one.
 */
@RunWith(Cucumber::class)
@CucumberOptions(
    features = ["../../features/jetbrains-plugin"],
    glue = ["dev.boardy.steps"],
    plugin = ["pretty", "summary"],
    publish = false,
)
class RunCucumberTest
