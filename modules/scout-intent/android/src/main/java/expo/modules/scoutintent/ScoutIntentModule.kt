package expo.modules.scoutintent

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Receives text from two system surfaces and hands it to JS:
 *  - ACTION_SEND         the Android share sheet ("Share → Scout" from X, Telegram, DexScreener…)
 *  - ACTION_PROCESS_TEXT the text-selection toolbar (select an address anywhere → "Scout")
 */
class ScoutIntentModule : Module() {
  private var initialConsumed = false

  override fun definition() = ModuleDefinition {
    Name("ScoutIntent")

    Events("onSharedText")

    /** Text from the intent that cold-started the app. Returned once, then cleared. */
    Function("getInitialText") {
      if (initialConsumed) return@Function null
      initialConsumed = true
      val intent = appContext.currentActivity?.intent ?: return@Function null
      val text = extract(intent)
      if (text != null) consume(intent)
      text
    }

    /** The app was already running (singleTask) and received a new share / selection. */
    OnNewIntent { intent ->
      val text = extract(intent) ?: return@OnNewIntent
      consume(intent)
      appContext.currentActivity?.intent = intent
      sendEvent("onSharedText", mapOf("text" to text))
    }
  }

  private fun extract(intent: Intent): String? {
    val text = when (intent.action) {
      Intent.ACTION_SEND -> listOfNotNull(
        intent.getStringExtra(Intent.EXTRA_SUBJECT),
        intent.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString(),
      ).joinToString("\n")
      Intent.ACTION_PROCESS_TEXT -> intent.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()
      else -> null
    }
    return text?.trim()?.take(4000)?.ifBlank { null }
  }

  /** Make sure a configuration change or JS reload does not replay the same share. */
  private fun consume(intent: Intent) {
    intent.removeExtra(Intent.EXTRA_TEXT)
    intent.removeExtra(Intent.EXTRA_SUBJECT)
    intent.removeExtra(Intent.EXTRA_PROCESS_TEXT)
    intent.action = Intent.ACTION_MAIN
  }
}
