package com.sadiqalmuslim.data.util

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.roundToLong
import kotlin.math.sin
import kotlin.math.tan

enum class PrayerId(val label: String, val isObligatory: Boolean) {
    FAJR("الفجر", true),
    SUNRISE("الشروق", false),
    DHUHR("الظهر", true),
    ASR("العصر", true),
    MAGHRIB("المغرب", true),
    ISHA("العشاء", true),
}

@Serializable
enum class PrayerMethodId(
    val label: String,
    val fajrAngle: Double,
    val ishaAngle: Double? = null,
    val ishaMinutes: Int? = null,
) {
    @SerialName("mwl") MWL("رابطة العالم الإسلامي", 18.0, ishaAngle = 17.0),
    @SerialName("egypt") EGYPT("الهيئة المصرية العامة للمساحة", 19.5, ishaAngle = 17.5),
    @SerialName("ummAlQura") UMM_AL_QURA("أم القرى (مكة المكرمة)", 18.5, ishaMinutes = 90),
    @SerialName("isna") ISNA("ISNA (أمريكا الشمالية)", 15.0, ishaAngle = 15.0),
    @SerialName("karachi") KARACHI("جامعة العلوم الإسلامية (كراتشي)", 18.0, ishaAngle = 18.0),
}

@Serializable
enum class AsrMadhab(val label: String, val factor: Double) {
    @SerialName("shafi") SHAFI("الجمهور (شافعي/مالكي/حنبلي)", 1.0),
    @SerialName("hanafi") HANAFI("الحنفي", 2.0),
}

@Serializable
enum class LocationSource {
    @SerialName("city") CITY,
    @SerialName("device") DEVICE,
    @SerialName("custom") CUSTOM,
}

data class SyrianCity(
    val id: String,
    val name: String,
    val latitude: Double,
    val longitude: Double,
)

@Serializable
data class PrayerSettings(
    val locationLabel: String = "دمشق",
    val latitude: Double = 33.5138,
    val longitude: Double = 36.2765,
    val source: LocationSource = LocationSource.CITY,
    val cityId: String? = "damascus",
    val method: PrayerMethodId = PrayerMethodId.MWL,
    val asrMadhab: AsrMadhab = AsrMadhab.SHAFI,
    val notificationsEnabled: Boolean = false,
)

data class DayPrayerTimes(
    val dateKey: String,
    val times: Map<PrayerId, Long>,
)

data class NextPrayerInfo(
    val id: PrayerId,
    val timeMillis: Long,
    val isTomorrow: Boolean,
)

object PrayerCalculator {
    val SYRIAN_CITIES: List<SyrianCity> = listOf(
        SyrianCity("damascus", "دمشق", 33.5138, 36.2765),
        SyrianCity("aleppo", "حلب", 36.2021, 37.1343),
        SyrianCity("homs", "حمص", 34.7324, 36.7137),
        SyrianCity("hama", "حماة", 35.1318, 36.7578),
        SyrianCity("latakia", "اللاذقية", 35.5317, 35.7901),
        SyrianCity("tartus", "طرطوس", 34.889, 35.8866),
        SyrianCity("idlib", "إدلب", 35.9306, 36.6339),
        SyrianCity("daraa", "درعا", 32.6255, 36.1051),
        SyrianCity("suwayda", "السويداء", 32.7089, 36.5695),
        SyrianCity("deir-ez-zor", "دير الزور", 35.3359, 40.1408),
        SyrianCity("raqqa", "الرقة", 35.9528, 39.0079),
        SyrianCity("hasakah", "الحسكة", 36.5024, 40.7477),
        SyrianCity("qamishli", "القامشلي", 37.0546, 41.2188),
        SyrianCity("duma", "دوما", 33.573, 36.402),
    )

    private fun rad(deg: Double) = deg * PI / 180.0
    private fun deg(r: Double) = r * 180.0 / PI
    private fun fixAngle(a: Double) = a - 360.0 * floor(a / 360.0)
    private fun fixHour(h: Double) = h - 24.0 * floor(h / 24.0)

    private fun julianDate(year: Int, month: Int, day: Int): Double {
        var y = year
        var m = month
        if (m <= 2) {
            y -= 1
            m += 12
        }
        val a = floor(y / 100.0)
        val b = 2.0 - a + floor(a / 4.0)
        return floor(365.25 * (y + 4716)) + floor(30.6001 * (m + 1)) + day + b - 1524.5
    }

    private fun sunPosition(jd: Double): Pair<Double, Double> {
        val d = jd - 2451545.0
        val g = fixAngle(357.529 + 0.98560028 * d)
        val q = fixAngle(280.459 + 0.98564736 * d)
        val l = fixAngle(q + 1.915 * sin(rad(g)) + 0.02 * sin(rad(2.0 * g)))
        val e = 23.439 - 0.00000036 * d
        val ra = fixHour(deg(atan2(cos(rad(e)) * sin(rad(l)), cos(rad(l)))) / 15.0)
        val declination = deg(asin(sin(rad(e)) * sin(rad(l))))
        val equation = q / 15.0 - ra
        return declination to equation
    }

    fun computeDay(date: Date, settings: PrayerSettings): DayPrayerTimes {
        val cal = Calendar.getInstance().apply { time = date }
        val year = cal.get(Calendar.YEAR)
        val month = cal.get(Calendar.MONTH) + 1
        val day = cal.get(Calendar.DAY_OF_MONTH)
        val lat = settings.latitude
        val lon = settings.longitude
        val method = settings.method
        val factor = settings.asrMadhab.factor
        val jd = julianDate(year, month, day) - lon / (15.0 * 24.0)

        fun midDay(portion: Double) = fixHour(12.0 - sunPosition(jd + portion).second)

        fun angleTime(angle: Double, portion: Double, beforeNoon: Boolean, latitude: Double = lat): Double {
            val declination = sunPosition(jd + portion).first
            val cosH = (-sin(rad(angle)) - sin(rad(declination)) * sin(rad(latitude))) /
                (cos(rad(declination)) * cos(rad(latitude)))
            if (cosH < -1.0 || cosH > 1.0) return Double.NaN
            val hourAngle = deg(acos(cosH)) / 15.0
            return midDay(portion) + if (beforeNoon) -hourAngle else hourAngle
        }

        fun asrTime(portion: Double, latitude: Double = lat): Double {
            val declination = sunPosition(jd + portion).first
            val angle = -deg(atan(1.0 / (factor + tan(rad(abs(latitude - declination))))))
            return angleTime(angle, portion, false, latitude)
        }

        val hours = mutableMapOf(
            PrayerId.FAJR to angleTime(method.fajrAngle, 5.0 / 24.0, true),
            PrayerId.SUNRISE to angleTime(0.833, 6.0 / 24.0, true),
            PrayerId.DHUHR to midDay(12.0 / 24.0),
            PrayerId.ASR to asrTime(13.0 / 24.0),
            PrayerId.MAGHRIB to angleTime(0.833, 18.0 / 24.0, false),
            PrayerId.ISHA to if (method.ishaMinutes != null) Double.NaN else angleTime(method.ishaAngle ?: 17.0, 18.0 / 24.0, false),
        )

        val polarLat = if (lat >= 0) 48.5 else -48.5
        if (!hours[PrayerId.SUNRISE]!!.isFinite()) {
            hours[PrayerId.SUNRISE] = angleTime(0.833, 6.0 / 24.0, true, polarLat)
        }
        if (!hours[PrayerId.MAGHRIB]!!.isFinite()) {
            hours[PrayerId.MAGHRIB] = angleTime(0.833, 18.0 / 24.0, false, polarLat)
        }
        if (!hours[PrayerId.ASR]!!.isFinite()) {
            hours[PrayerId.ASR] = asrTime(13.0 / 24.0, polarLat)
        }

        val nightHours = fixHour(hours[PrayerId.SUNRISE]!! - hours[PrayerId.MAGHRIB]!!)
        if (!hours[PrayerId.FAJR]!!.isFinite()) {
            hours[PrayerId.FAJR] = hours[PrayerId.SUNRISE]!! - (method.fajrAngle / 60.0) * nightHours
        }
        if (method.ishaMinutes != null) {
            hours[PrayerId.ISHA] = hours[PrayerId.MAGHRIB]!! + method.ishaMinutes / 60.0
        } else if (!hours[PrayerId.ISHA]!!.isFinite()) {
            hours[PrayerId.ISHA] = hours[PrayerId.MAGHRIB]!! + ((method.ishaAngle ?: 17.0) / 60.0) * nightHours
        }

        val utcMidnight = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            clear()
            set(year, month - 1, day, 0, 0, 0)
        }.timeInMillis

        val times = PrayerId.entries.associateWith { id ->
            utcMidnight + ((hours[id]!! - lon / 15.0) * 3_600_000.0).roundToLong()
        }
        val dateKey = String.format(Locale.US, "%04d-%02d-%02d", year, month, day)
        return DayPrayerTimes(dateKey, times)
    }

    fun displayTzOffsetHours(settings: PrayerSettings): Int? =
        if (settings.source == LocationSource.CITY) 3 else null

    private fun dateKeyInTz(timeMillis: Long, tzOffsetHours: Int?): String {
        val cal = if (tzOffsetHours != null) {
            Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
                this.timeInMillis = timeMillis + tzOffsetHours * 3_600_000L
            }
        } else {
            Calendar.getInstance().apply { this.timeInMillis = timeMillis }
        }
        return String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH),
        )
    }

    fun nextPrayer(nowMillis: Long, settings: PrayerSettings): NextPrayerInfo {
        var bestId = PrayerId.FAJR
        var bestTime = Long.MAX_VALUE
        for (offset in -1..2) {
            val cal = Calendar.getInstance().apply {
                timeInMillis = nowMillis
                add(Calendar.DAY_OF_MONTH, offset)
            }
            val day = computeDay(cal.time, settings)
            for (id in PrayerId.entries) {
                if (!id.isObligatory) continue
                val t = day.times[id] ?: continue
                if (t > nowMillis && t < bestTime) {
                    bestTime = t
                    bestId = id
                }
            }
        }
        val tz = displayTzOffsetHours(settings)
        return NextPrayerInfo(
            id = bestId,
            timeMillis = bestTime,
            isTomorrow = dateKeyInTz(bestTime, tz) > dateKeyInTz(nowMillis, tz),
        )
    }

    fun currentPrayerId(nowMillis: Long, day: DayPrayerTimes): PrayerId? {
        var current: PrayerId? = null
        for (id in PrayerId.entries) {
            val t = day.times[id] ?: continue
            if (t <= nowMillis) current = id
        }
        return current
    }

    fun formatClock(timeMillis: Long, tzOffsetHours: Int?): String {
        val rounded = ((timeMillis + 30_000L) / 60_000L) * 60_000L
        val cal = if (tzOffsetHours != null) {
            Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
                this.timeInMillis = rounded + tzOffsetHours * 3_600_000L
            }
        } else {
            Calendar.getInstance().apply { this.timeInMillis = rounded }
        }
        val h24 = cal.get(Calendar.HOUR_OF_DAY)
        val suffix = if (h24 < 12) "ص" else "م"
        val h12 = if (h24 % 12 == 0) 12 else h24 % 12
        val min = String.format(Locale.US, "%02d", cal.get(Calendar.MINUTE))
        return "${ArabicUtils.toArabicDigits("$h12:$min")} $suffix"
    }

    fun countdownLabel(msRemaining: Long): String {
        val totalSeconds = (msRemaining / 1000L).coerceAtLeast(0L).toInt()
        if (totalSeconds <= 0) return "الآن"
        val hours = totalSeconds / 3600
        val minutes = (totalSeconds % 3600) / 60
        val seconds = totalSeconds % 60
        return when {
            hours > 0 && minutes > 0 -> "بعد ${ArabicUtils.hoursLabel(hours)} و${ArabicUtils.minutesLabel(minutes)}"
            hours > 0 -> "بعد ${ArabicUtils.hoursLabel(hours)}"
            minutes in 1..1 && seconds > 0 -> "بعد ${ArabicUtils.minutesLabel(minutes)} و${ArabicUtils.secondsLabel(seconds)}"
            minutes > 0 -> "بعد ${ArabicUtils.minutesLabel(minutes)}"
            else -> "بعد ${ArabicUtils.secondsLabel(seconds)}"
        }
    }
}
