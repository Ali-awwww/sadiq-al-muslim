package com.sadiqalmuslim.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Info
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sadiqalmuslim.data.model.AppSettings
import com.sadiqalmuslim.data.model.AyahStudyBundle
import com.sadiqalmuslim.data.model.OfflineTafsirBook
import com.sadiqalmuslim.data.model.StudyTab
import com.sadiqalmuslim.data.model.TAFSIR_BOOKS
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.StudyTextFormatter
import com.sadiqalmuslim.data.util.TAJWEED_LEGEND
import com.sadiqalmuslim.data.util.TafsirFormatter
import com.sadiqalmuslim.data.util.TajweedTokenizer
import com.sadiqalmuslim.data.util.resolveQuranFont
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import com.sadiqalmuslim.ui.theme.UiSansFontFamily
import kotlinx.coroutines.delay

@Immutable
data class StudyPalette(
    val sheetBg: Color,
    val headerWash: Color,
    val dockBg: Color,
    val ayahSurface: Color,
    val ayahBorder: Color,
    val cardSurface: Color,
    val segmentedTrack: Color,
    val subtleDivider: Color,
    val accentEmerald: Color,
    val accentEmeraldSoft: Color,
    val onEmerald: Color,
    val accentGold: Color,
    val accentGoldInk: Color,
    val accentGoldSoft: Color,
    val inkStrong: Color,
    val inkBody: Color,
    val inkMuted: Color,
    val quoteInk: Color,
)

private val LightStudyPalette = StudyPalette(
    sheetBg = Color(0xFFFFFFFF),
    headerWash = Color(0xFFEBF3EE),
    dockBg = Color(0xFFF7FAF8),
    ayahSurface = Color(0xFFF3F8F5),
    ayahBorder = Color(0xFFD2E1D8),
    cardSurface = Color(0xFFF4F7F5),
    segmentedTrack = Color(0xFFEDF2EF),
    subtleDivider = Color(0xFFD9E3DD),
    accentEmerald = Color(0xFF14533C),
    accentEmeraldSoft = Color(0xFFE0ECE5),
    onEmerald = Color(0xFFFFFFFF),
    accentGold = Color(0xFFB58624),
    accentGoldInk = Color(0xFF8C6310),
    accentGoldSoft = Color(0xFFF6EDD4),
    inkStrong = Color(0xFF0E231B),
    inkBody = Color(0xFF212D28),
    inkMuted = Color(0xFF5D6E66),
    quoteInk = Color(0xFF835012),
)

private val DarkStudyPalette = StudyPalette(
    sheetBg = Color(0xFF121714),
    headerWash = Color(0xFF1B2620),
    dockBg = Color(0xFF171E1A),
    ayahSurface = Color(0xFF1B2520),
    ayahBorder = Color(0xFF2D3C34),
    cardSurface = Color(0xFF1A221E),
    segmentedTrack = Color(0xFF1E2822),
    subtleDivider = Color(0xFF29362F),
    accentEmerald = Color(0xFF7BC4A6),
    accentEmeraldSoft = Color(0xFF22362D),
    onEmerald = Color(0xFF0F2119),
    accentGold = Color(0xFFE0BC6B),
    accentGoldInk = Color(0xFFF0D493),
    accentGoldSoft = Color(0xFF2D2719),
    inkStrong = Color(0xFFF2F6F3),
    inkBody = Color(0xFFD6DFDA),
    inkMuted = Color(0xFF93A59C),
    quoteInk = Color(0xFFE8C87A),
)

@Composable
fun rememberStudyPalette(isDark: Boolean): StudyPalette =
    remember(isDark) { if (isDark) DarkStudyPalette else LightStudyPalette }

/**
 * Editorial underline tabs powered by real IBM Plex Sans Arabic Medium/Bold weights
 * and a crisp animated antique-gold underline indicator.
 */
@Composable
fun AyahStudyTabBar(
    selectedTab: StudyTab,
    onSelect: (StudyTab) -> Unit,
    modifier: Modifier = Modifier,
    availableTabs: Set<StudyTab> = emptySet(),
    contentPadding: PaddingValues = PaddingValues(0.dp),
) {
    val colors = LocalSadiqColors.current
    val palette = rememberStudyPalette(colors.isDark)
    val tabs = remember { StudyTab.entries }
    val listState = rememberLazyListState()

    LaunchedEffect(selectedTab) {
        val idx = tabs.indexOf(selectedTab)
        if (idx >= 0) {
            listState.animateScrollToItem(idx, scrollOffset = -80)
        }
    }

    LazyRow(
        state = listState,
        modifier = modifier.fillMaxWidth(),
        contentPadding = contentPadding,
        horizontalArrangement = Arrangement.spacedBy(20.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        itemsIndexed(tabs, key = { _, t -> t.name }) { _, tab ->
            val selected = tab == selectedTab
            val hasContent = availableTabs.isEmpty() || tab in availableTabs
            val targetColor = when {
                selected -> palette.accentEmerald
                hasContent -> palette.inkBody
                else -> palette.inkMuted.copy(alpha = 0.48f)
            }
            val textColor by animateColorAsState(
                targetValue = targetColor,
                animationSpec = tween(180),
                label = "tabInk",
            )
            val indicatorWidth by animateDpAsState(
                targetValue = if (selected) 30.dp else 0.dp,
                animationSpec = tween(220),
                label = "tabBarWidth",
            )

            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.SpaceBetween,
                modifier = Modifier
                    .defaultMinSize(minWidth = 48.dp, minHeight = 48.dp)
                    .clickable(
                        interactionSource = remember { MutableInteractionSource() },
                        indication = null,
                        onClick = { onSelect(tab) },
                    )
                    .testTag("study_tab_${tab.name.lowercase()}"),
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.padding(top = 10.dp, bottom = 10.dp),
                ) {
                    Text(
                        text = tab.shortLabel,
                        fontFamily = UiSansFontFamily,
                        fontSize = 14.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                        color = textColor,
                        maxLines = 1,
                    )
                }
                Box(
                    modifier = Modifier
                        .width(indicatorWidth)
                        .height(3.dp)
                        .clip(RoundedCornerShape(topStart = 2.dp, topEnd = 2.dp))
                        .background(palette.accentGold),
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AyahStudyTabBody(
    tab: StudyTab,
    bundle: AyahStudyBundle,
    settings: AppSettings,
    api: QuranApiClient,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onExploreRoot: ((String) -> Unit)? = null,
    fontSizeSp: Int = settings.tafsirFontSize,
    modifier: Modifier = Modifier,
) {
    val colors = LocalSadiqColors.current
    val palette = rememberStudyPalette(colors.isDark)
    val clipboard = LocalClipboardManager.current
    val fontSpec = remember(settings.quranFontId) { resolveQuranFont(settings.quranFontId) }

    var copiedLabel by remember(tab, bundle.surah, bundle.ayah) { mutableStateOf<String?>(null) }
    LaunchedEffect(copiedLabel) {
        if (copiedLabel != null) {
            delay(2000)
            copiedLabel = null
        }
    }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        AnimatedVisibility(
            visible = copiedLabel != null,
            enter = fadeIn(),
            exit = fadeOut(),
        ) {
            Surface(
                shape = RoundedCornerShape(50),
                color = palette.accentEmeraldSoft,
                border = BorderStroke(1.dp, palette.ayahBorder),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                ) {
                    Icon(Icons.Filled.Check, contentDescription = null, tint = palette.accentEmerald, modifier = Modifier.size(14.dp))
                    Text(
                        text = "تم نسخ ${copiedLabel.orEmpty()}",
                        fontFamily = UiSansFontFamily,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 12.sp,
                        color = palette.accentEmerald,
                    )
                }
            }
        }

        when (tab) {
            StudyTab.TAFSIR -> {
                var selectedOffline by remember { mutableStateOf(OfflineTafsirBook.MUYASSAR) }
                var useOnlineBook by remember { mutableStateOf(false) }
                var onlineText by remember(bundle.surah, bundle.ayah, settings.tafsirBookId, useOnlineBook) { mutableStateOf<String?>(null) }
                var onlineLoading by remember { mutableStateOf(false) }
                var onlineError by remember { mutableStateOf<String?>(null) }
                var expanded by remember(bundle.surah, bundle.ayah, selectedOffline, useOnlineBook) { mutableStateOf(false) }

                LaunchedEffect(useOnlineBook, bundle.surah, bundle.ayah, settings.tafsirBookId) {
                    if (!useOnlineBook) return@LaunchedEffect
                    onlineLoading = true
                    onlineError = null
                    runCatching { api.fetchTafsirByAyah(settings.tafsirBookId, bundle.surah, bundle.ayah) }
                        .onSuccess { onlineText = it.text }
                        .onFailure { onlineError = ArabicUtils.userErrorMessage(it, "تعذر تحميل التفسير من الإنترنت.") }
                    onlineLoading = false
                }

                // Segmented floating-pill book control (crisp modern native polish!)
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = palette.segmentedTrack,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(4.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp),
                    ) {
                        OfflineTafsirBook.entries.forEach { book ->
                            val active = !useOnlineBook && selectedOffline == book
                            SegmentedBookItem(
                                label = book.label.removePrefix("تفسير ").removePrefix("التفسير "),
                                selected = active,
                                isDark = colors.isDark,
                                palette = palette,
                                onClick = {
                                    useOnlineBook = false
                                    selectedOffline = book
                                },
                                modifier = Modifier.weight(1f),
                            )
                        }
                        SegmentedBookItem(
                            label = "أخرى",
                            selected = useOnlineBook,
                            isDark = colors.isDark,
                            palette = palette,
                            onClick = { useOnlineBook = true },
                            modifier = Modifier.weight(0.9f),
                        )
                    }
                }

                if (useOnlineBook) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        TAFSIR_BOOKS.forEach { book ->
                            val selected = settings.tafsirBookId == book.id
                            Surface(
                                onClick = { onUpdateSettings { it.copy(tafsirBookId = book.id) } },
                                shape = RoundedCornerShape(50),
                                color = if (selected) palette.accentEmeraldSoft else palette.cardSurface,
                                border = BorderStroke(1.dp, if (selected) palette.accentEmerald else palette.subtleDivider),
                                modifier = Modifier.defaultMinSize(minHeight = 48.dp),
                            ) {
                                Box(
                                    contentAlignment = Alignment.Center,
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                ) {
                                    Text(
                                        text = book.name,
                                        fontFamily = UiSansFontFamily,
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                        fontSize = 12.5.sp,
                                        color = if (selected) palette.accentEmerald else palette.inkBody,
                                    )
                                }
                            }
                        }
                    }
                }

                val offlineText = when (selectedOffline) {
                    OfflineTafsirBook.MUYASSAR -> bundle.muyassar
                    OfflineTafsirBook.JALALAYN -> bundle.jalalayn
                    OfflineTafsirBook.MUKHTASAR -> bundle.mukhtasar
                }
                val activeTitle = if (useOnlineBook) {
                    TAFSIR_BOOKS.firstOrNull { it.id == settings.tafsirBookId }?.name ?: "تفسير"
                } else selectedOffline.label
                val activeSubtitle = if (useOnlineBook) "عبر الإنترنت" else selectedOffline.subtitle
                val copyCandidate = if (useOnlineBook) onlineText else offlineText

                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                            Text(
                                text = activeTitle,
                                fontFamily = UiSansFontFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.5.sp,
                                color = palette.accentEmerald,
                            )
                            Text(
                                text = activeSubtitle,
                                fontFamily = UiSansFontFamily,
                                fontWeight = FontWeight.Normal,
                                fontSize = 11.5.sp,
                                color = palette.inkMuted,
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                        ) {
                            // Sleek capsule font stepper showing real numeric size
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = palette.cardSurface,
                                border = BorderStroke(1.dp, palette.subtleDivider),
                            ) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = {
                                            onUpdateSettings { it.copy(tafsirFontSize = (it.tafsirFontSize - 1).coerceAtLeast(13)) }
                                        },
                                        enabled = fontSizeSp > 13,
                                        modifier = Modifier.testTag("study_font_decrease"),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Remove,
                                            contentDescription = "تصغير الخط",
                                            tint = if (fontSizeSp > 13) palette.inkStrong else palette.inkMuted.copy(alpha = 0.35f),
                                            modifier = Modifier.size(16.dp),
                                        )
                                    }
                                    Text(
                                        text = ArabicUtils.toArabicDigits(fontSizeSp),
                                        fontFamily = UiSansFontFamily,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 12.sp,
                                        color = palette.inkStrong,
                                    )
                                    IconButton(
                                        onClick = {
                                            onUpdateSettings { it.copy(tafsirFontSize = (it.tafsirFontSize + 1).coerceAtMost(24)) }
                                        },
                                        enabled = fontSizeSp < 24,
                                        modifier = Modifier.testTag("study_font_increase"),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Add,
                                            contentDescription = "تكبير الخط",
                                            tint = if (fontSizeSp < 24) palette.inkStrong else palette.inkMuted.copy(alpha = 0.35f),
                                            modifier = Modifier.size(16.dp),
                                        )
                                    }
                                }
                            }

                            if (!copyCandidate.isNullOrBlank()) {
                                Surface(
                                    shape = CircleShape,
                                    color = palette.cardSurface,
                                    border = BorderStroke(1.dp, palette.subtleDivider),
                                ) {
                                    IconButton(
                                        onClick = {
                                            clipboard.setText(AnnotatedString(TafsirFormatter.toPlainText(copyCandidate)))
                                            copiedLabel = "التفسير"
                                        },
                                        modifier = Modifier.testTag("copy_tafsir_button"),
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.ContentCopy,
                                            contentDescription = "نسخ التفسير",
                                            tint = palette.inkStrong,
                                            modifier = Modifier.size(17.dp),
                                        )
                                    }
                                }
                            }
                        }
                    }

                    Spacer(Modifier.height(12.dp))
                    HorizontalDivider(color = palette.subtleDivider, thickness = 1.dp)
                    Spacer(Modifier.height(14.dp))

                    when {
                        useOnlineBook && onlineLoading -> Box(
                            Modifier.fillMaxWidth().padding(28.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            CircularProgressIndicator(
                                color = palette.accentEmerald,
                                strokeWidth = 2.5.dp,
                                modifier = Modifier.size(26.dp),
                            )
                        }
                        useOnlineBook && onlineError != null -> EmptyStudyNotice(
                            title = "تعذر الاتصال",
                            message = onlineError!!,
                            palette = palette,
                        )
                        else -> {
                            val raw = (if (useOnlineBook) onlineText else offlineText).orEmpty()
                            if (raw.isBlank()) {
                                EmptyStudyNotice(
                                    title = "لا يتوفر نص لهذه الآية",
                                    message = if (!useOnlineBook && selectedOffline == OfflineTafsirBook.MUKHTASAR)
                                        "المختصر مدمج على مستوى ملخّص بداية كل صفحة. اختر الميسر أو الجلالين لهذه الآية."
                                    else "لا يتوفر نص لهذه الآية في الكتاب المختار حالياً.",
                                    palette = palette,
                                )
                            } else {
                                val annotated = remember(raw, palette.quoteInk, colors.hadithText, fontSpec.fontFamily) {
                                    TafsirFormatter.toAnnotatedString(
                                        rawText = raw,
                                        quoteColor = palette.quoteInk,
                                        hadithColor = colors.hadithText,
                                        quranFontFamily = fontSpec.fontFamily,
                                    )
                                }
                                val isLong = annotated.length > 760
                                val shown = remember(annotated, expanded, isLong) {
                                    if (isLong && !expanded) {
                                        StudyTextFormatter.truncateAtWordBoundary(annotated, 760)
                                    } else annotated
                                }
                                Text(
                                    text = shown,
                                    fontFamily = UiSansFontFamily,
                                    fontWeight = FontWeight.Normal,
                                    fontSize = fontSizeSp.sp,
                                    lineHeight = (fontSizeSp * 1.9f).sp,
                                    color = palette.inkBody,
                                    textAlign = TextAlign.Justify,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                if (isLong) {
                                    Spacer(Modifier.height(10.dp))
                                    Surface(
                                        onClick = { expanded = !expanded },
                                        shape = RoundedCornerShape(50),
                                        color = palette.accentEmeraldSoft,
                                        border = BorderStroke(1.dp, palette.ayahBorder),
                                        modifier = Modifier.defaultMinSize(minHeight = 48.dp),
                                    ) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                                        ) {
                                            Text(
                                                text = if (expanded) "عرض أقل" else "قراءة التفسير كاملاً",
                                                fontFamily = UiSansFontFamily,
                                                fontWeight = FontWeight.SemiBold,
                                                fontSize = 13.sp,
                                                color = palette.accentEmerald,
                                            )
                                            Icon(
                                                imageVector = if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                                                contentDescription = null,
                                                tint = palette.accentEmerald,
                                                modifier = Modifier.size(18.dp),
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            StudyTab.IRAB -> {
                var selectedWordIdx by remember(bundle.surah, bundle.ayah) { mutableIntStateOf(0) }
                if (bundle.morphology.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        MinimalSectionTitle(
                            title = "التحليل الصرفي كلمةً بكلمة",
                            subtitle = "اضغط على أي كلمة لعرض جذرها وإعرابها",
                            palette = palette,
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            bundle.morphology.forEachIndexed { idx, word ->
                                val isSelected = idx == selectedWordIdx
                                Surface(
                                    onClick = { selectedWordIdx = idx },
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (isSelected) palette.accentEmerald else palette.cardSurface,
                                    border = BorderStroke(1.dp, if (isSelected) palette.accentEmerald else palette.subtleDivider),
                                    modifier = Modifier.defaultMinSize(minHeight = 48.dp),
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                                    ) {
                                        Text(
                                            text = word.w,
                                            fontFamily = fontSpec.fontFamily,
                                            fontSize = 19.sp,
                                            color = if (isSelected) palette.onEmerald else palette.inkStrong,
                                        )
                                    }
                                }
                            }
                        }

                        val activeWord = bundle.morphology.getOrNull(selectedWordIdx)
                        if (activeWord != null) {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = palette.ayahSurface,
                                border = BorderStroke(1.dp, palette.ayahBorder),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp),
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(
                                            text = activeWord.w,
                                            fontFamily = fontSpec.fontFamily,
                                            fontSize = 25.sp,
                                            color = palette.accentEmerald,
                                        )
                                        if (!activeWord.t.isNullOrBlank()) {
                                            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                                                Text(
                                                    text = activeWord.t,
                                                    fontFamily = UiSansFontFamily,
                                                    fontWeight = FontWeight.Medium,
                                                    fontSize = 12.sp,
                                                    color = palette.inkMuted,
                                                )
                                            }
                                        }
                                    }
                                    HorizontalDivider(color = palette.subtleDivider)

                                    activeWord.s.forEachIndexed { segIdx, seg ->
                                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                                            FlowRow(
                                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                verticalArrangement = Arrangement.spacedBy(6.dp),
                                            ) {
                                                if (seg.f.isNotBlank()) {
                                                    Text(
                                                        text = seg.f,
                                                        fontFamily = fontSpec.fontFamily,
                                                        fontSize = 18.sp,
                                                        color = palette.inkStrong,
                                                    )
                                                }
                                                seg.p?.let { CleanTag(label = it, palette = palette, highlight = false) }
                                                seg.i?.let { CleanTag(label = it, palette = palette, highlight = true) }
                                            }
                                            if (!seg.d.isNullOrBlank()) {
                                                Text(
                                                    text = seg.d,
                                                    fontFamily = UiSansFontFamily,
                                                    fontSize = 13.5.sp,
                                                    lineHeight = 22.sp,
                                                    color = palette.inkBody,
                                                )
                                            }
                                            seg.r?.let { root ->
                                                if (onExploreRoot != null) {
                                                    Surface(
                                                        onClick = { onExploreRoot(root) },
                                                        shape = RoundedCornerShape(12.dp),
                                                        color = palette.accentEmeraldSoft,
                                                        border = BorderStroke(1.dp, palette.ayahBorder),
                                                        modifier = Modifier
                                                            .defaultMinSize(minHeight = 48.dp)
                                                            .testTag("morph_root_chip_$root"),
                                                    ) {
                                                        Row(
                                                            verticalAlignment = Alignment.CenterVertically,
                                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                                        ) {
                                                            Icon(
                                                                Icons.Filled.Search,
                                                                contentDescription = "عرض كل آيات الجذر $root",
                                                                tint = palette.accentEmerald,
                                                                modifier = Modifier.size(16.dp),
                                                            )
                                                            Text(
                                                                text = "الجذر: $root  ·  الآيات المشتركة",
                                                                fontFamily = UiSansFontFamily,
                                                                fontWeight = FontWeight.SemiBold,
                                                                fontSize = 12.5.sp,
                                                                color = palette.accentEmerald,
                                                            )
                                                            Icon(
                                                                Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                                                                contentDescription = null,
                                                                tint = palette.accentEmerald,
                                                                modifier = Modifier.size(16.dp),
                                                            )
                                                        }
                                                    }
                                                } else {
                                                    CleanTag(label = "الجذر: $root", palette = palette, highlight = false)
                                                }
                                            }
                                        }
                                        if (segIdx < activeWord.s.lastIndex) {
                                            HorizontalDivider(color = palette.subtleDivider)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (bundle.irab.isNullOrBlank()) {
                    EmptyStudyNotice(
                        title = "لا يوجد إعراب تفصيلي إضافي",
                        message = "يمكنك الاستفادة من التحليل الصرفي كلمةً بكلمة أعلاه.",
                        palette = palette,
                    )
                } else {
                    val sections = remember(bundle.irab) { StudyTextFormatter.parseIrabSections(bundle.irab) }
                    sections.forEachIndexed { idx, section ->
                        if (idx > 0 || bundle.morphology.isNotEmpty()) {
                            HorizontalDivider(color = palette.subtleDivider)
                        }
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            MinimalSectionTitle(
                                title = section.title ?: "الإعراب التفصيلي",
                                subtitle = if (idx == 0) "الجدول في إعراب القرآن الكريم" else null,
                                palette = palette,
                                goldAccent = section.title == "البلاغة" || section.title == "الفوائد",
                                trailing = if (idx == 0) {
                                    {
                                        Surface(
                                            shape = CircleShape,
                                            color = palette.cardSurface,
                                            border = BorderStroke(1.dp, palette.subtleDivider),
                                        ) {
                                            IconButton(
                                                onClick = {
                                                    clipboard.setText(AnnotatedString(bundle.irab))
                                                    copiedLabel = "الإعراب"
                                                },
                                            ) {
                                                Icon(
                                                    Icons.Filled.ContentCopy,
                                                    contentDescription = "نسخ الإعراب",
                                                    tint = palette.inkStrong,
                                                    modifier = Modifier.size(17.dp),
                                                )
                                            }
                                        }
                                    }
                                } else null,
                            )
                            val formatted = remember(section.body, palette.accentEmerald, palette.quoteInk, fontSpec.fontFamily) {
                                StudyTextFormatter.formatIrabBody(
                                    body = section.body,
                                    wordHighlightColor = palette.accentEmerald,
                                    quoteColor = palette.quoteInk,
                                    quranFontFamily = fontSpec.fontFamily,
                                )
                            }
                            Text(
                                text = formatted,
                                fontFamily = UiSansFontFamily,
                                fontSize = fontSizeSp.sp,
                                lineHeight = (fontSizeSp * 1.9f).sp,
                                color = palette.inkBody,
                                textAlign = TextAlign.Justify,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
            }

            StudyTab.MEANINGS -> {
                if (bundle.meanings.isEmpty()) {
                    EmptyStudyNotice(
                        title = "ألفاظ الآية واضحة وميسّرة",
                        message = "لا توجد لهذه الآية مفردات غريبة مسجّلة في المعجم.",
                        palette = palette,
                    )
                } else {
                    val bookName = bundle.meanings.firstNotNullOfOrNull { it.b } ?: "غريب القرآن"
                    MinimalSectionTitle(
                        title = "معاني المفردات",
                        subtitle = "$bookName  ·  ${ArabicUtils.toArabicDigits(bundle.meanings.size)} مفردات",
                        palette = palette,
                    )
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        bundle.meanings.forEach { entry ->
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = palette.cardSurface,
                                border = BorderStroke(1.dp, palette.subtleDivider),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(
                                    modifier = Modifier.padding(16.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    Text(
                                        text = entry.w,
                                        fontFamily = fontSpec.fontFamily,
                                        fontSize = 21.sp,
                                        color = palette.accentEmerald,
                                    )
                                    Text(
                                        text = entry.m,
                                        fontFamily = UiSansFontFamily,
                                        fontSize = fontSizeSp.sp,
                                        lineHeight = (fontSizeSp * 1.85f).sp,
                                        color = palette.inkBody,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            StudyTab.ASBAB -> {
                if (bundle.asbab.isNullOrBlank()) {
                    EmptyStudyNotice(
                        title = "لا يوجد سبب نزول خاص موثّق",
                        message = "لم يرد لهذه الآية سبب نزول خاص في كتب الواحدي والمحرر المدمجة.",
                        palette = palette,
                    )
                } else {
                    val sections = remember(bundle.asbab) { StudyTextFormatter.parseAsbabSections(bundle.asbab) }
                    sections.forEachIndexed { idx, section ->
                        if (idx > 0) HorizontalDivider(color = palette.subtleDivider)
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            MinimalSectionTitle(
                                title = section.title ?: "أسباب النزول والسياق",
                                subtitle = "رواية تاريخية موثّقة",
                                palette = palette,
                                goldAccent = true,
                                trailing = {
                                    Surface(
                                        shape = CircleShape,
                                        color = palette.cardSurface,
                                        border = BorderStroke(1.dp, palette.subtleDivider),
                                    ) {
                                        IconButton(
                                            onClick = {
                                                clipboard.setText(AnnotatedString(section.body))
                                                copiedLabel = "أسباب النزول"
                                            },
                                        ) {
                                            Icon(
                                                Icons.Filled.ContentCopy,
                                                contentDescription = "نسخ أسباب النزول",
                                                tint = palette.inkStrong,
                                                modifier = Modifier.size(17.dp),
                                            )
                                        }
                                    }
                                },
                            )
                            val formatted = remember(section.body, palette.quoteInk, fontSpec.fontFamily) {
                                StudyTextFormatter.formatQuotedProse(
                                    body = section.body,
                                    quoteColor = palette.quoteInk,
                                    quranFontFamily = fontSpec.fontFamily,
                                )
                            }
                            Text(
                                text = formatted,
                                fontFamily = UiSansFontFamily,
                                fontSize = fontSizeSp.sp,
                                lineHeight = (fontSizeSp * 1.9f).sp,
                                color = palette.inkBody,
                                textAlign = TextAlign.Justify,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }
                }
            }

            StudyTab.TADABBUR -> {
                if (bundle.topics.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        MinimalSectionTitle(
                            title = "موضوعات الآية",
                            subtitle = null,
                            palette = palette,
                            goldAccent = true,
                        )
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            bundle.topics.forEach { topic ->
                                Surface(
                                    shape = RoundedCornerShape(50),
                                    color = palette.accentGoldSoft,
                                    border = BorderStroke(1.dp, palette.accentGold.copy(alpha = 0.4f)),
                                ) {
                                    Text(
                                        text = topic,
                                        fontFamily = UiSansFontFamily,
                                        fontWeight = FontWeight.Medium,
                                        fontSize = 12.5.sp,
                                        color = palette.accentGoldInk,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                                    )
                                }
                            }
                        }
                    }
                }

                if (bundle.notes.isEmpty() && bundle.topics.isEmpty()) {
                    EmptyStudyNotice(
                        title = "لا توجد وقفات تدبرية مسجّلة",
                        message = "يمكنك إضافة خاطرتك الخاصة حول هذه الآية بالأسفل.",
                        palette = palette,
                    )
                } else {
                    bundle.notes.forEach { note ->
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = palette.cardSurface,
                            border = BorderStroke(1.dp, palette.subtleDivider),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .width(3.5.dp)
                                        .height(44.dp)
                                        .clip(RoundedCornerShape(50))
                                        .background(palette.accentGold),
                                )
                                Column(
                                    modifier = Modifier.weight(1f),
                                    verticalArrangement = Arrangement.spacedBy(6.dp),
                                ) {
                                    if (!note.c.isNullOrBlank()) {
                                        Text(
                                            text = note.c,
                                            fontFamily = UiSansFontFamily,
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 12.sp,
                                            color = palette.accentEmerald,
                                        )
                                    }
                                    val formatted = remember(note.t, palette.quoteInk, fontSpec.fontFamily) {
                                        StudyTextFormatter.formatQuotedProse(
                                            body = note.t,
                                            quoteColor = palette.quoteInk,
                                            quranFontFamily = fontSpec.fontFamily,
                                        )
                                    }
                                    Text(
                                        text = formatted,
                                        fontFamily = UiSansFontFamily,
                                        fontSize = fontSizeSp.sp,
                                        lineHeight = (fontSizeSp * 1.9f).sp,
                                        color = palette.inkBody,
                                    )
                                    if (!note.a.isNullOrBlank()) {
                                        Text(
                                            text = "— ${note.a}",
                                            fontFamily = UiSansFontFamily,
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 12.sp,
                                            color = palette.accentGoldInk,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            StudyTab.TAJWEED -> {
                val rawText = ArabicUtils.stripLeadingBasmala(bundle.text, bundle.surah, bundle.ayah)
                val annotated = remember(rawText, colors.isDark) {
                    TajweedTokenizer.toAnnotatedString(rawText, colors.isDark)
                }
                Surface(
                    shape = RoundedCornerShape(20.dp),
                    color = palette.ayahSurface,
                    border = BorderStroke(1.dp, palette.ayahBorder),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(
                        text = annotated,
                        fontFamily = fontSpec.fontFamily,
                        fontSize = (26f * fontSpec.sizeScale).sp,
                        lineHeight = (26f * fontSpec.sizeScale * fontSpec.lineHeightMultiplier).sp,
                        color = palette.inkStrong,
                        textAlign = TextAlign.Center,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp, vertical = 20.dp),
                    )
                }
                MinimalSectionTitle(
                    title = "دليل ألوان التجويد",
                    subtitle = "مرجع بصري سريع لأحكام النطق والتلاوة",
                    palette = palette,
                )
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    TAJWEED_LEGEND.forEach { item ->
                        val swatch = if (colors.isDark) item.darkColor else item.lightColor
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = palette.cardSurface,
                            border = BorderStroke(1.dp, palette.subtleDivider),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.Top,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Box(
                                    modifier = Modifier
                                        .padding(top = 5.dp)
                                        .size(12.dp)
                                        .background(swatch, CircleShape),
                                )
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = item.label,
                                        fontFamily = UiSansFontFamily,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 13.5.sp,
                                        color = swatch,
                                    )
                                    Text(
                                        text = item.description,
                                        fontFamily = UiSansFontFamily,
                                        fontSize = 12.5.sp,
                                        lineHeight = 20.sp,
                                        color = palette.inkBody,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            StudyTab.QIRAAT -> {
                if (!bundle.translationEn.isNullOrBlank()) {
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = palette.cardSurface,
                        border = BorderStroke(1.dp, palette.subtleDivider),
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp),
                        ) {
                            MinimalSectionTitle(
                                title = "الترجمة الإنجليزية",
                                subtitle = "Saheeh International",
                                palette = palette,
                                trailing = {
                                    Surface(
                                        shape = CircleShape,
                                        color = palette.sheetBg,
                                        border = BorderStroke(1.dp, palette.subtleDivider),
                                    ) {
                                        IconButton(
                                            onClick = {
                                                clipboard.setText(AnnotatedString(bundle.translationEn))
                                                copiedLabel = "الترجمة"
                                            },
                                        ) {
                                            Icon(
                                                Icons.Filled.ContentCopy,
                                                contentDescription = "نسخ الترجمة",
                                                tint = palette.inkStrong,
                                                modifier = Modifier.size(17.dp),
                                            )
                                        }
                                    }
                                },
                            )
                            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                                Text(
                                    text = bundle.translationEn,
                                    fontFamily = UiSansFontFamily,
                                    fontSize = fontSizeSp.sp,
                                    lineHeight = (fontSizeSp * 1.7f).sp,
                                    color = palette.inkBody,
                                    textAlign = TextAlign.Left,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                    }
                }

                if (bundle.qiraat.isEmpty()) {
                    EmptyStudyNotice(
                        title = "لا توجد خلافات فرشية مسجّلة",
                        message = "اتفق القرّاء العشرة في قراءة هذه الآية أو لا توجد أوجه خلافية مدوّنة لها.",
                        palette = palette,
                    )
                } else {
                    MinimalSectionTitle(
                        title = "القراءات المتواترة",
                        subtitle = "${ArabicUtils.toArabicDigits(bundle.qiraat.size)} مواضع قرآنية",
                        palette = palette,
                        goldAccent = true,
                    )
                    bundle.qiraat.forEach { group ->
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = palette.cardSurface,
                            border = BorderStroke(1.dp, palette.subtleDivider),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Column(
                                modifier = Modifier.padding(16.dp),
                                verticalArrangement = Arrangement.spacedBy(10.dp),
                            ) {
                                if (group.w.isNotBlank()) {
                                    Text(
                                        text = group.w,
                                        fontFamily = fontSpec.fontFamily,
                                        fontSize = 21.sp,
                                        color = palette.accentGoldInk,
                                    )
                                }
                                group.q.forEachIndexed { vIdx, variant ->
                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Text(
                                            text = variant.t,
                                            fontFamily = UiSansFontFamily,
                                            fontSize = fontSizeSp.sp,
                                            lineHeight = (fontSizeSp * 1.8f).sp,
                                            color = palette.inkBody,
                                        )
                                        if (variant.r.isNotBlank()) {
                                            Text(
                                                text = "الرواة: ${variant.r}",
                                                fontFamily = UiSansFontFamily,
                                                fontWeight = FontWeight.SemiBold,
                                                fontSize = 12.sp,
                                                color = palette.accentEmerald,
                                            )
                                        }
                                    }
                                    if (vIdx < group.q.lastIndex) {
                                        HorizontalDivider(color = palette.subtleDivider)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SegmentedBookItem(
    label: String,
    selected: Boolean,
    isDark: Boolean,
    palette: StudyPalette,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(11.dp),
        color = if (selected) {
            if (isDark) palette.accentEmeraldSoft else Color.White
        } else Color.Transparent,
        shadowElevation = if (selected && !isDark) 2.dp else 0.dp,
        modifier = modifier.defaultMinSize(minHeight = 42.dp),
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 9.dp),
        ) {
            Text(
                text = label,
                fontFamily = UiSansFontFamily,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                fontSize = 12.5.sp,
                color = if (selected) palette.accentEmerald else palette.inkMuted,
                maxLines = 1,
            )
        }
    }
}

@Composable
private fun MinimalSectionTitle(
    title: String,
    subtitle: String?,
    palette: StudyPalette,
    goldAccent: Boolean = false,
    trailing: (@Composable () -> Unit)? = null,
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = title,
                fontFamily = UiSansFontFamily,
                fontWeight = FontWeight.Bold,
                fontSize = 15.sp,
                color = if (goldAccent) palette.accentGoldInk else palette.accentEmerald,
            )
            if (!subtitle.isNullOrBlank()) {
                Text(
                    text = subtitle,
                    fontFamily = UiSansFontFamily,
                    fontSize = 11.5.sp,
                    color = palette.inkMuted,
                )
            }
        }
        if (trailing != null) trailing()
    }
}

@Composable
private fun CleanTag(label: String, palette: StudyPalette, highlight: Boolean) {
    Surface(
        shape = RoundedCornerShape(50),
        color = if (highlight) palette.accentEmeraldSoft else palette.sheetBg,
        border = BorderStroke(1.dp, if (highlight) palette.ayahBorder else palette.subtleDivider),
    ) {
        Text(
            text = label,
            fontFamily = UiSansFontFamily,
            fontWeight = FontWeight.Medium,
            fontSize = 11.5.sp,
            color = if (highlight) palette.accentEmerald else palette.inkBody,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
    }
}

@Composable
private fun EmptyStudyNotice(
    title: String,
    message: String,
    palette: StudyPalette,
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = palette.cardSurface,
        border = BorderStroke(1.dp, palette.subtleDivider),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(
                imageVector = Icons.Filled.Info,
                contentDescription = null,
                tint = palette.accentGold,
                modifier = Modifier.size(20.dp),
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    fontFamily = UiSansFontFamily,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 13.5.sp,
                    color = palette.inkStrong,
                )
                Text(
                    text = message,
                    fontFamily = UiSansFontFamily,
                    fontSize = 12.5.sp,
                    lineHeight = 20.sp,
                    color = palette.inkMuted,
                )
            }
        }
    }
}

@Composable
fun AyahPersonalNoteCard(
    surah: Int,
    ayah: Int,
    savedNote: String,
    onSaveNote: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val colors = LocalSadiqColors.current
    val palette = rememberStudyPalette(colors.isDark)
    var editing by remember(surah, ayah) { mutableStateOf(false) }
    var draft by remember(surah, ayah, savedNote) { mutableStateOf(savedNote) }

    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 4.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    imageVector = Icons.Filled.Edit,
                    contentDescription = null,
                    tint = palette.accentEmerald,
                    modifier = Modifier.size(16.dp),
                )
                Text(
                    text = "ملاحظتي وتدبري",
                    fontFamily = UiSansFontFamily,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    color = palette.inkStrong,
                )
            }
            if (!editing) {
                TextButton(
                    onClick = {
                        draft = savedNote
                        editing = true
                    },
                    modifier = Modifier.testTag("ayah_note_edit_button"),
                ) {
                    Text(
                        text = if (savedNote.isBlank()) "إضافة ملاحظة" else "تعديل",
                        fontFamily = UiSansFontFamily,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp,
                        color = palette.accentEmerald,
                    )
                }
            }
        }

        if (editing) {
            OutlinedTextField(
                value = draft,
                onValueChange = { draft = it },
                placeholder = { Text("اكتب خاطرتك أو فائدتك حول هذه الآية…", fontFamily = UiSansFontFamily) },
                minLines = 2,
                maxLines = 5,
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.fillMaxWidth().testTag("ayah_note_input"),
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Button(
                    onClick = {
                        onSaveNote(draft.trim())
                        editing = false
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = palette.accentEmerald,
                        contentColor = palette.onEmerald,
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.defaultMinSize(minHeight = 48.dp).testTag("ayah_note_save_button"),
                ) {
                    Icon(Icons.Filled.Save, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("حفظ", fontFamily = UiSansFontFamily, fontWeight = FontWeight.SemiBold)
                }
                TextButton(onClick = {
                    draft = savedNote
                    editing = false
                }) {
                    Text("إلغاء", fontFamily = UiSansFontFamily, color = palette.inkMuted)
                }
                if (savedNote.isNotBlank()) {
                    Spacer(Modifier.weight(1f))
                    IconButton(onClick = {
                        onSaveNote("")
                        draft = ""
                        editing = false
                    }) {
                        Icon(Icons.Filled.Delete, contentDescription = "حذف الملاحظة", tint = colors.danger)
                    }
                }
            }
        } else if (savedNote.isNotBlank()) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = palette.ayahSurface,
                border = BorderStroke(1.dp, palette.ayahBorder),
                modifier = Modifier.fillMaxWidth(),
            ) {
                Text(
                    text = savedNote,
                    fontFamily = UiSansFontFamily,
                    fontSize = 13.5.sp,
                    lineHeight = 23.sp,
                    color = palette.inkBody,
                    modifier = Modifier.padding(14.dp),
                )
            }
        } else {
            Text(
                text = "احتفظ بتأملاتك وفوائدك حول هذه الآية للعودة إليها بدون إنترنت.",
                fontFamily = UiSansFontFamily,
                fontSize = 12.5.sp,
                color = palette.inkMuted,
            )
        }
    }
}
