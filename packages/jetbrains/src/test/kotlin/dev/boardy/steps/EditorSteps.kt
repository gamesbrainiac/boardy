package dev.boardy.steps

import com.intellij.openapi.fileEditor.ex.FileEditorProviderManager
import com.intellij.openapi.util.Disposer
import dev.boardy.BoardEditorProvider
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.psi.PsiFile
import com.intellij.testFramework.replaceService
import com.intellij.testFramework.runInEdtAndWait
import dev.boardy.BoardBrowser
import dev.boardy.BoardBrowserFactory
import dev.boardy.BoardPreviewFileEditor
import dev.boardy.BoardyFileType
import dev.boardy.FakeBoardBrowser
import dev.boardy.JcefSupport
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue

class EditorSteps {
    // The layout accessors are Kotlin-private in the platform class but public in bytecode.
    private fun layout(): TextEditorWithPreview.Layout {
        var result: TextEditorWithPreview.Layout? = null
        runInEdtAndWait {
            editor.component // the layout is initialised lazily with the component
            result = TextEditorWithPreview::class.java.getMethod("getLayout").invoke(editor) as TextEditorWithPreview.Layout
        }
        return result!!
    }
    private fun setLayout(l: TextEditorWithPreview.Layout) {
        runInEdtAndWait {
            TextEditorWithPreview::class.java.getMethod("setLayout", TextEditorWithPreview.Layout::class.java).invoke(editor, l)
        }
    }

    private lateinit var editor: TextEditorWithPreview
    private val fake = FakeBoardBrowser()

    private fun open() {
        val h = Hooks.current!!
        val project = h.openProject
        // Test override: the fake replaces the production browser factory, so JCEF is never touched.
        project.replaceService(BoardBrowserFactory::class.java, object : BoardBrowserFactory() {
            override fun create(): BoardBrowser = fake
        }, h.fixture.testRootDisposable)
        // Default to supported unless a scenario already replaced JcefSupport (e.g. the unsupported fallback).
        if (project.getService(JcefSupport::class.java).javaClass == JcefSupport::class.java) {
            project.replaceService(JcefSupport::class.java, object : JcefSupport() {
                override fun isSupported() = true
            }, h.fixture.testRootDisposable)
        }
        val board: PsiFile = h.fixture.addFileToProject("plan.board.md", "# plan")
        runInEdtAndWait {
            // The test editor manager bypasses providers, so resolve the registered provider the way the IDE does.
            val providers = FileEditorProviderManager.getInstance().getProviderList(project, board.virtualFile)
            val provider = providers.single()
            assertTrue(provider is BoardEditorProvider)
            val created = provider.createEditor(project, board.virtualFile)
            opened = created
            Disposer.register(h.fixture.testRootDisposable, created)
            if (created is TextEditorWithPreview) editor = created
        }
    }

    @When("a user opens `plan.board.md`")
    fun userOpens() = open()

    @Given("an open board in split layout")
    fun openSplit() {
        open()
        assertEquals(TextEditorWithPreview.Layout.SHOW_EDITOR_AND_PREVIEW, layout())
    }

    @Then("the editor shows the text editor and the board preview side by side")
    fun sideBySide() {
        assertEquals(TextEditorWithPreview.Layout.SHOW_EDITOR_AND_PREVIEW, layout())
        assertTrue(editor.previewEditor is BoardPreviewFileEditor)
        assertSame(fake, (editor.previewEditor as BoardPreviewFileEditor).browser)
        assertTrue(fake.loaded)
        runInEdtAndWait {
            assertTrue(editor.textEditor.component.isVisible)
            assertTrue(editor.previewEditor.component.isVisible)
        }
        assertEquals(BoardyFileType, editor.file!!.fileType)
    }

    @When("the user selects the preview-only layout")
    fun previewOnly() {
        setLayout(TextEditorWithPreview.Layout.SHOW_PREVIEW)
    }

    @Then("only the board preview is visible")
    fun onlyPreview() {
        assertEquals(TextEditorWithPreview.Layout.SHOW_PREVIEW, layout())
        runInEdtAndWait {
            assertFalse(editor.textEditor.component.isVisible)
            assertTrue(editor.previewEditor.component.isVisible)
        }
    }

    companion object {
        /** The most recently opened editor, shared with the JCEF fallback steps. */
        var opened: com.intellij.openapi.fileEditor.FileEditor? = null
    }
}
