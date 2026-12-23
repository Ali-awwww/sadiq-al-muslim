package com.sadiqalmuslim.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.material.icons.filled.AutoStories
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.sadiqalmuslim.data.local.QuranStudyRepository
import com.sadiqalmuslim.data.model.AyahNote
import com.sadiqalmuslim.data.model.BookmarkItem
import com.sadiqalmuslim.data.model.OfflineSearchResult
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.model.SearchScope
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.KhatmaLogic
import com.sadiqalmuslim.data.util.resolveQuranFont
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun IndexDialog(
    meta: QuranMeta?,
    currentPage: Int,
    onJumpToPage: (Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    var tab by remember { mutableIntStateOf(0) }
    var filterQuery by remember { mutableStateOf("") }
    var pageInput by remember { mutableStateOf(currentPage.toString()) }
    var pageError by remember { mutableStateOf<String?>(null) }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = colors.surface,
            border = BorderStroke(1.dp, colors.border),
            modifier = Modifier.fillMaxWidth().heightIn(max = 560.dp),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("الفهرس والانتقال السريع", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    TextButton(onClick = onDismiss) { Text("إغلاق") }
                }
                TabRow(
                    selectedTabIndex = tab,
                    containerColor = colors.surface,
                    contentColor = colors.onBackground,
                ) {
                    Tab(selected = tab == 0, onClick = { tab = 0 }, text = { Text("السور") })
                    Tab(selected = tab == 1, onClick = { tab = 1 }, text = { Text("الأجزاء") })
                    Tab(selected = tab == 2, onClick = { tab = 2 }, text = { Text("صفحة") })
                }
                Spacer(modifier = Modifier.height(10.dp))
                when (tab) {
                    0 -> {
                        OutlinedTextField(
                            value = filterQuery,
                            onValueChange = { filterQuery = it },
                            placeholder = { Text("ابحث باسم السورة أو رقمها...") },
                            leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Spacer(modifier = Modifier.height(8.dp))
                        val surahs = meta?.surahs?.references.orEmpty()
                        val normQ = ArabicUtils.normalizeArabicSearch(filterQuery)
                        val filtered = surahs.filter { s ->
                            normQ.isEmpty() ||
                                ArabicUtils.normalizeArabicSearch(s.name).contains(normQ) ||
                                s.englishName.lowercase().contains(normQ) ||
                                s.number.toString() == ArabicUtils.toLatinDigits(filterQuery).trim()
                        }
                        LazyColumn(modifier = Modifier.heightIn(max = 360.dp)) {
                            items(filtered, key = { it.number }) { s ->
                                val startPage = ArabicUtils.resolvePageFromMeta(meta?.pages?.references, s.number, 1)
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            onJumpToPage(startPage)
                                            onDismiss()
                                        }
                                        .padding(vertical = 10.dp, horizontal = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Surface(
                                        shape = RoundedCornerShape(8.dp),
                                        color = colors.surfaceVariant,
                                        modifier = Modifier.size(34.dp),
                                    ) {
                                        Row(horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                                            Text(ArabicUtils.toArabicDigits(s.number), style = MaterialTheme.typography.labelLarge, color = colors.onBackground)
                                        }
                                    }
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(ArabicUtils.cleanSurahName(s.name), style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                        val rev = ArabicUtils.getRevelationLabel(s.revelationType)
                                        val sub = buildString {
                                            if (rev.isNotEmpty()) append("$rev · ")
                                            append(ArabicUtils.ayahsLabel(s.numberOfAyahs))
                                        }
                                        Text(sub, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                    }
                                    Text("ص ${ArabicUtils.toArabicDigits(startPage)}", style = MaterialTheme.typography.labelMedium, color = colors.onSurfaceMuted)
                                }
                                HorizontalDivider(color = colors.border.copy(alpha = 0.5f))
                            }
                        }
                    }
                    1 -> {
                        val starts = KhatmaLogic.getJuzStartPages(meta)
                        LazyColumn(modifier = Modifier.heightIn(max = 380.dp)) {
                            items((1..30).toList()) { juz ->
                                val startPage = starts.getOrElse(juz - 1) { 1 }
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clickable {
                                            onJumpToPage(startPage)
                                            onDismiss()
                                        }
                                        .padding(vertical = 12.dp, horizontal = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text("الجزء ${ArabicUtils.toArabicDigits(juz)}", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                    Text("صفحة ${ArabicUtils.toArabicDigits(startPage)}", style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                }
                                HorizontalDivider(color = colors.border.copy(alpha = 0.5f))
                            }
                        }
                    }
                    2 -> {
                        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            Text("أدخل رقم الصفحة (من ١ إلى ٦٠٤)", style = MaterialTheme.typography.bodyMedium, color = colors.onSurfaceMuted)
                            OutlinedTextField(
                                value = pageInput,
                                onValueChange = {
                                    pageInput = it
                                    pageError = null
                                },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Go),
                                keyboardActions = KeyboardActions(onGo = {
                                    val n = ArabicUtils.parsePageNumber(pageInput)
                                    if (n != null && n in 1..604) {
                                        onJumpToPage(n)
                                        onDismiss()
                                    } else {
                                        pageError = "أدخل رقماً صحيحاً بين ١ و٦٠٤"
                                    }
                                }),
                                singleLine = true,
                                isError = pageError != null,
                                supportingText = pageError?.let { { Text(it) } },
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Button(
                                onClick = {
                                    val n = ArabicUtils.parsePageNumber(pageInput)
                                    if (n != null && n in 1..604) {
                                        onJumpToPage(n)
                                        onDismiss()
                                    } else {
                                        pageError = "أدخل رقماً صحيحاً بين ١ و٦٠٤"
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = colors.primaryAction, contentColor = colors.onPrimaryAction),
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text("انتقال")
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun SearchDialog(
    studyRepo: QuranStudyRepository,
    meta: QuranMeta?,
    quranFontId: String,
    onJumpToPage: (Int) -> Unit,
    onStudyAyah: (surah: Int, ayah: Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val scope = rememberCoroutineScope()
    val fontSpec = remember(quranFontId) { resolveQuranFont(quranFontId) }
    var query by remember { mutableStateOf("") }
    var activeScope by remember { mutableStateOf(SearchScope.AYAHS) }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var results by remember { mutableStateOf<List<OfflineSearchResult>>(emptyList()) }
    var searched by remember { mutableStateOf(false) }

    val executeSearch: (String, SearchScope) -> Unit = { q, s ->
        val clean = q.trim()
        if (clean.length >= 2) {
            scope.launch {
                loading = true
                error = null
                searched = true
                runCatching { studyRepo.searchOffline(clean, s) }
                    .onSuccess { results = it }
                    .onFailure { error = ArabicUtils.userErrorMessage(it, "تعذر إجراء البحث المحلي") }
                loading = false
            }
        } else {
            results = emptyList()
            searched = false
        }
    }

    // Live debounced offline search
    LaunchedEffect(query, activeScope) {
        val clean = query.trim()
        if (clean.length < 2) {
            results = emptyList()
            searched = false
            return@LaunchedEffect
        }
        delay(220L)
        loading = true
        error = null
        searched = true
        runCatching { studyRepo.searchOffline(clean, activeScope) }
            .onSuccess { results = it }
            .onFailure { error = ArabicUtils.userErrorMessage(it, "تعذر إجراء البحث المحلي") }
        loading = false
    }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = colors.surface,
            border = BorderStroke(1.dp, colors.border),
            modifier = Modifier.fillMaxWidth().heightIn(max = 620.dp),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("البحث الشامل بدون إنترنت", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                        Text("آيات وتفسير ومفردات وموضوعات — فوري", style = MaterialTheme.typography.labelSmall, color = colors.onSurfaceMuted)
                    }
                    TextButton(onClick = onDismiss) { Text("إغلاق") }
                }

                Spacer(Modifier.height(6.dp))

                Row(
                    modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    SearchScope.entries.forEach { s ->
                        val selected = s == activeScope
                        FilterChip(
                            selected = selected,
                            onClick = { activeScope = s },
                            label = { Text(s.label) },
                            colors = FilterChipDefaults.filterChipColors(
                                selectedContainerColor = colors.primarySoft,
                                selectedLabelColor = colors.primaryAction,
                            ),
                            modifier = Modifier.defaultMinSize(minHeight = 48.dp).testTag("search_scope_${s.name.lowercase()}"),
                        )
                    }
                }

                Spacer(Modifier.height(6.dp))

                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = query,
                        onValueChange = { query = it },
                        placeholder = {
                            Text(
                                when (activeScope) {
                                    SearchScope.AYAHS -> "اكتب كلمة أو آية (بدون تشكيل)..."
                                    SearchScope.TAFSIR -> "ابحث داخل الميسر والجلالين..."
                                    SearchScope.MEANINGS -> "ابحث عن مفردة أو معناها..."
                                    SearchScope.TOPICS -> "مثال: الصبر، التوحيد، الجنة..."
                                }
                            )
                        },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(onSearch = { executeSearch(query, activeScope) }),
                        modifier = Modifier.weight(1f).testTag("offline_search_input"),
                    )
                    Button(
                        onClick = { executeSearch(query, activeScope) },
                        colors = ButtonDefaults.buttonColors(containerColor = colors.primaryAction, contentColor = colors.onPrimaryAction),
                        modifier = Modifier.defaultMinSize(minHeight = 48.dp).testTag("offline_search_button"),
                    ) {
                        Icon(Icons.Filled.Search, contentDescription = "بحث", modifier = Modifier.size(18.dp))
                    }
                }

                Spacer(modifier = Modifier.height(10.dp))

                when {
                    loading -> Row(modifier = Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = colors.primaryAction)
                        Spacer(modifier = Modifier.width(10.dp))
                        Text("جارٍ البحث الفوري…", color = colors.onSurfaceMuted)
                    }
                    error != null -> Text(error.orEmpty(), color = colors.danger, modifier = Modifier.padding(8.dp))
                    searched && results.isEmpty() -> Text("لم يُعثر على نتائج مطابقة في ${activeScope.label}.", color = colors.onSurfaceMuted, modifier = Modifier.padding(8.dp))
                    !searched -> Text(
                        "اكتب حرفين على الأقل للبحث الفوري في جميع آيات القرآن دون الحاجة للإنترنت.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceMuted,
                        modifier = Modifier.padding(vertical = 12.dp),
                    )
                    else -> {
                        Text(
                            text = "عدد النتائج: ${ArabicUtils.toArabicDigits(results.size)}${if (results.size >= 120) " (أول ١٢٠)" else ""}",
                            style = MaterialTheme.typography.labelMedium,
                            color = colors.onSurfaceMuted,
                            modifier = Modifier.padding(bottom = 6.dp),
                        )
                        LazyColumn(
                            modifier = Modifier.heightIn(max = 390.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            items(results, key = { "${it.scope.name}:${it.surah}:${it.ayah}" }) { m ->
                                val sName = meta?.surahs?.references?.firstOrNull { it.number == m.surah }?.name
                                    ?.let { ArabicUtils.cleanSurahName(it) } ?: "سورة ${ArabicUtils.toArabicDigits(m.surah)}"
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = colors.surfaceVariant.copy(alpha = 0.45f),
                                    border = BorderStroke(1.dp, colors.border),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp),
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Text(
                                                text = "سورة $sName · الآية ${ArabicUtils.toArabicDigits(m.ayah)}",
                                                style = MaterialTheme.typography.labelLarge,
                                                color = colors.goldAccent,
                                            )
                                            Text(
                                                text = "ص ${ArabicUtils.toArabicDigits(m.page)} · ج ${ArabicUtils.toArabicDigits(m.juz)}",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = colors.onSurfaceMuted,
                                            )
                                        }
                                        Text(
                                            text = m.text,
                                            fontFamily = fontSpec.fontFamily,
                                            fontSize = 17.sp,
                                            lineHeight = 29.sp,
                                            color = colors.readingText,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis,
                                        )
                                        if (!m.snippet.isNullOrBlank()) {
                                            Surface(
                                                shape = RoundedCornerShape(10.dp),
                                                color = colors.goldSurface.copy(alpha = if (colors.isDark) 0.25f else 0.5f),
                                                modifier = Modifier.fillMaxWidth(),
                                            ) {
                                                Text(
                                                    text = buildString {
                                                        if (!m.matchedLabel.isNullOrBlank()) append("${m.matchedLabel}: ")
                                                        append(m.snippet)
                                                    },
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = colors.onBackground,
                                                    maxLines = 3,
                                                    overflow = TextOverflow.Ellipsis,
                                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                                )
                                            }
                                        }
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                                        ) {
                                            OutlinedButton(
                                                onClick = {
                                                    onJumpToPage(m.page)
                                                    onDismiss()
                                                },
                                                shape = RoundedCornerShape(10.dp),
                                                modifier = Modifier.weight(1f).defaultMinSize(minHeight = 48.dp),
                                            ) {
                                                Icon(Icons.Filled.MenuBook, contentDescription = null, modifier = Modifier.size(16.dp))
                                                Spacer(Modifier.width(4.dp))
                                                Text("انتقال")
                                            }
                                            Surface(
                                                onClick = {
                                                    onDismiss()
                                                    onStudyAyah(m.surah, m.ayah)
                                                },
                                                shape = RoundedCornerShape(10.dp),
                                                color = colors.primarySoft,
                                                modifier = Modifier.weight(1f).defaultMinSize(minHeight = 48.dp),
                                            ) {
                                                Row(
                                                    horizontalArrangement = Arrangement.Center,
                                                    verticalAlignment = Alignment.CenterVertically,
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 10.dp),
                                                ) {
                                                    Icon(Icons.Filled.AutoStories, contentDescription = null, tint = colors.primaryAction, modifier = Modifier.size(16.dp))
                                                    Spacer(Modifier.width(4.dp))
                                                    Text("دراسة", style = MaterialTheme.typography.labelLarge, color = colors.primaryAction)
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
        }
    }
}

@Composable
fun BookmarksDialog(
    bookmarks: List<BookmarkItem>,
    ayahNotes: List<AyahNote> = emptyList(),
    onJumpToPage: (Int) -> Unit,
    onStudyAyah: (surah: Int, ayah: Int) -> Unit,
    onDelete: (BookmarkItem) -> Unit,
    onRemoveFavorite: (surah: Int, ayah: Int) -> Unit = { _, _ -> },
    onDeleteNote: (surah: Int, ayah: Int) -> Unit = { _, _ -> },
    onDismiss: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    var activeTab by remember { mutableIntStateOf(0) }
    val favorites = remember(ayahNotes) { ayahNotes.filter { it.isFavorite }.sortedByDescending { it.updatedAt } }
    val notesOnly = remember(ayahNotes) { ayahNotes.filter { it.note.isNotBlank() }.sortedByDescending { it.updatedAt } }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = colors.surface,
            border = BorderStroke(1.dp, colors.border),
            modifier = Modifier.fillMaxWidth().heightIn(max = 580.dp),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("المحفوظات والتدبرات", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    TextButton(onClick = onDismiss) { Text("إغلاق") }
                }

                TabRow(
                    selectedTabIndex = activeTab,
                    containerColor = colors.surface,
                    contentColor = colors.primaryAction,
                ) {
                    Tab(selected = activeTab == 0, onClick = { activeTab = 0 }, text = { Text("العلامات (${ArabicUtils.toArabicDigits(bookmarks.size)})", maxLines = 1) })
                    Tab(selected = activeTab == 1, onClick = { activeTab = 1 }, text = { Text("المفضلة (${ArabicUtils.toArabicDigits(favorites.size)})", maxLines = 1) })
                    Tab(selected = activeTab == 2, onClick = { activeTab = 2 }, text = { Text("ملاحظاتي (${ArabicUtils.toArabicDigits(notesOnly.size)})", maxLines = 1) })
                }

                Spacer(Modifier.height(10.dp))

                when (activeTab) {
                    0 -> if (bookmarks.isEmpty()) {
                        EmptySavedNotice(Icons.Filled.Bookmark, "لا توجد علامات مرجعية بعد.")
                    } else {
                        LazyColumn(modifier = Modifier.heightIn(max = 390.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(bookmarks, key = { it.id }) { b ->
                                val title = if (b.type == "ayah" && b.surahName != null && b.ayahNumber != null) {
                                    "سورة ${ArabicUtils.cleanSurahName(b.surahName)} · الآية ${ArabicUtils.toArabicDigits(b.ayahNumber)}"
                                } else {
                                    "الصفحة ${ArabicUtils.toArabicDigits(b.page)}"
                                }
                                SavedItemRow(
                                    title = title,
                                    body = b.ayahText ?: "صفحة ${ArabicUtils.toArabicDigits(b.page)}",
                                    note = null,
                                    showStudy = b.surahNumber != null && b.ayahNumber != null,
                                    onJump = { onJumpToPage(b.page); onDismiss() },
                                    onStudy = {
                                        if (b.surahNumber != null && b.ayahNumber != null) {
                                            onDismiss()
                                            onStudyAyah(b.surahNumber, b.ayahNumber)
                                        }
                                    },
                                    onDelete = { onDelete(b) },
                                )
                            }
                        }
                    }

                    1 -> if (favorites.isEmpty()) {
                        EmptySavedNotice(Icons.Filled.Star, "لم تضف آيات إلى المفضلة بعد. افتح أي آية واضغط على النجمة.")
                    } else {
                        LazyColumn(modifier = Modifier.heightIn(max = 390.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(favorites, key = { it.key }) { item ->
                                SavedItemRow(
                                    title = "سورة ${ArabicUtils.cleanSurahName(item.surahName)} · الآية ${ArabicUtils.toArabicDigits(item.ayah)}",
                                    body = item.ayahText,
                                    note = item.note.takeIf { it.isNotBlank() },
                                    showStudy = true,
                                    onJump = { onJumpToPage(item.page); onDismiss() },
                                    onStudy = { onDismiss(); onStudyAyah(item.surah, item.ayah) },
                                    onDelete = { onRemoveFavorite(item.surah, item.ayah) },
                                )
                            }
                        }
                    }

                    2 -> if (notesOnly.isEmpty()) {
                        EmptySavedNotice(Icons.Filled.Edit, "لا توجد ملاحظات شخصية بعد. اكتب تأملاتك داخل نافذة دراسة الآية.")
                    } else {
                        LazyColumn(modifier = Modifier.heightIn(max = 390.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            items(notesOnly, key = { it.key }) { item ->
                                SavedItemRow(
                                    title = "سورة ${ArabicUtils.cleanSurahName(item.surahName)} · الآية ${ArabicUtils.toArabicDigits(item.ayah)}",
                                    body = item.ayahText,
                                    note = item.note,
                                    showStudy = true,
                                    onJump = { onJumpToPage(item.page); onDismiss() },
                                    onStudy = { onDismiss(); onStudyAyah(item.surah, item.ayah) },
                                    onDelete = { onDeleteNote(item.surah, item.ayah) },
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptySavedNotice(icon: androidx.compose.ui.graphics.vector.ImageVector, message: String) {
    val colors = LocalSadiqColors.current
    Column(
        modifier = Modifier.fillMaxWidth().padding(vertical = 36.dp, horizontal = 12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(icon, contentDescription = null, tint = colors.onSurfaceMuted.copy(alpha = 0.5f), modifier = Modifier.size(36.dp))
        Spacer(modifier = Modifier.height(8.dp))
        Text(message, style = MaterialTheme.typography.bodyMedium, color = colors.onSurfaceMuted)
    }
}

@Composable
private fun SavedItemRow(
    title: String,
    body: String,
    note: String?,
    showStudy: Boolean,
    onJump: () -> Unit,
    onStudy: () -> Unit,
    onDelete: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = colors.surfaceVariant.copy(alpha = 0.45f),
        border = BorderStroke(1.dp, colors.border),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(title, style = MaterialTheme.typography.titleSmall, color = colors.goldAccent, modifier = Modifier.weight(1f))
                IconButton(onClick = onDelete) {
                    Icon(Icons.Filled.Delete, contentDescription = "حذف", tint = colors.danger, modifier = Modifier.size(19.dp))
                }
            }
            if (body.isNotBlank()) {
                Text(body, style = MaterialTheme.typography.bodySmall, color = colors.onBackground, maxLines = 2, overflow = TextOverflow.Ellipsis)
            }
            if (!note.isNullOrBlank()) {
                Surface(shape = RoundedCornerShape(8.dp), color = colors.goldSurface.copy(alpha = if (colors.isDark) 0.28f else 0.5f)) {
                    Text(note, style = MaterialTheme.typography.bodySmall, color = colors.onBackground, modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp))
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedButton(
                    onClick = onJump,
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.weight(1f).defaultMinSize(minHeight = 48.dp),
                ) {
                    Icon(Icons.Filled.MenuBook, contentDescription = null, modifier = Modifier.size(15.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("انتقال")
                }
                if (showStudy) {
                    Surface(
                        onClick = onStudy,
                        shape = RoundedCornerShape(10.dp),
                        color = colors.primarySoft,
                        modifier = Modifier.weight(1f).defaultMinSize(minHeight = 48.dp),
                    ) {
                        Row(
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 10.dp),
                        ) {
                            Icon(Icons.Filled.AutoStories, contentDescription = null, tint = colors.primaryAction, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("دراسة", style = MaterialTheme.typography.labelLarge, color = colors.primaryAction)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ReciterPickerDialog(
    reciters: List<Reciter>,
    selectedReciterId: Int,
    onSelect: (Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val list = if (reciters.isNotEmpty()) {
        reciters.map { it.id to it.name }
    } else {
        QuranApiClient.ALLOWED_RECITER_IDS.map { it to (QuranApiClient.RECITER_NAMES[it] ?: "") }
    }
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = colors.surface,
            border = BorderStroke(1.dp, colors.border),
            modifier = Modifier.fillMaxWidth().heightIn(max = 500.dp),
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text("اختيار القارئ", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    TextButton(onClick = onDismiss) { Text("إغلاق") }
                }
                LazyColumn(modifier = Modifier.heightIn(max = 380.dp)) {
                    items(list, key = { it.first }) { (id, name) ->
                        val selected = id == selectedReciterId
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable {
                                    onSelect(id)
                                    onDismiss()
                                }
                                .padding(vertical = 12.dp, horizontal = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(name, style = MaterialTheme.typography.bodyLarge, color = colors.onBackground)
                            if (selected) Icon(Icons.Filled.Check, contentDescription = "مختار", tint = colors.goldAccent)
                        }
                        HorizontalDivider(color = colors.border.copy(alpha = 0.5f))
                    }
                }
            }
        }
    }
}
