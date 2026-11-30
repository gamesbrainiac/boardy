package dev.boardy

import com.intellij.openapi.components.Service

/** Test-side holder for the fake browser; production code will resolve BoardBrowser via a service override. */
@Service(Service.Level.PROJECT)
class BoardBrowserService {
    val browser = FakeBoardBrowser()
}
