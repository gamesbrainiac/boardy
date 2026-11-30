package dev.boardy.steps

import io.cucumber.java.After
import io.cucumber.java.Before

/** Per-scenario light fixture shared with step definitions via constructor injection or [current]. */
class Hooks {
    @Before
    fun setUp() {
        val f = PlatformFixture()
        f.start()
        current = f
    }

    @After
    fun tearDown() {
        current?.stop()
        current = null
    }

    companion object {
        @JvmStatic
        var current: PlatformFixture? = null
    }
}
