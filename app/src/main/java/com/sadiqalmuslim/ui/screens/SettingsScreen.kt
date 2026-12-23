package com.sadiqalmuslim.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Download
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Upload
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sadiqalmuslim.BuildConfig
import com.sadiqalmuslim.data.local.CacheStats
import com.sadiqalmuslim.data.model.AppSettings
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.model.TAFSIR_BOOKS
import com.sadiqalmuslim.data.model.ThemeMode
import com.sadiqalmuslim.data.model.resolveTafsirBook
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.QURAN_FONTS
import com.sadiqalmuslim.data.util.ShareHelper
import com.sadiqalmuslim.ui.MushafBulkDownloadState
import com.sadiqalmuslim.ui.components.HeritageScreenHeader
import com.sadiqalmuslim.ui.components.SoftCard
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import java.util.Locale

private data class ThemeSwatch(
    val mode: ThemeMode,
    val label: String,
    val bg: Color,
    val card: Color,
    val accent: Color,
)

private val THEME_SWATCHES = listOf(
    ThemeSwatch(ThemeMode.SEPIA, "ورقي دافئ", Color(0xFFF6F0E4), Color(0xFFFFFBF2), Color(0xFF2E5A4C)),
    ThemeSwatch(ThemeMode.LIGHT, "فاتح هادئ", Color(0xFFF8F7F4), Color(0xFFFFFFFF), Color(0xFF2A5849)),
    ThemeSwatch(ThemeMode.DARK, "ليلي دافئ", Color(0xFF14120F), Color(0xFF24201A), Color(0xFFE2BC67)),
    ThemeSwatch(ThemeMode.SYSTEM, "تلقائي", Color(0xFFEAE4D8), Color(0xFF2C2720), Color(0xFFB3832A)),
)

@Composable
fun SettingsScreen(
    settings: AppSettings,
    reciters: List<Reciter>,
    cacheStats: CacheStats,
    bulkDownload: MushafBulkDownloadState = MushafBulkDownloadState(),
    bottomPadding: Dp,
    onBack: () -> Unit,
    onUpdateSettings: ((AppSettings) -> AppSettings) -> Unit,
    onStartBulkMushafDownload: () -> Unit = {},
    onCancelBulkMushafDownload: () -> Unit = {},
    onClearCaches: () -> Unit,
    onExportBackup: () -> String,
    onImportBackup: (String) -> Result<Unit>,
) {
    val colors = LocalSadiqColors.current
    val context = LocalContext.current
    var showReciterMenu by remember { mutableStateOf(false) }
    var showTafsirMenu by remember { mutableStateOf(false) }
    var showClearConfirm by remember { mutableStateOf(false) }
    var pendingImportJson by remember { mutableStateOf<String?>(null) }
    var backupMessage by remember { mutableStateOf<String?>(null) }

    val importLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument(),
    ) { uri ->
        if (uri != null) {
            runCatching {
                context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                    ?: error("تعذر قراءة الملف")
            }.onSuccess { text -> pendingImportJson = text }
                .onFailure { backupMessage = "تعذر قراءة ملف النسخة الاحتياطية." }
        }
    }

    val activeReciterName = reciters.firstOrNull { it.id == settings.defaultReciterId }?.name ?: "المنشاوي (افتراضي)"
    val activeTafsir = resolveTafsirBook(settings.tafsirBookId)
    val mbText = String.format(Locale.US, "%.1f", cacheStats.totalBytes / (1024.0 * 1024.0))

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background),
    ) {
        HeritageScreenHeader(
            title = "الإعدادات",
            subtitle = "تخصيص المظهر والقراءة والنسخ الاحتياطي",
            onBack = onBack,
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding + 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Visual Theme Swatches
            item {
                SoftCard {
                    Text("مظهر التطبيق", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(12.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        THEME_SWATCHES.chunked(2).forEach { pair ->
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                                pair.forEach { sw ->
                                    val selected = settings.theme == sw.mode
                                    Surface(
                                        onClick = { onUpdateSettings { it.copy(theme = sw.mode) } },
                                        modifier = Modifier.weight(1f).height(64.dp),
                                        shape = RoundedCornerShape(16.dp),
                                        color = if (selected) colors.primarySoft else colors.surfaceVariant.copy(alpha = 0.55f),
                                        border = if (selected) BorderStroke(1.5.dp, colors.primaryAction) else null,
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 12.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Box(
                                                modifier = Modifier
                                                    .size(30.dp)
                                                    .background(sw.bg, CircleShape),
                                                contentAlignment = Alignment.Center,
                                            ) {
                                                Box(modifier = Modifier.size(12.dp).background(sw.accent, CircleShape))
                                            }
                                            Spacer(Modifier.width(10.dp))
                                            Text(
                                                text = sw.label,
                                                style = MaterialTheme.typography.labelLarge,
                                                color = if (selected) colors.primaryAction else colors.onBackground,
                                                modifier = Modifier.weight(1f),
                                            )
                                            if (selected) {
                                                Icon(Icons.Filled.Check, contentDescription = "محدد", tint = colors.primaryAction, modifier = Modifier.size(16.dp))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Default Reciter
            item {
                SoftCard {
                    Text("القارئ الافتراضي", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(10.dp))
                    Box {
                        Surface(
                            onClick = { showReciterMenu = true },
                            shape = RoundedCornerShape(14.dp),
                            color = colors.surfaceVariant,
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("settings_reciter_picker"),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(activeReciterName, style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                Icon(Icons.Filled.ExpandMore, contentDescription = null, tint = colors.onSurfaceMuted)
                            }
                        }
                        DropdownMenu(expanded = showReciterMenu, onDismissRequest = { showReciterMenu = false }) {
                            reciters.forEach { rec ->
                                DropdownMenuItem(
                                    text = { Text(rec.name) },
                                    onClick = {
                                        showReciterMenu = false
                                        onUpdateSettings { it.copy(defaultReciterId = rec.id) }
                                    },
                                )
                            }
                        }
                    }
                }
            }

            // Quran Font Picker with live preview
            item {
                SoftCard {
                    Text("خط المصحف (لوضع النص)", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(10.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        QURAN_FONTS.forEach { spec ->
                            val selected = settings.quranFontId == spec.id
                            Surface(
                                onClick = { onUpdateSettings { it.copy(quranFontId = spec.id) } },
                                shape = RoundedCornerShape(16.dp),
                                color = if (selected) colors.goldSurface else colors.surfaceVariant.copy(alpha = 0.48f),
                                border = if (selected) BorderStroke(1.5.dp, colors.goldAccent) else null,
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Column(modifier = Modifier.padding(14.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Text(spec.name, style = MaterialTheme.typography.titleSmall, color = if (selected) colors.goldAccent else colors.onBackground)
                                        if (selected) Icon(Icons.Filled.Check, contentDescription = "محدد", tint = colors.goldAccent, modifier = Modifier.size(18.dp))
                                    }
                                    Text(spec.description, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                    Spacer(Modifier.height(6.dp))
                                    Text(
                                        text = ArabicUtils.BASMALA_UTHMANI,
                                        fontFamily = spec.fontFamily,
                                        fontSize = (22f * spec.sizeScale).sp,
                                        color = colors.readingText,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.fillMaxWidth(),
                                    )
                                }
                            }
                        }
                        Spacer(Modifier.height(6.dp))
                        Text("حجم خط القراءة الأساسي: ${ArabicUtils.toArabicDigits(settings.fontSize)}", style = MaterialTheme.typography.labelLarge)
                        Slider(
                            value = settings.fontSize.toFloat(),
                            onValueChange = { v -> onUpdateSettings { it.copy(fontSize = v.toInt().coerceIn(20, 44)) } },
                            valueRange = 20f..44f,
                        )
                    }
                }
            }

            // Reading Toggles
            item {
                SoftCard {
                    Text("تفضيلات القراءة", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(8.dp))
                    SettingsToggleRow("تشغيل وضع النص افتراضياً", settings.textReaderDefault) { v -> onUpdateSettings { it.copy(textReaderDefault = v) } }
                    HorizontalDivider(color = colors.border)
                    SettingsToggleRow("إطار مصحفي مذهّب في وضع النص", settings.textPageMode) { v -> onUpdateSettings { it.copy(textPageMode = v) } }
                    HorizontalDivider(color = colors.border)
                    SettingsToggleRow("إبقاء الشاشة مضاءة أثناء القراءة", settings.keepAwake) { v -> onUpdateSettings { it.copy(keepAwake = v) } }
                    HorizontalDivider(color = colors.border)
                    SettingsToggleRow("تفعيل التجويد افتراضياً", settings.tajweedEnabled) { v -> onUpdateSettings { it.copy(tajweedEnabled = v) } }
                    HorizontalDivider(color = colors.border)
                    SettingsToggleRow("التمرير التلقائي في وضع النص", settings.autoScrollEnabled) { v -> onUpdateSettings { it.copy(autoScrollEnabled = v) } }
                    if (settings.autoScrollEnabled) {
                        Text("سرعة التمرير: ${ArabicUtils.toArabicDigits(settings.autoScrollSpeed)}", style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                        Slider(
                            value = settings.autoScrollSpeed.toFloat(),
                            onValueChange = { v -> onUpdateSettings { it.copy(autoScrollSpeed = v.toInt().coerceIn(1, 5)) } },
                            valueRange = 1f..5f,
                            steps = 3,
                        )
                    }
                }
            }

            // Tafsir Preferences
            item {
                SoftCard {
                    Text("التفسير", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(10.dp))
                    Box {
                        Surface(
                            onClick = { showTafsirMenu = true },
                            shape = RoundedCornerShape(14.dp),
                            color = colors.surfaceVariant,
                            modifier = Modifier.fillMaxWidth().height(48.dp),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text("الكتاب الافتراضي: ${activeTafsir.name}", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                Icon(Icons.Filled.ExpandMore, contentDescription = null, tint = colors.onSurfaceMuted)
                            }
                        }
                        DropdownMenu(expanded = showTafsirMenu, onDismissRequest = { showTafsirMenu = false }) {
                            TAFSIR_BOOKS.forEach { book ->
                                DropdownMenuItem(
                                    text = { Text(book.name) },
                                    onClick = {
                                        showTafsirMenu = false
                                        onUpdateSettings { it.copy(tafsirBookId = book.id) }
                                    },
                                )
                            }
                        }
                    }
                    Spacer(Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("حجم خط التفسير", style = MaterialTheme.typography.bodyMedium)
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = { onUpdateSettings { it.copy(tafsirFontSize = (it.tafsirFontSize - 1).coerceAtLeast(14)) } }) {
                                Icon(Icons.Filled.Remove, contentDescription = "تصغير")
                            }
                            Text(ArabicUtils.toArabicDigits(settings.tafsirFontSize), style = MaterialTheme.typography.labelLarge)
                            IconButton(onClick = { onUpdateSettings { it.copy(tafsirFontSize = (it.tafsirFontSize + 1).coerceAtMost(30)) } }) {
                                Icon(Icons.Filled.Add, contentDescription = "تكبير")
                            }
                        }
                    }
                }
            }

            // Offline Mushaf Bulk Download & Cache
            item {
                SoftCard {
                    Text("المصحف دون اتصال (٦٠٤ صفحة)", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "محفوظ حالياً: ${ArabicUtils.toArabicDigits(cacheStats.mushafPageEntries)} من ٦٠٤ صفحة",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceMuted,
                    )
                    Spacer(Modifier.height(8.dp))
                    if (bulkDownload.running) {
                        val fraction = (bulkDownload.done.toFloat() / bulkDownload.total.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)
                        LinearProgressIndicator(
                            progress = { fraction },
                            color = colors.primaryAction,
                            trackColor = colors.surfaceVariant,
                            modifier = Modifier.fillMaxWidth().height(8.dp),
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "جارٍ التحميل: ${ArabicUtils.toArabicDigits(bulkDownload.done)} / ٦٠٤" +
                                if (bulkDownload.failed > 0) " (تعذر ${ArabicUtils.toArabicDigits(bulkDownload.failed)})" else "",
                            style = MaterialTheme.typography.labelMedium,
                            color = colors.primaryAction,
                        )
                        Spacer(Modifier.height(8.dp))
                        OutlinedButton(
                            onClick = onCancelBulkMushafDownload,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("settings_cancel_mushaf_download"),
                        ) {
                            Text("إيقاف التحميل")
                        }
                    } else {
                        val allCached = cacheStats.mushafPageEntries >= 604
                        Button(
                            onClick = onStartBulkMushafDownload,
                            enabled = !allCached,
                            shape = RoundedCornerShape(14.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = colors.primaryAction,
                                contentColor = colors.onPrimaryAction,
                            ),
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("settings_download_mushaf_button"),
                        ) {
                            Icon(Icons.Filled.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text(if (allCached) "جميع الصفحات محفوظة بدون نت" else "تحميل كامل صفحات المصحف")
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    HorizontalDivider(color = colors.border)
                    Spacer(Modifier.height(12.dp))
                    Text("التخزين المؤقت دون اتصال", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(6.dp))
                    Text(
                        "نصوص وتفاسير: ${ArabicUtils.toArabicDigits(cacheStats.textEntries)} · صفحات: ${ArabicUtils.toArabicDigits(cacheStats.mushafPageEntries)} · تلاوات: ${ArabicUtils.toArabicDigits(cacheStats.audioEntries)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceMuted,
                    )
                    Text("الحجم الكلي: $mbText ميجابايت", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                    Spacer(Modifier.height(10.dp))
                    OutlinedButton(
                        onClick = { showClearConfirm = true },
                        shape = RoundedCornerShape(14.dp),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = colors.danger),
                        modifier = Modifier.fillMaxWidth().height(48.dp).testTag("settings_clear_cache_button"),
                    ) {
                        Icon(Icons.Filled.Delete, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("مسح الذاكرة المؤقتة والملفات المحفوظة")
                    }
                }
            }

            // Backup Export / Import
            item {
                SoftCard {
                    Text("النسخ الاحتياطي والاستعادة", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(10.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = {
                                val json = onExportBackup()
                                val ok = ShareHelper.shareBackupJson(context, json)
                                backupMessage = if (ok) "تم تجهيز ملف النسخة الاحتياطية." else "تعذر تصدير النسخة الاحتياطية."
                            },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f).height(48.dp).testTag("settings_export_backup"),
                        ) {
                            Icon(Icons.Filled.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("تصدير")
                        }
                        OutlinedButton(
                            onClick = { importLauncher.launch(arrayOf("application/json", "text/*")) },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.weight(1f).height(48.dp).testTag("settings_import_backup"),
                        ) {
                            Icon(Icons.Filled.Upload, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("استيراد")
                        }
                    }
                    if (backupMessage != null) {
                        Spacer(Modifier.height(8.dp))
                        Text(backupMessage!!, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                    }
                }
            }

            // Credits
            item {
                SoftCard(color = colors.surfaceVariant.copy(alpha = 0.55f), elevation = 0.dp) {
                    Text("صديق المسلم — الإصدار ${BuildConfig.VERSION_NAME}", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                    Spacer(Modifier.height(4.dp))
                    Text(
                        "المصادر: صفحات المصحف (alfurqan.online)، النص العثماني والترجمة (AlQuran Cloud)، التفاسير (Quran.com v4)، التلاوات ومواقيت الآيات (MP3Quran v3)، مقاطع الآيات (Islamic Network).",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceMuted,
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "مصادر بيانات الدراسة دون إنترنت: ${com.sadiqalmuslim.data.local.QuranStudyRepository.ATTRIBUTION_LABEL}.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceMuted,
                    )
                }
            }
        }
    }

    if (showClearConfirm) {
        AlertDialog(
            onDismissRequest = { showClearConfirm = false },
            title = { Text("مسح الذاكرة المؤقتة؟") },
            text = { Text("سيتم حذف صفحات المصحف والملفات الصوتية والنصوص المحفوظة مؤقتاً. لن تتأثر علاماتك المرجعية أو تقدم الختمة.") },
            confirmButton = {
                Button(onClick = { showClearConfirm = false; onClearCaches() }, colors = ButtonDefaults.buttonColors(containerColor = colors.danger)) { Text("مسح") }
            },
            dismissButton = { TextButton(onClick = { showClearConfirm = false }) { Text("إلغاء") } },
        )
    }

    if (pendingImportJson != null) {
        AlertDialog(
            onDismissRequest = { pendingImportJson = null },
            title = { Text("استعادة النسخة الاحتياطية؟") },
            text = { Text("سيتم استبدال الإعدادات الحالية وتقدم الختمة والعلامات المرجعية والأذكار ببيانات الملف المختار.") },
            confirmButton = {
                Button(onClick = {
                    val raw = pendingImportJson!!
                    pendingImportJson = null
                    val res = onImportBackup(raw)
                    backupMessage = if (res.isSuccess) "تمت الاستعادة بنجاح." else "ملف النسخة الاحتياطية غير صالح."
                }) { Text("استعادة") }
            },
            dismissButton = { TextButton(onClick = { pendingImportJson = null }) { Text("إلغاء") } },
        )
    }
}

@Composable
private fun SettingsToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    val colors = LocalSadiqColors.current
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, style = MaterialTheme.typography.bodyMedium, color = colors.onBackground, modifier = Modifier.weight(1f))
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}
