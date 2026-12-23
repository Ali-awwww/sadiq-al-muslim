package com.sadiqalmuslim.ui.components

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.OpenInFull
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.BookmarkBorder
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sadiqalmuslim.data.local.QuranStudyRepository
import com.sadiqalmuslim.data.model.AppSettings
import com.sadiqalmuslim.data.model.AyahNote
import com.sadiqalmuslim.data.model.AyahStudyBundle
import com.sadiqalmuslim.data.model.BookmarkItem
import com.sadiqalmuslim.data.model.PageAyahSummary
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.StudyTab
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.ShareHelper
import com.sadiqalmuslim.data.util.StudyTextFormatter
import com.sadiqalmuslim.data.util.resolveQuranFont
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import com.sadiqalmuslim.ui.theme.UiSansFontFamily
import kotlinx.coroutines.launch

private val TASHKEEL_DISPLAY_REGEX = Regex("""[\u064B-\u065F\u0670\u06D6-\u06ED]""")

private fun stripDisplayTashkeel(name: String): String =
    TASHKEEL_DISPLAY_REGEX.replace(name, "").trim()

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AyahStudySheet(
    initialSurah: Int,
    initialAyah: Int,
    initialTab: StudyTab = StudyTab.TAFSIR,
    meta: QuranMeta?,
    settings: AppSettings,
    bookmarks: List<BookmarkItem>,
    ayahNotes: List<AyahNote> = emptyList(),
    studyRepo: QuranStudyRepository,
    api: QuranApiClient,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onToggleBookmark: (BookmarkItem) -> Unit,
    onToggleFavoriteAyah: ((surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String) -> Unit)? = null,
    onSaveAyahNote: ((surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String, note: String) -> Unit)? = null,
    onJumpToPage: ((Int) -> Unit)? = null,
    onPlayAyahSample: (globalAyah: Int, surahName: String, ayahInSurah: Int) -> Unit,
    onExpandToFull: (surah: Int, ayah: Int, tab: StudyTab) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val palette = rememberStudyPalette(colors.isDark)
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val fontSpec = remember(settings.quranFontId) { resolveQuranFont(settings.quranFontId) }

    var surahNumber by remember(initialSurah, initialAyah) { mutableIntStateOf(initialSurah) }
    var ayahNumber by remember(initialSurah, initialAyah) { mutableIntStateOf(initialAyah) }
    var activeTab by remember { mutableStateOf(initialTab) }

    var bundle by remember { mutableStateOf<AyahStudyBundle?>(null) }
    var loading by remember { mutableStateOf(true) }
    var loadError by remember { mutableStateOf<String?>(null) }
    var exploredRoot by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(surahNumber, ayahNumber) {
        loading = true
        loadError = null
        runCatching { studyRepo.getAyahBundle(surahNumber, ayahNumber) }
            .onSuccess { res ->
                if (res != null) bundle = res
                else loadError = "تعذر العثور على بيانات هذه الآية."
            }
            .onFailure { loadError = ArabicUtils.userErrorMessage(it, "تعذر فتح قاعدة البيانات المحلية.") }
        loading = false
    }

    val rawSurahName = remember(surahNumber, meta) {
        meta?.surahs?.references?.firstOrNull { it.number == surahNumber }?.name
            ?.let { ArabicUtils.cleanSurahName(it) } ?: "سورة ${ArabicUtils.toArabicDigits(surahNumber)}"
    }
    val surahDisplayName = remember(rawSurahName) { stripDisplayTashkeel(rawSurahName) }

    val bookmarkId = "$surahNumber:$ayahNumber"
    val isBookmarked = bookmarks.any { it.id == bookmarkId }
    val activeNoteRecord = remember(ayahNotes, surahNumber, ayahNumber) {
        ayahNotes.firstOrNull { it.surah == surahNumber && it.ayah == ayahNumber }
    }
    val isFavorite = activeNoteRecord?.isFavorite == true
    val availableTabs = remember(bundle) {
        bundle?.let { StudyTextFormatter.availableTabs(it) } ?: emptySet()
    }
    val scrollState = rememberScrollState()

    LaunchedEffect(activeTab, surahNumber, ayahNumber) {
        scrollState.scrollTo(0)
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = palette.sheetBg,
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        dragHandle = null,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.91f),
        ) {
            // Soft sage header wash wrapping drag handle, balanced title, and underline tabs
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(palette.headerWash, palette.sheetBg),
                        ),
                    ),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                // Drag handle
                Box(
                    modifier = Modifier
                        .padding(top = 10.dp, bottom = 6.dp)
                        .width(38.dp)
                        .height(4.dp)
                        .clip(RoundedCornerShape(50))
                        .background(palette.subtleDivider),
                )

                // Mathematically centered header: Close | Title + meta pill | Expand
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                ) {
                    Surface(
                        shape = CircleShape,
                        color = palette.sheetBg,
                        border = BorderStroke(1.dp, palette.subtleDivider),
                        shadowElevation = if (colors.isDark) 0.dp else 1.dp,
                        modifier = Modifier.align(Alignment.CenterStart),
                    ) {
                        IconButton(
                            onClick = onDismiss,
                            modifier = Modifier.testTag("study_close_sheet"),
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Close,
                                contentDescription = "إغلاق",
                                tint = palette.inkStrong,
                                modifier = Modifier.size(19.dp),
                            )
                        }
                    }

                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier
                            .align(Alignment.Center)
                            .padding(horizontal = 60.dp),
                    ) {
                        Text(
                            text = "سورة $surahDisplayName",
                            fontFamily = UiSansFontFamily,
                            fontSize = 19.sp,
                            lineHeight = 25.sp,
                            fontWeight = FontWeight.Bold,
                            color = palette.inkStrong,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                        Spacer(Modifier.height(3.dp))
                        val metaLine = buildString {
                            append("الآية ${ArabicUtils.toArabicDigits(ayahNumber)}")
                            bundle?.let { b ->
                                append("  •  صفحة ${ArabicUtils.toArabicDigits(b.page)}")
                                append("  •  الجزء ${ArabicUtils.toArabicDigits(b.juz)}")
                            }
                        }
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = palette.accentGoldSoft,
                        ) {
                            Text(
                                text = metaLine,
                                fontFamily = UiSansFontFamily,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Medium,
                                color = palette.accentGoldInk,
                                maxLines = 1,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 2.dp),
                            )
                        }
                    }

                    Surface(
                        shape = CircleShape,
                        color = palette.accentEmeraldSoft,
                        border = BorderStroke(1.dp, palette.ayahBorder),
                        modifier = Modifier.align(Alignment.CenterEnd),
                    ) {
                        IconButton(
                            onClick = {
                                onDismiss()
                                onExpandToFull(surahNumber, ayahNumber, activeTab)
                            },
                            modifier = Modifier.testTag("study_expand_full"),
                        ) {
                            Icon(
                                imageVector = Icons.Filled.OpenInFull,
                                contentDescription = "توسيع للشاشة الكاملة",
                                tint = palette.accentEmerald,
                                modifier = Modifier.size(18.dp),
                            )
                        }
                    }
                }

                Spacer(Modifier.height(6.dp))

                AyahStudyTabBar(
                    selectedTab = activeTab,
                    availableTabs = availableTabs,
                    onSelect = { activeTab = it },
                    contentPadding = PaddingValues(horizontal = 16.dp),
                )
            }

            HorizontalDivider(color = palette.subtleDivider, thickness = 1.dp)

            // Generous main reading body
            when {
                loading -> Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    contentAlignment = Alignment.Center,
                ) {
                    CircularProgressIndicator(
                        color = palette.accentEmerald,
                        strokeWidth = 2.5.dp,
                        modifier = Modifier.size(30.dp),
                    )
                }
                loadError != null -> Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .padding(24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = loadError!!,
                        fontFamily = UiSansFontFamily,
                        fontWeight = FontWeight.Medium,
                        color = colors.danger,
                        textAlign = TextAlign.Center,
                    )
                }
                bundle != null -> {
                    val b = bundle!!
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .verticalScroll(scrollState)
                            .padding(horizontal = 18.dp, vertical = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) {
                        if (activeTab != StudyTab.TAJWEED) {
                            CleanAyahShowcase(
                                ayahText = ArabicUtils.stripLeadingBasmala(b.text, b.surah, b.ayah),
                                ayahNumber = b.ayah,
                                fontFamily = fontSpec.fontFamily,
                                fontSizeScale = fontSpec.sizeScale,
                                palette = palette,
                            )
                        }

                        AnimatedContent(
                            targetState = activeTab,
                            transitionSpec = {
                                fadeIn(animationSpec = tween(170)) togetherWith
                                    fadeOut(animationSpec = tween(120))
                            },
                            label = "cleanStudyTabTransition",
                        ) { targetTab ->
                            AyahStudyTabBody(
                                tab = targetTab,
                                bundle = b,
                                settings = settings,
                                api = api,
                                onUpdateSettings = onUpdateSettings,
                                onExploreRoot = { exploredRoot = it },
                            )
                        }

                        if (onSaveAyahNote != null) {
                            HorizontalDivider(color = palette.subtleDivider, thickness = 1.dp)
                            AyahPersonalNoteCard(
                                surah = b.surah,
                                ayah = b.ayah,
                                savedNote = activeNoteRecord?.note.orEmpty(),
                                onSaveNote = { text ->
                                    onSaveAyahNote(b.surah, b.ayah, b.page, rawSurahName, b.text, text)
                                },
                            )
                        }

                        Spacer(Modifier.height(4.dp))
                    }
                }
            }

            // Crisp, balanced bottom action & navigation dock
            Surface(
                color = palette.dockBg,
                shadowElevation = if (colors.isDark) 0.dp else 6.dp,
                border = BorderStroke(1.dp, palette.subtleDivider),
                modifier = Modifier
                    .fillMaxWidth()
                    .windowInsetsPadding(WindowInsets.navigationBars),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Surface(
                        shape = CircleShape,
                        color = palette.accentEmeraldSoft,
                    ) {
                        IconButton(
                            onClick = {
                                scope.launch {
                                    studyRepo.getAdjacentAyah(surahNumber, ayahNumber, -1)?.let { (s, a) ->
                                        surahNumber = s
                                        ayahNumber = a
                                    }
                                }
                            },
                            modifier = Modifier.testTag("study_prev_ayah"),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                                contentDescription = "الآية السابقة",
                                tint = palette.accentEmerald,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = palette.accentEmerald,
                        ) {
                            IconButton(
                                onClick = {
                                    bundle?.let { b -> onPlayAyahSample(b.globalAyah, rawSurahName, b.ayah) }
                                },
                                enabled = bundle != null,
                                modifier = Modifier.testTag("study_listen_ayah"),
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Headphones,
                                    contentDescription = "الاستماع للآية",
                                    tint = palette.onEmerald,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }

                        IconButton(
                            onClick = {
                                bundle?.let { b ->
                                    onToggleBookmark(
                                        BookmarkItem(
                                            id = bookmarkId,
                                            type = "ayah",
                                            page = b.page,
                                            surahNumber = b.surah,
                                            surahName = rawSurahName,
                                            ayahNumber = b.ayah,
                                            ayahText = b.text,
                                        )
                                    )
                                }
                            },
                            enabled = bundle != null,
                            modifier = Modifier.testTag("study_bookmark_ayah"),
                        ) {
                            Icon(
                                imageVector = if (isBookmarked) Icons.Filled.Bookmark else Icons.Outlined.BookmarkBorder,
                                contentDescription = if (isBookmarked) "إزالة العلامة" else "حفظ علامة",
                                tint = if (isBookmarked) palette.accentGold else palette.inkMuted,
                                modifier = Modifier.size(22.dp),
                            )
                        }

                        if (onToggleFavoriteAyah != null) {
                            IconButton(
                                onClick = {
                                    bundle?.let { b ->
                                        onToggleFavoriteAyah(b.surah, b.ayah, b.page, rawSurahName, b.text)
                                    }
                                },
                                enabled = bundle != null,
                                modifier = Modifier.testTag("study_favorite_ayah"),
                            ) {
                                Icon(
                                    imageVector = if (isFavorite) Icons.Filled.Star else Icons.Outlined.StarOutline,
                                    contentDescription = if (isFavorite) "إزالة من المفضلة" else "إضافة للمفضلة",
                                    tint = if (isFavorite) palette.accentGold else palette.inkMuted,
                                    modifier = Modifier.size(22.dp),
                                )
                            }
                        }

                        IconButton(
                            onClick = {
                                bundle?.let { b ->
                                    scope.launch {
                                        ShareHelper.shareAyahAsImage(context, b.text, rawSurahName, b.ayah, colors.isDark)
                                    }
                                }
                            },
                            enabled = bundle != null,
                            modifier = Modifier.testTag("study_share_ayah"),
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Share,
                                contentDescription = "مشاركة الآية",
                                tint = palette.inkMuted,
                                modifier = Modifier.size(20.dp),
                            )
                        }
                    }

                    Surface(
                        shape = CircleShape,
                        color = palette.accentEmeraldSoft,
                    ) {
                        IconButton(
                            onClick = {
                                scope.launch {
                                    studyRepo.getAdjacentAyah(surahNumber, ayahNumber, 1)?.let { (s, a) ->
                                        surahNumber = s
                                        ayahNumber = a
                                    }
                                }
                            },
                            modifier = Modifier.testTag("study_next_ayah"),
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                                contentDescription = "الآية التالية",
                                tint = palette.accentEmerald,
                                modifier = Modifier.size(22.dp),
                            )
                        }
                    }
                }
            }
        }
    }

    exploredRoot?.let { root ->
        RootExplorerSheet(
            root = root,
            meta = meta,
            quranFontId = settings.quranFontId,
            studyRepo = studyRepo,
            onJumpToPage = { page ->
                exploredRoot = null
                onDismiss()
                onJumpToPage?.invoke(page)
            },
            onStudyAyah = { s, a ->
                exploredRoot = null
                surahNumber = s
                ayahNumber = a
            },
            onDismiss = { exploredRoot = null },
        )
    }
}

@Composable
private fun CleanAyahShowcase(
    ayahText: String,
    ayahNumber: Int,
    fontFamily: FontFamily?,
    fontSizeScale: Float,
    palette: StudyPalette,
) {
    val arabicNum = remember(ayahNumber) { ArabicUtils.toArabicDigits(ayahNumber) }
    val annotated = remember(ayahText, arabicNum) {
        buildAnnotatedString {
            append(ayahText)
            append("  ")
            appendInlineContent("ayah_num", arabicNum)
        }
    }
    val inlineContent = remember(arabicNum, palette) {
        mapOf(
            "ayah_num" to InlineTextContent(
                placeholder = Placeholder(
                    width = 30.sp,
                    height = 30.sp,
                    placeholderVerticalAlign = PlaceholderVerticalAlign.Center,
                ),
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Surface(
                        shape = CircleShape,
                        color = palette.accentGoldSoft,
                        border = BorderStroke(1.3.dp, palette.accentGold),
                        modifier = Modifier.size(27.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = arabicNum,
                                fontFamily = UiSansFontFamily,
                                fontWeight = FontWeight.Bold,
                                fontSize = if (arabicNum.length >= 3) 9.sp else 11.5.sp,
                                color = palette.accentGoldInk,
                                maxLines = 1,
                            )
                        }
                    }
                }
            },
        )
    }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = palette.ayahSurface,
        border = BorderStroke(1.dp, palette.ayahBorder),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Text(
            text = annotated,
            inlineContent = inlineContent,
            fontFamily = fontFamily,
            fontSize = (23f * fontSizeScale).sp,
            lineHeight = (46f * fontSizeScale).sp,
            color = palette.inkStrong,
            textAlign = TextAlign.Center,
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 20.dp),
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PageAyahPickerSheet(
    pageNumber: Int,
    meta: QuranMeta?,
    quranFontId: String,
    studyRepo: QuranStudyRepository,
    onSelectAyah: (surah: Int, ayah: Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val palette = rememberStudyPalette(colors.isDark)
    val fontSpec = remember(quranFontId) { resolveQuranFont(quranFontId) }
    var ayahs by remember(pageNumber) { mutableStateOf<List<PageAyahSummary>>(emptyList()) }
    var loading by remember(pageNumber) { mutableStateOf(true) }
    var error by remember(pageNumber) { mutableStateOf<String?>(null) }

    LaunchedEffect(pageNumber) {
        loading = true
        error = null
        runCatching { studyRepo.getAyahsForPage(pageNumber) }
            .onSuccess { ayahs = it }
            .onFailure { error = ArabicUtils.userErrorMessage(it, "تعذر تحميل آيات الصفحة.") }
        loading = false
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = palette.sheetBg,
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        dragHandle = null,
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(palette.headerWash, palette.sheetBg),
                        ),
                    )
                    .padding(horizontal = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Box(
                    modifier = Modifier
                        .padding(top = 10.dp, bottom = 6.dp)
                        .width(38.dp)
                        .height(4.dp)
                        .clip(RoundedCornerShape(50))
                        .background(palette.subtleDivider),
                )
                Box(modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
                    Surface(
                        shape = CircleShape,
                        color = palette.sheetBg,
                        border = BorderStroke(1.dp, palette.subtleDivider),
                        modifier = Modifier.align(Alignment.CenterStart),
                    ) {
                        IconButton(onClick = onDismiss) {
                            Icon(Icons.Filled.Close, contentDescription = "إغلاق", tint = palette.inkStrong, modifier = Modifier.size(19.dp))
                        }
                    }
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        modifier = Modifier.align(Alignment.Center),
                    ) {
                        Text(
                            text = "آيات الصفحة ${ArabicUtils.toArabicDigits(pageNumber)}",
                            fontFamily = UiSansFontFamily,
                            fontWeight = FontWeight.Bold,
                            fontSize = 18.sp,
                            color = palette.inkStrong,
                        )
                        if (ayahs.isNotEmpty()) {
                            Text(
                                text = "اختر آية لعرض تفسيرها · ${ArabicUtils.toArabicDigits(ayahs.size)} آية",
                                fontFamily = UiSansFontFamily,
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Medium,
                                color = palette.inkMuted,
                            )
                        }
                    }
                }
                Spacer(Modifier.height(6.dp))
            }
            HorizontalDivider(color = palette.subtleDivider)

            when {
                loading -> Box(Modifier.fillMaxWidth().padding(36.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = palette.accentEmerald, strokeWidth = 2.5.dp, modifier = Modifier.size(28.dp))
                }
                error != null -> Text(error!!, color = colors.danger, modifier = Modifier.padding(20.dp))
                else -> LazyColumn(
                    modifier = Modifier.fillMaxWidth().height(440.dp),
                    contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 12.dp, bottom = 28.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(ayahs, key = { "${it.surah}:${it.ayah}" }) { item ->
                        val sName = meta?.surahs?.references?.firstOrNull { it.number == item.surah }?.name
                            ?.let { stripDisplayTashkeel(ArabicUtils.cleanSurahName(it)) }
                            ?: "سورة ${ArabicUtils.toArabicDigits(item.surah)}"
                        Surface(
                            onClick = { onSelectAyah(item.surah, item.ayah) },
                            shape = RoundedCornerShape(16.dp),
                            color = palette.ayahSurface,
                            border = BorderStroke(1.dp, palette.ayahBorder),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("page_ayah_item_${item.surah}_${item.ayah}"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = palette.accentGoldSoft,
                                    border = BorderStroke(1.2.dp, palette.accentGold),
                                    modifier = Modifier.size(34.dp),
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Text(
                                            text = ArabicUtils.toArabicDigits(item.ayah),
                                            fontFamily = UiSansFontFamily,
                                            fontWeight = FontWeight.Bold,
                                            fontSize = 12.sp,
                                            color = palette.accentGoldInk,
                                        )
                                    }
                                }
                                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = "سورة $sName",
                                        fontFamily = UiSansFontFamily,
                                        fontWeight = FontWeight.SemiBold,
                                        fontSize = 12.sp,
                                        color = palette.accentEmerald,
                                    )
                                    Text(
                                        text = item.text,
                                        fontFamily = fontSpec.fontFamily,
                                        fontSize = 18.sp,
                                        lineHeight = 32.sp,
                                        color = palette.inkStrong,
                                        maxLines = 2,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                                    contentDescription = null,
                                    tint = palette.accentEmerald,
                                    modifier = Modifier.size(20.dp),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
