package dev.boardy.steps

import com.intellij.openapi.editor.Editor
import com.intellij.openapi.editor.LogicalPosition
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.ex.FileEditorProviderManager
import com.intellij.openapi.util.Disposer
import com.intellij.testFramework.replaceService
import com.intellij.testFramework.runInEdtAndWait
import dev.boardy.BoardBrowser
import dev.boardy.BoardBrowserFactory
import dev.boardy.FakeBoardBrowser
import dev.boardy.JcefSupport
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import java.awt.Container

class RevealSteps {
    private val fake = FakeBoardBrowser()
    private lateinit var composite: TextEditorWithPreview
    private val editor: Editor get() = composite.editor
    private var caretBefore = -1
    private var layoutBefore: TextEditorWithPreview.Layout? = null

    // Kotlin-private accessors in the platform class; public in bytecode (see EditorSteps).
    private fun layout(): TextEditorWithPreview.Layout =
        TextEditorWithPreview::class.java.getMethod("getLayout").invoke(composite) as TextEditorWithPreview.Layout

    private fun setLayout(l: TextEditorWithPreview.Layout) {
        TextEditorWithPreview::class.java.getMethod("setLayout", TextEditorWithPreview.Layout::class.java).invoke(composite, l)
    }

    /** Gives the headless Swing tree a real size so scrolling and visibility can be measured. */
    private fun layOut(c: Container) {
        c.doLayout()
        c.components.forEach { if (it is Container) layOut(it) }
    }

    private fun openBoard(text: String) {
        val h = Hooks.current!!
        val project = h.openProject
        project.replaceService(BoardBrowserFactory::class.java, object : BoardBrowserFactory() {
            override fun create(): BoardBrowser = fake
        }, h.fixture.testRootDisposable)
        project.replaceService(JcefSupport::class.java, object : JcefSupport() {
            override fun isSupported() = true
        }, h.fixture.testRootDisposable)
        val file = h.fixture.addFileToProject("reveal.board.md", text).virtualFile
        runInEdtAndWait {
            val provider = FileEditorProviderManager.getInstance().getProviderList(project, file).single()
            composite = provider.createEditor(project, file) as TextEditorWithPreview
            Disposer.register(h.fixture.testRootDisposable, composite)
            composite.component.setSize(800, 300)
            layOut(composite.component)
        }
    }

    /** 120 lines; line 42 (1-based) is T-003's heading. */
    private fun boardText(): String = (1..120).joinToString("\n") { n ->
        when (n) {
            1 -> "---"
            2 -> "title: Plan"
            3 -> "---"
            10 -> "### T-001 First"
            20 -> "### T-002 Second"
            42 -> "### T-003 Third"
            else -> "notes line $n"
        }
    }

    @Given("task T-003's heading is on line {int}")
    fun headingOnLine(line: Int) {
        openBoard(boardText())
        runInEdtAndWait {
            val doc = editor.document
            assertEquals("### T-003 Third", doc.getText(com.intellij.openapi.util.TextRange(doc.getLineStartOffset(line - 1), doc.getLineEndOffset(line - 1))))
            // The user is looking at the board only: the text editor is hidden in preview-only layout.
            setLayout(TextEditorWithPreview.Layout.SHOW_PREVIEW)
            assertFalse(composite.textEditor.component.isVisible)
            assertEquals(0, editor.caretModel.logicalPosition.line)
        }
    }

    @When("the renderer emits a reveal event for line {int}")
    fun emitReveal(line: Int) {
        runInEdtAndWait {
            assertTrue(fake.receiveBridgeMessage("""{"type":"boardy/reveal","taskId":"T-003","line":$line}"""))
        }
    }

    @Then("the text editor caret is on line {int} and the line is visible")
    fun caretOnLine(line: Int) {
        runInEdtAndWait {
            // Revealing from preview-only switches to split so the text editor is shown.
            assertEquals(TextEditorWithPreview.Layout.SHOW_EDITOR_AND_PREVIEW, layout())
            assertTrue(composite.textEditor.component.isVisible)
            layOut(composite.component)
            assertEquals(line - 1, editor.caretModel.logicalPosition.line)
            val visible = editor.scrollingModel.visibleArea
            val y = editor.logicalPositionToXY(LogicalPosition(line - 1, 0)).y
            assertTrue("visible area $visible is not empty", visible.height > 0)
            assertTrue("line y=$y within visible area $visible", y >= visible.y && y + editor.lineHeight <= visible.y + visible.height)
        }
    }

    @When("^the renderer bridge receives `(.*)`$")
    fun bridgeReceives(raw: String) {
        openBoard(boardText())
        runInEdtAndWait {
            caretBefore = editor.caretModel.offset
            layoutBefore = layout()
            assertFalse(fake.receiveBridgeMessage(raw))
        }
    }

    @Then("the message is ignored, the caret does not move, and a debug log entry is written")
    fun ignored() {
        runInEdtAndWait {
            assertEquals(caretBefore, editor.caretModel.offset)
            assertEquals(layoutBefore, layout())
        }
        val logs = synchronized(fake.debugLogs) { fake.debugLogs.toList() }
        assertEquals("exactly one debug entry, got $logs", 1, logs.size)
        assertTrue(logs.single(), logs.single().contains("Ignored bridge message"))
    }
}
