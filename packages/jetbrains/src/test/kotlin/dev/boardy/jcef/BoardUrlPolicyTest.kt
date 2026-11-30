package dev.boardy.jcef

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BoardUrlPolicyTest {
    private val origin = BoardUrlPolicy.ORIGIN

    @Test fun servesBundledResources() {
        assertEquals("boardy/index.html", BoardUrlPolicy.resourcePath(BoardUrlPolicy.INDEX_URL))
        assertEquals("boardy/boardy-renderer.iife.js", BoardUrlPolicy.resourcePath(origin + "boardy-renderer.iife.js"))
        assertEquals("boardy/boardy-renderer.css", BoardUrlPolicy.resourcePath(origin + "boardy-renderer.css"))
        assertEquals("boardy/index.html", BoardUrlPolicy.resourcePath("${origin}index.html?x=1#top"))
        assertFalse(BoardUrlPolicy.shouldCancel(BoardUrlPolicy.INDEX_URL))
    }

    @Test fun cancelsEverythingElse() {
        listOf(
            null,
            "",
            "https://example.com/x.js",
            "http://example.com/",
            "file:///etc/passwd",
            "about:blank",
            "data:text/html,<script>1</script>",
            "javascript:alert(1)",
            "ws://localhost:1234/",
            "boardy://app/index.html",
            "https://boardy.invalid.example.com/index.html",
            "https://boardy.invalid@example.com/index.html",
            "HTTPS://BOARDY.INVALID/index.html",
            "https://boardy.invalid:8443/index.html",
            origin,
            origin + "../META-INF/plugin.xml",
            origin + "%2e%2e/META-INF/plugin.xml",
            origin + "sub/index.html",
            origin + "..\\plugin.xml",
            origin + ".hidden",
            origin + "dev/boardy/BoardyFileType.class",
            origin + "missing.html",
        ).forEach { url ->
            assertTrue("should cancel $url", BoardUrlPolicy.shouldCancel(url))
            assertNull("should not resolve $url", BoardUrlPolicy.resourcePath(url))
        }
    }

    @Test fun mimeTypes() {
        assertEquals("text/html", BoardUrlPolicy.mimeType("boardy/index.html"))
        assertEquals("text/javascript", BoardUrlPolicy.mimeType("boardy/boardy-renderer.iife.js"))
        assertEquals("text/css", BoardUrlPolicy.mimeType("boardy/boardy-renderer.css"))
    }
}
