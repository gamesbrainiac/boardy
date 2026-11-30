package dev.boardy

/** Abstraction over the board preview surface; implemented by JCEF in production and faked in tests. */
interface BoardBrowser {
    fun load()
    fun update(text: String)
    fun setTheme(vars: Map<String, String>)
    fun onReveal(callback: (taskId: String, line: Int) -> Unit)
}
