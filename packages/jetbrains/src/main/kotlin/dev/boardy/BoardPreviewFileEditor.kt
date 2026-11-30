package dev.boardy

import com.intellij.ide.ui.LafManagerListener
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.editor.event.DocumentEvent
import com.intellij.openapi.editor.event.DocumentListener
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.fileEditor.FileEditorState
import com.intellij.openapi.project.Project
import com.intellij.openapi.Disposable
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.util.UserDataHolderBase
import com.intellij.util.Alarm
import com.intellij.openapi.vfs.VirtualFile
import java.beans.PropertyChangeListener
import javax.swing.JComponent
import java.awt.BorderLayout
import javax.swing.JPanel

/** Read-only board preview, driven through [BoardBrowser]. */
class BoardPreviewFileEditor(
    project: Project,
    private val file: VirtualFile,
    val browser: BoardBrowser,
) : UserDataHolderBase(), FileEditor {
    private val panel = JPanel(BorderLayout()).apply { browser.component?.let { add(it, BorderLayout.CENTER) } }

    private val alarm = Alarm(Alarm.ThreadToUse.SWING_THREAD, this)

    init {
        (browser as? Disposable)?.let { Disposer.register(this, it) }
        browser.load()
        // Theme first, then follow IDE theme switches without reloading the page.
        browser.setTheme(ThemeVars.fromLaf())
        ApplicationManager.getApplication().messageBus.connect(this)
            .subscribe(LafManagerListener.TOPIC, LafManagerListener { browser.setTheme(ThemeVars.fromLaf()) })
        val document = FileDocumentManager.getInstance().getDocument(file)
        // Initial render: the browser holds this until the page has loaded, then sends it once.
        document?.let { browser.update(it.text) }
        // The document covers unsaved edits and VFS reloads of external (agent/CLI) writes.
        document?.addDocumentListener(object : DocumentListener {
            override fun documentChanged(event: DocumentEvent) {
                val document = event.document
                alarm.cancelAllRequests()
                alarm.addRequest({ browser.update(document.text) }, DEBOUNCE_MS)
            }
        }, this)
    }

    private companion object {
        const val DEBOUNCE_MS = 100
    }

    override fun getComponent(): JComponent = panel
    override fun getPreferredFocusedComponent(): JComponent = panel
    override fun getName() = "Board Preview"
    override fun setState(state: FileEditorState) {}
    override fun isModified() = false
    override fun isValid() = file.isValid
    override fun addPropertyChangeListener(listener: PropertyChangeListener) {}
    override fun removePropertyChangeListener(listener: PropertyChangeListener) {}
    override fun getFile(): VirtualFile = file
    override fun dispose() {}
}
