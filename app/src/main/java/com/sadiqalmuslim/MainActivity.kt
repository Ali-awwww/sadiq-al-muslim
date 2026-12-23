package com.sadiqalmuslim

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.sadiqalmuslim.data.model.AppTab
import com.sadiqalmuslim.ui.MainViewModel
import com.sadiqalmuslim.ui.components.BottomTabBar
import com.sadiqalmuslim.ui.components.MiniPlayer
import com.sadiqalmuslim.ui.components.OnboardingWizard
import com.sadiqalmuslim.ui.screens.DailyScreen
import com.sadiqalmuslim.ui.screens.KhatmaScreen
import com.sadiqalmuslim.ui.screens.MushafScreen
import com.sadiqalmuslim.ui.screens.RecitersScreen
import com.sadiqalmuslim.ui.screens.SettingsScreen
import com.sadiqalmuslim.ui.screens.UnderstandingScreen
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import com.sadiqalmuslim.ui.theme.SadiqAlMuslimTheme

class MainActivity : ComponentActivity() {
    private val viewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            SadiqAlMuslimApp(viewModel)
        }
    }
}

@Composable
private fun SadiqAlMuslimApp(viewModel: MainViewModel) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val audioState by viewModel.audioState.collectAsStateWithLifecycle()
    val audioTimeState by viewModel.audioTimeState.collectAsStateWithLifecycle()

    when (uiState.activeTab) {
        AppTab.SETTINGS -> BackHandler { viewModel.navigateBackFromSettings() }
        AppTab.MUSHAF -> {}
        else -> BackHandler { viewModel.selectTab(AppTab.MUSHAF) }
    }

    SadiqAlMuslimTheme(themeMode = uiState.settings.theme) {
        val colors = LocalSadiqColors.current
        val showTabBar = uiState.activeTab != AppTab.SETTINGS &&
            (uiState.activeTab != AppTab.MUSHAF || uiState.mushafControlsVisible)
        val hasMiniPlayer = audioState.activeTrack != null
        val contentBottomPadding = (if (showTabBar) 92.dp else 16.dp) + (if (hasMiniPlayer) 72.dp else 0.dp)

        Box(modifier = Modifier.fillMaxSize()) {
            when (uiState.activeTab) {
                AppTab.MUSHAF -> MushafScreen(
                    currentPage = uiState.currentPage,
                    meta = uiState.meta,
                    reciters = uiState.reciters,
                    settings = uiState.settings,
                    pageZoom = uiState.pageZoom,
                    bookmarks = uiState.bookmarks,
                    ayahNotes = uiState.ayahNotes,
                    completedPages = uiState.khatma.completedPages,
                    controlsVisible = uiState.mushafControlsVisible,
                    hasMiniPlayer = hasMiniPlayer,
                    cachedMushafCount = uiState.cacheStats.mushafPageEntries,
                    bulkDownloading = uiState.mushafBulkDownload.running,
                    studyRepo = viewModel.studyRepo,
                    api = viewModel.api,
                    onControlsVisibleChange = viewModel::setMushafControlsVisible,
                    onPageChanged = viewModel::setCurrentPage,
                    onUpdateLastRead = viewModel::updateLastRead,
                    onToggleBookmark = viewModel::toggleBookmark,
                    onToggleFavoriteAyah = viewModel::toggleFavoriteAyah,
                    onSaveAyahNote = viewModel::saveAyahNote,
                    onRemoveFavoriteAyah = viewModel::removeFavoriteAyah,
                    onDeleteAyahNote = viewModel::deleteAyahNoteText,
                    onStartBulkMushafDownload = viewModel::startBulkMushafDownload,
                    onTogglePageCompleted = viewModel::togglePageCompleted,
                    onChangePageZoom = viewModel::setPageZoom,
                    onUpdateSettings = viewModel::updateSettings,
                    onPlayCurrentSurah = { surahNum, surahName ->
                        val rec = uiState.reciters.firstOrNull { it.id == uiState.settings.defaultReciterId }
                            ?: uiState.reciters.firstOrNull()
                        val moshaf = rec?.moshaf?.firstOrNull()
                        if (rec != null && moshaf != null) {
                            viewModel.audio.playSurahFromReciter(rec, moshaf, surahNum, surahName)
                        } else {
                            viewModel.selectTab(AppTab.RECITERS)
                        }
                    },
                    onPlayAyahSample = { globalAyah, surahName, ayahInSurah ->
                        viewModel.audio.playAyahSample(
                            reciterId = uiState.settings.defaultReciterId,
                            globalAyahNumber = globalAyah,
                            surahName = surahName,
                            ayahNumberInSurah = ayahInSurah,
                        )
                    },
                    onOpenTafsir = viewModel::openTafsirForAyah,
                    onOpenSettings = viewModel::openSettings,
                )

                AppTab.DAILY -> DailyScreen(
                    prayerSettings = uiState.prayerSettings,
                    adhkarProgress = uiState.adhkarProgress,
                    tasbihCounts = uiState.tasbihCounts,
                    bottomPadding = contentBottomPadding,
                    onOpenSettings = viewModel::openSettings,
                    onUpdatePrayerSettings = viewModel::updatePrayerSettings,
                    onIncrementDhikr = viewModel::incrementDhikr,
                    onDecrementDhikr = viewModel::decrementDhikr,
                    onResetDhikrCategory = viewModel::resetDhikrCategory,
                    onIncrementTasbih = viewModel::incrementTasbih,
                    onResetTasbih = viewModel::resetTasbih,
                )

                AppTab.RECITERS -> RecitersScreen(
                    reciters = uiState.reciters,
                    recitersLoading = uiState.recitersLoading,
                    recitersError = uiState.recitersError,
                    meta = uiState.meta,
                    defaultReciterId = uiState.settings.defaultReciterId,
                    favouriteSurahs = uiState.favouriteSurahs,
                    playlists = uiState.playlists,
                    audioState = audioState,
                    downloadState = uiState.downloadState,
                    cachedAudioUrls = uiState.cachedAudioUrls,
                    bottomPadding = contentBottomPadding,
                    onOpenSettings = viewModel::openSettings,
                    onRetryReciters = viewModel::loadReciters,
                    onRefreshCachedForMoshaf = viewModel::refreshCachedUrlsForMoshaf,
                    onPlaySurah = { rec, moshaf, num, name, queue ->
                        viewModel.audio.playSurahFromReciter(rec, moshaf, num, name, queue)
                    },
                    onTogglePlayPause = viewModel.audio::togglePlayPause,
                    onDownloadSurah = viewModel::downloadSurah,
                    onCancelDownload = viewModel::cancelDownload,
                    onDeleteCachedSurah = viewModel::deleteCachedSurah,
                    onToggleFavourite = viewModel::toggleFavouriteSurah,
                    onCreatePlaylist = viewModel::createPlaylist,
                    onDeletePlaylist = viewModel::deletePlaylist,
                    onAddSurahToPlaylist = viewModel::addSurahToPlaylist,
                )

                AppTab.UNDERSTANDING -> UnderstandingScreen(
                    meta = uiState.meta,
                    settings = uiState.settings,
                    initialTarget = uiState.tafsirTarget,
                    initialTab = uiState.tafsirTab,
                    ayahNotes = uiState.ayahNotes,
                    studyRepo = viewModel.studyRepo,
                    api = viewModel.api,
                    bottomPadding = contentBottomPadding,
                    onOpenSettings = viewModel::openSettings,
                    onUpdateSettings = viewModel::updateSettings,
                    onToggleFavoriteAyah = viewModel::toggleFavoriteAyah,
                    onSaveAyahNote = viewModel::saveAyahNote,
                    onJumpToPage = viewModel::jumpToPage,
                    onPlayAyahSample = { globalAyah, surahName, ayahInSurah ->
                        viewModel.audio.playAyahSample(
                            reciterId = uiState.settings.defaultReciterId,
                            globalAyahNumber = globalAyah,
                            surahName = surahName,
                            ayahNumberInSurah = ayahInSurah,
                        )
                    },
                )

                AppTab.KHATMA -> KhatmaScreen(
                    khatma = uiState.khatma,
                    lastRead = uiState.lastRead,
                    prayerSettings = uiState.prayerSettings,
                    meta = uiState.meta,
                    store = viewModel.store,
                    api = viewModel.api,
                    bottomPadding = contentBottomPadding,
                    onOpenSettings = viewModel::openSettings,
                    onOpenDaily = { viewModel.selectTab(AppTab.DAILY) },
                    onJumpToPage = viewModel::jumpToPage,
                    onApplyLogPages = viewModel::applyLogPages,
                    onUpdateKhatma = viewModel::updateKhatma,
                )

                AppTab.SETTINGS -> SettingsScreen(
                    settings = uiState.settings,
                    reciters = uiState.reciters,
                    cacheStats = uiState.cacheStats,
                    bulkDownload = uiState.mushafBulkDownload,
                    bottomPadding = contentBottomPadding,
                    onBack = viewModel::navigateBackFromSettings,
                    onUpdateSettings = viewModel::updateSettings,
                    onStartBulkMushafDownload = viewModel::startBulkMushafDownload,
                    onCancelBulkMushafDownload = viewModel::cancelBulkMushafDownload,
                    onClearCaches = viewModel::clearAllCaches,
                    onExportBackup = viewModel::exportBackupJson,
                    onImportBackup = viewModel::importBackupJson,
                )
            }

            // Bottom floating chrome: Snackbar + MiniPlayer + 5-Tab Floating Bar
            Column(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth(),
            ) {
                if (uiState.statusMessage != null) {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 6.dp),
                        shape = RoundedCornerShape(16.dp),
                        color = colors.surfaceElevated,
                        shadowElevation = 6.dp,
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = uiState.statusMessage!!,
                                color = colors.onBackground,
                                modifier = Modifier.weight(1f),
                            )
                            TextButton(onClick = viewModel::clearStatusMessage) {
                                Text("حسناً", color = colors.primaryAction)
                            }
                        }
                    }
                }

                AnimatedVisibility(
                    visible = hasMiniPlayer,
                    enter = fadeIn() + slideInVertically { it },
                    exit = fadeOut() + slideOutVertically { it },
                ) {
                    MiniPlayer(
                        audioState = audioState,
                        timeState = audioTimeState,
                        onTogglePlayPause = viewModel.audio::togglePlayPause,
                        onSeek = viewModel.audio::seekTo,
                        onPrev = viewModel.audio::playPrevInQueue,
                        onNext = viewModel.audio::playNextInQueue,
                        onSetSpeed = viewModel.audio::setPlaybackSpeed,
                        onSetSleep = viewModel.audio::setSleepTimer,
                        onSetRepeat = viewModel.audio::setRepeat,
                        onClose = viewModel.audio::stopAndClose,
                        modifier = if (!showTabBar) {
                            Modifier
                                .windowInsetsPadding(WindowInsets.navigationBars)
                                .padding(bottom = 8.dp)
                        } else {
                            Modifier
                        },
                    )
                }

                AnimatedVisibility(
                    visible = showTabBar,
                    enter = fadeIn() + slideInVertically { it },
                    exit = fadeOut() + slideOutVertically { it },
                ) {
                    BottomTabBar(
                        activeTab = uiState.activeTab,
                        onSelectTab = viewModel::selectTab,
                    )
                }
            }

            if (!uiState.onboardingDone) {
                OnboardingWizard(
                    reciters = uiState.reciters,
                    recitersLoading = uiState.recitersLoading,
                    recitersError = uiState.recitersError,
                    onRetryReciters = viewModel::loadReciters,
                    initialReciterId = uiState.settings.defaultReciterId,
                    initialTheme = uiState.settings.theme,
                    initialDailyGoal = uiState.khatma.dailyGoalPages,
                    initialReminderEnabled = uiState.khatma.reminderEnabled,
                    initialReminderTime = uiState.khatma.reminderTime,
                    onDone = viewModel::finishOnboarding,
                    onSkip = viewModel::skipOnboarding,
                )
            }
        }
    }
}
