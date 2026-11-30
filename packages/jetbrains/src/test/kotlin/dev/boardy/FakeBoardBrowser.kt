package dev.boardy

/** Recording [BoardBrowser] for headless tests. */
class FakeBoardBrowser : BoardBrowser {
    var loaded = false
    val updates = mutableListOf<String>()
    val themes = mutableListOf<Map<String, String>>()
    private var reveal: ((String, Int) -> Unit)? = null

    override fun load() { loaded = true }
    override fun update(text: String) { updates += text }
    override fun setTheme(vars: Map<String, String>) { themes += vars }
    override fun onReveal(callback: (taskId: String, line: Int) -> Unit) { reveal = callback }

    /** Simulates a click in the preview. */
    fun clickTask(taskId: String, line: Int) { reveal?.invoke(taskId, line) }
}
