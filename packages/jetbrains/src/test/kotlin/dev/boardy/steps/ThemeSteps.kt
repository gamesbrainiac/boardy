package dev.boardy.steps

import com.intellij.ide.ui.LafManager
import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.openapi.editor.colors.EditorColorsScheme
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.ex.FileEditorProviderManager
import com.intellij.openapi.util.Disposer
import com.intellij.testFramework.replaceService
import com.intellij.testFramework.runInEdtAndWait
import dev.boardy.BoardBrowser
import dev.boardy.BoardBrowserFactory
import dev.boardy.FakeBoardBrowser
import dev.boardy.ThemeVars
import dev.boardy.jcef.BoardJs
import io.cucumber.java.After
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue

class ThemeSteps {
    private val fake = FakeBoardBrowser()
    private var original: EditorColorsScheme? = null
    private lateinit var light: Map<String, String>
    private lateinit var darkScheme: EditorColorsScheme
    private var updatesBefore = 0

    private fun scheme(name: String) =
        EditorColorsManager.getInstance().getScheme(name) ?: error("bundled colour scheme '$name' missing")

    @Given("an open board preview in a light theme")
    fun openLight() {
        val h = Hooks.current!!
        val project = h.openProject
        original = EditorColorsManager.getInstance().globalScheme
        runInEdtAndWait { EditorColorsManager.getInstance().setGlobalScheme(scheme("Default")) }
        project.replaceService(BoardBrowserFactory::class.java, object : BoardBrowserFactory() {
            override fun create(): BoardBrowser = fake
        }, h.fixture.testRootDisposable)
        val file = h.fixture.addFileToProject("theme.board.md", "### T-1 Task\nstatus: todo\n").virtualFile
        runInEdtAndWait {
            val provider = FileEditorProviderManager.getInstance().getProviderList(project, file).single()
            val editor = provider.createEditor(project, file) as TextEditorWithPreview
            Disposer.register(h.fixture.testRootDisposable, editor)
        }
        assertTrue("initial theme is sent on load", fake.themes.isNotEmpty())
        light = fake.themes.last()
        updatesBefore = fake.updates.size
    }

    @When("the user switches the IDE to a dark theme")
    fun switchDark() {
        darkScheme = scheme("Darcula")
        runInEdtAndWait {
            EditorColorsManager.getInstance().setGlobalScheme(darkScheme)
            ApplicationManager.getApplication().messageBus.syncPublisher(LafManagerListener.TOPIC)
                .lookAndFeelChanged(LafManager.getInstance())
        }
    }

    @Then("the renderer receives the dark theme's colour variables and the board stays open with its state intact")
    fun receivesDark() {
        val received = fake.themes.last()
        assertEquals(BoardJs.THEME_TOKENS, received.keys)
        assertEquals(ThemeVars.css(darkScheme.defaultBackground), received["--boardy-bg"])
        assertEquals(ThemeVars.css(darkScheme.defaultForeground), received["--boardy-fg"])
        assertNotEquals(light["--boardy-bg"], received["--boardy-bg"])
        assertNotEquals(light["--boardy-fg"], received["--boardy-fg"])
        // Not reloaded: still loaded, no extra document pushes.
        assertTrue(fake.loaded)
        assertFalse(fake.themes.size < 2)
        assertEquals(updatesBefore, fake.updates.size)
    }

    @After(order = 20000) // runs before Hooks.tearDown (default order)
    fun restoreScheme() {
        // Drain pending UI events so the editor's lazy UI is built before the fixture disposes it.
        runInEdtAndWait { com.intellij.testFramework.PlatformTestUtil.dispatchAllEventsInIdeEventQueue() }
        original?.let { runInEdtAndWait { EditorColorsManager.getInstance().setGlobalScheme(it) } }
    }
}
