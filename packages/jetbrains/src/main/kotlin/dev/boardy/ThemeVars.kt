package dev.boardy

import com.intellij.openapi.editor.colors.EditorColorsManager
import com.intellij.util.ui.JBUI
import java.awt.Color
import java.util.Locale

/** The colours and font the preview needs from the IDE; the pure input of [ThemeVars.from]. */
data class ThemeScheme(
    val background: Color,
    val foreground: Color,
    val muted: Color,
    val accent: Color,
    val border: Color,
    val fontFamily: String,
    val fontSize: Int,
)

/** Maps the IDE look-and-feel onto the renderer's seven public `--boardy-*` tokens. */
object ThemeVars {
    /** Reads the current editor colour scheme and `JBUI.CurrentTheme` colours. */
    fun fromLaf(): Map<String, String> {
        val editor = EditorColorsManager.getInstance().globalScheme
        return from(
            ThemeScheme(
                background = editor.defaultBackground,
                foreground = editor.defaultForeground,
                muted = JBUI.CurrentTheme.Label.disabledForeground(),
                accent = JBUI.CurrentTheme.Link.Foreground.ENABLED,
                border = JBUI.CurrentTheme.Popup.borderColor(true),
                fontFamily = editor.editorFontName,
                fontSize = editor.editorFontSize,
            ),
        )
    }

    fun from(scheme: ThemeScheme): Map<String, String> = linkedMapOf(
        "--boardy-bg" to css(scheme.background),
        "--boardy-fg" to css(scheme.foreground),
        "--boardy-muted" to css(scheme.muted),
        "--boardy-accent" to css(scheme.accent),
        "--boardy-border" to css(scheme.border),
        "--boardy-font-family" to cssFontFamily(scheme.fontFamily),
        "--boardy-font-size" to "${scheme.fontSize}px",
    )

    /** `#rrggbb` for opaque colours, `rgba(r,g,b,a)` otherwise. */
    fun css(c: Color): String {
        if (c.alpha == 255) return String.format(Locale.ROOT, "#%02x%02x%02x", c.red, c.green, c.blue)
        val a = String.format(Locale.ROOT, "%.3f", c.alpha / 255.0).trimEnd('0').trimEnd('.')
        return "rgba(${c.red},${c.green},${c.blue},${a.ifEmpty { "0" }})"
    }

    /** A quoted family name (quotes and backslashes escaped, control characters dropped) plus a generic fallback. */
    fun cssFontFamily(name: String): String {
        val safe = buildString {
            for (ch in name) when {
                ch == '"' || ch == '\\' -> append('\\').append(ch)
                ch.isISOControl() -> {}
                else -> append(ch)
            }
        }
        return "\"$safe\", monospace"
    }
}
