package dev.boardy

import com.intellij.openapi.editor.ScrollType
import com.intellij.openapi.fileEditor.TextEditorWithPreview

/** Navigates a board's text editor to a revealed task line. Must run on the EDT. */
object BoardReveal {
    // Kotlin-private in the platform class, public in bytecode.
    private val getLayout = TextEditorWithPreview::class.java.getMethod("getLayout")
    private val setLayout = TextEditorWithPreview::class.java.getMethod("setLayout", TextEditorWithPreview.Layout::class.java)

    /** Shows the text editor (preview-only becomes split), puts the caret on 1-based [line] and scrolls it into view. */
    fun reveal(composite: TextEditorWithPreview, line: Int) {
        if (getLayout.invoke(composite) == TextEditorWithPreview.Layout.SHOW_PREVIEW) {
            setLayout.invoke(composite, TextEditorWithPreview.Layout.SHOW_EDITOR_AND_PREVIEW)
        }
        val editor = composite.editor
        val document = editor.document
        if (document.lineCount == 0) return
        // Clamp so a stale line number (board edited since the render) still lands in the file.
        val index = (line - 1).coerceIn(0, document.lineCount - 1)
        editor.caretModel.removeSecondaryCarets()
        editor.caretModel.moveToOffset(document.getLineStartOffset(index))
        editor.selectionModel.removeSelection()
        editor.scrollingModel.scrollToCaret(ScrollType.CENTER)
    }
}
