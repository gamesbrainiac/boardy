package dev.boardy.jcef

import com.google.gson.stream.JsonReader
import com.google.gson.stream.JsonToken
import java.io.StringReader

/** A validated renderer reveal message: the task [taskId] whose heading is on 1-based [line]. */
data class RevealMessage(val taskId: String, val line: Int, val uri: String?)

sealed interface RevealParse {
    data class Ok(val message: RevealMessage) : RevealParse
    data class Rejected(val reason: String) : RevealParse
}

/**
 * Strict parser for messages arriving on the JS bridge. Accepts exactly
 * `{"type":"boardy/reveal","taskId":<non-empty string>,"line":<integer >= 1>,"uri"?:<string>}`
 * as strict JSON (no comments, single quotes, trailing data, duplicate or unknown keys, nulls,
 * fractional/exponent/leading-zero numbers). Payloads longer than [MAX_PAYLOAD_CHARS] are rejected
 * before parsing. Pure: no IDE or JCEF dependencies.
 */
object RevealMessageParser {
    const val TYPE = "boardy/reveal"
    const val MAX_PAYLOAD_CHARS = 8 * 1024
    const val MAX_TASK_ID_CHARS = 256

    private val POSITIVE_INT = Regex("[1-9][0-9]{0,9}")

    fun parse(raw: String?): RevealParse {
        if (raw == null) return RevealParse.Rejected("null payload")
        if (raw.length > MAX_PAYLOAD_CHARS) return RevealParse.Rejected("payload too large (${raw.length} chars)")
        return try {
            // A new JsonReader is strict by default (Gson's LEGACY_STRICT on 2.11+, lenient=false before),
            // on every Gson the platform bundles from 242 on, so no leniency setter is needed. Do not use
            // JsonParser.parseString here: it parses leniently and folds duplicate keys and unquoted strings
            // into the tree, where the checks below could no longer see them.
            JsonReader(StringReader(raw)).use { reader -> read(reader) }
        } catch (e: Exception) {
            // MalformedJsonException/IOException/IllegalStateException/NumberFormatException from the reader.
            RevealParse.Rejected("not strict JSON (${e.javaClass.simpleName})")
        }
    }

    private fun read(reader: JsonReader): RevealParse {
        if (reader.peek() != JsonToken.BEGIN_OBJECT) return RevealParse.Rejected("not a JSON object")
        var type: String? = null
        var taskId: String? = null
        var line: Int? = null
        var uri: String? = null
        val seen = HashSet<String>()
        reader.beginObject()
        while (reader.hasNext()) {
            val name = reader.nextName()
            if (!seen.add(name)) return RevealParse.Rejected("duplicate field '${name.take(40)}'")
            when (name) {
                "type" -> type = string(reader) ?: return RevealParse.Rejected("'type' is not a string")
                "taskId" -> taskId = string(reader) ?: return RevealParse.Rejected("'taskId' is not a string")
                "uri" -> uri = string(reader) ?: return RevealParse.Rejected("'uri' is not a string")
                "line" -> {
                    if (reader.peek() != JsonToken.NUMBER) return RevealParse.Rejected("'line' is not a number")
                    val literal = reader.nextString()
                    val value = literal.takeIf { POSITIVE_INT.matches(it) }?.toLong()
                    if (value == null || value > Int.MAX_VALUE) return RevealParse.Rejected("'line' is not an integer >= 1")
                    line = value.toInt()
                }
                else -> return RevealParse.Rejected("unknown field '${name.take(40)}'")
            }
        }
        reader.endObject()
        if (reader.peek() != JsonToken.END_DOCUMENT) return RevealParse.Rejected("trailing data after object")

        if (type != TYPE) return RevealParse.Rejected("'type' is not '$TYPE'")
        if (taskId.isNullOrEmpty()) return RevealParse.Rejected("missing 'taskId'")
        if (taskId.length > MAX_TASK_ID_CHARS) return RevealParse.Rejected("'taskId' too long")
        if (line == null) return RevealParse.Rejected("missing 'line'")
        return RevealParse.Ok(RevealMessage(taskId, line, uri))
    }

    private fun string(reader: JsonReader): String? =
        if (reader.peek() == JsonToken.STRING) reader.nextString() else null
}
