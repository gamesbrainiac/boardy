package dev.boardy

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.awt.Color

class ThemeVarsTest {
    private fun scheme(font: String = "JetBrains Mono", size: Int = 13) = ThemeScheme(
        background = Color(0x1e, 0x1e, 0x1e),
        foreground = Color(0xd4, 0xd4, 0xd4),
        muted = Color(0x9d, 0xa5, 0xae),
        accent = Color(0x4d, 0xa3, 0xff),
        border = Color(0x3c, 0x3c, 0x3c),
        fontFamily = font,
        fontSize = size,
    )

    @Test fun mapsAllSevenPublicTokens() {
        val vars = ThemeVars.from(scheme())
        assertEquals(
            mapOf(
                "--boardy-bg" to "#1e1e1e",
                "--boardy-fg" to "#d4d4d4",
                "--boardy-muted" to "#9da5ae",
                "--boardy-accent" to "#4da3ff",
                "--boardy-border" to "#3c3c3c",
                "--boardy-font-family" to "\"JetBrains Mono\", monospace",
                "--boardy-font-size" to "13px",
            ),
            vars,
        )
        assertEquals(dev.boardy.jcef.BoardJs.THEME_TOKENS, vars.keys)
    }

    @Test fun hexIsLowercaseZeroPadded() {
        assertEquals("#000a0f", ThemeVars.css(Color(0, 10, 15)))
        assertEquals("#ffffff", ThemeVars.css(Color(255, 255, 255)))
    }

    @Test fun translucentColoursUseRgba() {
        assertEquals("rgba(10,20,30,0.502)", ThemeVars.css(Color(10, 20, 30, 128)))
        assertEquals("rgba(10,20,30,0)", ThemeVars.css(Color(10, 20, 30, 0)))
    }

    @Test fun fontFamilyIsQuotedAndEscaped() {
        assertEquals("\"Fira Code\", monospace", ThemeVars.cssFontFamily("Fira Code"))
        assertEquals("\"A\\\"B\\\\C\", monospace", ThemeVars.cssFontFamily("A\"B\\C"))
        assertTrue(ThemeVars.cssFontFamily("x;}\n").none { it == ';' || it == '\n' || it == '}' })
    }

    @Test fun fontSizeInPx() {
        assertEquals("16px", ThemeVars.from(scheme(size = 16))["--boardy-font-size"])
    }
}
