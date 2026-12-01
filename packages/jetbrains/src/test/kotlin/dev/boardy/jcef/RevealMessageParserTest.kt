package dev.boardy.jcef

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RevealMessageParserTest {
    private fun ok(raw: String) = RevealMessageParser.parse(raw).let {
        assertTrue("expected accept for $raw, got $it", it is RevealParse.Ok)
        (it as RevealParse.Ok).message
    }

    private fun rejected(raw: String?) {
        val r = RevealMessageParser.parse(raw)
        assertTrue("expected reject for ${raw?.take(80)}, got $r", r is RevealParse.Rejected)
    }

    @Test fun acceptsMinimal() {
        assertEquals(RevealMessage("T-003", 42, null), ok("""{"type":"boardy/reveal","taskId":"T-003","line":42}"""))
    }

    @Test fun acceptsUriAndAnyKeyOrderAndWhitespace() {
        assertEquals(
            RevealMessage("T-1", 1, "file:///a/plan.board.md"),
            ok(""" { "line" : 1, "uri":"file:///a/plan.board.md", "taskId":"T-1", "type":"boardy/reveal" } """),
        )
    }

    @Test fun acceptsMaxIntLine() {
        assertEquals(Int.MAX_VALUE, ok("""{"type":"boardy/reveal","taskId":"T","line":2147483647}""").line)
    }

    @Test fun rejectsWrongType() {
        rejected("""{"type":"eval","code":"..."}""")
        rejected("""{"type":"boardy/update","taskId":"T","line":1}""")
        rejected("""{"type":"Boardy/Reveal","taskId":"T","line":1}""")
        rejected("""{"taskId":"T","line":1}""")
        rejected("""{"type":null,"taskId":"T","line":1}""")
    }

    @Test fun rejectsWrongFieldTypes() {
        rejected("""{"type":"boardy/reveal","taskId":3,"line":1}""")
        rejected("""{"type":"boardy/reveal","taskId":null,"line":1}""")
        rejected("""{"type":"boardy/reveal","taskId":["T"],"line":1}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":"42"}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":42.0}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":4.2e1}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":true}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":null}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1,"uri":7}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1,"uri":null}""")
        rejected("""{"type":["boardy/reveal"],"taskId":"T","line":1}""")
    }

    @Test fun rejectsMissingFields() {
        rejected("""{"type":"boardy/reveal","line":1}""")
        rejected("""{"type":"boardy/reveal","taskId":"T"}""")
        rejected("""{"type":"boardy/reveal","taskId":"","line":1}""")
        rejected("{}")
    }

    @Test fun rejectsExtraFields() {
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1,"code":"alert(1)"}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1,"__proto__":{}}""")
    }

    @Test fun rejectsDuplicateFields() {
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1,"line":2}""")
        rejected("""{"type":"boardy/reveal","type":"eval","taskId":"T","line":1}""")
    }

    @Test fun rejectsZeroNegativeAndOverflowingLines() {
        rejected("""{"type":"boardy/reveal","taskId":"T","line":0}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":-1}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":-42}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":2147483648}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":99999999999999999999999}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":042}""")
    }

    @Test fun rejectsHugePayloads() {
        val bigId = "T".repeat(RevealMessageParser.MAX_PAYLOAD_CHARS)
        rejected("""{"type":"boardy/reveal","taskId":"$bigId","line":1}""")
        rejected("""{"type":"boardy/reveal","taskId":"${"T".repeat(RevealMessageParser.MAX_TASK_ID_CHARS + 1)}","line":1}""")
        rejected(" ".repeat(10_000_000) + """{"type":"boardy/reveal","taskId":"T","line":1}""")
        rejected("[".repeat(100_000))
    }

    @Test fun rejectsNonJson() {
        rejected(null)
        rejected("")
        rejected("   ")
        rejected("not json")
        rejected("{type:'boardy/reveal',taskId:'T',line:1}")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1}garbage""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1}{}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1,}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1} // c""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":NaN}""")
        rejected("""["boardy/reveal","T",1]""")
        rejected("\"boardy/reveal\"")
        rejected("42")
        rejected("null")
    }

    // Inputs a lenient parser would accept. The parser must stay strict without JsonReader.setLenient.
    private val valid = """{"type":"boardy/reveal","taskId":"T","line":1}"""

    @Test fun rejectsTrailingGarbage() {
        rejected("$valid x")
        rejected("$valid;")
        rejected("$valid\n{}")
        rejected("$valid null")
        rejected("$valid ]")
    }

    @Test fun rejectsSingleQuotes() {
        rejected("""{'type':'boardy/reveal','taskId':'T','line':1}""")
        rejected("""{"type":'boardy/reveal',"taskId":"T","line":1}""")
        rejected("""{"type":"boardy/reveal",'taskId':"T","line":1}""")
    }

    @Test fun rejectsUnquotedKeysAndValues() {
        rejected("""{type:"boardy/reveal",taskId:"T",line:1}""")
        rejected("""{"type":"boardy/reveal","taskId":"T",line:1}""")
        rejected("""{"type":"boardy/reveal","taskId":T,"line":1}""")
        rejected("""{"type"="boardy/reveal","taskId"=>"T","line":1}""")
        rejected("""{"type":"boardy/reveal";"taskId":"T";"line":1}""")
    }

    @Test fun rejectsNaNAndInfinity() {
        rejected("""{"type":"boardy/reveal","taskId":"T","line":NaN}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":Infinity}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":-Infinity}""")
        rejected("NaN")
    }

    @Test fun rejectsComments() {
        rejected("$valid // trailing")
        rejected("$valid /* trailing */")
        rejected("$valid # trailing")
        rejected("""/* c */{"type":"boardy/reveal","taskId":"T","line":1}""")
        rejected("""{"type":"boardy/reveal", // c
            "taskId":"T","line":1}""")
        rejected("""{"type":"boardy/reveal",/* c */"taskId":"T","line":1}""")
        rejected("""{"type":"boardy/reveal","taskId":"T","line":1 # c
            }""")
    }

    @Test fun rejectsNonExecutePrefix() {
        rejected(")]}'\n$valid")
    }
}
