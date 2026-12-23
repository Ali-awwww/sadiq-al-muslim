package com.sadiqalmuslim.data.util

import com.sadiqalmuslim.data.model.PageOrJuzRef
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.abs

object ArabicUtils {
    private val ARABIC_DIGITS = charArrayOf('٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩')

    fun toArabicDigits(value: Int): String = toArabicDigits(value.toString())
    fun toArabicDigits(value: Long): String = toArabicDigits(value.toString())
    fun toArabicDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            if (ch in '0'..'9') {
                sb.append(ARABIC_DIGITS[ch - '0'])
            } else {
                sb.append(ch)
            }
        }
        return sb.toString()
    }

    fun toLatinDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            when (ch) {
                in '٠'..'٩' -> sb.append(('0'.code + (ch - '٠')).toChar())
                in '۰'..'۹' -> sb.append(('0'.code + (ch - '۰')).toChar())
                else -> sb.append(ch)
            }
        }
        return sb.toString()
    }

    fun countLabel(n: Int, one: String, two: String, few: String, many: String): String {
        if (n == 1) return one
        if (n == 2) return two
        val lastTwo = abs(n) % 100
        return if (lastTwo in 3..10) {
            "${toArabicDigits(n)} $few"
        } else {
            "${toArabicDigits(n)} $many"
        }
    }

    fun ayahsLabel(n: Int) = countLabel(n, "آية واحدة", "آيتان", "آيات", "آية")
    fun surahsLabel(n: Int) = countLabel(n, "سورة واحدة", "سورتان", "سور", "سورة")
    fun minutesLabel(n: Int) = countLabel(n, "دقيقة واحدة", "دقيقتان", "دقائق", "دقيقة")
    fun secondsLabel(n: Int) = countLabel(n, "ثانية واحدة", "ثانيتان", "ثوانٍ", "ثانية")
    fun timesLabel(n: Int) = countLabel(n, "مرة واحدة", "مرتان", "مرات", "مرة")
    fun daysLabel(n: Int) = countLabel(n, "يوم واحد", "يومان", "أيام", "يوماً")
    fun pagesLabel(n: Int) = countLabel(n, "صفحة واحدة", "صفحتان", "صفحات", "صفحة")
    fun hoursLabel(n: Int) = countLabel(n, "ساعة واحدة", "ساعتين", "ساعات", "ساعة")

    private val SURAH_PREFIX_REGEX =
        Regex("^\\s*س[\\u064B-\\u065F\\u0670]*و[\\u064B-\\u065F\\u0670]*ر[\\u064B-\\u065F\\u0670]*[ةه][\\u064B-\\u065F\\u0670]*\\s+")

    fun cleanSurahName(name: String): String =
        name.replace(SURAH_PREFIX_REGEX, "").trim()

    private val SEARCH_STRIP_REGEX =
        Regex("[\\u0640\\u064B-\\u065F\\u0670\\u06D6-\\u06ED\\u0610-\\u061A]")

    fun normalizeArabicSearch(text: String): String =
        toLatinDigits(text)
            .replace(SEARCH_STRIP_REGEX, "")
            .replace(Regex("[آأإٱ]"), "ا")
            .replace('ؤ', 'و')
            .replace(Regex("[ئىی]"), "ي")
            .replace('ة', 'ه')
            .replace("ء", "")
            .replace('ک', 'ك')
            .replace(Regex("\\s+"), " ")
            .trim()
            .lowercase(Locale.ROOT)

    fun parsePageNumber(input: String): Int? {
        val cleaned = toLatinDigits(input).trim()
        if (!cleaned.matches(Regex("^\\d+$"))) return null
        return cleaned.toIntOrNull()
    }

    fun getRevelationLabel(type: String?): String = when (type?.trim()?.lowercase(Locale.ROOT)) {
        "meccan" -> "مكية"
        "medinan" -> "مدنية"
        else -> ""
    }

    const val BASMALA_UTHMANI = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ"

    private val BASMALA_PREFIXES = listOf(
        "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ",
        "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ",
        "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
        "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ",
    )

    private val BASMALA_REGEX =
        Regex("^بِسْمِ\\s+[ٱا]لل[ََّ]+هِ\\s+[ٱا]لر[ََّ]+حْم[َٰ]+نِ\\s+[ٱا]لر[ََّ]+حِيمِ\\s*")

    fun stripLeadingBasmala(text: String, surahNumber: Int, ayahNumberInSurah: Int): String {
        val cleanRaw = text.trimStart('\uFEFF').trim()
        if (surahNumber == 1 || surahNumber == 9 || ayahNumberInSurah != 1) {
            return cleanRaw
        }
        for (prefix in BASMALA_PREFIXES) {
            if (cleanRaw.startsWith(prefix)) {
                val rest = cleanRaw.removePrefix(prefix).trim()
                if (rest.isNotEmpty()) return rest
            }
        }
        val replaced = cleanRaw.replace(BASMALA_REGEX, "").trim()
        return if (replaced.isNotEmpty()) replaced else cleanRaw
    }

    fun resolvePageFromMeta(
        pageRefs: List<PageOrJuzRef>?,
        surahNumber: Int,
        ayahNumber: Int,
    ): Int {
        if (pageRefs.isNullOrEmpty()) return 1
        var matchedPage = 1
        for (i in pageRefs.indices) {
            val ref = pageRefs[i]
            if (ref.surah < surahNumber || (ref.surah == surahNumber && ref.ayah <= ayahNumber)) {
                matchedPage = i + 1
            } else {
                break
            }
        }
        return matchedPage
    }

    fun resolveJuzFromMeta(
        juzRefs: List<PageOrJuzRef>?,
        surahNumber: Int,
        ayahNumber: Int = 1,
    ): Int {
        if (juzRefs.isNullOrEmpty()) return 1
        var matchedJuz = 1
        for (i in juzRefs.indices) {
            val ref = juzRefs[i]
            if (ref.surah < surahNumber || (ref.surah == surahNumber && ref.ayah <= ayahNumber)) {
                matchedJuz = i + 1
            } else {
                break
            }
        }
        return matchedJuz
    }

    fun getTodayDateString(date: Date = Date()): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return sdf.format(date)
    }

    fun dateKeyToDayNumber(dateKey: String): Long? {
        val match = Regex("^(\\d{4})-(\\d{2})-(\\d{2})$").matchEntire(dateKey) ?: return null
        val y = match.groupValues[1].toIntOrNull() ?: return null
        val m = match.groupValues[2].toIntOrNull() ?: return null
        val d = match.groupValues[3].toIntOrNull() ?: return null
        if (m !in 1..12 || d !in 1..31) return null
        val cal = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply {
            isLenient = false
            clear()
            set(y, m - 1, d, 0, 0, 0)
        }
        return try {
            val ms = cal.timeInMillis
            ms / 86_400_000L
        } catch (_: Exception) {
            null
        }
    }

    fun getDeterministicAyahOfDayNumber(dateStr: String = getTodayDateString()): Int {
        var hash = 2166136261u
        for (ch in dateStr) {
            hash = hash xor ch.code.toUInt()
            hash *= 16777619u
        }
        val signed = hash.toInt()
        val positive = if (signed == Int.MIN_VALUE) 0 else abs(signed)
        return (positive % 6236) + 1
    }

    fun formatAudioTime(seconds: Double): String {
        if (!seconds.isFinite() || seconds < 0) return "٠٠:٠٠"
        val total = seconds.toLong()
        val h = total / 3600
        val m = (total % 3600) / 60
        val s = total % 60
        val raw = if (h > 0) {
            String.format(Locale.US, "%d:%02d:%02d", h, m, s)
        } else {
            String.format(Locale.US, "%02d:%02d", m, s)
        }
        return toArabicDigits(raw)
    }

    fun formatSpeedArabic(speed: Float): String {
        val raw = if (speed == speed.toInt().toFloat()) {
            speed.toInt().toString()
        } else {
            speed.toString().replace('.', '٫')
        }
        return "${toArabicDigits(raw)}×"
    }

    fun hizbLabel(hizbQuarter: Int?): String? {
        if (hizbQuarter == null || hizbQuarter !in 1..240) return null
        val hizb = (hizbQuarter - 1) / 4 + 1
        val quarter = ((hizbQuarter - 1) % 4) + 1
        val quarterLabel = when (quarter) {
            2 -> " · ربع الحزب"
            3 -> " · نصف الحزب"
            4 -> " · ثلاثة أرباع الحزب"
            else -> ""
        }
        return "الحزب ${toArabicDigits(hizb)}$quarterLabel"
    }

    fun userErrorMessage(err: Throwable?, fallback: String): String {
        val msg = err?.message ?: return fallback
        return if (msg.any { it in '\u0600'..'\u06FF' }) msg else fallback
    }

    fun staleAyahOfDayLabel(storedDate: String, today: String): String? {
        if (storedDate.isEmpty() || storedDate == today) return null
        val todayDay = dateKeyToDayNumber(today)
        val storedDay = dateKeyToDayNumber(storedDate)
        if (todayDay != null && storedDay != null && storedDay == todayDay - 1) {
            return "آية الأمس (دون اتصال)"
        }
        val parts = storedDate.split("-")
        return if (parts.size == 3) {
            "آخر آية محفوظة — ${toArabicDigits(parts[2])}/${toArabicDigits(parts[1])}/${toArabicDigits(parts[0])} (دون اتصال)"
        } else {
            "آخر آية محفوظة (دون اتصال)"
        }
    }
}
