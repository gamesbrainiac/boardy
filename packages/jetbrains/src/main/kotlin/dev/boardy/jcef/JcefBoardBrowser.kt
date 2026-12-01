package dev.boardy.jcef

import com.intellij.openapi.Disposable
import com.intellij.openapi.util.Disposer
import com.intellij.ui.jcef.JBCefBrowser
import com.intellij.ui.jcef.JBCefBrowserBase
import com.intellij.ui.jcef.JBCefJSQuery
import dev.boardy.BoardBrowser
import org.cef.browser.CefBrowser
import org.cef.browser.CefFrame
import org.cef.handler.CefLifeSpanHandlerAdapter
import org.cef.handler.CefLoadHandlerAdapter
import org.cef.network.CefRequest
import javax.swing.JComponent

/**
 * Production [BoardBrowser]: a JCEF browser showing the bundled renderer page. Requests are served
 * and filtered by [BoardRequestHandler]; JS calls go through [BoardPage], which queues them until
 * the page has loaded.
 */
class JcefBoardBrowser : BoardBrowser, Disposable {
    private val browser: JBCefBrowser = JBCefBrowser.createBuilder()
        .setEnableOpenDevToolsMenuItem(false)
        .build()

    private val page = BoardPage { js -> browser.cefBrowser.executeJavaScript(js, BoardUrlPolicy.INDEX_URL, 0) }

    override val revealBridge = RevealBridge()

    /**
     * JS-to-Kotlin channel; created before the native browser so it is in the page's query pool.
     * The explicit up-cast selects `create(JBCefBrowserBase)`; `create(JBCefBrowser)` is scheduled for removal.
     */
    private val revealQuery: JBCefJSQuery = JBCefJSQuery.create(browser as JBCefBrowserBase).also { query ->
        Disposer.register(this, query)
        query.addHandler { payload ->
            revealBridge.receive(payload)
            null
        }
    }

    init {
        val client = browser.jbCefClient
        client.addRequestHandler(BoardRequestHandler(), browser.cefBrowser)
        client.addLifeSpanHandler(object : CefLifeSpanHandlerAdapter() {
            // Block popups (window.open, target=_blank).
            override fun onBeforePopup(browser: CefBrowser?, frame: CefFrame?, targetUrl: String?, targetFrameName: String?) = true
        }, browser.cefBrowser)
        client.addLoadHandler(object : CefLoadHandlerAdapter() {
            override fun onLoadStart(browser: CefBrowser?, frame: CefFrame?, transitionType: CefRequest.TransitionType?) {
                if (frame?.isMain == true) page.loadStarted()
            }

            override fun onLoadEnd(browser: CefBrowser?, frame: CefFrame?, httpStatusCode: Int) {
                if (frame?.isMain == true && frame.url?.let { BoardUrlPolicy.resourcePath(it) } == "boardy/index.html") {
                    // Relay the renderer's boardy-reveal DOM event to revealQuery as JSON.
                    browser?.executeJavaScript(RevealBridge.listenerScript(revealQuery.inject("payload")), BoardUrlPolicy.INDEX_URL, 0)
                    page.loadFinished()
                }
            }
        }, browser.cefBrowser)
    }

    override val component: JComponent get() = browser.component

    override fun load() = browser.loadURL(BoardUrlPolicy.INDEX_URL)
    override fun update(text: String) = page.update(text)
    override fun setTheme(vars: Map<String, String>) = page.setTheme(vars)

    override fun dispose() = Disposer.dispose(browser)
}
