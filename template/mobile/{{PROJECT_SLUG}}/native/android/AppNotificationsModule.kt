package <ANDROID_PACKAGE>

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Build
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule

class AppNotificationsModule(reactContext: ReactApplicationContext)
    : ReactContextBaseJavaModule(reactContext) {

    override fun getName() = "AppNotifications"

    private val prefs: SharedPreferences =
        reactApplicationContext.getSharedPreferences(
            "AppNotificationsPrefs", Context.MODE_PRIVATE
        )

    companion object {
        private const val CHANNEL_ID = "app_notifications"
        private const val K_PENDING_TITLE = "pending_title"
        private const val K_PENDING_BODY  = "pending_body"
        private const val K_PENDING_DATA  = "pending_data_json"

        fun notifyTap(
            ctx: Context,
            reactCtx: ReactApplicationContext?,
            title: String,
            body: String,
            data: String
        ) {
            val prefs = ctx.getSharedPreferences(
                "AppNotificationsPrefs", Context.MODE_PRIVATE
            )
            prefs.edit()
                .putString(K_PENDING_TITLE, title)
                .putString(K_PENDING_BODY,  body)
                .putString(K_PENDING_DATA,  data)
                .apply()

            reactCtx?.let { rc ->
                if (rc.hasActiveCatalystInstance()) {
                    rc.getJSModule(
                        DeviceEventManagerModule.RCTDeviceEventEmitter::class.java
                    ).emit("appNotificationTapped", Arguments.createMap().apply {
                        putString("title", title)
                        putString("body",  body)
                        putString("data",  data)
                    })
                }
            }
        }
    }

    private fun ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return
        }
        val nm = reactApplicationContext.getSystemService(
            Context.NOTIFICATION_SERVICE
        ) as NotificationManager
        if (nm.getNotificationChannel(CHANNEL_ID) != null) {
            return
        }
        val ch = NotificationChannel(
            CHANNEL_ID,
            "{{PROJECT_NAME}}",
            NotificationManager.IMPORTANCE_DEFAULT
        )
        nm.createNotificationChannel(ch)
    }

    @ReactMethod
    fun requestPermission(promise: Promise) {
        promise.resolve(currentStatus())
    }

    @ReactMethod
    fun getStatus(promise: Promise) {
        promise.resolve(currentStatus())
    }

    private fun currentStatus(): String {
        val nm = reactApplicationContext.getSystemService(
            Context.NOTIFICATION_SERVICE
        ) as NotificationManager
        return if (nm.areNotificationsEnabled()) "granted" else "denied"
    }

    @ReactMethod
    fun schedule(args: ReadableMap, promise: Promise) {
        val id     = args.getString("id")     ?: ""
        val title  = args.getString("title")  ?: ""
        val body   = args.getString("body")   ?: ""
        val fireAt = args.getDouble("fireAt").toLong()
        val data   = if (args.hasKey("data")) {
            args.getMap("data")?.toHashMap()?.toString() ?: ""
        } else {
            ""
        }

        ensureChannel()

        val intent = Intent(
            reactApplicationContext,
            AppNotificationReceiver::class.java
        ).apply {
            putExtra("id",    id)
            putExtra("title", title)
            putExtra("body",  body)
            putExtra("data",  data)
        }

        val pi = PendingIntent.getBroadcast(
            reactApplicationContext,
            id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val am = reactApplicationContext
            .getSystemService(Context.ALARM_SERVICE) as AlarmManager
        try {
            am.setExactAndAllowWhileIdle(
                AlarmManager.RTC_WAKEUP, fireAt, pi
            )
        } catch (e: SecurityException) {
            am.set(AlarmManager.RTC_WAKEUP, fireAt, pi)
        }
        promise.resolve(null)
    }

    @ReactMethod
    fun cancel(id: String, promise: Promise) {
        val intent = Intent(
            reactApplicationContext, AppNotificationReceiver::class.java
        )
        val pi = PendingIntent.getBroadcast(
            reactApplicationContext, id.hashCode(), intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        )
        if (pi != null) {
            (reactApplicationContext
                .getSystemService(Context.ALARM_SERVICE) as AlarmManager
            ).cancel(pi)
        }
        promise.resolve(null)
    }

    @ReactMethod
    fun cancelAll(promise: Promise) {
        promise.resolve(null)
    }

    @ReactMethod
    fun consumePending(promise: Promise) {
        val title = prefs.getString(K_PENDING_TITLE, null)
        val body  = prefs.getString(K_PENDING_BODY, null)
        val data  = prefs.getString(K_PENDING_DATA, null)
        if (title == null || body == null) {
            promise.resolve(null)
            return
        }
        prefs.edit()
            .remove(K_PENDING_TITLE)
            .remove(K_PENDING_BODY)
            .remove(K_PENDING_DATA)
            .apply()

        val out = Arguments.createMap()
        out.putString("title", title)
        out.putString("body",  body)
        out.putString("data",  data ?: "")
        promise.resolve(out)
    }
}
