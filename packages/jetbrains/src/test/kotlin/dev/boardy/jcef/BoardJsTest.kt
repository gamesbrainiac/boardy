package dev.boardy.jcef

import com.google.gson.JsonParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BoardJsTest {
    private fun roundTrip(s: String) = JsonParser.parseString(BoardJs.stringLiteral(s)).asString

    private fun assertSafe(literal: String) {
        assertTrue(literal.startsWith("\"") && literal.endsWith("\""))
        assertTrue("output is ASCII only: $literal", literal.all { it.code in 0x20..0x7e })
        val inner = literal.substring(1, literal.length - 1)
        // No unescaped quote can terminate the literal early.
        assertFalse(Regex("""(?<!\\)(\\\\)*"""").containsMatchIn(inner))
    }

    @Test fun quotes() {
        val lit = BoardJs.stringLiteral("say \"hi\" and 'bye'")
        assertEquals("\"say \\\"hi\\\" and 'bye'\"", lit)
        assertSafe(lit)
    }

    @Test fun backslashes() {
        val s = "C:\\path\\ \\\" \\\\"
        assertEquals(s, roundTrip(s))
        assertSafe(BoardJs.stringLiteral(s))
        assertEquals("\"a\\\\b\"", BoardJs.stringLiteral("a\\b"))
    }

    @Test fun scriptCloseTag() {
        val s = "</script><script>alert(1)</script><!--"
        val lit = BoardJs.stringLiteral(s)
        assertFalse(lit.contains("</script", ignoreCase = true))
        assertFalse(lit.contains("<"))
        assertEquals(s, roundTrip(s))
    }

    @Test fun lineAndParagraphSeparators() {
        val s = "a\u2028b\u2029c"
        val lit = BoardJs.stringLiteral(s)
        assertEquals("\"a\\u2028b\\u2029c\"", lit)
        assertEquals(s, roundTrip(s))
    }

    @Test fun controlCharacters() {
        val s = "l1\nl2\r\n\tx\u0000y\u001f\u007f"
        val lit = BoardJs.stringLiteral(s)
        assertSafe(lit)
        assertEquals(s, roundTrip(s))
    }

    @Test fun emoji() {
        val s = "ship it 🚀 👩‍💻 done ✅"
        val lit = BoardJs.stringLiteral(s)
        assertSafe(lit)
        assertTrue(lit.contains("\\ud83d\\ude80"))
        assertEquals(s, roundTrip(s))
    }

    @Test fun loneSurrogateDoesNotBreakLiteral() {
        val s = "x\uD800y"
        assertSafe(BoardJs.stringLiteral(s))
        assertEquals(s, roundTrip(s))
    }

    @Test fun updateCallPassesTextAsSingleLiteral() {
        val text = "### T-1 \"); fetch('https://evil'); (\"\n"
        val js = BoardJs.update(text)
        assertEquals("window.boardy.update(${BoardJs.stringLiteral(text)});", js)
        val arg = js.removePrefix("window.boardy.update(").removeSuffix(");")
        assertEquals(text, JsonParser.parseString(arg).asString)
    }

    @Test fun updateCallWithUri() {
        val js = BoardJs.update("x", "file:///a\"b.board.md")
        assertEquals("window.boardy.update(\"x\",{\"uri\":\"file:///a\\\"b.board.md\"});", js)
    }

    @Test fun setThemeSetsOnlyPublicTokens() {
        val js = BoardJs.setTheme(
            linkedMapOf(
                "--boardy-bg" to "#1e1e1e",
                "--boardy-font-family" to "\"JetBrains Mono\", monospace",
                "--evil" to "x",
                "--boardy-fg\"]=1;alert(1);//" to "y",
            ),
        )
        val obj = JsonParser.parseString(js.substringAfterLast("})(").removeSuffix(");")).asJsonObject
        assertEquals(setOf("--boardy-bg", "--boardy-font-family"), obj.keySet())
        assertEquals("\"JetBrains Mono\", monospace", obj["--boardy-font-family"].asString)
        assertTrue(js.contains("setProperty"))
    }
}
