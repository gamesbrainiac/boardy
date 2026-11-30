package dev.boardy

import com.intellij.openapi.components.Service
import dev.boardy.jcef.JcefBoardBrowser

/**
 * Creates the [BoardBrowser] for a preview. Only called when [JcefSupport] reports JCEF support.
 * Tests replace this project service with one that returns a FakeBoardBrowser so no JCEF is needed.
 */
@Service(Service.Level.PROJECT)
open class BoardBrowserFactory {
    open fun create(): BoardBrowser = JcefBoardBrowser()
}
