package dev.boardy

import com.intellij.lang.Language
import com.intellij.psi.LanguageSubstitutor
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import org.intellij.plugins.markdown.lang.MarkdownLanguage

/** Registered only through the optional Markdown dependency config, so Markdown classes load only when present. */
class BoardyMarkdownSubstitutor : LanguageSubstitutor() {
    override fun getLanguage(file: VirtualFile, project: Project): Language? =
        if (file.fileType == BoardyFileType) MarkdownLanguage.INSTANCE else null
}
