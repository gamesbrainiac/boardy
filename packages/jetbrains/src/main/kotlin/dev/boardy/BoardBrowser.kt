package dev.boardy

import dev.boardy.jcef.RevealBridge
import javax.swing.JComponent

/** Abstraction over the board preview surface; implemented by JCEF in production and faked in tests. */
interface BoardBrowser {
    /** The Swing component showing the board, or null for headless fakes. */
    val component: JComponent? get() = null

    fun load()
    fun update(text: String)
    fun setTheme(vars: Map<String, String>)

    /**
     * The page-to-IDE reveal bridge. Raw bridge payloads enter through [RevealBridge.receive]
     * (JBCefJSQuery in production, simulated by FakeBoardBrowser in tests); only strictly valid
     * `boardy/reveal` messages reach [onReveal].
     */
    val revealBridge: RevealBridge

    fun onReveal(callback: (taskId: String, line: Int) -> Unit) = revealBridge.onReveal(callback)
}
