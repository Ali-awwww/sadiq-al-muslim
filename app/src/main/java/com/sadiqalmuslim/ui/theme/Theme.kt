package com.sadiqalmuslim.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sadiqalmuslim.R
import com.sadiqalmuslim.data.model.ThemeMode

/**
 * Calm, refined Arabic UI font paired with Amiri for Quranic text and ornate headings.
 */
val UiSansFontFamily = FontFamily(
    Font(R.font.ibm_plex_sans_arabic, FontWeight.Normal),
    Font(R.font.ibm_plex_sans_arabic_medium, FontWeight.Medium),
    Font(R.font.ibm_plex_sans_arabic_semibold, FontWeight.SemiBold),
    Font(R.font.ibm_plex_sans_arabic_bold, FontWeight.Bold),
)

val AmiriFontFamily = FontFamily(
    Font(R.font.amiri, FontWeight.Normal),
    Font(R.font.amiri, FontWeight.Bold),
)

// Keep alias so any existing reference compiles cleanly
val CairoFontFamily = UiSansFontFamily

@Immutable
data class SadiqColors(
    val isDark: Boolean,
    val isSepia: Boolean,
    val background: Color,
    val surface: Color,
    val surfaceVariant: Color,
    val surfaceElevated: Color,
    val onBackground: Color,
    val onSurfaceMuted: Color,
    val border: Color,
    val primaryAction: Color,
    val primarySoft: Color,
    val onPrimaryAction: Color,
    val readingBackground: Color,
    val readingText: Color,
    val ayahSheetBackground: Color,
    val mushafPaper: Color,
    val goldAccent: Color,
    val goldBorder: Color,
    val goldSurface: Color,
    val quoteText: Color,
    val hadithText: Color,
    val success: Color,
    val warning: Color,
    val danger: Color,
    val shadowTint: Color,
)

/**
 * Warm heritage paper inspired by classic Mushaf manuscripts (DEFAULT).
 */
private val HeritagePaperColors = SadiqColors(
    isDark = false,
    isSepia = true,
    background = Color(0xFFF6F0E4),
    surface = Color(0xFFFFFBF2),
    surfaceVariant = Color(0xFFEDE4D3),
    surfaceElevated = Color(0xFFFFFCF6),
    onBackground = Color(0xFF2C2217),
    onSurfaceMuted = Color(0xFF756552),
    border = Color(0x1F2C2217), // delicate 12% whisper divider
    primaryAction = Color(0xFF2E5A4C), // calm heritage olive-emerald
    primarySoft = Color(0x1A2E5A4C),
    onPrimaryAction = Color(0xFFFFFBF2),
    readingBackground = Color(0xFFFAF4E8),
    readingText = Color(0xFF241B11),
    ayahSheetBackground = Color(0xFFFFFBF2),
    mushafPaper = Color(0xFFF6EEE0),
    goldAccent = Color(0xFFB3832A),
    goldBorder = Color(0x66B3832A),
    goldSurface = Color(0xFFF4EAD2),
    quoteText = Color(0xFF7A4B16),
    hadithText = Color(0xFF8C3922),
    success = Color(0xFF2E6B4E),
    warning = Color(0xFFA96518),
    danger = Color(0xFF9F332B),
    shadowTint = Color(0xFF5A452D),
)

private val LightSadiqColors = SadiqColors(
    isDark = false,
    isSepia = false,
    background = Color(0xFFF8F7F4),
    surface = Color(0xFFFFFFFF),
    surfaceVariant = Color(0xFFEFECE6),
    surfaceElevated = Color(0xFFFFFFFF),
    onBackground = Color(0xFF1F1D1A),
    onSurfaceMuted = Color(0xFF6B655D),
    border = Color(0x1A1F1D1A),
    primaryAction = Color(0xFF2A5849),
    primarySoft = Color(0x182A5849),
    onPrimaryAction = Color(0xFFFFFFFF),
    readingBackground = Color(0xFFFCFBFA),
    readingText = Color(0xFF1C1A17),
    ayahSheetBackground = Color(0xFFFFFFFF),
    mushafPaper = Color(0xFFFDFBF7),
    goldAccent = Color(0xFFA97B23),
    goldBorder = Color(0x55A97B23),
    goldSurface = Color(0xFFF6EFDE),
    quoteText = Color(0xFF7D4B14),
    hadithText = Color(0xFF8B341E),
    success = Color(0xFF266C4A),
    warning = Color(0xFFA55C14),
    danger = Color(0xFFA82B24),
    shadowTint = Color(0xFF2E2A24),
)

private val DarkSadiqColors = SadiqColors(
    isDark = true,
    isSepia = false,
    background = Color(0xFF14120F),
    surface = Color(0xFF1E1B16),
    surfaceVariant = Color(0xFF29241D),
    surfaceElevated = Color(0xFF24201A),
    onBackground = Color(0xFFF3EDE2),
    onSurfaceMuted = Color(0xFFB3A694),
    border = Color(0x1AF3EDE2),
    primaryAction = Color(0xFF7BB8A2),
    primarySoft = Color(0x267BB8A2),
    onPrimaryAction = Color(0xFF13221C),
    readingBackground = Color(0xFF181511),
    readingText = Color(0xFFECE4D6),
    ayahSheetBackground = Color(0xFF1F1C17),
    mushafPaper = Color(0xFF181511),
    goldAccent = Color(0xFFE2BC67),
    goldBorder = Color(0x5CE2BC67),
    goldSurface = Color(0xFF2E2618),
    quoteText = Color(0xFFEAC87A),
    hadithText = Color(0xFFE8A986),
    success = Color(0xFF75C79B),
    warning = Color(0xFFE8B45E),
    danger = Color(0xFFE58278),
    shadowTint = Color(0xFF000000),
)

val LocalSadiqColors = staticCompositionLocalOf { HeritagePaperColors }

private val SadiqTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = AmiriFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 30.sp,
        lineHeight = 42.sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = AmiriFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 26.sp,
        lineHeight = 36.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 20.sp,
        lineHeight = 29.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 25.sp,
    ),
    titleSmall = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 26.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 24.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 19.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 13.sp,
        lineHeight = 19.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.5.sp,
        lineHeight = 16.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = UiSansFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 10.5.sp,
        lineHeight = 14.sp,
    ),
)

private val SadiqShapes = Shapes(
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(16.dp),
    large = RoundedCornerShape(22.dp),
    extraLarge = RoundedCornerShape(28.dp),
)

@Composable
fun resolveSadiqColors(themeMode: ThemeMode): SadiqColors {
    val systemDark = isSystemInDarkTheme()
    return when (themeMode) {
        ThemeMode.SEPIA -> HeritagePaperColors
        ThemeMode.LIGHT -> LightSadiqColors
        ThemeMode.DARK -> DarkSadiqColors
        ThemeMode.SYSTEM -> if (systemDark) DarkSadiqColors else HeritagePaperColors
    }
}

@Composable
fun SadiqAlMuslimTheme(
    themeMode: ThemeMode,
    content: @Composable () -> Unit,
) {
    val colors = resolveSadiqColors(themeMode)
    val colorScheme = if (colors.isDark) {
        darkColorScheme(
            primary = colors.primaryAction,
            onPrimary = colors.onPrimaryAction,
            primaryContainer = colors.primarySoft,
            onPrimaryContainer = colors.primaryAction,
            background = colors.background,
            onBackground = colors.onBackground,
            surface = colors.surface,
            onSurface = colors.onBackground,
            surfaceVariant = colors.surfaceVariant,
            onSurfaceVariant = colors.onSurfaceMuted,
            outline = colors.border,
            secondary = colors.goldAccent,
            onSecondary = Color(0xFF1A150E),
            secondaryContainer = colors.goldSurface,
            onSecondaryContainer = colors.goldAccent,
            error = colors.danger,
        )
    } else {
        lightColorScheme(
            primary = colors.primaryAction,
            onPrimary = colors.onPrimaryAction,
            primaryContainer = colors.primarySoft,
            onPrimaryContainer = colors.primaryAction,
            background = colors.background,
            onBackground = colors.onBackground,
            surface = colors.surface,
            onSurface = colors.onBackground,
            surfaceVariant = colors.surfaceVariant,
            onSurfaceVariant = colors.onSurfaceMuted,
            outline = colors.border,
            secondary = colors.goldAccent,
            onSecondary = Color(0xFFFFFFFF),
            secondaryContainer = colors.goldSurface,
            onSecondaryContainer = colors.goldAccent,
            error = colors.danger,
        )
    }

    CompositionLocalProvider(
        LocalLayoutDirection provides LayoutDirection.Rtl,
        LocalSadiqColors provides colors,
    ) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = SadiqTypography,
            shapes = SadiqShapes,
            content = content,
        )
    }
}
