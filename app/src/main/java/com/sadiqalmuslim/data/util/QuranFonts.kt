package com.sadiqalmuslim.data.util

import androidx.annotation.FontRes
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import com.sadiqalmuslim.R

data class QuranFontSpec(
    val id: String,
    val name: String,
    val description: String,
    @FontRes val fontRes: Int,
    val sizeScale: Float,
    val lineHeightMultiplier: Float,
) {
    val fontFamily: FontFamily by lazy {
        FontFamily(Font(fontRes, FontWeight.Normal))
    }
}

val QURAN_FONTS: List<QuranFontSpec> = listOf(
    QuranFontSpec(
        id = "kfgqpc",
        name = "خط مجمع الملك فهد",
        description = "رسم مصحف المدينة العثماني الأصيل — الافتراضي",
        fontRes = R.font.kfgqpc_hafs_uthmanic,
        sizeScale = 1.0f,
        lineHeightMultiplier = 2.05f,
    ),
    QuranFontSpec(
        id = "scheherazade",
        name = "شهرزاد الجديد",
        description = "نسخي واضح ثقيل الحروف، من SIL",
        fontRes = R.font.scheherazade_new,
        sizeScale = 0.96f,
        lineHeightMultiplier = 2.15f,
    ),
    QuranFontSpec(
        id = "amiri",
        name = "أميري",
        description = "نسخي كلاسيكي أنيق للنصوص المشكولة",
        fontRes = R.font.amiri,
        sizeScale = 1.0f,
        lineHeightMultiplier = 2.15f,
    ),
    QuranFontSpec(
        id = "harmattan",
        name = "هرمطان",
        description = "نسخي واضح بأسلوب مغاربي، من SIL",
        fontRes = R.font.harmattan,
        sizeScale = 1.0f,
        lineHeightMultiplier = 2.05f,
    ),
    QuranFontSpec(
        id = "noto-naskh",
        name = "نوتو نسخ عربي",
        description = "نسخي حديث نظيف وواضح على الشاشة",
        fontRes = R.font.noto_naskh_arabic,
        sizeScale = 0.95f,
        lineHeightMultiplier = 2.05f,
    ),
    QuranFontSpec(
        id = "mada",
        name = "مدى",
        description = "عربي حديث بسيط وواضح",
        fontRes = R.font.mada,
        sizeScale = 0.90f,
        lineHeightMultiplier = 2.05f,
    ),
    QuranFontSpec(
        id = "noto-sans",
        name = "نوتو سانس عربي",
        description = "حديث بلا زوائد، شديد الوضوح على الشاشة",
        fontRes = R.font.noto_sans_arabic,
        sizeScale = 0.90f,
        lineHeightMultiplier = 2.05f,
    ),
    QuranFontSpec(
        id = "plex-sans",
        name = "IBM Plex Sans Arabic",
        description = "حديث متوازن وواضح، من IBM",
        fontRes = R.font.ibm_plex_sans_arabic,
        sizeScale = 0.90f,
        lineHeightMultiplier = 2.05f,
    ),
    QuranFontSpec(
        id = "lateef",
        name = "لطيف",
        description = "نسخي انسيابي خفيف، من SIL",
        fontRes = R.font.lateef,
        sizeScale = 1.25f,
        lineHeightMultiplier = 2.05f,
    ),
)

const val DEFAULT_QURAN_FONT_ID = "kfgqpc"

fun resolveQuranFont(id: String?): QuranFontSpec =
    QURAN_FONTS.firstOrNull { it.id == id } ?: QURAN_FONTS.first()
