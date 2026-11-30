package dev.boardy.jcef

import com.intellij.openapi.diagnostic.Logger

/**
 * The page-to-IDE reveal channel. Raw bridge payloads go through [receive]; only messages accepted
 * by [RevealMessageParser] reach the [onReveal] callback, everything else is dropped with a debug log.
 * Pure (no JCEF), so tests drive it through FakeBoardBrowser exactly as JBCefJSQuery would.
 */
class RevealBridge(private val debugLog: (String) -> Unit = { LOG.debug(it) }) {
    @Volatile
    private var callback: ((taskId: String, line: Int) -> Unit)? = null

    fun onReveal(callback: (taskId: String, line: Int) -> Unit) {
        this.callback = callback
    }

    /** Handles one raw bridge payload; returns true if it was a valid reveal message. */
    fun receive(raw: String?): Boolean = when (val result = RevealMessageParser.parse(raw)) {
        is RevealParse.Ok -> {
            callback?.invoke(result.message.taskId, result.message.line)
            true
        }
        is RevealParse.Rejected -> {
            debugLog("Ignored bridge message: ${result.reason}")
            false
        }
    }

    companion object {
        private val LOG = Logger.getInstance(RevealBridge::class.java)

        /**
         * Page script relaying the renderer's `boardy-reveal` DOM event to the IDE. [sendPayload] is
         * the JS produced by `JBCefJSQuery.inject("payload")`. Builds the same message as the
         * renderer's host protocol (`{type:'boardy/reveal', ...detail}`); Kotlin validates it.
         * Installs at most once per page.
         */
        fun listenerScript(sendPayload: String): String =
            "(function(){if(window.__boardyRevealBridge)return;window.__boardyRevealBridge=true;" +
                "window.addEventListener('boardy-reveal',function(e){var payload;" +
                "try{payload=JSON.stringify(Object.assign({type:'boardy/reveal'},e&&e.detail));}catch(_){return;}" +
                "if(typeof payload!=='string')return;$sendPayload});})();"
    }
}
