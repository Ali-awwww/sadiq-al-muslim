package com.sadiqalmuslim.notifications

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import com.sadiqalmuslim.MainActivity
import com.sadiqalmuslim.R
import com.sadiqalmuslim.data.local.LocalStore
import com.sadiqalmuslim.data.util.PrayerCalculator
import com.sadiqalmuslim.data.util.PrayerId
import java.util.Calendar

object ReminderScheduler {
    const val CHANNEL_WIRD = "sadiq_wird_channel"
    const val CHANNEL_PRAYER = "sadiq_prayer_channel"

    const val EXTRA_TITLE = "extra_title"
    const val EXTRA_BODY = "extra_body"
    const val EXTRA_CHANNEL = "extra_channel"
    const val EXTRA_NOTIF_ID = "extra_notif_id"

    private const val REQ_WIRD_1 = 1001
    private const val REQ_WIRD_2 = 1002
    private const val REQ_EVENING = 1003
    private const val REQ_PRAYER_BASE = 2000

    fun ensureChannels(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val wirdChannel = NotificationChannel(
                CHANNEL_WIRD,
                context.getString(R.string.notification_channel_wird_name),
                NotificationManager.IMPORTANCE_DEFAULT,
            ).apply {
                description = context.getString(R.string.notification_channel_wird_desc)
            }
            val prayerChannel = NotificationChannel(
                CHANNEL_PRAYER,
                context.getString(R.string.notification_channel_prayer_name),
                NotificationManager.IMPORTANCE_HIGH,
            ).apply {
                description = context.getString(R.string.notification_channel_prayer_desc)
            }
            nm.createNotificationChannel(wirdChannel)
            nm.createNotificationChannel(prayerChannel)
        }
    }

    fun isValidTimeHHMM(time: String): Boolean {
        val m = Regex("^(\\d{1,2}):(\\d{2})$").matchEntire(time.trim()) ?: return false
        val h = m.groupValues[1].toIntOrNull() ?: return false
        val min = m.groupValues[2].toIntOrNull() ?: return false
        return h in 0..23 && min in 0..59
    }

    fun syncWirdReminder(context: Context, enabled: Boolean, timeHHMM: String, lastPage: Int = 1, slot: Int = 1) {
        val reqCode = if (slot == 1) REQ_WIRD_1 else REQ_WIRD_2
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancelAlarm(context, alarmManager, reqCode)
        if (!enabled || !isValidTimeHHMM(timeHHMM)) return
        val (h, m) = parseHHMM(timeHHMM)
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, h)
            set(Calendar.MINUTE, m)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_MONTH, 1)
        }
        val pi = buildPendingIntent(
            context,
            reqCode,
            "صديق المسلم — وردك اليومي",
            "حان موعد قراءة وردك من القرآن الكريم (آخر صفحة: $lastPage).",
            CHANNEL_WIRD,
            reqCode,
        )
        alarmManager.setInexactRepeating(
            AlarmManager.RTC_WAKEUP,
            cal.timeInMillis,
            AlarmManager.INTERVAL_DAY,
            pi,
        )
    }

    fun syncEveningNudge(context: Context, enabled: Boolean, timeHHMM: String, pagesToday: Int) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancelAlarm(context, alarmManager, REQ_EVENING)
        if (!enabled || pagesToday > 0 || !isValidTimeHHMM(timeHHMM)) return
        val (h, m) = parseHHMM(timeHHMM)
        val cal = Calendar.getInstance().apply {
            set(Calendar.HOUR_OF_DAY, h)
            set(Calendar.MINUTE, m)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= System.currentTimeMillis()) return
        }
        val pi = buildPendingIntent(
            context,
            REQ_EVENING,
            "صديق المسلم — لم تقرأ وردك بعد",
            "لم تُكمل وردك اليوم بعد — صفحة واحدة تكفي لتبدأ.",
            CHANNEL_WIRD,
            REQ_EVENING,
        )
        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, cal.timeInMillis, pi)
    }

    fun syncPrayerNotifications(context: Context) {
        val store = LocalStore(context)
        val settings = store.loadPrayerSettings()
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        // Clear previous slots
        for (i in 0 until 40) cancelAlarm(context, alarmManager, REQ_PRAYER_BASE + i)
        if (!settings.notificationsEnabled) return
        val now = System.currentTimeMillis()
        var reqIdx = 0
        for (dayOffset in 0..3) {
            val cal = Calendar.getInstance().apply { add(Calendar.DAY_OF_MONTH, dayOffset) }
            val day = PrayerCalculator.computeDay(cal.time, settings)
            for (id in PrayerId.entries) {
                if (!id.isObligatory) continue
                val timeMs = day.times[id] ?: continue
                if (timeMs > now && reqIdx < 40) {
                    val code = REQ_PRAYER_BASE + reqIdx++
                    val pi = buildPendingIntent(
                        context,
                        code,
                        "حان وقت صلاة ${id.label}",
                        "${settings.locationLabel} — ${PrayerCalculator.formatClock(timeMs, PrayerCalculator.displayTzOffsetHours(settings))}",
                        CHANNEL_PRAYER,
                        code,
                    )
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timeMs, pi)
                }
            }
        }
    }

    fun sendTestNotification(context: Context) {
        ensureChannels(context)
        showNotification(
            context,
            "صديق المسلم — إشعار تجريبي",
            "تذكيرات الورد اليومي تعمل بنجاح على جهازك.",
            CHANNEL_WIRD,
            9999,
        )
    }

    fun showNotification(context: Context, title: String, body: String, channelId: String, notifId: Int) {
        ensureChannels(context)
        val openIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val contentPi = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        val notification = NotificationCompat.Builder(context, channelId)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(contentPi)
            .setAutoCancel(true)
            .setPriority(if (channelId == CHANNEL_PRAYER) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .build()
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(notifId, notification)
    }

    private fun buildPendingIntent(
        context: Context,
        reqCode: Int,
        title: String,
        body: String,
        channel: String,
        notifId: Int,
    ): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).apply {
            putExtra(EXTRA_TITLE, title)
            putExtra(EXTRA_BODY, body)
            putExtra(EXTRA_CHANNEL, channel)
            putExtra(EXTRA_NOTIF_ID, notifId)
        }
        return PendingIntent.getBroadcast(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    private fun cancelAlarm(context: Context, am: AlarmManager, reqCode: Int) {
        val intent = Intent(context, ReminderReceiver::class.java)
        val pi = PendingIntent.getBroadcast(
            context,
            reqCode,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
        )
        if (pi != null) {
            am.cancel(pi)
            pi.cancel()
        }
    }

    private fun parseHHMM(time: String): Pair<Int, Int> {
        val parts = time.trim().split(":")
        return (parts.getOrNull(0)?.toIntOrNull() ?: 8) to (parts.getOrNull(1)?.toIntOrNull() ?: 0)
    }
}

class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val title = intent.getStringExtra(ReminderScheduler.EXTRA_TITLE) ?: "صديق المسلم"
        val body = intent.getStringExtra(ReminderScheduler.EXTRA_BODY) ?: "حان موعد وردك اليومي."
        val channel = intent.getStringExtra(ReminderScheduler.EXTRA_CHANNEL) ?: ReminderScheduler.CHANNEL_WIRD
        val notifId = intent.getIntExtra(ReminderScheduler.EXTRA_NOTIF_ID, 1001)
        ReminderScheduler.showNotification(context, title, body, channel, notifId)
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED) {
            val store = LocalStore(context)
            val khatma = store.loadKhatma()
            val lastPage = store.loadLastRead()?.page ?: 1
            ReminderScheduler.syncWirdReminder(context, khatma.reminderEnabled, khatma.reminderTime, lastPage, 1)
            ReminderScheduler.syncWirdReminder(context, khatma.reminderEnabled2, khatma.reminderTime2, lastPage, 2)
            ReminderScheduler.syncPrayerNotifications(context)
        }
    }
}
