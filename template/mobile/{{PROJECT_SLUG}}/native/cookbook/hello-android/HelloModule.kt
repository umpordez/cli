package <ANDROID_PACKAGE>

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class HelloModule(reactContext: ReactApplicationContext)
    : ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "Hello"

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun greet(name: String): String {
        return "Hello, $name!"
    }

    @ReactMethod
    fun echoAsync(value: String, promise: Promise) {
        try {
            promise.resolve(value)
        } catch (e: Exception) {
            promise.reject("echo_error", e.message, e)
        }
    }

    override fun getConstants(): Map<String, Any> = mapOf(
        "platform" to "android",
        "version"  to "1.0.0"
    )
}
