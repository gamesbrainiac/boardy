package dev.boardy.steps

import com.intellij.openapi.fileTypes.FileTypeManager
import com.intellij.psi.PsiFile
import dev.boardy.BoardyFileType
import io.cucumber.java.en.Given
import io.cucumber.java.en.Then
import io.cucumber.java.en.When
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals

class FileTypeSteps {
    private lateinit var board: PsiFile
    private lateinit var readme: PsiFile

    @Given("a project containing `plan.board.md` and `README.md`")
    fun project() {
        val f = Hooks.current!!.fixture
        board = f.addFileToProject("plan.board.md", "# plan")
        readme = f.addFileToProject("README.md", "# readme")
    }

    @When("the IDE resolves their file types")
    fun resolve() {
        // Resolution happens lazily in the assertions via FileTypeManager.
    }

    @Then("`plan.board.md` has the Boardy file type and `README.md` does not")
    fun check() {
        val m = FileTypeManager.getInstance()
        assertEquals(BoardyFileType, m.getFileTypeByFile(board.virtualFile))
        assertNotEquals(BoardyFileType, m.getFileTypeByFile(readme.virtualFile))
    }
}

class MarkdownSteps {
    private lateinit var board: PsiFile

    @Given("the Markdown plugin is installed and a project contains `plan.board.md`")
    fun project() {
        board = Hooks.current!!.fixture.addFileToProject("plan.board.md", "# plan")
    }

    @When("`plan.board.md` is opened in the text editor")
    fun open() {
        Hooks.current!!.fixture.configureFromExistingVirtualFile(board.virtualFile)
    }

    @Then("its PSI language is Markdown")
    fun check() {
        assertEquals("Markdown", Hooks.current!!.fixture.file.language.id)
    }
}
