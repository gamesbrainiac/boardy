package dev.boardy.steps

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.TextEditor
import com.intellij.testFramework.replaceService
import com.intellij.testFramework.runInEdtAndWait
import com.intellij.ui.EditorNotificationPanel
import com.intellij.ui.EditorNotificationProvider
import dev.boardy.JcefSupport
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue

class JcefFallbackSteps {
    private val editor: FileEditor get() = EditorSteps.opened!!

    @Given("an IDE runtime where JCEF is unsupported")
    fun jcefUnsupported() {
        val h = Hooks.current!!
        h.openProject.replaceService(JcefSupport::class.java, object : JcefSupport() {
            override fun isSupported() = false
        }, h.fixture.testRootDisposable)
    }

    @Then("the text editor opens with a notification saying the board preview is unavailable")
    fun notification() {
        assertTrue(editor is TextEditor)
        val h = Hooks.current!!
        val file = editor.file!!
        var panels: List<EditorNotificationPanel> = emptyList()
        runInEdtAndWait { panels = EditorNotificationProvider.EP_NAME.getExtensions(h.openProject)
            .mapNotNull { it.collectNotificationData(h.openProject, file)?.apply(editor) }
            .filterIsInstance<EditorNotificationPanel>() }
        assertFalse(panels.isEmpty())
        assertTrue(panels.any { it.text.contains("preview is unavailable") })
        assertNotNull(editor)
        assertEquals(1, panels.size)
    }
}
