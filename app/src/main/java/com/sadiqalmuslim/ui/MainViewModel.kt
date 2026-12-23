package com.sadiqalmuslim.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.sadiqalmuslim.audio.AudioPlayerController
import com.sadiqalmuslim.audio.AudioTimeState
import com.sadiqalmuslim.audio.AudioUiState
import com.sadiqalmuslim.data.local.CacheStats
import com.sadiqalmuslim.data.local.LocalStore
import com.sadiqalmuslim.data.local.QuranStudyRepository
import com.sadiqalmuslim.data.model.AppSettings
import com.sadiqalmuslim.data.model.AppTab
import com.sadiqalmuslim.data.model.Ayah
import com.sadiqalmuslim.data.model.AyahNote
import com.sadiqalmuslim.data.model.BookmarkItem
import com.sadiqalmuslim.data.model.KhatmaState
import com.sadiqalmuslim.data.model.LastReadPosition
import com.sadiqalmuslim.data.model.Moshaf
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.model.StudyTab
import com.sadiqalmuslim.data.model.SurahPlaylist
import com.sadiqalmuslim.data.model.ThemeMode
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.AdhkarCategoryId
import com.sadiqalmuslim.data.util.AdhkarData
import com.sadiqalmuslim.data.util.AdhkarProgress
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.KhatmaLogic
import com.sadiqalmuslim.data.util.PrayerSettings
import com.sadiqalmuslim.notifications.ReminderScheduler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import java.util.concurrent.atomic.AtomicInteger

data class DownloadState(
    val activeUrl: String? = null,
    val surahName: String = "",
    val progress: Float = 0f,
    val isBatch: Boolean = false,
    val batchDone: Int = 0,
    val batchTotal: Int = 0,
)

data class MushafBulkDownloadState(
    val running: Boolean = false,
    val done: Int = 0,
    val total: Int = 604,
    val failed: Int = 0,
)

data class AppUiState(
    val activeTab: AppTab = AppTab.MUSHAF,
    val previousTab: AppTab = AppTab.MUSHAF,
    val mushafControlsVisible: Boolean = false,
    val settings: AppSettings = AppSettings(),
    val bookmarks: List<BookmarkItem> = emptyList(),
    val ayahNotes: List<AyahNote> = emptyList(),
    val tasbihCounts: Map<String, Int> = emptyMap(),
    val lastRead: LastReadPosition? = null,
    val khatma: KhatmaState = KhatmaState(todayDate = ArabicUtils.getTodayDateString()),
    val prayerSettings: PrayerSettings = PrayerSettings(),
    val adhkarProgress: AdhkarProgress = AdhkarProgress(date = ArabicUtils.getTodayDateString()),
    val pageZoom: Int = 100,
    val currentPage: Int = 1,
    val favouriteSurahs: List<Int> = emptyList(),
    val playlists: List<SurahPlaylist> = emptyList(),
    val onboardingDone: Boolean = true,
    val meta: QuranMeta? = null,
    val metaLoading: Boolean = true,
    val metaError: String? = null,
    val reciters: List<Reciter> = emptyList(),
    val recitersLoading: Boolean = true,
    val recitersError: String? = null,
    val tafsirTarget: Pair<Int, Int> = 1 to 1,
    val tafsirTab: StudyTab = StudyTab.TAFSIR,
    val cacheStats: CacheStats = CacheStats(),
    val downloadState: DownloadState = DownloadState(),
    val mushafBulkDownload: MushafBulkDownloadState = MushafBulkDownloadState(),
    val cachedAudioUrls: Set<String> = emptySet(),
    val statusMessage: String? = null,
)

class MainViewModel(application: Application) : AndroidViewModel(application) {
    val store = LocalStore(application)
    val studyRepo = QuranStudyRepository(application)
    val api = QuranApiClient(store)
    val audio = AudioPlayerController(application, store, api)

    val audioState: StateFlow<AudioUiState> = audio.uiState
    val audioTimeState: StateFlow<AudioTimeState> = audio.timeState

    private val _uiState = MutableStateFlow(
        run {
            val lastRead = store.loadLastRead()
            AppUiState(
                settings = store.loadSettings(),
                bookmarks = store.loadBookmarks(),
                ayahNotes = store.loadAyahNotes(),
                tasbihCounts = store.loadTasbihCounts(),
                lastRead = lastRead,
                khatma = store.loadKhatma(),
                prayerSettings = store.loadPrayerSettings(),
                adhkarProgress = store.loadAdhkarProgress(),
                pageZoom = store.loadPageZoom(),
                currentPage = lastRead?.page ?: 1,
                favouriteSurahs = store.loadFavouriteSurahs(),
                playlists = store.loadPlaylists(),
                onboardingDone = store.isOnboardingDone(),
                cacheStats = store.getCacheStats(),
            )
        }
    )
    val uiState: StateFlow<AppUiState> = _uiState.asStateFlow()

    private var downloadJob: Job? = null
    private var bulkMushafJob: Job? = null
    @Volatile private var downloadCancelled = false
    @Volatile private var bulkMushafCancelled = false

    init {
        loadMeta()
        loadReciters()
        syncAllReminders()
    }

    fun selectTab(tab: AppTab) {
        _uiState.update {
            it.copy(
                previousTab = if (it.activeTab != AppTab.SETTINGS && tab == AppTab.SETTINGS) it.activeTab else it.previousTab,
                activeTab = tab,
            )
        }
        if (tab == AppTab.SETTINGS) refreshCacheStats()
    }

    fun openSettings() {
        _uiState.update {
            it.copy(
                previousTab = if (it.activeTab != AppTab.SETTINGS) it.activeTab else it.previousTab,
                activeTab = AppTab.SETTINGS,
            )
        }
        refreshCacheStats()
    }

    fun navigateBackFromSettings() {
        _uiState.update {
            it.copy(activeTab = if (it.previousTab == AppTab.SETTINGS) AppTab.MUSHAF else it.previousTab)
        }
    }

    fun setMushafControlsVisible(visible: Boolean) {
        _uiState.update { it.copy(mushafControlsVisible = visible) }
    }

    fun loadMeta() {
        viewModelScope.launch {
            _uiState.update { it.copy(metaLoading = true, metaError = null) }
            runCatching { api.fetchQuranMeta() }
                .onSuccess { meta ->
                    audio.setMeta(meta)
                    _uiState.update { it.copy(meta = meta, metaLoading = false) }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            metaLoading = false,
                            metaError = ArabicUtils.userErrorMessage(err, "تعذر تحميل فهرس السور والأجزاء"),
                        )
                    }
                }
        }
    }

    fun loadReciters() {
        viewModelScope.launch {
            _uiState.update { it.copy(recitersLoading = true, recitersError = null) }
            runCatching { api.fetchAllowedReciters() }
                .onSuccess { list ->
                    _uiState.update { it.copy(reciters = list, recitersLoading = false) }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            recitersLoading = false,
                            recitersError = ArabicUtils.userErrorMessage(err, "تعذر تحميل قائمة القرّاء"),
                        )
                    }
                }
        }
    }

    fun updateSettings(transform: (AppSettings) -> AppSettings) {
        _uiState.update {
            val next = transform(it.settings)
            store.saveSettings(next)
            it.copy(settings = next)
        }
    }

    fun setCurrentPage(page: Int) {
        val safe = page.coerceIn(1, 604)
        _uiState.update { it.copy(currentPage = safe) }
    }

    fun jumpToPage(page: Int) {
        val safe = page.coerceIn(1, 604)
        _uiState.update { it.copy(currentPage = safe, activeTab = AppTab.MUSHAF) }
    }

    fun openTafsirForAyah(surahNumber: Int, ayahNumber: Int, tab: StudyTab = StudyTab.TAFSIR) {
        _uiState.update {
            it.copy(
                tafsirTarget = surahNumber to ayahNumber,
                tafsirTab = tab,
                activeTab = AppTab.UNDERSTANDING,
            )
        }
    }

    fun setPageZoom(zoom: Int) {
        val clamped = zoom.coerceIn(60, 130)
        store.savePageZoom(clamped)
        _uiState.update { it.copy(pageZoom = clamped) }
    }

    fun updateLastRead(page: Int, surahNumber: Int, surahName: String, ayahNumber: Int) {
        val pos = LastReadPosition(page, surahNumber, surahName, ayahNumber, System.currentTimeMillis())
        store.saveLastRead(pos)
        store.saveResumePageForSurah(surahNumber, page)
        _uiState.update { it.copy(lastRead = pos) }
    }

    fun toggleBookmark(item: BookmarkItem) {
        _uiState.update {
            val exists = it.bookmarks.any { b -> b.id == item.id }
            val next = if (exists) it.bookmarks.filterNot { b -> b.id == item.id } else listOf(item) + it.bookmarks
            store.saveBookmarks(next)
            it.copy(bookmarks = next)
        }
    }

    fun toggleFavoriteAyah(surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String) {
        _uiState.update { st ->
            val key = "$surah:$ayah"
            val existing = st.ayahNotes.firstOrNull { it.key == key }
            val nextList = if (existing == null) {
                listOf(
                    AyahNote(
                        surah = surah,
                        ayah = ayah,
                        page = page,
                        surahName = surahName,
                        ayahText = ayahText,
                        isFavorite = true,
                    )
                ) + st.ayahNotes
            } else {
                val updated = existing.copy(
                    isFavorite = !existing.isFavorite,
                    page = page,
                    surahName = surahName.ifBlank { existing.surahName },
                    ayahText = ayahText.ifBlank { existing.ayahText },
                    updatedAt = System.currentTimeMillis(),
                )
                if (!updated.isFavorite && updated.note.isBlank()) {
                    st.ayahNotes.filterNot { it.key == key }
                } else {
                    st.ayahNotes.map { if (it.key == key) updated else it }
                }
            }
            store.saveAyahNotes(nextList)
            st.copy(ayahNotes = nextList)
        }
    }

    fun saveAyahNote(surah: Int, ayah: Int, page: Int, surahName: String, ayahText: String, note: String) {
        val clean = note.trim()
        _uiState.update { st ->
            val key = "$surah:$ayah"
            val existing = st.ayahNotes.firstOrNull { it.key == key }
            val nextList = when {
                existing == null && clean.isEmpty() -> st.ayahNotes
                existing == null -> listOf(
                    AyahNote(
                        surah = surah,
                        ayah = ayah,
                        page = page,
                        surahName = surahName,
                        ayahText = ayahText,
                        note = clean,
                    )
                ) + st.ayahNotes
                clean.isEmpty() && !existing.isFavorite -> st.ayahNotes.filterNot { it.key == key }
                else -> st.ayahNotes.map {
                    if (it.key == key) it.copy(
                        note = clean,
                        page = page,
                        surahName = surahName.ifBlank { it.surahName },
                        ayahText = ayahText.ifBlank { it.ayahText },
                        updatedAt = System.currentTimeMillis(),
                    ) else it
                }
            }
            store.saveAyahNotes(nextList)
            st.copy(ayahNotes = nextList, statusMessage = if (clean.isEmpty()) "تم حذف الملاحظة." else "تم حفظ ملاحظتك.")
        }
    }

    fun removeFavoriteAyah(surah: Int, ayah: Int) {
        val existing = _uiState.value.ayahNotes.firstOrNull { it.surah == surah && it.ayah == ayah } ?: return
        toggleFavoriteAyah(surah, ayah, existing.page, existing.surahName, existing.ayahText)
    }

    fun deleteAyahNoteText(surah: Int, ayah: Int) {
        val existing = _uiState.value.ayahNotes.firstOrNull { it.surah == surah && it.ayah == ayah } ?: return
        saveAyahNote(surah, ayah, existing.page, existing.surahName, existing.ayahText, "")
    }

    fun incrementTasbih(phraseKey: String) {
        _uiState.update { st ->
            val next = st.tasbihCounts.toMutableMap()
            next[phraseKey] = (next[phraseKey] ?: 0) + 1
            store.saveTasbihCounts(next)
            st.copy(tasbihCounts = next)
        }
    }

    fun resetTasbih(phraseKey: String) {
        _uiState.update { st ->
            val next = st.tasbihCounts.toMutableMap()
            next[phraseKey] = 0
            store.saveTasbihCounts(next)
            st.copy(tasbihCounts = next)
        }
    }

    fun togglePageCompleted(page: Int) {
        val today = ArabicUtils.getTodayDateString()
        _uiState.update {
            val next = if (page in it.khatma.completedPages) {
                KhatmaLogic.unmarkPageCompleted(it.khatma, page, today)
            } else {
                KhatmaLogic.markPageCompleted(it.khatma, page, today)
            }
            store.saveKhatma(next)
            ReminderScheduler.syncEveningNudge(
                getApplication(),
                next.eveningNudgeEnabled,
                next.eveningNudgeTime,
                KhatmaLogic.pagesReadToday(next, today),
            )
            it.copy(khatma = next)
        }
    }

    fun updateKhatma(transform: (KhatmaState) -> KhatmaState) {
        _uiState.update {
            val next = transform(it.khatma)
            store.saveKhatma(next)
            it.copy(khatma = next)
        }
        syncAllReminders()
    }

    fun applyLogPages(delta: Int) {
        val today = ArabicUtils.getTodayDateString()
        val lastPage = _uiState.value.lastRead?.page ?: _uiState.value.currentPage
        updateKhatma { KhatmaLogic.applyLogPages(it, delta, today, lastPage) }
    }

    fun updatePrayerSettings(transform: (PrayerSettings) -> PrayerSettings) {
        _uiState.update {
            val next = transform(it.prayerSettings)
            store.savePrayerSettings(next)
            it.copy(prayerSettings = next)
        }
        ReminderScheduler.syncPrayerNotifications(getApplication())
    }

    fun incrementDhikr(categoryId: AdhkarCategoryId, itemId: String) {
        val today = ArabicUtils.getTodayDateString()
        _uiState.update {
            val next = AdhkarData.increment(it.adhkarProgress, categoryId, itemId, today)
            store.saveAdhkarProgress(next)
            it.copy(adhkarProgress = next)
        }
    }

    fun decrementDhikr(categoryId: AdhkarCategoryId, itemId: String) {
        val today = ArabicUtils.getTodayDateString()
        _uiState.update {
            val next = AdhkarData.decrement(it.adhkarProgress, categoryId, itemId, today)
            store.saveAdhkarProgress(next)
            it.copy(adhkarProgress = next)
        }
    }

    fun resetDhikrCategory(categoryId: AdhkarCategoryId) {
        val today = ArabicUtils.getTodayDateString()
        _uiState.update {
            val next = AdhkarData.resetCategory(it.adhkarProgress, categoryId, today)
            store.saveAdhkarProgress(next)
            it.copy(adhkarProgress = next)
        }
    }

    fun toggleFavouriteSurah(surahNumber: Int) {
        _uiState.update {
            val next = if (surahNumber in it.favouriteSurahs) {
                it.favouriteSurahs.filter { n -> n != surahNumber }
            } else {
                (it.favouriteSurahs + surahNumber).sorted()
            }
            store.saveFavouriteSurahs(next)
            it.copy(favouriteSurahs = next)
        }
    }

    fun createPlaylist(name: String, surahNumbers: List<Int>) {
        val cleanName = name.trim().take(60)
        val cleanList = surahNumbers.filter { it in 1..114 }.distinct().sorted()
        if (cleanName.isEmpty() || cleanList.isEmpty()) return
        val pl = SurahPlaylist(
            id = "pl_${System.currentTimeMillis()}",
            name = cleanName,
            surahNumbers = cleanList,
        )
        _uiState.update {
            val next = it.playlists + pl
            store.savePlaylists(next)
            it.copy(playlists = next)
        }
    }

    fun deletePlaylist(id: String) {
        _uiState.update {
            val next = it.playlists.filterNot { p -> p.id == id }
            store.savePlaylists(next)
            it.copy(playlists = next)
        }
    }

    fun addSurahToPlaylist(playlistId: String, surahNumber: Int) {
        _uiState.update {
            val next = it.playlists.map { p ->
                if (p.id == playlistId) {
                    p.copy(surahNumbers = (p.surahNumbers + surahNumber).distinct().sorted())
                } else {
                    p
                }
            }
            store.savePlaylists(next)
            it.copy(playlists = next)
        }
    }

    fun refreshCachedUrlsForMoshaf(moshaf: Moshaf?) {
        if (moshaf == null) return
        val available = QuranApiClient.getAvailableSurahs(moshaf)
        val cached = available.mapNotNull { num ->
            val url = QuranApiClient.getSurahAudioUrl(moshaf, num)
            if (store.isAudioCached(url)) url else null
        }.toSet()
        _uiState.update { it.copy(cachedAudioUrls = cached) }
    }

    fun downloadSurah(moshaf: Moshaf, surahNumber: Int, surahName: String) {
        if (downloadJob?.isActive == true) return
        val url = QuranApiClient.getSurahAudioUrl(moshaf, surahNumber)
        downloadCancelled = false
        downloadJob = viewModelScope.launch {
            _uiState.update {
                it.copy(downloadState = DownloadState(activeUrl = url, surahName = surahName, progress = 0f))
            }
            runCatching {
                api.downloadAudioFile(
                    url = url,
                    onProgress = { p ->
                        _uiState.update { st -> st.copy(downloadState = st.downloadState.copy(progress = p)) }
                    },
                    isCancelled = { downloadCancelled },
                )
            }.onSuccess {
                _uiState.update {
                    it.copy(
                        cachedAudioUrls = it.cachedAudioUrls + url,
                        downloadState = DownloadState(),
                        statusMessage = "تم حفظ سورة $surahName للاستماع دون اتصال.",
                    )
                }
                refreshCacheStats()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        downloadState = DownloadState(),
                        statusMessage = if (downloadCancelled) "تم إلغاء التحميل."
                        else ArabicUtils.userErrorMessage(err, "تعذر تحميل السورة."),
                    )
                }
            }
        }
    }

    fun cancelDownload() {
        downloadCancelled = true
        downloadJob?.cancel()
        _uiState.update { it.copy(downloadState = DownloadState()) }
    }

    fun deleteCachedSurah(moshaf: Moshaf, surahNumber: Int, surahName: String) {
        val url = QuranApiClient.getSurahAudioUrl(moshaf, surahNumber)
        store.deleteCachedAudio(url)
        _uiState.update {
            it.copy(
                cachedAudioUrls = it.cachedAudioUrls - url,
                statusMessage = "تم حذف ملف سورة $surahName من الجهاز.",
            )
        }
        refreshCacheStats()
    }

    fun startBulkMushafDownload() {
        if (bulkMushafJob?.isActive == true) return
        bulkMushafCancelled = false
        bulkMushafJob = viewModelScope.launch(Dispatchers.IO) {
            val semaphore = Semaphore(3)
            val doneCounter = AtomicInteger(0)
            val failedCounter = AtomicInteger(0)
            _uiState.update {
                it.copy(mushafBulkDownload = MushafBulkDownloadState(running = true, done = 0, total = 604, failed = 0))
            }
            val jobs = (1..604).map { page ->
                async {
                    if (bulkMushafCancelled) return@async
                    semaphore.withPermit {
                        if (bulkMushafCancelled) return@withPermit
                        val ok = runCatching { api.fetchAndCacheMushafSvg(page) }.isSuccess
                        val done = doneCounter.incrementAndGet()
                        val failed = if (ok) failedCounter.get() else failedCounter.incrementAndGet()
                        if (done % 4 == 0 || done == 604 || !ok) {
                            _uiState.update { st ->
                                st.copy(
                                    mushafBulkDownload = MushafBulkDownloadState(
                                        running = !bulkMushafCancelled && done < 604,
                                        done = done,
                                        total = 604,
                                        failed = failed,
                                    )
                                )
                            }
                        }
                    }
                }
            }
            jobs.awaitAll()
            refreshCacheStats()
            val finalDone = doneCounter.get()
            val finalFailed = failedCounter.get()
            _uiState.update {
                it.copy(
                    mushafBulkDownload = MushafBulkDownloadState(
                        running = false,
                        done = if (bulkMushafCancelled) finalDone else 604,
                        total = 604,
                        failed = finalFailed,
                    ),
                    statusMessage = when {
                        bulkMushafCancelled -> "تم إيقاف تحميل صفحات المصحف."
                        finalFailed == 0 -> "اكتمل تحميل جميع صفحات المصحف (٦٠٤ صفحة) للقراءة بدون إنترنت."
                        else -> "تم تحميل ${ArabicUtils.toArabicDigits(finalDone - finalFailed)} صفحة، وتعذر ${ArabicUtils.toArabicDigits(finalFailed)}."
                    },
                )
            }
        }
    }

    fun cancelBulkMushafDownload() {
        bulkMushafCancelled = true
        bulkMushafJob?.cancel()
        refreshCacheStats()
        _uiState.update {
            it.copy(
                mushafBulkDownload = it.mushafBulkDownload.copy(running = false),
                statusMessage = "تم إيقاف تحميل صفحات المصحف.",
            )
        }
    }

    fun finishOnboarding(
        defaultReciterId: Int,
        theme: ThemeMode,
        dailyGoalPages: Int,
        reminderEnabled: Boolean,
        reminderTime: String,
    ) {
        updateSettings { it.copy(defaultReciterId = defaultReciterId, theme = theme) }
        updateKhatma {
            it.copy(
                dailyGoalPages = dailyGoalPages.coerceIn(1, 100),
                reminderEnabled = reminderEnabled,
                reminderTime = if (ReminderScheduler.isValidTimeHHMM(reminderTime)) reminderTime else "08:00",
            )
        }
        store.setOnboardingDone(true)
        _uiState.update { it.copy(onboardingDone = true) }
    }

    fun skipOnboarding() {
        store.setOnboardingDone(true)
        _uiState.update { it.copy(onboardingDone = true) }
    }

    fun refreshCacheStats() {
        _uiState.update { it.copy(cacheStats = store.getCacheStats()) }
    }

    fun clearAllCaches() {
        val (cleared, failed) = store.clearAllCaches()
        refreshCacheStats()
        val msg = when {
            failed == 0 -> "تم مسح ذاكرة التخزين المؤقت بنجاح."
            cleared > 0 -> "مُسح جزء من ذاكرة التخزين المؤقت، وتعذّر مسح الباقي."
            else -> "تعذّر مسح ذاكرة التخزين المؤقت."
        }
        _uiState.update { it.copy(cachedAudioUrls = emptySet(), statusMessage = msg) }
    }

    fun exportBackupJson(): String = store.buildBackupJson()

    fun importBackupJson(rawJson: String): Result<Unit> = runCatching {
        val data = store.parseBackupJson(rawJson)
        store.applyBackupData(data)
        val lastRead = store.loadLastRead()
        _uiState.update {
            it.copy(
                settings = store.loadSettings(),
                bookmarks = store.loadBookmarks(),
                ayahNotes = store.loadAyahNotes(),
                lastRead = lastRead,
                khatma = store.loadKhatma(),
                prayerSettings = store.loadPrayerSettings(),
                adhkarProgress = store.loadAdhkarProgress(),
                pageZoom = store.loadPageZoom(),
                currentPage = lastRead?.page ?: it.currentPage,
                favouriteSurahs = store.loadFavouriteSurahs(),
                playlists = store.loadPlaylists(),
                statusMessage = "تمت استعادة النسخة الاحتياطية بنجاح.",
            )
        }
        syncAllReminders()
    }

    fun clearStatusMessage() {
        _uiState.update { it.copy(statusMessage = null) }
    }

    fun syncAllReminders() {
        val ctx = getApplication<Application>()
        val k = _uiState.value.khatma
        val lastPage = _uiState.value.lastRead?.page ?: 1
        val today = ArabicUtils.getTodayDateString()
        ReminderScheduler.syncWirdReminder(ctx, k.reminderEnabled, k.reminderTime, lastPage, 1)
        ReminderScheduler.syncWirdReminder(ctx, k.reminderEnabled2, k.reminderTime2, lastPage, 2)
        ReminderScheduler.syncEveningNudge(ctx, k.eveningNudgeEnabled, k.eveningNudgeTime, KhatmaLogic.pagesReadToday(k, today))
        ReminderScheduler.syncPrayerNotifications(ctx)
    }
}
