package dev.boardy.steps

import com.intellij.testFramework.fixtures.BasePlatformTestCase
import com.intellij.testFramework.runInEdtAndWait

/** Exposes the protected light-fixture lifecycle of [BasePlatformTestCase] to Cucumber hooks. */
class PlatformFixture : BasePlatformTestCase() {
    val fixture get() = myFixture
    val openProject get() = project

    fun start() {
        name = "cucumber"
        runInEdtAndWait { setUp() }
    }

    fun stop() {
        runInEdtAndWait { tearDown() }
    }
}
