package dev.boardy

import com.intellij.openapi.components.Service
import com.intellij.ui.jcef.JBCefApp

/** Reports whether JCEF is available. Tests replace this project service to simulate an unsupported runtime. */
@Service(Service.Level.PROJECT)
open class JcefSupport {
    open fun isSupported(): Boolean = JBCefApp.isSupported()
}
