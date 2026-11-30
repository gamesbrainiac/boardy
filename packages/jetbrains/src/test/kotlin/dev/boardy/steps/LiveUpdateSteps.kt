package dev.boardy.steps

import com.intellij.openapi.application.runWriteAction
import com.intellij.openapi.command.WriteCommandAction
import com.intellij.openapi.editor.Document
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.ex.FileEditorProviderManager
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.openapi.vfs.VfsUtil
import com.intellij.testFramework.replaceService
import com.intellij.testFramework.runInEdtAndWait
import dev.boardy.BoardBrowser
import dev.boardy.BoardBrowserFactory
import dev.boardy.FakeBoardBrowser
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertEquals
import org.junit.Assert.fail

class LiveUpdateSteps {
    private val fake = FakeBoardBrowser()
    private lateinit var file: VirtualFile
    private lateinit var document: Document
    private lateinit var expected: String

    private val initial = "### T-1 Task\nstatus: todo\n"

    private fun await(timeoutMs: Long, condition: () -> Boolean): Boolean {
        val end = System.nanoTime() + timeoutMs * 1_000_000
        while (System.nanoTime() < end) {
            if (condition()) return true
            Thread.sleep(10)
        }
        return condition()
    }

    private fun updates() = synchronized(fake) { fake.updates.toList() }

    @Given("an open board")
    fun openBoard() {
        val h = Hooks.current!!
        val project = h.openProject
        project.replaceService(BoardBrowserFactory::class.java, object : BoardBrowserFactory() {
            override fun create(): BoardBrowser = fake
        }, h.fixture.testRootDisposable)
        val board = h.fixture.addFileToProject("live.board.md", initial)
        file = board.virtualFile
        runInEdtAndWait {
            val provider = FileEditorProviderManager.getInstance().getProviderList(project, file).single()
            val editor = provider.createEditor(project, file) as TextEditorWithPreview
            Disposer.register(h.fixture.testRootDisposable, editor)
            document = FileDocumentManager.getInstance().getDocument(file)!!
        }
        fake.updates.clear()
    }

    @When("the user changes a task's `status:` line without saving")
    fun editStatus() {
        expected = initial.replace("todo", "active")
        runInEdtAndWait {
            WriteCommandAction.runWriteCommandAction(Hooks.current!!.openProject) { document.setText(expected) }
        }
    }

    @Then("the renderer receives the updated text within 300ms")
    fun receivesUpdated() = awaitLast(300)

    @When("another process writes a new version of the file to disk")
    fun externalWrite() {
        expected = initial.replace("todo", "done")
        runInEdtAndWait {
            runWriteAction { VfsUtil.saveText(file, expected) }
        }
    }

    @Then("the renderer receives the new file content within 300ms of the IDE detecting the change")
    fun receivesExternal() = awaitLast(300)

    @When("ten edits happen within 50ms")
    fun tenEdits() {
        runInEdtAndWait {
            for (i in 1..10) {
                WriteCommandAction.runWriteCommandAction(Hooks.current!!.openProject) {
                    document.setText("$initial# edit $i\n")
                }
            }
        }
        expected = "$initial# edit 10\n"
    }

    @Then("the renderer receives one update containing the final text")
    fun oneUpdate() {
        awaitLast(1000)
        Thread.sleep(300) // grace period to prove no further updates arrive
        assertEquals(listOf(expected), updates())
    }

    private fun awaitLast(timeoutMs: Long) {
        if (!await(timeoutMs) { updates().lastOrNull() == expected }) {
            fail("renderer did not receive expected text within ${timeoutMs}ms; got ${updates()}")
        }
    }
}
