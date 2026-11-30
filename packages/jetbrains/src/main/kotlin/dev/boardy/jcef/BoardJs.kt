package dev.boardy.jcef

/**
 * Builds the JavaScript snippets sent to the renderer page. Every dynamic value is embedded as a
 * JSON string literal produced by [stringLiteral]; nothing is ever concatenated raw.
 */
object BoardJs {
    /** The renderer's public theme tokens; any other key passed to [setTheme] is dropped. */
    val THEME_TOKENS = setOf(
        "--boardy-bg",
        "--boardy-fg",
        "--boardy-muted",
        "--boardy-accent",
        "--boardy-border",
        "--boardy-font-family",
        "--boardy-font-size",
    )

    /**
     * Encodes [value] as a double-quoted JSON string literal that is also a valid JS literal.
     * The output is printable ASCII only: quotes, backslashes and control characters are escaped,
     * `<`, `>` and `&` become `<`-style escapes (so `</script>` or `<!--` can never appear),
     * U+2028/U+2029 are escaped, and every non-ASCII UTF-16 unit (emoji surrogate pairs and lone
     * surrogates included) is written as `\uXXXX`, so the text survives any transport encoding.
     */
    fun stringLiteral(value: String): String {
        val out = StringBuilder(value.length + 16)
        out.append('"')
        for (c in value) {
            when (c) {
                '"' -> out.append("\\\"")
                '\\' -> out.append("\\\\")
                '\n' -> out.append("\\n")
                '\r' -> out.append("\\r")
                '\t' -> out.append("\\t")
                '\b' -> out.append("\\b")
                '\u000C' -> out.append("\\f")
                '<', '>', '&' -> unicodeEscape(out, c)
                else -> if (c.code in 0x20..0x7e) out.append(c) else unicodeEscape(out, c)
            }
        }
        out.append('"')
        return out.toString()
    }

    private fun unicodeEscape(out: StringBuilder, c: Char) {
        out.append("\\u")
        val hex = Integer.toHexString(c.code)
        repeat(4 - hex.length) { out.append('0') }
        out.append(hex)
    }

    /** `window.boardy.update(text, {uri})`, the renderer host contract. */
    fun update(text: String, uri: String? = null): String {
        val opts = if (uri == null) "" else ",{\"uri\":${stringLiteral(uri)}}"
        return "window.boardy.update(${stringLiteral(text)}$opts);"
    }

    /** Sets the public `--boardy-*` CSS variables on the document root, ignoring unknown keys. */
    fun setTheme(vars: Map<String, String>): String {
        val json = vars.filterKeys { it in THEME_TOKENS }.entries
            .joinToString(",", "{", "}") { (k, v) -> "${stringLiteral(k)}:${stringLiteral(v)}" }
        return "(function(v){var s=document.documentElement.style;" +
            "Object.keys(v).forEach(function(k){s.setProperty(k,v[k]);});})($json);"
    }
}
