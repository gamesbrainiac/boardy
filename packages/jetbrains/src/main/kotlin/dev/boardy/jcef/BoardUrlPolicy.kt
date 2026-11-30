package dev.boardy.jcef

/**
 * Decides which URLs the preview may load. Only the plugin's bundled `boardy/` resources, addressed
 * under [ORIGIN], are allowed; every other URL (any other scheme, host, port, path or file) is
 * cancelled before it can reach the network.
 *
 * The origin uses `https` with the reserved `.invalid` TLD rather than a custom `boardy:` scheme:
 * plugins cannot register custom schemes with JCEF (that must happen before CEF starts), and an
 * unregistered scheme is treated as an external protocol. `.invalid` can never resolve, so even a
 * bypass of the request handler could not reach a real host.
 */
object BoardUrlPolicy {
    const val ORIGIN = "https://boardy.invalid/"
    const val INDEX_URL = ORIGIN + "index.html"

    /** The plugin's `boardy/` resources that the page is allowed to load, mapped to MIME types. */
    private val RESOURCES = mapOf(
        "index.html" to "text/html",
        "boardy-renderer.iife.js" to "text/javascript",
        "boardy-renderer.css" to "text/css",
    )

    /** Classpath path (`boardy/<name>`) served for [url], or null when the URL must be cancelled. */
    fun resourcePath(url: String?): String? {
        if (url == null || !url.startsWith(ORIGIN)) return null
        val name = url.substring(ORIGIN.length).substringBefore('#').substringBefore('?')
        return if (name in RESOURCES) "boardy/$name" else null
    }

    fun shouldCancel(url: String?): Boolean = resourcePath(url) == null

    fun mimeType(path: String): String = RESOURCES[path.removePrefix("boardy/")] ?: "application/octet-stream"
}
