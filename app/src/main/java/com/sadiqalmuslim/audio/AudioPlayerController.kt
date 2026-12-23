package com.sadiqalmuslim.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.PlaybackParams
import android.os.Build
import com.sadiqalmuslim.data.local.LocalStore
import com.sadiqalmuslim.data.model.AyahTimingSegment
import com.sadiqalmuslim.data.model.Moshaf
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.AudioSyncUtils
import com.sadiqalmuslim.data.util.SurahWeightEntry
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class AudioTrack(
    val title: String,
    val subtitle: String,
    val url: String,
    val reciterId: Int,
    val reciterName: String,
    val moshafId: Int? = null,
    val surahNumber: Int? = null,
    val isSample: Boolean = false,
    val isFallbackSample: Boolean = false,
    val queueSurahs: List<Int> = emptyList(),
    val queueMoshaf: Moshaf? = null,
)

data class AudioUiState(
    val activeTrack: AudioTrack? = null,
    val isPlaying: Boolean = false,
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val durationMs: Long = 0L,
    val playbackSpeed: Float = 1.0f,
    val sleepTimerMinutes: Int? = null,
    val repeatEnabled: Boolean = false,
    val repeatTargetCount: Int = 1, // 0 = infinite
    val activeAyahInSurah: Int? = null,
    val activeGlobalAyah: Int? = null,
    val isOfflineFile: Boolean = false,
)

data class AudioTimeState(
    val currentTimeMs: Long = 0L,
    val sleepRemainingMs: Long = 0L,
)

class AudioPlayerController(
    private val context: Context,
    private val store: LocalStore,
    private val api: QuranApiClient,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var player: MediaPlayer? = null
    private var progressJob: Job? = null
    private var sleepJob: Job? = null
    private var currentTimings: List<AyahTimingSegment> = emptyList()
    private var currentWeights: List<SurahWeightEntry> = emptyList()
    private var currentFirstGlobal: Int? = null
    private var repeatPlayedCount = 0
    private var metaRef: QuranMeta? = null

    private val _uiState = MutableStateFlow(AudioUiState(playbackSpeed = store.loadPlaybackSpeed()))
    val uiState: StateFlow<AudioUiState> = _uiState.asStateFlow()

    private val _timeState = MutableStateFlow(AudioTimeState())
    val timeState: StateFlow<AudioTimeState> = _timeState.asStateFlow()

    fun setMeta(meta: QuranMeta?) {
        metaRef = meta
    }

    fun playSurahFromReciter(
        reciter: Reciter,
        moshaf: Moshaf,
        surahNumber: Int,
        surahName: String,
        queueSurahs: List<Int> = emptyList(),
        startAyahInSurah: Int? = null,
    ) {
        val url = QuranApiClient.getSurahAudioUrl(moshaf, surahNumber)
        val track = AudioTrack(
            title = "سورة $surahName",
            subtitle = reciter.name,
            url = url,
            reciterId = reciter.id,
            reciterName = reciter.name,
            moshafId = moshaf.id,
            surahNumber = surahNumber,
            isSample = false,
            queueSurahs = queueSurahs,
            queueMoshaf = moshaf,
        )
        repeatPlayedCount = 0
        startTrack(track, startAyahInSurah)
    }

    fun playAyahSample(
        reciterId: Int,
        globalAyahNumber: Int,
        surahName: String,
        ayahNumberInSurah: Int,
    ) {
        val sample = QuranApiClient.getAyahSampleAudio(reciterId, globalAyahNumber)
        val track = AudioTrack(
            title = "$surahName — آية $ayahNumberInSurah",
            subtitle = if (sample.isFallback) "${sample.reciterName} (عينة بديلة)" else sample.reciterName,
            url = sample.url,
            reciterId = reciterId,
            reciterName = sample.reciterName,
            isSample = true,
            isFallbackSample = sample.isFallback,
        )
        repeatPlayedCount = 0
        startTrack(track, null)
    }

    private fun startTrack(track: AudioTrack, startAyahInSurah: Int?) {
        releasePlayer()
        val offlineFile = store.audioCacheFile(track.url).takeIf { it.exists() && it.length() > 1024L }
        _uiState.update {
            it.copy(
                activeTrack = track,
                isPlaying = false,
                isLoading = true,
                errorMessage = null,
                durationMs = 0L,
                activeAyahInSurah = startAyahInSurah,
                isOfflineFile = offlineFile != null,
            )
        }
        _timeState.update { it.copy(currentTimeMs = 0L) }

        currentTimings = emptyList()
        currentWeights = emptyList()
        currentFirstGlobal = track.surahNumber?.let { AudioSyncUtils.getSurahStartGlobalAyah(metaRef, it) }

        if (track.surahNumber != null && track.moshafId != null) {
            scope.launch {
                val timings = api.fetchSurahAyahTimings(track.moshafId, track.surahNumber)
                if (_uiState.value.activeTrack?.url == track.url) {
                    currentTimings = timings
                }
            }
            scope.launch {
                runCatching { api.fetchSurahUthmani(track.surahNumber) }.getOrNull()?.let { surah ->
                    if (_uiState.value.activeTrack?.url == track.url) {
                        currentWeights = AudioSyncUtils.buildWeights(surah.ayahs)
                        if (startAyahInSurah != null && startAyahInSurah > 1 && player != null) {
                            val dur = _uiState.value.durationMs
                            val seekMs = AudioSyncUtils.getSeekTimeMsForAyah(
                                track.surahNumber, startAyahInSurah, currentTimings, dur, currentWeights
                            )
                            if (seekMs != null && seekMs > 0L) runCatching { player?.seekTo(seekMs.toInt()) }
                        }
                    }
                }
            }
        }

        val mp = MediaPlayer()
        player = mp
        mp.setAudioAttributes(
            AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .build()
        )
        mp.setOnPreparedListener { prepared ->
            if (player !== prepared) return@setOnPreparedListener
            val dur = prepared.duration.toLong().coerceAtLeast(0L)
            applySpeedToPlayer(prepared, _uiState.value.playbackSpeed)
            if (track.surahNumber != null && startAyahInSurah != null && startAyahInSurah > 1) {
                val seekMs = AudioSyncUtils.getSeekTimeMsForAyah(
                    track.surahNumber, startAyahInSurah, currentTimings, dur, currentWeights
                )
                if (seekMs != null && seekMs > 0L) runCatching { prepared.seekTo(seekMs.toInt()) }
            }
            prepared.start()
            _uiState.update { it.copy(isLoading = false, isPlaying = true, durationMs = dur, errorMessage = null) }
            startProgressPolling()
        }
        mp.setOnCompletionListener { completed ->
            if (player !== completed) return@setOnCompletionListener
            handleTrackCompleted()
        }
        mp.setOnErrorListener { errored, _, _ ->
            if (player !== errored) return@setOnErrorListener true
            stopProgressPolling()
            _uiState.update {
                it.copy(
                    isLoading = false,
                    isPlaying = false,
                    errorMessage = "تعذر تشغيل التلاوة — تحقق من الاتصال أو حمّل السورة للاستماع دون اتصال.",
                )
            }
            true
        }

        runCatching {
            if (offlineFile != null) {
                mp.setDataSource(offlineFile.absolutePath)
            } else {
                mp.setDataSource(track.url)
            }
            mp.prepareAsync()
        }.onFailure {
            _uiState.update {
                it.copy(isLoading = false, isPlaying = false, errorMessage = "تعذر بدء تشغيل الصوت.")
            }
        }
    }

    private fun handleTrackCompleted() {
        val state = _uiState.value
        val track = state.activeTrack ?: return
        if (state.repeatEnabled) {
            if (state.repeatTargetCount == 0 || repeatPlayedCount + 1 < state.repeatTargetCount) {
                repeatPlayedCount++
                player?.let { mp ->
                    mp.seekTo(0)
                    mp.start()
                    _uiState.update { it.copy(isPlaying = true) }
                }
                return
            }
        }
        if (track.queueSurahs.isNotEmpty() && track.surahNumber != null) {
            val idx = track.queueSurahs.indexOf(track.surahNumber)
            if (idx >= 0 && idx + 1 < track.queueSurahs.size) {
                playNextInQueue()
                return
            }
        }
        stopProgressPolling()
        _uiState.update { it.copy(isPlaying = false) }
        _timeState.update { it.copy(currentTimeMs = state.durationMs) }
    }

    fun togglePlayPause() {
        val mp = player ?: return
        if (_uiState.value.isLoading) return
        if (mp.isPlaying) {
            mp.pause()
            stopProgressPolling()
            _uiState.update { it.copy(isPlaying = false) }
        } else {
            applySpeedToPlayer(mp, _uiState.value.playbackSpeed)
            mp.start()
            _uiState.update { it.copy(isPlaying = true) }
            startProgressPolling()
        }
    }

    fun seekTo(positionMs: Long) {
        val mp = player ?: return
        val clamped = positionMs.coerceIn(0L, _uiState.value.durationMs.coerceAtLeast(1L))
        runCatching { mp.seekTo(clamped.toInt()) }
        _timeState.update { it.copy(currentTimeMs = clamped) }
    }

    fun setPlaybackSpeed(speed: Float) {
        val clamped = speed.coerceIn(0.5f, 2.0f)
        store.savePlaybackSpeed(clamped)
        _uiState.update { it.copy(playbackSpeed = clamped) }
        player?.let { if (_uiState.value.isPlaying) applySpeedToPlayer(it, clamped) }
    }

    fun setSleepTimer(minutes: Int?) {
        sleepJob?.cancel()
        if (minutes == null || minutes <= 0) {
            _uiState.update { it.copy(sleepTimerMinutes = null) }
            _timeState.update { it.copy(sleepRemainingMs = 0L) }
            return
        }
        val totalMs = minutes * 60_000L
        _uiState.update { it.copy(sleepTimerMinutes = minutes) }
        _timeState.update { it.copy(sleepRemainingMs = totalMs) }
        val endTime = System.currentTimeMillis() + totalMs
        sleepJob = scope.launch {
            while (isActive) {
                val left = (endTime - System.currentTimeMillis()).coerceAtLeast(0L)
                _timeState.update { it.copy(sleepRemainingMs = left) }
                if (left <= 0L) {
                    player?.takeIf { it.isPlaying }?.pause()
                    stopProgressPolling()
                    _uiState.update { it.copy(isPlaying = false, sleepTimerMinutes = null) }
                    break
                }
                delay(1000L)
            }
        }
    }

    fun setRepeat(enabled: Boolean, count: Int) {
        repeatPlayedCount = 0
        _uiState.update { it.copy(repeatEnabled = enabled, repeatTargetCount = count) }
    }

    fun playNextInQueue() {
        val track = _uiState.value.activeTrack ?: return
        val moshaf = track.queueMoshaf ?: return
        val current = track.surahNumber ?: return
        val idx = track.queueSurahs.indexOf(current)
        if (idx >= 0 && idx + 1 < track.queueSurahs.size) {
            val nextSurah = track.queueSurahs[idx + 1]
            val name = metaRef?.surahs?.references?.firstOrNull { it.number == nextSurah }?.name ?: "$nextSurah"
            playSurahFromReciter(
                reciter = Reciter(track.reciterId, track.reciterName, moshaf = listOf(moshaf)),
                moshaf = moshaf,
                surahNumber = nextSurah,
                surahName = name.removePrefix("سُورَةُ ").removePrefix("سورة ").trim(),
                queueSurahs = track.queueSurahs,
            )
        }
    }

    fun playPrevInQueue() {
        val track = _uiState.value.activeTrack ?: return
        val moshaf = track.queueMoshaf ?: return
        val current = track.surahNumber ?: return
        val idx = track.queueSurahs.indexOf(current)
        if (idx > 0) {
            val prevSurah = track.queueSurahs[idx - 1]
            val name = metaRef?.surahs?.references?.firstOrNull { it.number == prevSurah }?.name ?: "$prevSurah"
            playSurahFromReciter(
                reciter = Reciter(track.reciterId, track.reciterName, moshaf = listOf(moshaf)),
                moshaf = moshaf,
                surahNumber = prevSurah,
                surahName = name.removePrefix("سُورَةُ ").removePrefix("سورة ").trim(),
                queueSurahs = track.queueSurahs,
            )
        }
    }

    fun stopAndClose() {
        sleepJob?.cancel()
        stopProgressPolling()
        releasePlayer()
        _uiState.update {
            it.copy(
                activeTrack = null,
                isPlaying = false,
                isLoading = false,
                errorMessage = null,
                durationMs = 0L,
                sleepTimerMinutes = null,
                activeAyahInSurah = null,
                activeGlobalAyah = null,
            )
        }
        _timeState.value = AudioTimeState()
    }

    private fun startProgressPolling() {
        stopProgressPolling()
        progressJob = scope.launch {
            while (isActive) {
                val mp = player ?: break
                val pos = runCatching { mp.currentPosition.toLong() }.getOrDefault(0L)
                _timeState.update { it.copy(currentTimeMs = pos) }
                val track = _uiState.value.activeTrack
                if (track?.surahNumber != null) {
                    val active = AudioSyncUtils.resolveActiveAyah(
                        currentTimeMs = pos,
                        durationMs = _uiState.value.durationMs,
                        surahNumber = track.surahNumber,
                        timings = currentTimings,
                        weights = currentWeights,
                        firstGlobalAyahOfSurah = currentFirstGlobal,
                    )
                    if (active != null && (active.first != _uiState.value.activeAyahInSurah || active.second != _uiState.value.activeGlobalAyah)) {
                        _uiState.update { it.copy(activeAyahInSurah = active.first, activeGlobalAyah = active.second) }
                    }
                }
                delay(400L)
            }
        }
    }

    private fun stopProgressPolling() {
        progressJob?.cancel()
        progressJob = null
    }

    private fun applySpeedToPlayer(mp: MediaPlayer, speed: Float) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            runCatching {
                val params = PlaybackParams().setSpeed(speed)
                mp.playbackParams = params
            }
        }
    }

    private fun releasePlayer() {
        stopProgressPolling()
        player?.let { mp ->
            runCatching { mp.stop() }
            runCatching { mp.reset() }
            runCatching { mp.release() }
        }
        player = null
    }
}
