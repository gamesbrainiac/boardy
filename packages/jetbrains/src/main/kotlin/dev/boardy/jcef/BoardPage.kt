package dev.boardy.jcef

/**
 * JCEF-independent page state for [JcefBoardBrowser]: turns `update`/`setTheme` into JS via
 * [BoardJs] and holds them until the page has loaded. Before load only the latest text and the
 * latest theme are kept; [loadFinished] applies them once (theme first). After a reload the latest
 * state is re-applied, so the page never shows stale content.
 */
class BoardPage(private val execute: (String) -> Unit) {
    private var loaded = false
    private var text: String? = null
    private var theme: Map<String, String>? = null

    @Synchronized
    fun loadStarted() {
        loaded = false
    }

    @Synchronized
    fun loadFinished() {
        loaded = true
        theme?.let { execute(BoardJs.setTheme(it)) }
        text?.let { execute(BoardJs.update(it)) }
    }

    @Synchronized
    fun update(text: String) {
        this.text = text
        if (loaded) execute(BoardJs.update(text))
    }

    @Synchronized
    fun setTheme(vars: Map<String, String>) {
        theme = vars.toMap()
        if (loaded) execute(BoardJs.setTheme(vars))
    }
}
