package com.sadiqalmuslim.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoStories
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sadiqalmuslim.data.local.QuranStudyRepository
import com.sadiqalmuslim.data.model.AyahRootMatch
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.resolveQuranFont
import com.sadiqalmuslim.ui.theme.LocalSadiqColors

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun RootExplorerSheet(
    root: String,
    meta: QuranMeta?,
    quranFontId: String,
    studyRepo: QuranStudyRepository,
    onJumpToPage: (Int) -> Unit,
    onStudyAyah: (surah: Int, ayah: Int) -> Unit,
    onDismiss: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val fontSpec = remember(quranFontId) { resolveQuranFont(quranFontId) }

    var matches by remember(root) { mutableStateOf<List<AyahRootMatch>>(emptyList()) }
    var loading by remember(root) { mutableStateOf(true) }
    var error by remember(root) { mutableStateOf<String?>(null) }

    LaunchedEffect(root) {
        loading = true
        error = null
        runCatching { studyRepo.getAyahsByRoot(root) }
            .onSuccess { matches = it }
            .onFailure { error = ArabicUtils.userErrorMessage(it, "تعذر البحث عن الجذر اللغوي.") }
        loading = false
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = colors.ayahSheetBackground,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.82f)
                .padding(horizontal = 16.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "الجذر اللغوي: ($root)",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.primaryAction,
                    )
                    if (!loading && error == null) {
                        Text(
                            text = "ورد في ${ArabicUtils.ayahsLabel(matches.size)}${if (matches.size >= 200) " (أول ٢٠٠ موضع)" else ""}",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.onSurfaceMuted,
                        )
                    }
                }
                TextButton(onClick = onDismiss) { Text("إغلاق") }
            }

            Spacer(Modifier.height(8.dp))
            HorizontalDivider(color = colors.border)

            when {
                loading -> Box(
                    modifier = Modifier.fillMaxWidth().weight(1f),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator(color = colors.primaryAction, strokeWidth = 2.5.dp)
                        Spacer(Modifier.height(10.dp))
                        Text("جارٍ جمع الآيات المشتركة في الجذر…", style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                    }
                }
                error != null -> Box(
                    modifier = Modifier.fillMaxWidth().weight(1f).padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(error!!, color = colors.danger)
                }
                matches.isEmpty() -> Box(
                    modifier = Modifier.fillMaxWidth().weight(1f).padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Text("لم يُعثر على مواضع إضافية لهذا الجذر.", color = colors.onSurfaceMuted)
                }
                else -> LazyColumn(
                    modifier = Modifier.fillMaxWidth().weight(1f),
                    contentPadding = PaddingValues(top = 12.dp, bottom = 28.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    items(matches, key = { "${it.surah}:${it.ayah}" }) { item ->
                        val sName = meta?.surahs?.references?.firstOrNull { it.number == item.surah }?.name
                            ?.let { ArabicUtils.cleanSurahName(it) } ?: "سورة ${ArabicUtils.toArabicDigits(item.surah)}"
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = colors.surface,
                            border = BorderStroke(1.dp, colors.border),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("root_match_${item.surah}_${item.ayah}"),
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text(
                                        text = "سورة $sName · الآية ${ArabicUtils.toArabicDigits(item.ayah)}",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = colors.goldAccent,
                                    )
                                    Text(
                                        text = "ص ${ArabicUtils.toArabicDigits(item.page)}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = colors.onSurfaceMuted,
                                    )
                                }
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(4.dp),
                                ) {
                                    item.matchedWords.forEach { w ->
                                        Surface(
                                            shape = RoundedCornerShape(50),
                                            color = colors.primarySoft,
                                        ) {
                                            Text(
                                                text = w,
                                                fontFamily = fontSpec.fontFamily,
                                                fontSize = 15.sp,
                                                color = colors.primaryAction,
                                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 2.dp),
                                            )
                                        }
                                    }
                                }
                                Text(
                                    text = item.text,
                                    fontFamily = fontSpec.fontFamily,
                                    fontSize = 18.sp,
                                    lineHeight = 31.sp,
                                    color = colors.readingText,
                                    maxLines = 3,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                ) {
                                    OutlinedButton(
                                        onClick = {
                                            onDismiss()
                                            onJumpToPage(item.page)
                                        },
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier.weight(1f).defaultMinSize(minHeight = 48.dp),
                                    ) {
                                        Icon(Icons.Filled.MenuBook, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("انتقال", maxLines = 1)
                                    }
                                    Surface(
                                        onClick = {
                                            onDismiss()
                                            onStudyAyah(item.surah, item.ayah)
                                        },
                                        shape = RoundedCornerShape(12.dp),
                                        color = colors.primarySoft,
                                        modifier = Modifier.weight(1f).defaultMinSize(minHeight = 48.dp),
                                    ) {
                                        Row(
                                            horizontalArrangement = Arrangement.Center,
                                            verticalAlignment = Alignment.CenterVertically,
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
                                        ) {
                                            Icon(Icons.Filled.AutoStories, contentDescription = null, tint = colors.primaryAction, modifier = Modifier.size(16.dp))
                                            Spacer(Modifier.width(6.dp))
                                            Text("دراسة", style = MaterialTheme.typography.labelLarge, color = colors.primaryAction, maxLines = 1)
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
