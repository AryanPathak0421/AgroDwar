package com.agrodwar.customer.dev

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.WebView
import android.webkit.WebViewClient
import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** Shows a page of HTML in Android's print page. Scripts stay off in it. */
class PrintModule(context: ReactApplicationContext) : NativePrintSpec(context) {

  /** Kept until the next one: Android reads from it while the print page is open. */
  private var page: WebView? = null

  override fun getName() = NAME

  override fun print(name: String, html: String, promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject("closed", "The app is not open")
      return
    }
    UiThreadUtil.runOnUiThread {
      try {
        val view = WebView(activity)
        page = view
        view.webViewClient =
            object : WebViewClient() {
              private var opened = false

              override fun onPageFinished(shown: WebView, url: String?) {
                if (opened) {
                  return
                }
                opened = true
                try {
                  val manager = activity.getSystemService(Context.PRINT_SERVICE) as PrintManager
                  val a4 = PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()
                  manager.print(name, shown.createPrintDocumentAdapter(name), a4)
                  promise.resolve(null)
                } catch (error: Exception) {
                  promise.reject("print", error)
                }
              }
            }
        view.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
      } catch (error: Exception) {
        // For example a phone without a WebView.
        promise.reject("print", error)
      }
    }
  }

  companion object {
    const val NAME = "NativePrint"
  }
}

class PrintPackage : BaseReactPackage() {
  override fun getModule(name: String, context: ReactApplicationContext): NativeModule? =
      if (name == PrintModule.NAME) PrintModule(context) else null

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
        PrintModule.NAME to
            ReactModuleInfo(
                PrintModule.NAME, PrintModule.NAME, canOverrideExistingModule = false,
                needsEagerInit = false, isCxxModule = false, isTurboModule = true,
            ))
  }
}
