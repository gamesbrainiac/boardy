package dev.boardy.steps

import com.google.gson.JsonParser
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.ex.FileEditorProviderManager
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.testFramework.replaceService
import com.intellij.testFramework.runInEdtAndWait
import dev.boardy.BoardBrowser
import dev.boardy.BoardBrowserFactory
import dev.boardy.JcefSupport
import dev.boardy.jcef.BoardPage
import dev.boardy.jcef.BoardUrlPolicy
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue

/**
 * Browser whose JS side is the production [BoardPage] (the page-load queue JcefBoardBrowser uses),
 * with a recording executor in place of CefBrowser.executeJavaScript.
 */
class PageBackedBrowser : BoardBrowser {
    val executed = mutableListOf<String>()
    val page = BoardPage { js -> synchronized(executed) { executed += js } }
    override fun load() = page.loadStarted()
    override fun update(text: String) = page.update(text)
    override fun setTheme(vars: Map<String, String>) = page.setTheme(vars)
    override val revealBridge = dev.boardy.jcef.RevealBridge()
}

class PreviewSteps {
    private val browser = PageBackedBrowser()
    private lateinit var file: VirtualFile
    private lateinit var text: String

    @Given("`plan.board.md` contains three tasks")
    fun boardWithThreeTasks() {
        text = """
            |---
            |title: Plan
            |---
            |
            |### T-001 First "quoted" task
            |status: backlog
            |
            |### T-002 Second \ task </script>
            |status: active
            |
            |### T-003 Third task 🚀
            |status: done
            |""".trimMargin()
        file = Hooks.current!!.fixture.addFileToProject("plan.board.md", text).virtualFile
    }

    @When("the preview finishes loading")
    fun previewLoads() {
        val h = Hooks.current!!
        val project = h.openProject
        project.replaceService(BoardBrowserFactory::class.java, object : BoardBrowserFactory() {
            override fun create(): BoardBrowser = browser
        }, h.fixture.testRootDisposable)
        project.replaceService(JcefSupport::class.java, object : JcefSupport() {
            override fun isSupported() = true
        }, h.fixture.testRootDisposable)
        runInEdtAndWait {
            val provider = FileEditorProviderManager.getInstance().getProviderList(project, file).single()
            val editor = provider.createEditor(project, file) as TextEditorWithPreview
            Disposer.register(h.fixture.testRootDisposable, editor)
        }
        // Nothing may run before the page has loaded: window.boardy does not exist yet.
        assertEquals(emptyList<String>(), executed())
        browser.page.loadFinished()
    }

    @Then("the renderer receives the full document text exactly once for the initial render")
    fun receivesOnce() {
        val calls = executed().filter { it.startsWith("window.boardy.update(") }
        assertEquals("exactly one update call, got $calls", 1, calls.size)
        val arg = calls.single().removePrefix("window.boardy.update(").removeSuffix(");")
        assertEquals(text, JsonParser.parseString(arg).asString)
    }

    private fun executed() = synchronized(browser.executed) { browser.executed.toList() }
}

class NetworkSteps {
    private lateinit var url: String

    @When("content in the preview attempts to load `https:\\/\\/example.com\\/x.js`")
    fun attemptLoad() {
        url = "https://example.com/x.js"
    }

    @Then("the request is cancelled and never reaches the network")
    fun cancelled() {
        // The CefRequestHandler cancels exactly when the policy says so, and only policy-resolved
        // plugin resources are ever served, so a cancelled URL has no handler that could fetch it.
        assertTrue(BoardUrlPolicy.shouldCancel(url))
        assertNull(BoardUrlPolicy.resourcePath(url))
        // Sanity: the policy is not simply cancelling everything.
        assertEquals("boardy/index.html", BoardUrlPolicy.resourcePath(BoardUrlPolicy.INDEX_URL))
    }
}
