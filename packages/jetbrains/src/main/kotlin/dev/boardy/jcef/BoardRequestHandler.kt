package dev.boardy.jcef

import org.cef.browser.CefBrowser
import org.cef.browser.CefFrame
import org.cef.callback.CefCallback
import org.cef.handler.CefRequestHandlerAdapter
import org.cef.handler.CefResourceHandler
import org.cef.handler.CefResourceRequestHandler
import org.cef.handler.CefResourceRequestHandlerAdapter
import org.cef.misc.BoolRef
import org.cef.misc.IntRef
import org.cef.misc.StringRef
import org.cef.network.CefRequest
import org.cef.network.CefResponse

/**
 * Serves the plugin's bundled `boardy/` resources under [BoardUrlPolicy.ORIGIN] from memory and
 * cancels every other navigation and request, so nothing ever reaches the network.
 */
class BoardRequestHandler(
    private val loadResource: (String) -> ByteArray? = { path ->
        BoardRequestHandler::class.java.classLoader.getResourceAsStream(path)?.use { it.readBytes() }
    },
) : CefRequestHandlerAdapter() {

    override fun onBeforeBrowse(browser: CefBrowser?, frame: CefFrame?, request: CefRequest?, userGesture: Boolean, isRedirect: Boolean): Boolean =
        BoardUrlPolicy.shouldCancel(request?.url)

    override fun onOpenURLFromTab(browser: CefBrowser?, frame: CefFrame?, targetUrl: String?, userGesture: Boolean): Boolean = true

    override fun getResourceRequestHandler(
        browser: CefBrowser?,
        frame: CefFrame?,
        request: CefRequest?,
        isNavigation: Boolean,
        isDownload: Boolean,
        requestInitiator: String?,
        disableDefaultHandling: BoolRef?,
    ): CefResourceRequestHandler {
        // Never fall back to Chromium's default (network) handling.
        disableDefaultHandling?.set(true)
        return resourceRequestHandler
    }

    private val resourceRequestHandler = object : CefResourceRequestHandlerAdapter() {
        /** Returning true cancels the request. */
        override fun onBeforeResourceLoad(browser: CefBrowser?, frame: CefFrame?, request: CefRequest?): Boolean =
            BoardUrlPolicy.shouldCancel(request?.url)

        override fun getResourceHandler(browser: CefBrowser?, frame: CefFrame?, request: CefRequest?): CefResourceHandler? {
            val path = BoardUrlPolicy.resourcePath(request?.url) ?: return null
            val bytes = loadResource(path) ?: return null
            return BytesResourceHandler(bytes, BoardUrlPolicy.mimeType(path))
        }

        override fun onProtocolExecution(browser: CefBrowser?, frame: CefFrame?, request: CefRequest?, allowOsExecution: BoolRef?) {
            allowOsExecution?.set(false)
        }
    }
}

/** Streams an in-memory resource to CEF. */
private class BytesResourceHandler(private val bytes: ByteArray, private val mimeType: String) : CefResourceHandler {
    private var offset = 0

    override fun processRequest(request: CefRequest?, callback: CefCallback): Boolean {
        callback.Continue()
        return true
    }

    override fun getResponseHeaders(response: CefResponse, responseLength: IntRef, redirectUrl: StringRef?) {
        response.status = 200
        response.statusText = "OK"
        response.mimeType = mimeType
        response.setHeaderByName("X-Content-Type-Options", "nosniff", true)
        responseLength.set(bytes.size)
    }

    override fun readResponse(dataOut: ByteArray, bytesToRead: Int, bytesRead: IntRef, callback: CefCallback?): Boolean {
        if (offset >= bytes.size) {
            bytesRead.set(0)
            return false
        }
        val n = minOf(bytesToRead, bytes.size - offset)
        System.arraycopy(bytes, offset, dataOut, 0, n)
        offset += n
        bytesRead.set(n)
        return true
    }

    override fun cancel() {}
}
