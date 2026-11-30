package dev.boardy

import com.intellij.openapi.fileTypes.LanguageFileType
import com.intellij.openapi.fileTypes.PlainTextLanguage
import com.intellij.openapi.util.IconLoader
import javax.swing.Icon

/** Plain-text language by default; the optional Markdown config swaps in Markdown via [BoardyMarkdownSubstitutor]. */
object BoardyFileType : LanguageFileType(PlainTextLanguage.INSTANCE) {
    override fun getName() = "Boardy"
    override fun getDescription() = "Boardy kanban board"
    override fun getDefaultExtension() = "board.md"
    override fun getIcon(): Icon = IconLoader.getIcon("/icons/boardy.svg", BoardyFileType::class.java)
}
