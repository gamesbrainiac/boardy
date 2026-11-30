package dev.boardy

import dev.boardy.jcef.RevealBridge

/** Recording [BoardBrowser] for headless tests. */
class FakeBoardBrowser : BoardBrowser {
    var loaded = false
    val updates = mutableListOf<String>()
    val themes = mutableListOf<Map<String, String>>()
    /** Debug log lines written by the production reveal bridge (e.g. dropped malformed messages). */
    val debugLogs = mutableListOf<String>()
    override val revealBridge = RevealBridge { msg -> synchronized(debugLogs) { debugLogs.add(msg) } }

    override fun load() { loaded = true }
    override fun update(text: String) { updates += text }
    override fun setTheme(vars: Map<String, String>) { themes += vars }

    /** Simulates a raw message arriving on the JS bridge, exactly as JBCefJSQuery would deliver it. */
    fun receiveBridgeMessage(raw: String?) = revealBridge.receive(raw)

    /** Simulates a click in the preview: the renderer's `boardy/reveal` message for [taskId] at [line]. */
    fun clickTask(taskId: String, line: Int) =
        receiveBridgeMessage("""{"type":"boardy/reveal","taskId":${dev.boardy.jcef.BoardJs.stringLiteral(taskId)},"line":$line}""")
}
