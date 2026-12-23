package com.sadiqalmuslim.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Headphones
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Repeat
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.sadiqalmuslim.audio.AudioTimeState
import com.sadiqalmuslim.audio.AudioUiState
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.ui.theme.LocalSadiqColors

private val SPEED_OPTIONS = listOf(0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 2.0f)
private val SLEEP_OPTIONS = listOf(10, 15, 30, 45, 60)
private val REPEAT_OPTIONS = listOf(1 to "مرة", 2 to "مرتان", 3 to "٣ مرات", 5 to "٥ مرات", 0 to "مستمر")

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MiniPlayer(
    audioState: AudioUiState,
    timeState: AudioTimeState,
    onTogglePlayPause: () -> Unit,
    onSeek: (Long) -> Unit,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    onSetSpeed: (Float) -> Unit,
    onSetSleep: (Int?) -> Unit,
    onSetRepeat: (Boolean, Int) -> Unit,
    onClose: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val track = audioState.activeTrack ?: return
    val colors = LocalSadiqColors.current
    var expanded by remember { mutableStateOf(false) }

    val duration = audioState.durationMs.coerceAtLeast(1L)
    val fraction = (timeState.currentTimeMs.toFloat() / duration.toFloat()).coerceIn(0f, 1f)
    val shape = RoundedCornerShape(22.dp)

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 14.dp, vertical = 4.dp),
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .shadow(
                    elevation = if (colors.isDark) 4.dp else 8.dp,
                    shape = shape,
                    ambientColor = colors.shadowTint.copy(alpha = 0.14f),
                    spotColor = colors.shadowTint.copy(alpha = 0.16f),
                ),
            shape = shape,
            color = colors.surfaceElevated,
            tonalElevation = if (colors.isDark) 4.dp else 0.dp,
        ) {
            Column {
                // Compact primary row
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 12.dp, end = 6.dp, top = 8.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .size(40.dp)
                            .background(colors.primarySoft, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Headphones,
                            contentDescription = null,
                            tint = colors.primaryAction,
                            modifier = Modifier.size(20.dp),
                        )
                    }
                    Spacer(Modifier.width(10.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                text = track.title,
                                style = MaterialTheme.typography.titleSmall,
                                color = colors.onBackground,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                            if (audioState.isOfflineFile) {
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = "محفوظ",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.success,
                                    modifier = Modifier
                                        .background(colors.success.copy(alpha = 0.14f), RoundedCornerShape(6.dp))
                                        .padding(horizontal = 5.dp, vertical = 1.dp),
                                )
                            }
                        }
                        val sub = buildString {
                            append(track.subtitle)
                            if (audioState.activeAyahInSurah != null && !track.isSample) {
                                append(" · آية ${ArabicUtils.toArabicDigits(audioState.activeAyahInSurah)}")
                            }
                            if (timeState.sleepRemainingMs > 0L) {
                                val mins = (timeState.sleepRemainingMs / 60_000L) + 1
                                append(" · ${ArabicUtils.toArabicDigits(mins)} د")
                            }
                        }
                        Text(
                            text = sub,
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.onSurfaceMuted,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }

                    // Play / Pause pill
                    Surface(
                        onClick = onTogglePlayPause,
                        shape = CircleShape,
                        color = colors.primaryAction,
                        modifier = Modifier.testTag("miniplayer_play_pause"),
                    ) {
                        Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                            if (audioState.isLoading) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = colors.onPrimaryAction,
                                    strokeWidth = 2.dp,
                                )
                            } else {
                                Icon(
                                    imageVector = if (audioState.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                    contentDescription = if (audioState.isPlaying) "إيقاف مؤقت" else "تشغيل",
                                    tint = colors.onPrimaryAction,
                                    modifier = Modifier.size(22.dp),
                                )
                            }
                        }
                    }

                    IconButton(
                        onClick = { expanded = !expanded },
                        modifier = Modifier.testTag("miniplayer_expand"),
                    ) {
                        Icon(
                            imageVector = if (expanded) Icons.Filled.ExpandMore else Icons.Filled.ExpandLess,
                            contentDescription = if (expanded) "طي خيارات المشغل" else "خيارات المشغل",
                            tint = colors.onSurfaceMuted,
                        )
                    }
                }

                // Thin progress strip at the bottom in collapsed mode
                if (!expanded) {
                    LinearProgressIndicator(
                        progress = { fraction },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(3.dp),
                        color = colors.primaryAction,
                        trackColor = colors.surfaceVariant,
                    )
                }

                // Expandable advanced controls panel
                AnimatedVisibility(
                    visible = expanded,
                    enter = expandVertically(),
                    exit = shrinkVertically(),
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        if (audioState.errorMessage != null) {
                            Text(
                                text = audioState.errorMessage,
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.danger,
                            )
                        }

                        // Seek bar with timestamps
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Text(
                                text = ArabicUtils.formatAudioTime(timeState.currentTimeMs / 1000.0),
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.onSurfaceMuted,
                            )
                            Slider(
                                value = fraction,
                                onValueChange = { f -> onSeek((f * duration).toLong()) },
                                enabled = audioState.durationMs > 0L,
                                colors = SliderDefaults.colors(
                                    thumbColor = colors.primaryAction,
                                    activeTrackColor = colors.primaryAction,
                                    inactiveTrackColor = colors.surfaceVariant,
                                ),
                                modifier = Modifier
                                    .weight(1f)
                                    .padding(horizontal = 8.dp)
                                    .testTag("miniplayer_slider"),
                            )
                            Text(
                                text = if (audioState.durationMs > 0L) ArabicUtils.formatAudioTime(audioState.durationMs / 1000.0) else "—",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.onSurfaceMuted,
                            )
                        }

                        // Queue & Close controls
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                IconButton(onClick = onPrev, enabled = track.queueSurahs.isNotEmpty()) {
                                    Icon(
                                        Icons.Filled.SkipPrevious,
                                        contentDescription = "السورة السابقة",
                                        tint = if (track.queueSurahs.isNotEmpty()) colors.onBackground else colors.onSurfaceMuted.copy(alpha = 0.4f),
                                    )
                                }
                                IconButton(onClick = onNext, enabled = track.queueSurahs.isNotEmpty()) {
                                    Icon(
                                        Icons.Filled.SkipNext,
                                        contentDescription = "السورة التالية",
                                        tint = if (track.queueSurahs.isNotEmpty()) colors.onBackground else colors.onSurfaceMuted.copy(alpha = 0.4f),
                                    )
                                }
                            }
                            IconButton(
                                onClick = onClose,
                                modifier = Modifier.testTag("miniplayer_close"),
                            ) {
                                Icon(Icons.Filled.Close, contentDescription = "إغلاق المشغل", tint = colors.danger)
                            }
                        }

                        HorizontalDivider(color = colors.border)

                        // Speed row
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Speed, contentDescription = null, tint = colors.goldAccent, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("سرعة التلاوة", style = MaterialTheme.typography.labelMedium, color = colors.onSurfaceMuted)
                        }
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            SPEED_OPTIONS.forEach { sp ->
                                val selected = audioState.playbackSpeed == sp
                                FilterChip(
                                    selected = selected,
                                    onClick = { onSetSpeed(sp) },
                                    label = { Text(ArabicUtils.formatSpeedArabic(sp)) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = colors.primarySoft,
                                        selectedLabelColor = colors.primaryAction,
                                    ),
                                )
                            }
                        }

                        // Sleep timer row
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Timer, contentDescription = null, tint = colors.goldAccent, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("مؤقت النوم", style = MaterialTheme.typography.labelMedium, color = colors.onSurfaceMuted)
                        }
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            FilterChip(
                                selected = audioState.sleepTimerMinutes == null,
                                onClick = { onSetSleep(null) },
                                label = { Text("إيقاف") },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = colors.primarySoft,
                                    selectedLabelColor = colors.primaryAction,
                                ),
                            )
                            SLEEP_OPTIONS.forEach { mins ->
                                FilterChip(
                                    selected = audioState.sleepTimerMinutes == mins,
                                    onClick = { onSetSleep(mins) },
                                    label = { Text("${ArabicUtils.toArabicDigits(mins)} د") },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = colors.primarySoft,
                                        selectedLabelColor = colors.primaryAction,
                                    ),
                                )
                            }
                        }

                        // Repeat row
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.Repeat, contentDescription = null, tint = colors.goldAccent, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("التكرار", style = MaterialTheme.typography.labelMedium, color = colors.onSurfaceMuted)
                        }
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            REPEAT_OPTIONS.forEach { (count, label) ->
                                val isSel = if (count == 1) !audioState.repeatEnabled else (audioState.repeatEnabled && audioState.repeatTargetCount == count)
                                FilterChip(
                                    selected = isSel,
                                    onClick = { onSetRepeat(count != 1, count) },
                                    label = { Text(label) },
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
        }
    }
}
