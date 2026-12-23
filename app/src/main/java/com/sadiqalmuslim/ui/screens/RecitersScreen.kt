package com.sadiqalmuslim.ui.screens

import androidx.activity.compose.BackHandler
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.OfflinePin
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.PlaylistAdd
import androidx.compose.material.icons.filled.PlaylistPlay
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.outlined.StarBorder
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.sadiqalmuslim.audio.AudioUiState
import com.sadiqalmuslim.data.model.Moshaf
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.model.SurahPlaylist
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.ui.DownloadState
import com.sadiqalmuslim.ui.components.HeritageScreenHeader
import com.sadiqalmuslim.ui.components.SoftCard
import com.sadiqalmuslim.ui.components.SoftIconBadge
import com.sadiqalmuslim.ui.components.SoftSectionTitle
import com.sadiqalmuslim.ui.theme.LocalSadiqColors

@Composable
fun RecitersScreen(
    reciters: List<Reciter>,
    recitersLoading: Boolean,
    recitersError: String?,
    meta: QuranMeta?,
    defaultReciterId: Int,
    favouriteSurahs: List<Int>,
    playlists: List<SurahPlaylist>,
    audioState: AudioUiState,
    downloadState: DownloadState,
    cachedAudioUrls: Set<String>,
    bottomPadding: Dp,
    onOpenSettings: () -> Unit,
    onRetryReciters: () -> Unit,
    onRefreshCachedForMoshaf: (Moshaf?) -> Unit,
    onPlaySurah: (Reciter, Moshaf, Int, String, List<Int>) -> Unit,
    onTogglePlayPause: () -> Unit,
    onDownloadSurah: (Moshaf, Int, String) -> Unit,
    onCancelDownload: () -> Unit,
    onDeleteCachedSurah: (Moshaf, Int, String) -> Unit,
    onToggleFavourite: (Int) -> Unit,
    onCreatePlaylist: (String, List<Int>) -> Unit,
    onDeletePlaylist: (String) -> Unit,
    onAddSurahToPlaylist: (String, Int) -> Unit,
) {
    val colors = LocalSadiqColors.current
    var selectedReciterId by remember { mutableStateOf<Int?>(null) }
    var showCreatePlaylist by remember { mutableStateOf(false) }

    val selectedReciter = remember(selectedReciterId, reciters) {
        reciters.firstOrNull { it.id == selectedReciterId }
    }

    if (selectedReciter != null) {
        BackHandler { selectedReciterId = null }
        ReciterAlbumView(
            reciter = selectedReciter,
            meta = meta,
            favouriteSurahs = favouriteSurahs,
            playlists = playlists,
            audioState = audioState,
            downloadState = downloadState,
            cachedAudioUrls = cachedAudioUrls,
            bottomPadding = bottomPadding,
            onBack = { selectedReciterId = null },
            onOpenSettings = onOpenSettings,
            onRefreshCachedForMoshaf = onRefreshCachedForMoshaf,
            onPlaySurah = onPlaySurah,
            onTogglePlayPause = onTogglePlayPause,
            onDownloadSurah = onDownloadSurah,
            onCancelDownload = onCancelDownload,
            onDeleteCachedSurah = onDeleteCachedSurah,
            onToggleFavourite = onToggleFavourite,
            onAddSurahToPlaylist = onAddSurahToPlaylist,
        )
        return
    }

    val unavailableNames = remember(reciters) {
        if (reciters.isEmpty()) emptyList() else QuranApiClient.getUnavailableReciterNames(reciters)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background),
    ) {
        HeritageScreenHeader(
            title = "القرّاء",
            subtitle = "تلاوات مختارة بجودة عالية وإمكانية الحفظ",
            onOpenSettings = onOpenSettings,
        )

        when {
            recitersLoading -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = colors.primaryAction)
                }
            }
            recitersError != null && reciters.isEmpty() -> {
                Box(modifier = Modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(recitersError, color = colors.onSurfaceMuted)
                        Button(onClick = onRetryReciters, modifier = Modifier.testTag("reciters_retry_button")) {
                            Text("إعادة المحاولة")
                        }
                    }
                }
            }
            else -> {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding + 24.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    items(reciters, key = { it.id }) { reciter ->
                        val isDefault = reciter.id == defaultReciterId
                        val bestMoshaf = reciter.moshaf.firstOrNull()
                        SoftCard(
                            contentPadding = 14.dp,
                            color = if (isDefault) colors.goldSurface.copy(alpha = if (colors.isDark) 0.55f else 0.72f) else colors.surface,
                            onClick = { selectedReciterId = reciter.id },
                            modifier = Modifier.testTag("reciter_card_${reciter.id}"),
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                SoftIconBadge(
                                    icon = Icons.Filled.Headphones,
                                    containerColor = if (isDefault) colors.primaryAction else colors.primarySoft,
                                    iconColor = if (isDefault) colors.onPrimaryAction else colors.primaryAction,
                                    size = 50.dp,
                                )
                                Spacer(Modifier.width(14.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        Text(
                                            text = reciter.name,
                                            style = MaterialTheme.typography.titleMedium,
                                            color = colors.onBackground,
                                        )
                                        if (isDefault) {
                                            Spacer(Modifier.width(8.dp))
                                            Text(
                                                text = "الافتراضي",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = colors.goldAccent,
                                                modifier = Modifier
                                                    .background(colors.surface, RoundedCornerShape(50))
                                                    .padding(horizontal = 8.dp, vertical = 2.dp),
                                            )
                                        }
                                    }
                                    Text(
                                        text = bestMoshaf?.name ?: "تلاوة",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = colors.onSurfaceMuted,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Text(
                                    text = "${ArabicUtils.toArabicDigits(reciter.moshaf.size)} رواية",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = colors.primaryAction,
                                    modifier = Modifier
                                        .background(colors.primarySoft, RoundedCornerShape(50))
                                        .padding(horizontal = 10.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }

                    if (unavailableNames.isNotEmpty()) {
                        item {
                            Text(
                                text = "قرّاء غير متاحين حالياً من المصدر: ${unavailableNames.joinToString("، ")}",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.onSurfaceMuted,
                                modifier = Modifier.padding(horizontal = 4.dp),
                            )
                        }
                    }

                    if (favouriteSurahs.isNotEmpty()) {
                        item {
                            Spacer(Modifier.height(6.dp))
                            SoftCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text("السور المفضلة (${ArabicUtils.toArabicDigits(favouriteSurahs.size)})", style = MaterialTheme.typography.titleSmall)
                                    TextButton(
                                        onClick = {
                                            val rec = reciters.firstOrNull { it.id == defaultReciterId } ?: reciters.firstOrNull() ?: return@TextButton
                                            val m = rec.moshaf.firstOrNull() ?: return@TextButton
                                            val first = favouriteSurahs.firstOrNull() ?: return@TextButton
                                            val name = ArabicUtils.cleanSurahName(meta?.surahs?.references?.firstOrNull { it.number == first }?.name ?: "$first")
                                            onPlaySurah(rec, m, first, name, favouriteSurahs)
                                        },
                                    ) {
                                        Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Text("تشغيل الكل")
                                    }
                                }
                                Spacer(Modifier.height(8.dp))
                                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                    items(favouriteSurahs, key = { it }) { num ->
                                        val name = ArabicUtils.cleanSurahName(meta?.surahs?.references?.firstOrNull { it.number == num }?.name ?: "سورة $num")
                                        FilterChip(
                                            selected = true,
                                            onClick = {
                                                val rec = reciters.firstOrNull { it.id == defaultReciterId } ?: reciters.firstOrNull() ?: return@FilterChip
                                                val m = rec.moshaf.firstOrNull() ?: return@FilterChip
                                                onPlaySurah(rec, m, num, name, favouriteSurahs)
                                            },
                                            label = { Text(name) },
                                            colors = FilterChipDefaults.filterChipColors(
                                                selectedContainerColor = colors.primarySoft,
                                                selectedLabelColor = colors.primaryAction,
                                            ),
                                        )
                                    }
                                }
                            }
                        }
                    }

                    item {
                        Spacer(Modifier.height(6.dp))
                        SoftSectionTitle(
                            title = "قوائم التشغيل",
                            trailing = {
                                TextButton(
                                    onClick = { showCreatePlaylist = true },
                                    modifier = Modifier.testTag("create_playlist_button"),
                                ) {
                                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("قائمة جديدة")
                                }
                            },
                        )
                    }

                    if (playlists.isEmpty()) {
                        item {
                            SoftCard(color = colors.surfaceVariant.copy(alpha = 0.55f), elevation = 0.dp) {
                                Text(
                                    text = "أنشئ قوائم مخصصة للسور التي تكرر الاستماع إليها لتشغيلها متتالية بهدوء.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.onSurfaceMuted,
                                )
                            }
                        }
                    } else {
                        items(playlists, key = { it.id }) { pl ->
                            SoftCard(contentPadding = 12.dp) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    SoftIconBadge(
                                        icon = Icons.Filled.PlaylistPlay,
                                        containerColor = colors.goldSurface,
                                        iconColor = colors.goldAccent,
                                        size = 42.dp,
                                    )
                                    Spacer(Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(pl.name, style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                        Text(ArabicUtils.surahsLabel(pl.surahNumbers.size), style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                    }
                                    IconButton(
                                        onClick = {
                                            val rec = reciters.firstOrNull { it.id == defaultReciterId } ?: reciters.firstOrNull() ?: return@IconButton
                                            val m = rec.moshaf.firstOrNull() ?: return@IconButton
                                            val first = pl.surahNumbers.firstOrNull() ?: return@IconButton
                                            val name = ArabicUtils.cleanSurahName(meta?.surahs?.references?.firstOrNull { it.number == first }?.name ?: "$first")
                                            onPlaySurah(rec, m, first, name, pl.surahNumbers)
                                        },
                                    ) {
                                        Icon(Icons.Filled.PlayArrow, contentDescription = "تشغيل القائمة", tint = colors.primaryAction)
                                    }
                                    IconButton(onClick = { onDeletePlaylist(pl.id) }) {
                                        Icon(Icons.Filled.Delete, contentDescription = "حذف القائمة", tint = colors.danger)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreatePlaylist) {
        CreatePlaylistDialog(
            onDismiss = { showCreatePlaylist = false },
            onCreate = { name, surahs ->
                showCreatePlaylist = false
                onCreatePlaylist(name, surahs)
            },
        )
    }
}

@Composable
private fun ReciterAlbumView(
    reciter: Reciter,
    meta: QuranMeta?,
    favouriteSurahs: List<Int>,
    playlists: List<SurahPlaylist>,
    audioState: AudioUiState,
    downloadState: DownloadState,
    cachedAudioUrls: Set<String>,
    bottomPadding: Dp,
    onBack: () -> Unit,
    onOpenSettings: () -> Unit,
    onRefreshCachedForMoshaf: (Moshaf?) -> Unit,
    onPlaySurah: (Reciter, Moshaf, Int, String, List<Int>) -> Unit,
    onTogglePlayPause: () -> Unit,
    onDownloadSurah: (Moshaf, Int, String) -> Unit,
    onCancelDownload: () -> Unit,
    onDeleteCachedSurah: (Moshaf, Int, String) -> Unit,
    onToggleFavourite: (Int) -> Unit,
    onAddSurahToPlaylist: (String, Int) -> Unit,
) {
    val colors = LocalSadiqColors.current
    var selectedMoshafIdx by remember(reciter.id) { mutableIntStateOf(0) }
    val activeMoshaf = reciter.moshaf.getOrNull(selectedMoshafIdx) ?: reciter.moshaf.first()
    var searchQuery by remember { mutableStateOf("") }
    var selectedJuz by remember { mutableStateOf<Int?>(null) }

    LaunchedEffect(activeMoshaf.id) { onRefreshCachedForMoshaf(activeMoshaf) }

    val availableNumbers = remember(activeMoshaf) { QuranApiClient.getAvailableSurahs(activeMoshaf).sorted() }
    val surahRefs = remember(meta) { meta?.surahs?.references?.associateBy { it.number }.orEmpty() }
    val filteredSurahs = remember(availableNumbers, searchQuery, selectedJuz, meta, surahRefs) {
        val normQuery = ArabicUtils.normalizeArabicSearch(searchQuery)
        availableNumbers.filter { num ->
            val ref = surahRefs[num]
            val nameMatch = normQuery.isEmpty() ||
                ArabicUtils.normalizeArabicSearch(ref?.name.orEmpty()).contains(normQuery) ||
                num.toString() == normQuery
            val juzMatch = if (selectedJuz == null || meta == null) true else {
                ArabicUtils.resolveJuzFromMeta(meta.juzs.references, num, 1) == selectedJuz
            }
            nameMatch && juzMatch
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background),
    ) {
        HeritageScreenHeader(
            title = reciter.name,
            subtitle = activeMoshaf.name,
            onBack = onBack,
            onOpenSettings = onOpenSettings,
            trailingAction = {
                Button(
                    onClick = {
                        val first = filteredSurahs.firstOrNull() ?: return@Button
                        val name = ArabicUtils.cleanSurahName(surahRefs[first]?.name ?: "$first")
                        onPlaySurah(reciter, activeMoshaf, first, name, filteredSurahs)
                    },
                    shape = RoundedCornerShape(50),
                    colors = ButtonDefaults.buttonColors(containerColor = colors.primaryAction, contentColor = colors.onPrimaryAction),
                    modifier = Modifier.padding(end = 6.dp).testTag("reciter_play_all_button"),
                ) {
                    Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("الكل")
                }
            },
        )

        if (reciter.moshaf.size > 1) {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 20.dp, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                items(reciter.moshaf.indices.toList()) { idx ->
                    val m = reciter.moshaf[idx]
                    FilterChip(
                        selected = idx == selectedMoshafIdx,
                        onClick = { selectedMoshafIdx = idx },
                        label = { Text(m.name, maxLines = 1) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = colors.primarySoft,
                            selectedLabelColor = colors.primaryAction,
                        ),
                    )
                }
            }
        }

        OutlinedTextField(
            value = searchQuery,
            onValueChange = { searchQuery = it },
            placeholder = { Text("ابحث باسم السورة أو رقمها") },
            leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null, tint = colors.onSurfaceMuted) },
            trailingIcon = {
                if (searchQuery.isNotEmpty()) {
                    IconButton(onClick = { searchQuery = "" }) {
                        Icon(Icons.Filled.Close, contentDescription = "مسح البحث")
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(18.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = colors.surface,
                unfocusedContainerColor = colors.surface,
                focusedBorderColor = colors.primaryAction,
                unfocusedBorderColor = colors.border,
            ),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 6.dp)
                .testTag("reciter_surah_search"),
        )

        LazyRow(
            contentPadding = PaddingValues(horizontal = 20.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            item {
                FilterChip(selected = selectedJuz == null, onClick = { selectedJuz = null }, label = { Text("كل الأجزاء") })
            }
            items((1..30).toList()) { j ->
                FilterChip(
                    selected = selectedJuz == j,
                    onClick = { selectedJuz = if (selectedJuz == j) null else j },
                    label = { Text("جزء ${ArabicUtils.toArabicDigits(j)}") },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = colors.primarySoft,
                        selectedLabelColor = colors.primaryAction,
                    ),
                )
            }
        }

        if (downloadState.activeUrl != null) {
            Surface(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 6.dp),
                shape = RoundedCornerShape(16.dp),
                color = colors.goldSurface,
            ) {
                Row(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("جارٍ حفظ سورة ${downloadState.surahName}...", style = MaterialTheme.typography.labelLarge)
                        Spacer(Modifier.height(6.dp))
                        LinearProgressIndicator(progress = { downloadState.progress }, modifier = Modifier.fillMaxWidth())
                    }
                    IconButton(onClick = onCancelDownload) {
                        Icon(Icons.Filled.Close, contentDescription = "إلغاء التحميل")
                    }
                }
            }
        }

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding + 24.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            items(filteredSurahs, key = { it }) { num ->
                val ref = surahRefs[num]
                val cleanName = ArabicUtils.cleanSurahName(ref?.name ?: "سورة $num")
                val url = QuranApiClient.getSurahAudioUrl(activeMoshaf, num)
                val isCached = url in cachedAudioUrls
                val isThisTrack = audioState.activeTrack?.url == url
                val isFav = num in favouriteSurahs
                var showPlMenu by remember { mutableStateOf(false) }

                SoftCard(
                    contentPadding = 10.dp,
                    cornerRadius = 18.dp,
                    color = if (isThisTrack) colors.primarySoft else colors.surface,
                    elevation = if (isThisTrack) 0.dp else 2.dp,
                    onClick = {
                        if (isThisTrack) onTogglePlayPause()
                        else onPlaySurah(reciter, activeMoshaf, num, cleanName, filteredSurahs)
                    },
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .background(if (isThisTrack) colors.primaryAction else colors.surfaceVariant, CircleShape),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                text = ArabicUtils.toArabicDigits(num),
                                style = MaterialTheme.typography.labelLarge,
                                color = if (isThisTrack) colors.onPrimaryAction else colors.onBackground,
                            )
                        }
                        Spacer(Modifier.width(12.dp))
                        Column(modifier = Modifier.weight(1f)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(
                                    text = "سورة $cleanName",
                                    style = MaterialTheme.typography.titleSmall,
                                    color = if (isThisTrack) colors.primaryAction else colors.onBackground,
                                    fontWeight = FontWeight.Bold,
                                )
                                if (isCached) {
                                    Spacer(Modifier.width(6.dp))
                                    Icon(Icons.Filled.OfflinePin, contentDescription = "محفوظة دون اتصال", tint = colors.success, modifier = Modifier.size(16.dp))
                                }
                            }
                            if (ref != null) {
                                Text(
                                    text = "${ArabicUtils.getRevelationLabel(ref.revelationType)} · ${ArabicUtils.ayahsLabel(ref.numberOfAyahs)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.onSurfaceMuted,
                                )
                            }
                        }

                        IconButton(onClick = { onToggleFavourite(num) }) {
                            Icon(
                                if (isFav) Icons.Filled.Star else Icons.Outlined.StarBorder,
                                contentDescription = if (isFav) "إزالة من المفضلة" else "إضافة للمفضلة",
                                tint = if (isFav) colors.goldAccent else colors.onSurfaceMuted,
                            )
                        }

                        if (playlists.isNotEmpty()) {
                            Box {
                                IconButton(onClick = { showPlMenu = true }) {
                                    Icon(Icons.Filled.PlaylistAdd, contentDescription = "إضافة إلى قائمة", tint = colors.onSurfaceMuted)
                                }
                                DropdownMenu(expanded = showPlMenu, onDismissRequest = { showPlMenu = false }) {
                                    playlists.forEach { pl ->
                                        DropdownMenuItem(
                                            text = { Text(pl.name) },
                                            onClick = {
                                                showPlMenu = false
                                                onAddSurahToPlaylist(pl.id, num)
                                            },
                                        )
                                    }
                                }
                            }
                        }

                        if (isCached) {
                            IconButton(onClick = { onDeleteCachedSurah(activeMoshaf, num, cleanName) }) {
                                Icon(Icons.Filled.Delete, contentDescription = "حذف الملف المحفوظ", tint = colors.onSurfaceMuted)
                            }
                        } else {
                            IconButton(
                                onClick = { onDownloadSurah(activeMoshaf, num, cleanName) },
                                enabled = downloadState.activeUrl == null,
                            ) {
                                Icon(Icons.Filled.Download, contentDescription = "تحميل للاستماع دون اتصال", tint = colors.onSurfaceMuted)
                            }
                        }

                        IconButton(
                            onClick = {
                                if (isThisTrack) onTogglePlayPause()
                                else onPlaySurah(reciter, activeMoshaf, num, cleanName, filteredSurahs)
                            },
                        ) {
                            Icon(
                                if (isThisTrack && audioState.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                contentDescription = if (isThisTrack && audioState.isPlaying) "إيقاف مؤقت" else "تشغيل",
                                tint = if (isThisTrack) colors.primaryAction else colors.onBackground,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CreatePlaylistDialog(
    onDismiss: () -> Unit,
    onCreate: (String, List<Int>) -> Unit,
) {
    var name by remember { mutableStateOf("") }
    var numbersText by remember { mutableStateOf("1, 36, 67, 112, 113, 114") }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("إنشاء قائمة تشغيل جديدة") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("اسم القائمة") }, singleLine = true)
                OutlinedTextField(value = numbersText, onValueChange = { numbersText = it }, label = { Text("أرقام السور مفصولة بفاصلة") })
                if (error != null) Text(error!!, color = LocalSadiqColors.current.danger, style = MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val nums = ArabicUtils.toLatinDigits(numbersText)
                        .split(",", "،", " ")
                        .mapNotNull { it.trim().toIntOrNull() }
                        .filter { it in 1..114 }
                        .distinct()
                    if (name.isBlank() || nums.isEmpty()) error = "أدخل اسماً ورقم سورة واحداً على الأقل (١–١١٤)."
                    else onCreate(name.trim(), nums)
                },
            ) { Text("إنشاء") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("إلغاء") } },
    )
}
