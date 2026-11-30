package dev.boardy

import com.intellij.openapi.fileEditor.FileEditor
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.ui.EditorNotificationPanel
import com.intellij.ui.EditorNotificationProvider
import java.util.function.Function
import javax.swing.JComponent

/** Explains why a board opens as plain text when JCEF is unsupported. */
class JcefUnavailableNotificationProvider : EditorNotificationProvider, DumbAware {
    override fun collectNotificationData(project: Project, file: VirtualFile): Function<in FileEditor, out JComponent?>? {
        if (file.fileType != BoardyFileType) return null
        if (project.getService(JcefSupport::class.java).isSupported()) return null
        return Function { editor ->
            EditorNotificationPanel(editor, EditorNotificationPanel.Status.Warning).apply {
                text = MESSAGE
            }
        }
    }

    companion object {
        const val MESSAGE = "Board preview is unavailable: it requires JCEF, which this IDE runtime does not support."
    }
}
