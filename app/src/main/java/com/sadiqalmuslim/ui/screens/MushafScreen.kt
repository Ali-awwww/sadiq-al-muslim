package com.sadiqalmuslim.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoStories
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.BookmarkBorder
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.TextFields
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material.icons.filled.ZoomOut
import androidx.compose.material.icons.filled.ZoomOutMap
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.graphics.ColorMatrix
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import coil.request.ImageRequest
import coil.size.Size as CoilSize
import com.sadiqalmuslim.data.model.AppSettings
import com.sadiqalmuslim.data.model.Ayah
import com.sadiqalmuslim.data.model.AyahNote
import com.sadiqalmuslim.data.model.BookmarkItem
import com.sadiqalmuslim.data.model.MushafPageData
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.model.ThemeMode
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.AyahHitRegion
import com.sadiqalmuslim.data.util.MushafAyahRegionParser
import com.sadiqalmuslim.data.util.MushafPageRegions
import com.sadiqalmuslim.data.util.QURAN_FONTS
import com.sadiqalmuslim.data.util.ShareHelper
import com.sadiqalmuslim.data.util.SvgViewBox
import com.sadiqalmuslim.data.util.resolveQuranFont
import com.sadiqalmuslim.data.local.QuranStudyRepository
import com.sadiqalmuslim.data.model.StudyTab
import com.sadiqalmuslim.ui.components.AyahStudySheet
import com.sadiqalmuslim.ui.components.PageAyahPickerSheet
import com.sadiqalmuslim.ui.components.buildUnifiedAyahHighlightPaths
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import kotlin.math.min
import kotlin.math.roundToInt

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun MushafScreen(
    currentPage: Int,
    meta: QuranMeta?,
    reciters: List<Reciter>,
    settings: AppSettings,
    pageZoom: Int,
    bookmarks: List<BookmarkItem>,
    ayahNotes: List<AyahNote> = emptyList(),
    completedPages: List<Int>,
    controlsVisible: Boolean,
    hasMiniPlayer: Boolean = false,
    cachedMushafCount: Int = 0,
    bulkDownloading: Boolean = false,
    studyRepo: QuranStudyRepository,
    api: QuranApiClient,
    onControlsVisibleChange: (Boolean) -> Unit,
    onPageChanged: (Int) -> Unit,
    onUpdateLastRead: (page: Int, surahNumber: Int, surahName: String, ayahNumber: Int) -> Unit,
    onToggleBookmark: (BookmarkItem) -> Unit,
    onToggleFavoriteAyah: (surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String) -> Unit = { _, _, _, _, _ -> },
    onSaveAyahNote: (surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String, note: String) -> Unit = { _, _, _, _, _, _ -> },
    onRemoveFavoriteAyah: (surah: Int, ayah: Int) -> Unit = { _, _ -> },
    onDeleteAyahNote: (surah: Int, ayah: Int) -> Unit = { _, _ -> },
    onStartBulkMushafDownload: () -> Unit = {},
    onTogglePageCompleted: (Int) -> Unit,
    onChangePageZoom: (Int) -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onPlayCurrentSurah: (surahNumber: Int, surahName: String) -> Unit,
    onPlayAyahSample: (globalAyah: Int, surahName: String, ayahNumberInSurah: Int) -> Unit,
    onOpenTafsir: (surahNumber: Int, ayahNumber: Int, tab: StudyTab) -> Unit,
    onOpenSettings: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val context = LocalContext.current
    val view = LocalView.current
    val scope = rememberCoroutineScope()

    var textMode by remember { mutableStateOf(settings.textReaderDefault) }
    var showIndex by remember { mutableStateOf(false) }
    var showSearch by remember { mutableStateOf(false) }
    var showBookmarks by remember { mutableStateOf(false) }
    var showReciterPicker by remember { mutableStateOf(false) }
    var showMenu by remember { mutableStateOf(false) }
    var showFontSheet by remember { mutableStateOf(false) }
    var showPageAyahPicker by remember { mutableStateOf(false) }
    var studyTarget by remember { mutableStateOf<Pair<Int, Int>?>(null) }
    var isCurrentPageZoomed by remember { mutableStateOf(false) }
    var svgZoomCommand by remember { mutableStateOf<Pair<Float, Int>?>(null) }

    // Keep screen awake option
    DisposableEffect(settings.keepAwake) {
        val prev = view.keepScreenOn
        view.keepScreenOn = settings.keepAwake
        onDispose { view.keepScreenOn = prev }
    }

    val pagerState = rememberPagerState(
        initialPage = (currentPage - 1).coerceIn(0, 603),
        pageCount = { 604 },
    )

    // Sync external page jumps into pager
    LaunchedEffect(currentPage) {
        val targetIdx = (currentPage - 1).coerceIn(0, 603)
        if (pagerState.currentPage != targetIdx) {
            pagerState.scrollToPage(targetIdx)
        }
    }

    // Update parent & lastRead when user swipes; also reset zoom lock
    LaunchedEffect(pagerState.currentPage, meta) {
        isCurrentPageZoomed = false
        val page = pagerState.currentPage + 1
        if (page != currentPage) onPageChanged(page)
        val ref = meta?.pages?.references?.getOrNull(page - 1)
        if (ref != null) {
            val surahRef = meta.surahs.references.firstOrNull { it.number == ref.surah }
            if (surahRef != null) {
                onUpdateLastRead(page, ref.surah, surahRef.name, ref.ayah)
            }
        }
    }

    // Ensure pager unlocks when switching into text mode
    LaunchedEffect(textMode) {
        if (textMode) isCurrentPageZoomed = false
    }

    val activePage = pagerState.currentPage + 1
    val activePageRef = meta?.pages?.references?.getOrNull(activePage - 1)
    val activeSurahRef = meta?.surahs?.references?.firstOrNull { it.number == (activePageRef?.surah ?: 1) }
    val activeSurahName = activeSurahRef?.name?.let { ArabicUtils.cleanSurahName(it) } ?: "الفاتحة"
    val activeSurahNumber = activeSurahRef?.number ?: 1
    val activeJuz = ArabicUtils.resolveJuzFromMeta(meta?.juzs?.references, activeSurahNumber, activePageRef?.ayah ?: 1)
    val isPageBookmarked = bookmarks.any { it.id == activePage.toString() }
    val isPageCompleted = activePage in completedPages

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(if (textMode) colors.readingBackground else colors.mushafPaper),
    ) {
        HorizontalPager(
            state = pagerState,
            userScrollEnabled = !isCurrentPageZoomed,
            modifier = Modifier.fillMaxSize(),
            beyondViewportPageCount = 1,
        ) { pageIndex ->
            val pageNum = pageIndex + 1
            val isActive = pageIndex == pagerState.currentPage
            if (textMode) {
                MushafTextPage(
                    pageNumber = pageNum,
                    settings = settings,
                    pageZoom = pageZoom,
                    hasMiniPlayer = hasMiniPlayer,
                    api = api,
                    highlightedAyah = studyTarget,
                    onTapBackground = { onControlsVisibleChange(!controlsVisible) },
                    onLongPressAyah = { ayah, _ ->
                        val sNum = ayah.surah?.number ?: activeSurahNumber
                        studyTarget = sNum to ayah.numberInSurah
                    },
                )
            } else {
                MushafSvgPage(
                    pageNumber = pageNum,
                    isActivePage = isActive,
                    isDark = colors.isDark,
                    api = api,
                    studyRepo = studyRepo,
                    hasMiniPlayer = hasMiniPlayer,
                    controlsVisible = controlsVisible,
                    zoomCommand = if (isActive) svgZoomCommand else null,
                    highlightedAyah = if (isActive) studyTarget else null,
                    onTapBackground = { onControlsVisibleChange(!controlsVisible) },
                    onLongPressAyah = { sNum, aNum -> studyTarget = sNum to aNum },
                    onLongPressFallback = { showPageAyahPicker = true },
                    onZoomChanged = { zoomed ->
                        if (isActive) isCurrentPageZoomed = zoomed
                    },
                    onSwitchToTextMode = { textMode = true },
                )
            }
        }

        // Compact floating page pill when controls are hidden (sits cleanly above MiniPlayer if visible)
        AnimatedVisibility(
            visible = !controlsVisible,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .windowInsetsPadding(WindowInsets.navigationBars)
                .padding(bottom = if (hasMiniPlayer) 90.dp else 18.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(50),
                color = colors.surfaceElevated.copy(alpha = 0.92f),
                shadowElevation = if (colors.isDark) 2.dp else 5.dp,
                border = BorderStroke(1.dp, colors.goldBorder.copy(alpha = 0.45f)),
                onClick = { onControlsVisibleChange(true) },
            ) {
                Text(
                    text = "سورة $activeSurahName  •  ج ${ArabicUtils.toArabicDigits(activeJuz)}  •  ص ${ArabicUtils.toArabicDigits(activePage)}",
                    style = MaterialTheme.typography.labelMedium,
                    color = colors.onBackground,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }
        }

        // Floating rounded heritage top toolbar when controls are visible
        AnimatedVisibility(
            visible = controlsVisible,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .windowInsetsPadding(WindowInsets.statusBars)
                .padding(horizontal = 12.dp, vertical = 10.dp),
        ) {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = colors.surfaceElevated.copy(alpha = 0.97f),
                shadowElevation = if (colors.isDark) 4.dp else 8.dp,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 8.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    // Index pill (Surah / Juz / Page)
                    Surface(
                        onClick = { showIndex = true },
                        shape = RoundedCornerShape(14.dp),
                        color = colors.primarySoft,
                        modifier = Modifier.weight(1f).testTag("mushaf_index_button"),
                    ) {
                        Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)) {
                            Text(
                                text = "سورة $activeSurahName",
                                style = MaterialTheme.typography.titleSmall,
                                color = colors.primaryAction,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            Text(
                                text = "الجزء ${ArabicUtils.toArabicDigits(activeJuz)} · ص ${ArabicUtils.toArabicDigits(activePage)} / ٦٠٤",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.onSurfaceMuted,
                            )
                        }
                    }

                    // Quick Page Ayah Study Picker (Tafsir, I'rab, Meanings, etc.)
                    IconButton(
                        onClick = { showPageAyahPicker = true },
                        modifier = Modifier.testTag("mushaf_page_ayahs_button"),
                    ) {
                        Icon(
                            Icons.Filled.AutoStories,
                            contentDescription = "تفسير وإعراب آيات الصفحة",
                            tint = colors.primaryAction,
                        )
                    }

                    // Listen to current surah
                    IconButton(
                        onClick = { onPlayCurrentSurah(activeSurahNumber, activeSurahName) },
                        modifier = Modifier.testTag("mushaf_listen_button"),
                    ) {
                        Icon(Icons.Filled.Headphones, contentDescription = "استمع للسورة", tint = colors.onBackground)
                    }

                    // Mode toggle (SVG <-> Text)
                    IconButton(
                        onClick = { textMode = !textMode },
                        modifier = Modifier.testTag("mushaf_mode_toggle"),
                    ) {
                        Icon(
                            imageVector = if (textMode) Icons.Filled.Image else Icons.Filled.TextFields,
                            contentDescription = if (textMode) "عرض صفحات المصحف" else "الوضع النصي",
                            tint = colors.onBackground,
                        )
                    }

                    // Overflow menu
                    Box {
                        IconButton(
                            onClick = { showMenu = true },
                            modifier = Modifier.testTag("mushaf_more_button"),
                        ) {
                            Icon(
                                Icons.Filled.MoreVert,
                                contentDescription = "المزيد",
                                tint = if (isPageBookmarked) colors.goldAccent else colors.onBackground,
                            )
                        }
                        DropdownMenu(expanded = showMenu, onDismissRequest = { showMenu = false }) {
                            DropdownMenuItem(
                                text = { Text("البحث في القرآن") },
                                leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                                onClick = {
                                    showMenu = false
                                    showSearch = true
                                },
                            )
                            DropdownMenuItem(
                                text = { Text(if (isPageBookmarked) "إزالة العلامة المرجعية للصفحة" else "حفظ علامة مرجعية للصفحة") },
                                leadingIcon = {
                                    Icon(
                                        imageVector = if (isPageBookmarked) Icons.Filled.Bookmark else Icons.Filled.BookmarkBorder,
                                        contentDescription = null,
                                        tint = if (isPageBookmarked) colors.goldAccent else colors.onBackground,
                                    )
                                },
                                onClick = {
                                    showMenu = false
                                    onToggleBookmark(
                                        BookmarkItem(
                                            id = activePage.toString(),
                                            type = "page",
                                            page = activePage,
                                            surahNumber = activeSurahNumber,
                                            surahName = activeSurahName,
                                        )
                                    )
                                },
                            )
                            DropdownMenuItem(
                                text = { Text(if (isPageCompleted) "إلغاء تمييز الصفحة كمقروءة" else "تمييز الصفحة كمقروءة (للختمة)") },
                                leadingIcon = {
                                    Icon(
                                        if (isPageCompleted) Icons.Filled.CheckCircle else Icons.Outlined.CheckCircle,
                                        contentDescription = null,
                                        tint = if (isPageCompleted) colors.success else colors.onBackground,
                                    )
                                },
                                onClick = {
                                    showMenu = false
                                    onTogglePageCompleted(activePage)
                                },
                            )
                            DropdownMenuItem(
                                text = { Text("العلامات المرجعية (${ArabicUtils.toArabicDigits(bookmarks.size)})") },
                                leadingIcon = { Icon(Icons.Filled.Bookmark, contentDescription = null) },
                                onClick = {
                                    showMenu = false
                                    showBookmarks = true
                                },
                            )
                            DropdownMenuItem(
                                text = { Text("اختيار القارئ") },
                                leadingIcon = { Icon(Icons.Filled.Headphones, contentDescription = null) },
                                onClick = {
                                    showMenu = false
                                    showReciterPicker = true
                                },
                            )
                            if (textMode) {
                                DropdownMenuItem(
                                    text = { Text("الخط وحجم النص") },
                                    leadingIcon = { Icon(Icons.Filled.TextFields, contentDescription = null) },
                                    onClick = {
                                        showMenu = false
                                        showFontSheet = true
                                    },
                                )
                                DropdownMenuItem(
                                    text = { Text("تكبير العرض (${ArabicUtils.toArabicDigits(pageZoom)}٪)") },
                                    leadingIcon = { Icon(Icons.Filled.ZoomIn, contentDescription = null) },
                                    onClick = { onChangePageZoom((pageZoom + 10).coerceAtMost(130)) },
                                )
                                DropdownMenuItem(
                                    text = { Text("تصغير العرض (${ArabicUtils.toArabicDigits(pageZoom)}٪)") },
                                    leadingIcon = { Icon(Icons.Filled.ZoomOut, contentDescription = null) },
                                    onClick = { onChangePageZoom((pageZoom - 10).coerceAtLeast(60)) },
                                )
                            } else {
                                DropdownMenuItem(
                                    text = { Text("تكبير الصفحة") },
                                    leadingIcon = { Icon(Icons.Filled.ZoomIn, contentDescription = null) },
                                    onClick = {
                                        val nextTick = (svgZoomCommand?.second ?: 0) + 1
                                        svgZoomCommand = 0.35f to nextTick
                                    },
                                )
                                DropdownMenuItem(
                                    text = { Text("تصغير الصفحة") },
                                    leadingIcon = { Icon(Icons.Filled.ZoomOut, contentDescription = null) },
                                    onClick = {
                                        val nextTick = (svgZoomCommand?.second ?: 0) + 1
                                        svgZoomCommand = -0.35f to nextTick
                                    },
                                )
                            }
                            DropdownMenuItem(
                                text = {
                                    Text(
                                        when {
                                            bulkDownloading -> "جارٍ تحميل المصحف بدون نت…"
                                            cachedMushafCount >= 604 -> "المصحف محفوظ كاملاً بدون نت"
                                            else -> "تحميل كامل المصحف (${ArabicUtils.toArabicDigits(cachedMushafCount)}/٦٠٤)"
                                        }
                                    )
                                },
                                leadingIcon = { Icon(Icons.Filled.Download, contentDescription = null, tint = if (cachedMushafCount >= 604) colors.success else colors.primaryAction) },
                                onClick = {
                                    showMenu = false
                                    if (!bulkDownloading && cachedMushafCount < 604) onStartBulkMushafDownload()
                                    else onOpenSettings()
                                },
                            )
                            DropdownMenuItem(
                                text = { Text("الإعدادات") },
                                leadingIcon = { Icon(Icons.Filled.Settings, contentDescription = null) },
                                onClick = {
                                    showMenu = false
                                    onOpenSettings()
                                },
                            )
                            HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                            Text(
                                text = "اضغط مطوّلاً على أي آية لعرض التفسير الميسر وعلومها",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.onSurfaceMuted,
                                modifier = Modifier
                                    .width(240.dp)
                                    .padding(horizontal = 16.dp, vertical = 6.dp),
                            )
                            DropdownMenuItem(
                                text = { Text(if (colors.isDark) "الوضع الورقي الدافئ" else "الوضع الداكن") },
                                leadingIcon = {
                                    Icon(
                                        if (colors.isDark) Icons.Filled.LightMode else Icons.Filled.DarkMode,
                                        contentDescription = null,
                                    )
                                },
                                onClick = {
                                    showMenu = false
                                    onUpdateSettings {
                                        it.copy(theme = if (colors.isDark) ThemeMode.SEPIA else ThemeMode.DARK)
                                    }
                                },
                            )
                        }
                    }
                }
            }
        }
    }

    if (showIndex) {
        IndexDialog(
            meta = meta,
            currentPage = activePage,
            onJumpToPage = { page ->
                scope.launch { pagerState.scrollToPage((page - 1).coerceIn(0, 603)) }
                onPageChanged(page)
            },
            onDismiss = { showIndex = false },
        )
    }

    if (showSearch) {
        SearchDialog(
            studyRepo = studyRepo,
            meta = meta,
            quranFontId = settings.quranFontId,
            onJumpToPage = { page ->
                scope.launch { pagerState.scrollToPage((page - 1).coerceIn(0, 603)) }
                onPageChanged(page)
            },
            onStudyAyah = { s, a -> studyTarget = s to a },
            onDismiss = { showSearch = false },
        )
    }

    if (showBookmarks) {
        BookmarksDialog(
            bookmarks = bookmarks,
            ayahNotes = ayahNotes,
            onJumpToPage = { page ->
                scope.launch { pagerState.scrollToPage((page - 1).coerceIn(0, 603)) }
                onPageChanged(page)
            },
            onStudyAyah = { s, a -> studyTarget = s to a },
            onDelete = onToggleBookmark,
            onRemoveFavorite = onRemoveFavoriteAyah,
            onDeleteNote = onDeleteAyahNote,
            onDismiss = { showBookmarks = false },
        )
    }

    if (showReciterPicker) {
        ReciterPickerDialog(
            reciters = reciters,
            selectedReciterId = settings.defaultReciterId,
            onSelect = { id -> onUpdateSettings { it.copy(defaultReciterId = id) } },
            onDismiss = { showReciterPicker = false },
        )
    }

    if (showFontSheet) {
        ModalBottomSheet(
            onDismissRequest = { showFontSheet = false },
            containerColor = colors.surface,
        ) {
            Column(modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp)) {
                Text("خط الآيات وحجم النص", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                Spacer(modifier = Modifier.height(12.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("حجم الخط: ${ArabicUtils.toArabicDigits(settings.fontSize)}", style = MaterialTheme.typography.bodyMedium, color = colors.onBackground)
                    Row {
                        OutlinedButton(onClick = { onUpdateSettings { it.copy(fontSize = (it.fontSize - 2).coerceAtLeast(18)) } }) { Text("أ-") }
                        Spacer(modifier = Modifier.width(8.dp))
                        OutlinedButton(onClick = { onUpdateSettings { it.copy(fontSize = (it.fontSize + 2).coerceAtMost(40)) } }) { Text("أ+") }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    FilterChip(
                        selected = settings.textPageMode,
                        onClick = { onUpdateSettings { it.copy(textPageMode = !it.textPageMode) } },
                        label = { Text("إطار الصفحة الذهبي") },
                    )
                    QURAN_FONTS.forEach { font ->
                        FilterChip(
                            selected = settings.quranFontId == font.id,
                            onClick = { onUpdateSettings { it.copy(quranFontId = font.id) } },
                            label = { Text(font.name) },
                        )
                    }
                }
                Spacer(modifier = Modifier.height(24.dp))
            }
        }
    }

    if (showPageAyahPicker) {
        PageAyahPickerSheet(
            pageNumber = activePage,
            meta = meta,
            quranFontId = settings.quranFontId,
            studyRepo = studyRepo,
            onSelectAyah = { s, a ->
                showPageAyahPicker = false
                studyTarget = s to a
            },
            onDismiss = { showPageAyahPicker = false },
        )
    }

    studyTarget?.let { (sNum, aNum) ->
        AyahStudySheet(
            initialSurah = sNum,
            initialAyah = aNum,
            initialTab = StudyTab.TAFSIR,
            meta = meta,
            settings = settings,
            bookmarks = bookmarks,
            ayahNotes = ayahNotes,
            studyRepo = studyRepo,
            api = api,
            onUpdateSettings = onUpdateSettings,
            onToggleBookmark = onToggleBookmark,
            onToggleFavoriteAyah = onToggleFavoriteAyah,
            onSaveAyahNote = onSaveAyahNote,
            onJumpToPage = { page ->
                scope.launch { pagerState.scrollToPage((page - 1).coerceIn(0, 603)) }
                onPageChanged(page)
            },
            onPlayAyahSample = onPlayAyahSample,
            onExpandToFull = onOpenTafsir,
            onDismiss = { studyTarget = null },
        )
    }
}

private const val MIN_ZOOM_SCALE = 1f
private const val MAX_ZOOM_SCALE = 3.5f
private const val DOUBLE_TAP_ZOOM_SCALE = 2f
private const val ZOOM_ACTIVE_THRESHOLD = 1.02f

private fun clampZoomOffset(offset: Offset, scale: Float, containerSize: IntSize): Offset {
    if (scale <= 1.01f || containerSize.width == 0 || containerSize.height == 0) {
        return Offset.Zero
    }
    val maxX = ((containerSize.width * (scale - 1f)) / 2f).coerceAtLeast(0f)
    val maxY = ((containerSize.height * (scale - 1f)) / 2f).coerceAtLeast(0f)
    return Offset(
        x = offset.x.coerceIn(-maxX, maxX),
        y = offset.y.coerceIn(-maxY, maxY),
    )
}

@Composable
private fun MushafSvgPage(
    pageNumber: Int,
    isActivePage: Boolean,
    isDark: Boolean,
    api: QuranApiClient,
    studyRepo: QuranStudyRepository,
    hasMiniPlayer: Boolean,
    controlsVisible: Boolean,
    zoomCommand: Pair<Float, Int>?,
    highlightedAyah: Pair<Int, Int>?,
    onTapBackground: () -> Unit,
    onLongPressAyah: (surah: Int, ayah: Int) -> Unit,
    onLongPressFallback: () -> Unit,
    onZoomChanged: (Boolean) -> Unit,
    onSwitchToTextMode: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val context = LocalContext.current
    val haptic = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()

    var svgFile by remember(pageNumber) { mutableStateOf<File?>(null) }
    var pageRegions by remember(pageNumber) { mutableStateOf<MushafPageRegions?>(null) }
    var loading by remember(pageNumber) { mutableStateOf(true) }
    var error by remember(pageNumber) { mutableStateOf<String?>(null) }
    var retryTick by remember(pageNumber) { mutableStateOf(0) }

    var scale by remember(pageNumber) { mutableFloatStateOf(1f) }
    var offset by remember(pageNumber) { mutableStateOf(Offset.Zero) }
    var containerSize by remember { mutableStateOf(IntSize.Zero) }

    val currentScaleState = rememberUpdatedState(scale)
    val currentOffsetState = rememberUpdatedState(offset)
    val currentSizeState = rememberUpdatedState(containerSize)
    val currentRegionsState = rememberUpdatedState(pageRegions)
    val currentOnTapState = rememberUpdatedState(onTapBackground)
    val currentOnLongPressAyahState = rememberUpdatedState(onLongPressAyah)
    val currentOnLongPressFallbackState = rememberUpdatedState(onLongPressFallback)

    // Smooth animated transition helper for double-tap zoom, menu zoom, and reset pill
    fun animateZoomTo(targetScale: Float, targetOffset: Offset) {
        val startScale = scale
        val startOffset = offset
        val clampedTarget = clampZoomOffset(targetOffset, targetScale, containerSize)
        scope.launch {
            animate(
                initialValue = 0f,
                targetValue = 1f,
                animationSpec = tween(durationMillis = 220),
            ) { fraction, _ ->
                scale = startScale + (targetScale - startScale) * fraction
                offset = Offset(
                    x = startOffset.x + (clampedTarget.x - startOffset.x) * fraction,
                    y = startOffset.y + (clampedTarget.y - startOffset.y) * fraction,
                )
            }
        }
    }

    // Apply overflow menu zoom +/- steps smoothly on the active page
    LaunchedEffect(zoomCommand?.second) {
        val cmd = zoomCommand ?: return@LaunchedEffect
        if (!isActivePage) return@LaunchedEffect
        val target = (currentScaleState.value + cmd.first).coerceIn(MIN_ZOOM_SCALE, MAX_ZOOM_SCALE)
        animateZoomTo(target, if (target <= ZOOM_ACTIVE_THRESHOLD) Offset.Zero else currentOffsetState.value)
    }

    // Reset zoom cleanly when user swipes away from this page
    LaunchedEffect(isActivePage) {
        if (!isActivePage) {
            scale = 1f
            offset = Offset.Zero
        }
    }

    // Notify parent pager to lock/unlock horizontal paging while zoomed
    LaunchedEffect(scale, isActivePage) {
        if (isActivePage) {
            onZoomChanged(scale > ZOOM_ACTIVE_THRESHOLD)
        }
    }

    // Re-clamp offset if container bounds change (rotation, split-screen, MiniPlayer toggle)
    LaunchedEffect(containerSize) {
        offset = clampZoomOffset(offset, scale, containerSize)
    }

    LaunchedEffect(pageNumber, retryTick) {
        loading = true
        error = null
        runCatching { api.fetchAndCacheMushafSvg(pageNumber) }
            .onSuccess { svgFile = it }
            .onFailure { error = ArabicUtils.userErrorMessage(it, "تعذر تحميل صفحة المصحف") }
        loading = false
    }

    // Parse exact ayah rosette coordinates offline once the page SVG is ready
    LaunchedEffect(pageNumber, svgFile) {
        val file = svgFile ?: return@LaunchedEffect
        val parsed = runCatching {
            val ayahs = studyRepo.getAyahsForPage(pageNumber)
            withContext(Dispatchers.IO) {
                MushafAyahRegionParser.parseAndCache(pageNumber, file, ayahs)
            }
        }.getOrNull()
        pageRegions = parsed
    }

    // Gentle dark mode dimming filter (preserving cream paper identity)
    val darkFilter = remember(isDark) {
        if (isDark) {
            ColorFilter.colorMatrix(
                ColorMatrix(
                    floatArrayOf(
                        0.82f, 0f, 0f, 0f, 0f,
                        0f, 0.80f, 0f, 0f, 0f,
                        0f, 0f, 0.76f, 0f, 0f,
                        0f, 0f, 0f, 1f, 0f,
                    )
                )
            )
        } else null
    }

    // Dynamic safe vertical clearances so the page sits optically centered and lowered gently
    val topClearance by animateDpAsState(
        targetValue = if (hasMiniPlayer) 20.dp else 34.dp,
        animationSpec = tween(durationMillis = 200),
        label = "mushafTopClearance",
    )
    val bottomClearance by animateDpAsState(
        targetValue = if (hasMiniPlayer) 86.dp else 38.dp,
        animationSpec = tween(durationMillis = 200),
        label = "mushafBottomClearance",
    )
    // Top safe spacing beneath status bar; reset pill steps down below toolbar if visible
    val resetPillTopPadding by animateDpAsState(
        targetValue = if (controlsVisible) 86.dp else 12.dp,
        animationSpec = tween(durationMillis = 180),
        label = "resetPillTopPadding",
    )

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.mushafPaper)
            .windowInsetsPadding(WindowInsets.statusBars)
            .windowInsetsPadding(WindowInsets.navigationBars)
            .padding(
                start = 2.dp,
                end = 2.dp,
                top = topClearance,
                bottom = bottomClearance,
            )
            .clipToBounds()
            .onSizeChanged { containerSize = it }
            .pointerInput(pageNumber) {
                detectTapGestures(
                    onTap = { currentOnTapState.value() },
                    onLongPress = { tapOffset ->
                        val regions = currentRegionsState.value
                        val size = currentSizeState.value
                        val currScale = currentScaleState.value
                        val currOffset = currentOffsetState.value
                        if (regions != null && regions.isExact && size.width > 0 && size.height > 0) {
                            val vb = regions.viewBox
                            val fitScale = min(size.width / vb.width, size.height / vb.height)
                            if (fitScale > 0f) {
                                val center = Offset(size.width / 2f, size.height / 2f)
                                val untransformed = center + (tapOffset - center - currOffset) / currScale
                                val drawLeft = (size.width - vb.width * fitScale) / 2f
                                val drawTop = (size.height - vb.height * fitScale) / 2f
                                val svgX = vb.minX + (untransformed.x - drawLeft) / fitScale
                                val svgY = vb.minY + (untransformed.y - drawTop) / fitScale
                                val hit = regions.findAyahAt(svgX, svgY, tolerance = 6f)
                                if (hit != null) {
                                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                    currentOnLongPressAyahState.value(hit.surah, hit.ayah)
                                }
                            }
                        } else {
                            // Graceful fallback if SVG coordinates couldn't be parsed for this page
                            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                            currentOnLongPressFallbackState.value()
                        }
                    },
                    onDoubleTap = { tapOffset ->
                        val currScale = currentScaleState.value
                        val size = currentSizeState.value
                        if (currScale > 1.08f) {
                            animateZoomTo(1f, Offset.Zero)
                        } else {
                            val center = Offset(size.width / 2f, size.height / 2f)
                            val targetOffset = (center - tapOffset) * (DOUBLE_TAP_ZOOM_SCALE - 1f)
                            animateZoomTo(DOUBLE_TAP_ZOOM_SCALE, targetOffset)
                        }
                    },
                )
            }
            .pointerInput(pageNumber) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    var hadMultiTouch = false
                    do {
                        val event = awaitPointerEvent()
                        val pressedCount = event.changes.count { it.pressed }
                        val currScale = currentScaleState.value
                        val currOffset = currentOffsetState.value
                        val size = currentSizeState.value

                        if (pressedCount >= 2) {
                            hadMultiTouch = true
                            val zoomChange = event.calculateZoom()
                            val panChange = event.calculatePan()
                            val newScale = (currScale * zoomChange).coerceIn(MIN_ZOOM_SCALE, MAX_ZOOM_SCALE)
                            val centroid = event.calculateCentroid(useCurrent = true)
                            val center = Offset(size.width / 2f, size.height / 2f)
                            val zoomRatio = if (currScale > 0f) newScale / currScale else 1f
                            val newOffset = if (newScale <= 1.01f) {
                                Offset.Zero
                            } else {
                                val shifted = (currOffset - (centroid - center)) * zoomRatio +
                                    (centroid - center) + panChange
                                clampZoomOffset(shifted, newScale, size)
                            }
                            scale = newScale
                            offset = newOffset
                            event.changes.forEach { change ->
                                if (change.positionChanged()) change.consume()
                            }
                        } else if (pressedCount == 1 && currScale > ZOOM_ACTIVE_THRESHOLD) {
                            val panChange = event.calculatePan()
                            if (panChange != Offset.Zero) {
                                offset = clampZoomOffset(currOffset + panChange, currScale, size)
                                event.changes.forEach { change ->
                                    if (change.positionChanged()) change.consume()
                                }
                            }
                        }
                    } while (event.changes.any { it.pressed })

                    // Snap cleanly to 1x when pinch ends near resting scale
                    if (hadMultiTouch && currentScaleState.value <= ZOOM_ACTIVE_THRESHOLD) {
                        scale = 1f
                        offset = Offset.Zero
                    }
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        when {
            loading -> Column(horizontalAlignment = Alignment.CenterHorizontally) {
                CircularProgressIndicator(color = colors.goldAccent, strokeWidth = 2.5.dp)
                Spacer(modifier = Modifier.height(10.dp))
                Text(
                    "صفحة ${ArabicUtils.toArabicDigits(pageNumber)}",
                    style = MaterialTheme.typography.bodySmall,
                    color = colors.onSurfaceMuted,
                )
            }
            error != null -> Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.padding(24.dp),
            ) {
                Text(error.orEmpty(), color = colors.onBackground, style = MaterialTheme.typography.titleSmall, textAlign = TextAlign.Center)
                Spacer(modifier = Modifier.height(12.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Button(
                        onClick = { retryTick++ },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.primaryAction, contentColor = colors.onPrimaryAction),
                    ) { Text("إعادة المحاولة") }
                    OutlinedButton(onClick = onSwitchToTextMode) { Text("الوضع النصي") }
                }
            }
            svgFile != null -> {
                val activeHighlightRegion = remember(pageRegions, highlightedAyah) {
                    val target = highlightedAyah ?: return@remember null
                    pageRegions?.findRegion(target.first, target.second)
                }
                var lastHighlightRegion by remember(pageNumber) { mutableStateOf<AyahHitRegion?>(null) }
                var lastHighlightViewBox by remember(pageNumber) { mutableStateOf<SvgViewBox?>(null) }
                LaunchedEffect(activeHighlightRegion, pageRegions) {
                    if (activeHighlightRegion != null && pageRegions != null) {
                        lastHighlightRegion = activeHighlightRegion
                        lastHighlightViewBox = pageRegions!!.viewBox
                    }
                }
                val highlightAlpha by animateFloatAsState(
                    targetValue = if (activeHighlightRegion != null) 1f else 0f,
                    animationSpec = tween(durationMillis = if (activeHighlightRegion != null) 180 else 220),
                    label = "svgAyahHighlightAlpha",
                )
                val renderRegion = activeHighlightRegion ?: lastHighlightRegion
                val renderViewBox = pageRegions?.viewBox ?: lastHighlightViewBox

                // Luminous parchment-champagne fill drawn with BlendMode.Multiply so black
                // Quranic calligraphy and tashkeel stay 100% razor sharp underneath.
                val highlightFillBase = if (isDark) Color(0xFFEDD078) else Color(0xFFF6DC8C)
                val highlightFillAlpha = if (isDark) 0.56f else 0.62f
                val highlightEdgeBase = if (isDark) Color(0xFFD5B05A) else Color(0xFFC89B38)
                val highlightEdgeAlpha = if (isDark) 0.34f else 0.28f

                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer {
                            scaleX = scale
                            scaleY = scale
                            translationX = offset.x
                            translationY = offset.y
                            // Ensure BlendMode.Multiply composites strictly against the SVG page
                            compositingStrategy = CompositingStrategy.Offscreen
                        },
                ) {
                    AsyncImage(
                        model = ImageRequest.Builder(context)
                            .data(svgFile)
                            .memoryCacheKey("mushaf_svg_norm_v3_$pageNumber")
                            .diskCacheKey("mushaf_svg_norm_v3_$pageNumber")
                            .size(CoilSize.ORIGINAL)
                            .crossfade(true)
                            .build(),
                        contentDescription = "صفحة المصحف ${ArabicUtils.toArabicDigits(pageNumber)}",
                        contentScale = ContentScale.Fit,
                        colorFilter = darkFilter,
                        modifier = Modifier.fillMaxSize(),
                    )

                    if (renderRegion != null && renderViewBox != null && highlightAlpha > 0.01f) {
                        Canvas(
                            modifier = Modifier
                                .fillMaxSize()
                                .testTag("mushaf_svg_ayah_highlight"),
                        ) {
                            val fitScale = min(size.width / renderViewBox.width, size.height / renderViewBox.height)
                            if (fitScale > 0f) {
                                val drawLeft = (size.width - renderViewBox.width * fitScale) / 2f
                                val drawTop = (size.height - renderViewBox.height * fitScale) / 2f
                                val paths = buildUnifiedAyahHighlightPaths(
                                    rects = renderRegion.rects,
                                    viewBox = renderViewBox,
                                    drawLeft = drawLeft,
                                    drawTop = drawTop,
                                    fitScale = fitScale,
                                    cornerRadiusPx = 6.dp.toPx(),
                                    horizontalPadPx = 1.5.dp.toPx(),
                                    verticalTrimPx = 0.5.dp.toPx(),
                                )
                                val fillColor = highlightFillBase.copy(alpha = highlightFillAlpha * highlightAlpha)
                                val edgeColor = highlightEdgeBase.copy(alpha = highlightEdgeAlpha * highlightAlpha)
                                val edgeStroke = Stroke(
                                    width = 0.8.dp.toPx(),
                                    cap = StrokeCap.Round,
                                    join = StrokeJoin.Round,
                                )
                                paths.forEach { path ->
                                    drawPath(
                                        path = path,
                                        color = fillColor,
                                        blendMode = BlendMode.Multiply,
                                    )
                                    drawPath(
                                        path = path,
                                        color = edgeColor,
                                        style = edgeStroke,
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Floating zoom indicator + one-tap reset pill when zoomed in
        AnimatedVisibility(
            visible = isActivePage && scale > ZOOM_ACTIVE_THRESHOLD && svgFile != null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .padding(top = resetPillTopPadding),
        ) {
            val zoomPercent = (scale * 100f).roundToInt()
            Surface(
                onClick = { animateZoomTo(1f, Offset.Zero) },
                shape = RoundedCornerShape(50),
                color = colors.surfaceElevated.copy(alpha = 0.96f),
                shadowElevation = if (colors.isDark) 3.dp else 6.dp,
                border = BorderStroke(1.dp, colors.goldBorder.copy(alpha = 0.55f)),
                modifier = Modifier
                    .defaultMinSize(minHeight = 48.dp)
                    .testTag("mushaf_reset_zoom_button"),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp),
                ) {
                    Icon(
                        imageVector = Icons.Filled.ZoomOutMap,
                        contentDescription = "إعادة ضبط التكبير",
                        tint = colors.primaryAction,
                        modifier = Modifier.size(18.dp),
                    )
                    Text(
                        text = "${ArabicUtils.toArabicDigits(zoomPercent)}٪  ·  إعادة الضبط",
                        style = MaterialTheme.typography.labelMedium,
                        color = colors.onBackground,
                        fontWeight = FontWeight.Medium,
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun MushafTextPage(
    pageNumber: Int,
    settings: AppSettings,
    pageZoom: Int,
    hasMiniPlayer: Boolean,
    api: QuranApiClient,
    highlightedAyah: Pair<Int, Int>?,
    onTapBackground: () -> Unit,
    onLongPressAyah: (Ayah, String) -> Unit,
) {
    val colors = LocalSadiqColors.current
    val haptic = LocalHapticFeedback.current
    var pageData by remember(pageNumber) { mutableStateOf<MushafPageData?>(null) }
    var loading by remember(pageNumber) { mutableStateOf(true) }
    var error by remember(pageNumber) { mutableStateOf<String?>(null) }
    var retryTick by remember(pageNumber) { mutableStateOf(0) }
    val scrollState = rememberScrollState()

    LaunchedEffect(pageNumber, retryTick) {
        loading = true
        error = null
        runCatching { api.fetchMushafPage(pageNumber) }
            .onSuccess { pageData = it }
            .onFailure { error = ArabicUtils.userErrorMessage(it, "تعذر تحميل نص الصفحة") }
        loading = false
    }

    // Optional silent auto-scroll in text mode
    LaunchedEffect(settings.autoScrollEnabled, settings.autoScrollSpeed, loading) {
        if (settings.autoScrollEnabled && !loading) {
            val stepMs = (60L - settings.autoScrollSpeed * 9L).coerceAtLeast(15L)
            while (true) {
                delay(stepMs)
                if (scrollState.value < scrollState.maxValue) {
                    scrollState.scrollTo(scrollState.value + 1)
                }
            }
        }
    }

    val fontSpec = resolveQuranFont(settings.quranFontId)
    val fontSizeSp = (settings.fontSize * (pageZoom / 100f) * fontSpec.sizeScale).coerceIn(14f, 52f).sp
    val lineHeightSp = (fontSizeSp.value * fontSpec.lineHeightMultiplier).sp

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.readingBackground)
            .clickable(
                interactionSource = remember { MutableInteractionSource() },
                indication = null,
                onClick = onTapBackground,
            ),
        contentAlignment = Alignment.Center,
    ) {
        when {
            loading -> CircularProgressIndicator(color = colors.goldAccent)
            error != null -> Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.padding(24.dp)) {
                Text(error.orEmpty(), color = colors.onBackground, textAlign = TextAlign.Center)
                Spacer(modifier = Modifier.height(10.dp))
                TextButton(onClick = { retryTick++ }) { Text("إعادة المحاولة") }
            }
            pageData != null -> {
                val frameMod = if (settings.textPageMode) {
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 20.dp)
                        .border(1.5.dp, colors.goldBorder.copy(alpha = 0.8f), RoundedCornerShape(18.dp))
                        .background(colors.goldSurface.copy(alpha = if (colors.isDark) 0.25f else 0.42f), RoundedCornerShape(18.dp))
                        .padding(18.dp)
                } else {
                    Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 22.dp, vertical = 24.dp)
                }

                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .windowInsetsPadding(WindowInsets.statusBars)
                        .verticalScroll(scrollState)
                        .padding(bottom = if (hasMiniPlayer) 172.dp else 104.dp),
                ) {
                    Column(modifier = frameMod) {
                        val grouped = pageData!!.ayahs.groupBy { it.surah?.number ?: 0 }
                        grouped.forEach { (surahNum, ayahs) ->
                            val sName = ayahs.firstOrNull()?.surah?.name ?: pageData!!.surahs[surahNum.toString()]?.name ?: ""
                            if (ayahs.any { it.numberInSurah == 1 } && sName.isNotEmpty()) {
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = colors.goldSurface.copy(alpha = if (colors.isDark) 0.55f else 0.9f),
                                    border = BorderStroke(1.dp, colors.goldBorder),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(vertical = 10.dp),
                                ) {
                                    Text(
                                        text = "۞  سورة ${ArabicUtils.cleanSurahName(sName)}  ۞",
                                        style = MaterialTheme.typography.titleLarge,
                                        color = colors.goldAccent,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.padding(vertical = 10.dp),
                                    )
                                }
                                if (surahNum != 1 && surahNum != 9) {
                                    Text(
                                        text = ArabicUtils.BASMALA_UTHMANI,
                                        fontFamily = fontSpec.fontFamily,
                                        fontSize = (fontSizeSp.value * 0.9f).sp,
                                        color = colors.readingText,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.fillMaxWidth().padding(bottom = 10.dp),
                                    )
                                }
                            }
                            ayahs.forEach { ayah ->
                                val cleanText = ArabicUtils.stripLeadingBasmala(ayah.text, surahNum, ayah.numberInSurah)
                                val isHighlighted = highlightedAyah?.first == surahNum &&
                                    highlightedAyah.second == ayah.numberInSurah
                                val highlightProgress by animateFloatAsState(
                                    targetValue = if (isHighlighted) 1f else 0f,
                                    animationSpec = tween(durationMillis = if (isHighlighted) 180 else 220),
                                    label = "textAyahHighlightProgress",
                                )
                                val textFillBase = if (colors.isDark) Color(0xFFD5B05A) else Color(0xFFF6DC8C)
                                val textFillAlpha = if (colors.isDark) 0.22f else 0.34f
                                val textAccentBase = if (colors.isDark) Color(0xFFD5B05A) else Color(0xFFC89B38)
                                Text(
                                    text = "$cleanText ﴿${ArabicUtils.toArabicDigits(ayah.numberInSurah)}﴾",
                                    fontFamily = fontSpec.fontFamily,
                                    fontSize = fontSizeSp,
                                    lineHeight = lineHeightSp,
                                    color = colors.readingText,
                                    textAlign = TextAlign.Justify,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .drawBehind {
                                            if (highlightProgress > 0.01f) {
                                                val corner = CornerRadius(12.dp.toPx(), 12.dp.toPx())
                                                drawRoundRect(
                                                    color = textFillBase.copy(alpha = textFillAlpha * highlightProgress),
                                                    cornerRadius = corner,
                                                )
                                                drawRoundRect(
                                                    color = textAccentBase.copy(alpha = 0.30f * highlightProgress),
                                                    cornerRadius = corner,
                                                    style = Stroke(width = 0.8.dp.toPx()),
                                                )
                                                // Refined RTL start-edge vertical gold ribbon
                                                val barW = 3.dp.toPx()
                                                val barInsetY = 6.dp.toPx().coerceAtMost(size.height * 0.2f)
                                                drawRoundRect(
                                                    color = textAccentBase.copy(alpha = 0.85f * highlightProgress),
                                                    topLeft = Offset(size.width - barW - 2.dp.toPx(), barInsetY),
                                                    size = Size(barW, (size.height - barInsetY * 2f).coerceAtLeast(4f)),
                                                    cornerRadius = CornerRadius(barW / 2f, barW / 2f),
                                                )
                                            }
                                        }
                                        .combinedClickable(
                                            onClick = onTapBackground,
                                            onLongClick = {
                                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                                onLongPressAyah(ayah, sName)
                                            },
                                        )
                                        .padding(start = 10.dp, end = 12.dp, top = 5.dp, bottom = 5.dp),
                                )
                            }
                        }
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "— ${ArabicUtils.toArabicDigits(pageNumber)} —",
                            style = MaterialTheme.typography.labelMedium,
                            color = colors.goldAccent,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
    }
}
