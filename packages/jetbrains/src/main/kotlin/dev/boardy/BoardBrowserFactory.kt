package dev.boardy

import com.intellij.openapi.components.Service

/**
 * Creates the [BoardBrowser] for a preview. Tests replace this project service with one that
 * returns a FakeBoardBrowser so no JCEF is needed. The JCEF implementation arrives in task 2.2.
 */
@Service(Service.Level.PROJECT)
open class BoardBrowserFactory {
    open fun create(): BoardBrowser = object : BoardBrowser {
        override fun load() {}
        override fun update(text: String) {}
        override fun setTheme(vars: Map<String, String>) {}
        override fun onReveal(callback: (taskId: String, line: Int) -> Unit) {}
    }
}
