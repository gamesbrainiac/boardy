package dev.boardy

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorPolicy
import com.intellij.openapi.fileEditor.FileEditorProvider
import com.intellij.openapi.fileEditor.TextEditor
import com.intellij.openapi.fileEditor.TextEditorWithPreview
import com.intellij.openapi.fileEditor.impl.text.TextEditorProvider
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile

class BoardEditorProvider : FileEditorProvider, DumbAware {
    override fun accept(project: Project, file: VirtualFile) = file.fileType == BoardyFileType

    override fun createEditor(project: Project, file: VirtualFile): FileEditor {
        val text = TextEditorProvider.getInstance().createEditor(project, file) as TextEditor
        if (!project.getService(JcefSupport::class.java).isSupported()) return text
        val browser = project.getService(BoardBrowserFactory::class.java).create()
        val preview = BoardPreviewFileEditor(project, file, browser)
        return TextEditorWithPreview(text, preview, "Boardy Editor", TextEditorWithPreview.Layout.SHOW_EDITOR_AND_PREVIEW)
    }

    override fun getEditorTypeId() = "boardy-board-editor"
    override fun getPolicy() = FileEditorPolicy.HIDE_DEFAULT_EDITOR
}
