package dev.boardy

import io.cucumber.junit.Cucumber
import io.cucumber.junit.CucumberOptions
import org.junit.runner.RunWith

/**
 * Runs the repo-root Gherkin features for this capability.
 * Override the location with the CUCUMBER_FEATURES env var or -Dcucumber.features.
 */
@RunWith(Cucumber::class)
@CucumberOptions(
    features = ["../../features/jetbrains-plugin"],
    glue = ["dev.boardy.steps"],
    plugin = ["pretty", "summary", "json:reports/bdd.json"],
    publish = false,
)
class RunCucumberTest
