package com.sadiqalmuslim.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarOutline
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sadiqalmuslim.data.local.QuranStudyRepository
import com.sadiqalmuslim.data.model.AppSettings
import com.sadiqalmuslim.data.model.AyahNote
import com.sadiqalmuslim.data.model.AyahStudyBundle
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.StudyTab
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.ShareHelper
import com.sadiqalmuslim.data.util.StudyTextFormatter
import com.sadiqalmuslim.data.util.resolveQuranFont
import com.sadiqalmuslim.ui.components.AyahPersonalNoteCard
import com.sadiqalmuslim.ui.components.AyahStudyTabBar
import com.sadiqalmuslim.ui.components.AyahStudyTabBody
import com.sadiqalmuslim.ui.components.HeritageScreenHeader
import com.sadiqalmuslim.ui.components.RootExplorerSheet
import com.sadiqalmuslim.ui.components.SoftCard
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import kotlinx.coroutines.launch

@Composable
fun UnderstandingScreen(
    meta: QuranMeta?,
    settings: AppSettings,
    initialTarget: Pair<Int, Int>,
    initialTab: StudyTab = StudyTab.TAFSIR,
    ayahNotes: List<AyahNote> = emptyList(),
    studyRepo: QuranStudyRepository,
    api: QuranApiClient,
    bottomPadding: Dp,
    onOpenSettings: () -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onToggleFavoriteAyah: (surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String) -> Unit = { _, _, _, _, _ -> },
    onSaveAyahNote: (surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String, note: String) -> Unit = { _, _, _, _, _, _ -> },
    onJumpToPage: (Int) -> Unit = {},
    onPlayAyahSample: (globalAyah: Int, surahName: String, ayahInSurah: Int) -> Unit,
) {
    val colors = LocalSadiqColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val fontSpec = remember(settings.quranFontId) { resolveQuranFont(settings.quranFontId) }

    var activeTab by remember { mutableStateOf(initialTab) }
    var surahNumber by remember { mutableIntStateOf(initialTarget.first.coerceIn(1, 114)) }
    var ayahNumber by remember { mutableIntStateOf(initialTarget.second.coerceAtLeast(1)) }
    var showSurahMenu by remember { mutableStateOf(false) }
    var showAyahMenu by remember { mutableStateOf(false) }

    LaunchedEffect(initialTarget, initialTab) {
        surahNumber = initialTarget.first.coerceIn(1, 114)
        ayahNumber = initialTarget.second.coerceAtLeast(1)
        activeTab = initialTab
    }

    var bundle by remember { mutableStateOf<AyahStudyBundle?>(null) }
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var exploredRoot by remember { mutableStateOf<String?>(null) }

    val activeNoteRecord = remember(ayahNotes, surahNumber, ayahNumber) {
        ayahNotes.firstOrNull { it.surah == surahNumber && it.ayah == ayahNumber }
    }
    val isFavorite = activeNoteRecord?.isFavorite == true

    val surahRefs = remember(meta) { meta?.surahs?.references.orEmpty() }
    val activeSurahRef = remember(surahNumber, surahRefs) { surahRefs.firstOrNull { it.number == surahNumber } }
    val maxAyahs = activeSurahRef?.numberOfAyahs ?: 7
    val cleanSurahName = ArabicUtils.cleanSurahName(activeSurahRef?.name ?: "سورة ${ArabicUtils.toArabicDigits(surahNumber)}")

    LaunchedEffect(surahNumber, ayahNumber) {
        loading = true
        error = null
        runCatching { studyRepo.getAyahBundle(surahNumber, ayahNumber) }
            .onSuccess { res ->
                if (res != null) bundle = res
                else error = "تعذر العثور على بيانات هذه الآية."
            }
            .onFailure { error = ArabicUtils.userErrorMessage(it, "تعذر فتح قاعدة البيانات المحلية.") }
        loading = false
    }

    val sampleInfo = remember(bundle?.globalAyah, settings.defaultReciterId) {
        bundle?.let { QuranApiClient.getAyahSampleAudio(settings.defaultReciterId, it.globalAyah) }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background),
    ) {
        HeritageScreenHeader(
            title = "التفسير وعلوم الآية",
            subtitle = "تفسير، إعراب، مفردات، نزول، تدبر، تجويد وقراءات — بدون نت",
            onOpenSettings = onOpenSettings,
        )

        val availableTabs = remember(bundle) {
            bundle?.let { StudyTextFormatter.availableTabs(it) } ?: emptySet()
        }
        AyahStudyTabBar(
            selectedTab = activeTab,
            availableTabs = availableTabs,
            onSelect = { activeTab = it },
            contentPadding = PaddingValues(horizontal = 16.dp),
            modifier = Modifier.padding(vertical = 6.dp),
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 18.dp, end = 18.dp, top = 8.dp, bottom = bottomPadding + 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Pill selectors for Surah & Ayah + quick prev/next navigation
            item {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth(),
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
                        modifier = Modifier.testTag("understanding_prev_ayah"),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, contentDescription = "الآية السابقة", tint = colors.onBackground)
                    }

                    Box(modifier = Modifier.weight(1.35f)) {
                        Surface(
                            onClick = { showSurahMenu = true },
                            shape = RoundedCornerShape(16.dp),
                            color = colors.surface,
                            shadowElevation = if (colors.isDark) 0.dp else 2.dp,
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("understanding_surah_picker"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    "${ArabicUtils.toArabicDigits(surahNumber)}. $cleanSurahName",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colors.onBackground,
                                    maxLines = 1,
                                )
                                Icon(Icons.Filled.ExpandMore, contentDescription = null, tint = colors.onSurfaceMuted)
                            }
                        }
                        DropdownMenu(expanded = showSurahMenu, onDismissRequest = { showSurahMenu = false }) {
                            surahRefs.forEach { ref ->
                                DropdownMenuItem(
                                    text = { Text("${ArabicUtils.toArabicDigits(ref.number)}. ${ArabicUtils.cleanSurahName(ref.name)}") },
                                    onClick = {
                                        showSurahMenu = false
                                        surahNumber = ref.number
                                        ayahNumber = 1
                                    },
                                )
                            }
                        }
                    }

                    Box(modifier = Modifier.weight(0.95f)) {
                        Surface(
                            onClick = { showAyahMenu = true },
                            shape = RoundedCornerShape(16.dp),
                            color = colors.surface,
                            shadowElevation = if (colors.isDark) 0.dp else 2.dp,
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("understanding_ayah_picker"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    "آية ${ArabicUtils.toArabicDigits(ayahNumber)}",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = colors.onBackground,
                                )
                                Icon(Icons.Filled.ExpandMore, contentDescription = null, tint = colors.onSurfaceMuted)
                            }
                        }
                        DropdownMenu(expanded = showAyahMenu, onDismissRequest = { showAyahMenu = false }) {
                            (1..maxAyahs).forEach { n ->
                                DropdownMenuItem(
                                    text = { Text("الآية ${ArabicUtils.toArabicDigits(n)}") },
                                    onClick = {
                                        showAyahMenu = false
                                        ayahNumber = n
                                    },
                                )
                            }
                        }
                    }

                    IconButton(
                        onClick = {
                            scope.launch {
                                studyRepo.getAdjacentAyah(surahNumber, ayahNumber, 1)?.let { (s, a) ->
                                    surahNumber = s
                                    ayahNumber = a
                                }
                            }
                        },
                        modifier = Modifier.testTag("understanding_next_ayah"),
                    ) {
                        Icon(Icons.AutoMirrored.Filled.KeyboardArrowLeft, contentDescription = "الآية التالية", tint = colors.onBackground)
                    }
                }
            }

            // Elevated Verse Card + Audio / Share / Font-size controls
            if (activeTab != StudyTab.TAJWEED) {
                item {
                    SoftCard(
                        color = colors.readingBackground,
                        cornerRadius = 24.dp,
                        contentPadding = 20.dp,
                        elevation = 4.dp,
                    ) {
                        when {
                            loading -> Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = colors.primaryAction)
                            }
                            error != null -> Text(error!!, color = colors.danger)
                            bundle != null -> {
                                val rawText = ArabicUtils.stripLeadingBasmala(bundle!!.text, surahNumber, ayahNumber)
                                Text(
                                    text = "$rawText ﴿${ArabicUtils.toArabicDigits(ayahNumber)}﴾",
                                    fontFamily = fontSpec.fontFamily,
                                    fontSize = (26f * fontSpec.sizeScale).sp,
                                    lineHeight = (26f * fontSpec.sizeScale * fontSpec.lineHeightMultiplier).sp,
                                    color = colors.readingText,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                                Spacer(Modifier.height(12.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = "سورة $cleanSurahName  •  ص ${ArabicUtils.toArabicDigits(bundle!!.page)}  •  ج ${ArabicUtils.toArabicDigits(bundle!!.juz)}",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = colors.goldAccent,
                                    )
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    ) {
                                        IconButton(
                                            onClick = { onUpdateSettings { it.copy(tafsirFontSize = (it.tafsirFontSize - 1).coerceAtLeast(14)) } },
                                        ) { Icon(Icons.Filled.Remove, contentDescription = "تصغير خط الشرح") }
                                        Text(ArabicUtils.toArabicDigits(settings.tafsirFontSize), style = MaterialTheme.typography.labelLarge)
                                        IconButton(
                                            onClick = { onUpdateSettings { it.copy(tafsirFontSize = (it.tafsirFontSize + 1).coerceAtMost(30)) } },
                                        ) { Icon(Icons.Filled.Add, contentDescription = "تكبير خط الشرح") }
                                        Surface(
                                            onClick = { onPlayAyahSample(bundle!!.globalAyah, cleanSurahName, ayahNumber) },
                                            shape = CircleShape,
                                            color = colors.primarySoft,
                                            modifier = Modifier.testTag("understanding_listen_button"),
                                        ) {
                                            Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                                                Icon(Icons.Filled.Headphones, contentDescription = "الاستماع للآية", tint = colors.primaryAction, modifier = Modifier.size(20.dp))
                                            }
                                        }
                                        Surface(
                                            onClick = {
                                                onToggleFavoriteAyah(bundle!!.surah, bundle!!.ayah, bundle!!.page, cleanSurahName, bundle!!.text)
                                            },
                                            shape = CircleShape,
                                            color = if (isFavorite) colors.goldSurface else colors.surfaceVariant,
                                            modifier = Modifier.testTag("understanding_favorite_button"),
                                        ) {
                                            Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                                                Icon(
                                                    if (isFavorite) Icons.Filled.Star else Icons.Outlined.StarOutline,
                                                    contentDescription = if (isFavorite) "إزالة من المفضلة" else "إضافة للمفضلة",
                                                    tint = if (isFavorite) colors.goldAccent else colors.onSurfaceMuted,
                                                    modifier = Modifier.size(20.dp),
                                                )
                                            }
                                        }
                                        Surface(
                                            onClick = {
                                                scope.launch {
                                                    ShareHelper.shareAyahAsImage(context, rawText, cleanSurahName, ayahNumber, colors.isDark)
                                                }
                                            },
                                            shape = CircleShape,
                                            color = colors.goldSurface,
                                            modifier = Modifier.testTag("understanding_share_button"),
                                        ) {
                                            Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                                                Icon(Icons.Filled.Share, contentDescription = "مشاركة الآية كصورة", tint = colors.goldAccent, modifier = Modifier.size(20.dp))
                                            }
                                        }
                                    }
                                }
                                if (sampleInfo?.isFallback == true) {
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = "المقطع الصوتي المتاح بصوت ${sampleInfo.reciterName}",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.onSurfaceMuted,
                                    )
                                }
                            }
                        }
                    }
                }
            }

            if (bundle != null && !loading) {
                item {
                    AyahStudyTabBody(
                        tab = activeTab,
                        bundle = bundle!!,
                        settings = settings,
                        api = api,
                        onUpdateSettings = onUpdateSettings,
                        onExploreRoot = { exploredRoot = it },
                    )
                }
                item {
                    AyahPersonalNoteCard(
                        surah = bundle!!.surah,
                        ayah = bundle!!.ayah,
                        savedNote = activeNoteRecord?.note.orEmpty(),
                        onSaveNote = { text ->
                            onSaveAyahNote(bundle!!.surah, bundle!!.ayah, bundle!!.page, cleanSurahName, bundle!!.text, text)
                        },
                    )
                }
            } else if (loading && activeTab == StudyTab.TAJWEED) {
                item {
                    Box(Modifier.fillMaxWidth().padding(32.dp), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = colors.primaryAction)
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
                onJumpToPage(page)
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
