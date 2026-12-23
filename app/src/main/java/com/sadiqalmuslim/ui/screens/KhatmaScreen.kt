package com.sadiqalmuslim.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.sadiqalmuslim.R
import com.sadiqalmuslim.data.local.LocalStore
import com.sadiqalmuslim.data.model.Ayah
import com.sadiqalmuslim.data.model.KhatmaState
import com.sadiqalmuslim.data.model.LastReadPosition
import com.sadiqalmuslim.data.model.QuranMeta
import com.sadiqalmuslim.data.model.StoredAyahOfDay
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.KhatmaLogic
import com.sadiqalmuslim.data.util.PrayerCalculator
import com.sadiqalmuslim.data.util.PrayerSettings
import com.sadiqalmuslim.data.util.ShareHelper
import com.sadiqalmuslim.notifications.ReminderScheduler
import com.sadiqalmuslim.ui.components.CircularProgressRing
import com.sadiqalmuslim.ui.components.HeritageScreenHeader
import com.sadiqalmuslim.ui.components.SoftCard
import com.sadiqalmuslim.ui.components.SoftIconBadge
import com.sadiqalmuslim.ui.theme.AmiriFontFamily
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun KhatmaScreen(
    khatma: KhatmaState,
    lastRead: LastReadPosition?,
    prayerSettings: PrayerSettings,
    meta: QuranMeta?,
    store: LocalStore,
    api: QuranApiClient,
    bottomPadding: Dp,
    onOpenSettings: () -> Unit,
    onOpenDaily: () -> Unit,
    onJumpToPage: (Int) -> Unit,
    onApplyLogPages: (Int) -> Unit,
    onUpdateKhatma: ((KhatmaState) -> KhatmaState) -> Unit,
) {
    val colors = LocalSadiqColors.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val today = ArabicUtils.getTodayDateString()

    var ayahOfDay by remember { mutableStateOf<Ayah?>(store.loadLastAyahOfDay()?.ayah) }
    var ayahStaleLabel by remember { mutableStateOf<String?>(null) }
    var ayahLoading by remember { mutableStateOf(false) }
    var timePickerTarget by remember { mutableStateOf<Int?>(null) }

    val notifLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { }

    LaunchedEffect(today) {
        val stored = store.loadLastAyahOfDay()
        if (stored != null && stored.date == today) {
            ayahOfDay = stored.ayah
            ayahStaleLabel = null
            return@LaunchedEffect
        }
        ayahLoading = true
        val num = ArabicUtils.getDeterministicAyahOfDayNumber(today)
        runCatching { api.fetchAyahByNumber(num) }
            .onSuccess { fetched ->
                ayahOfDay = fetched
                ayahStaleLabel = null
                store.saveLastAyahOfDay(StoredAyahOfDay(fetched, today))
                ayahLoading = false
            }
            .onFailure {
                if (stored != null) {
                    ayahOfDay = stored.ayah
                    ayahStaleLabel = ArabicUtils.staleAyahOfDayLabel(stored.date, today)
                }
                ayahLoading = false
            }
    }

    val nextPrayer = remember(prayerSettings) { PrayerCalculator.nextPrayer(System.currentTimeMillis(), prayerSettings) }
    val completedCount = remember(khatma.completedPages) { KhatmaLogic.countUniqueCompleted(khatma.completedPages) }
    val progressPct = ((completedCount / 604f) * 100f).toInt().coerceIn(0, 100)
    val pagesToday = KhatmaLogic.pagesReadToday(khatma, today)
    val streak = remember(khatma.pageLog, today) { KhatmaLogic.computeReadingStreak(khatma.pageLog, today) }
    val juzList = remember(khatma.completedPages, meta) { KhatmaLogic.computeJuzCompletion(khatma.completedPages, meta) }
    val planStatus = remember(khatma, today) { KhatmaLogic.getPlanStatus(khatma, today) }

    fun ensureNotifPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            if (!granted) notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background),
    ) {
        HeritageScreenHeader(
            title = "الختمة",
            subtitle = "تابع وردك اليومي وتقدّمك في المصحف",
            onOpenSettings = onOpenSettings,
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding + 24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            // Illuminated Ayah of the Day card
            item {
                val cardShape = RoundedCornerShape(24.dp)
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .shadow(
                            elevation = if (colors.isDark) 0.dp else 7.dp,
                            shape = cardShape,
                            ambientColor = colors.shadowTint.copy(alpha = 0.14f),
                            spotColor = colors.shadowTint.copy(alpha = 0.18f),
                        )
                        .clip(cardShape)
                        .background(colors.goldSurface),
                ) {
                    if (!colors.isDark) {
                        Image(
                            painter = painterResource(R.drawable.img_ayah_banner),
                            contentDescription = null,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.matchParentSize(),
                            alpha = 0.92f,
                        )
                    }
                    Column(modifier = Modifier.padding(horizontal = 24.dp, vertical = 20.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .background(colors.surface.copy(alpha = 0.72f), RoundedCornerShape(50))
                                    .padding(horizontal = 10.dp, vertical = 4.dp),
                            ) {
                                Icon(Icons.Filled.AutoAwesome, contentDescription = null, tint = colors.goldAccent, modifier = Modifier.size(15.dp))
                                Spacer(Modifier.width(5.dp))
                                Text("آية اليوم", style = MaterialTheme.typography.labelMedium, color = colors.goldAccent)
                            }
                            if (ayahOfDay != null) {
                                Surface(
                                    onClick = {
                                        val a = ayahOfDay!!
                                        val sName = a.surah?.name ?: "القرآن الكريم"
                                        scope.launch {
                                            ShareHelper.shareAyahAsImage(context, a.text, sName, a.numberInSurah, colors.isDark)
                                        }
                                    },
                                    shape = CircleShape,
                                    color = colors.surface.copy(alpha = 0.78f),
                                ) {
                                    Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                                        Icon(Icons.Filled.Share, contentDescription = "مشاركة آية اليوم", tint = colors.goldAccent, modifier = Modifier.size(19.dp))
                                    }
                                }
                            }
                        }
                        Spacer(Modifier.height(10.dp))
                        if (ayahLoading && ayahOfDay == null) {
                            Box(Modifier.fillMaxWidth().padding(18.dp), contentAlignment = Alignment.Center) {
                                CircularProgressIndicator(color = colors.goldAccent)
                            }
                        } else if (ayahOfDay != null) {
                            val a = ayahOfDay!!
                            Text(
                                text = a.text,
                                fontFamily = AmiriFontFamily,
                                fontSize = 23.sp,
                                lineHeight = 42.sp,
                                color = colors.readingText,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            Spacer(Modifier.height(10.dp))
                            Text(
                                text = "سورة ${ArabicUtils.cleanSurahName(a.surah?.name.orEmpty())}  •  الآية ${ArabicUtils.toArabicDigits(a.numberInSurah)}",
                                style = MaterialTheme.typography.labelLarge,
                                color = colors.goldAccent,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.fillMaxWidth(),
                            )
                            if (ayahStaleLabel != null) {
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = ayahStaleLabel!!,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colors.onSurfaceMuted,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.fillMaxWidth(),
                                )
                            }
                        }
                    }
                }
            }

            // Upcoming Prayer Shortcut
            item {
                SoftCard(contentPadding = 14.dp, cornerRadius = 18.dp, onClick = onOpenDaily, modifier = Modifier.testTag("khatma_prayer_link")) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            SoftIconBadge(
                                icon = Icons.Filled.Schedule,
                                containerColor = colors.primarySoft,
                                iconColor = colors.primaryAction,
                                size = 40.dp,
                                iconSize = 19.dp,
                            )
                            Spacer(Modifier.width(12.dp))
                            Column {
                                Text("الصلاة القادمة: ${nextPrayer.id.label}", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                Text(prayerSettings.locationLabel, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                            }
                        }
                        Text(
                            PrayerCalculator.formatClock(nextPrayer.timeMillis, PrayerCalculator.displayTzOffsetHours(prayerSettings)),
                            style = MaterialTheme.typography.titleMedium,
                            color = colors.primaryAction,
                        )
                    }
                }
            }

            // Progress Ring & Daily Streak Card
            item {
                SoftCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(18.dp),
                    ) {
                        CircularProgressRing(
                            progress = completedCount / 604f,
                            size = 94.dp,
                            strokeWidth = 9.dp,
                            progressColor = colors.primaryAction,
                            trackColor = colors.surfaceVariant,
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(
                                    "${ArabicUtils.toArabicDigits(progressPct)}٪",
                                    style = MaterialTheme.typography.titleMedium,
                                    color = colors.primaryAction,
                                    fontWeight = FontWeight.Bold,
                                )
                                Text(
                                    "${ArabicUtils.toArabicDigits(completedCount)} / ٦٠٤",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.onSurfaceMuted,
                                )
                            }
                        }
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text("تقدّم الختمة", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .background(colors.goldSurface, RoundedCornerShape(50))
                                    .padding(horizontal = 10.dp, vertical = 4.dp),
                            ) {
                                Icon(Icons.Filled.LocalFireDepartment, contentDescription = null, tint = colors.goldAccent, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("${ArabicUtils.daysLabel(streak.current)} متتالية", style = MaterialTheme.typography.labelMedium, color = colors.goldAccent)
                            }
                            Text(
                                "أطول سلسلة: ${ArabicUtils.daysLabel(streak.longest)}",
                                style = MaterialTheme.typography.bodySmall,
                                color = colors.onSurfaceMuted,
                            )
                        }
                    }

                    Spacer(Modifier.height(16.dp))
                    HorizontalDivider(color = colors.border)
                    Spacer(Modifier.height(14.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column {
                            Text("قراءة اليوم", style = MaterialTheme.typography.labelLarge, color = colors.onSurfaceMuted)
                            Text(
                                "${ArabicUtils.toArabicDigits(pagesToday)} من ${ArabicUtils.toArabicDigits(khatma.dailyGoalPages)} صفحات",
                                style = MaterialTheme.typography.titleSmall,
                                color = colors.onBackground,
                            )
                        }
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Surface(
                                onClick = { onApplyLogPages(-1) },
                                shape = CircleShape,
                                color = colors.surfaceVariant,
                                modifier = Modifier.testTag("khatma_minus_button"),
                            ) {
                                Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                                    Icon(Icons.Filled.Remove, contentDescription = "إنقاص صفحة", tint = colors.onBackground)
                                }
                            }
                            Button(
                                onClick = { onApplyLogPages(1) },
                                shape = RoundedCornerShape(50),
                                colors = ButtonDefaults.buttonColors(containerColor = colors.primaryAction, contentColor = colors.onPrimaryAction),
                                modifier = Modifier.height(48.dp).testTag("khatma_plus_button"),
                            ) {
                                Icon(Icons.Filled.Add, contentDescription = "تسجيل صفحة مقروءة", modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("صفحة")
                            }
                        }
                    }

                    if (lastRead != null) {
                        Spacer(Modifier.height(12.dp))
                        OutlinedButton(
                            onClick = { onJumpToPage(lastRead.page) },
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth().height(48.dp).testTag("khatma_resume_button"),
                        ) {
                            Icon(Icons.Filled.MenuBook, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                            Text("متابعة القراءة: ${ArabicUtils.cleanSurahName(lastRead.surahName)} (ص ${ArabicUtils.toArabicDigits(lastRead.page)})")
                        }
                    }
                }
            }

            // Duration Plans
            item {
                SoftCard {
                    Text("خطة الختم", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(10.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        KhatmaLogic.PLAN_DAYS.forEach { days ->
                            val selected = khatma.khatmaPlanDays == days
                            FilterChip(
                                selected = selected,
                                onClick = {
                                    onUpdateKhatma { prev ->
                                        if (selected) KhatmaLogic.clearPlan(prev) else KhatmaLogic.applyPlan(prev, days, today)
                                    }
                                },
                                label = { Text("${ArabicUtils.toArabicDigits(days)} يوماً") },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = colors.primarySoft,
                                    selectedLabelColor = colors.primaryAction,
                                ),
                            )
                        }
                    }
                    if (planStatus != null) {
                        Spacer(Modifier.height(8.dp))
                        val statusText = when {
                            planStatus.isComplete -> "بارك الله فيك، أتممت الختمة!"
                            planStatus.isOverdue -> "تجاوزت مدة الخطة بـ ${ArabicUtils.daysLabel(planStatus.daysOverdue)}. المتبقي ${ArabicUtils.pagesLabel(604 - planStatus.actualPages)}."
                            planStatus.pagesDiff >= 0 -> "متقدم على الخطة بـ ${ArabicUtils.pagesLabel(planStatus.pagesDiff)} · المطلوب يومياً: ${ArabicUtils.pagesLabel(planStatus.dailyNeeded)}"
                            else -> "متأخر عن الخطة بـ ${ArabicUtils.pagesLabel(-planStatus.pagesDiff)} · المطلوب يومياً: ${ArabicUtils.pagesLabel(planStatus.dailyNeeded)}"
                        }
                        Text(
                            text = statusText,
                            style = MaterialTheme.typography.bodySmall,
                            color = if (planStatus.isOverdue || planStatus.pagesDiff < 0) colors.warning else colors.success,
                        )
                    }
                }
            }

            // 30-Juz Grid
            item {
                SoftCard {
                    Text("خريطة الأجزاء الثلاثين", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Spacer(Modifier.height(12.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        juzList.chunked(5).forEach { row ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                                row.forEach { jc ->
                                    val bg = when {
                                        jc.isComplete -> colors.primaryAction
                                        jc.isPartial -> colors.goldSurface
                                        else -> colors.surfaceVariant
                                    }
                                    val fg = when {
                                        jc.isComplete -> colors.onPrimaryAction
                                        jc.isPartial -> colors.goldAccent
                                        else -> colors.onSurfaceMuted
                                    }
                                    Surface(
                                        onClick = { onJumpToPage(jc.startPage) },
                                        modifier = Modifier.weight(1f).height(50.dp),
                                        shape = RoundedCornerShape(12.dp),
                                        color = bg,
                                    ) {
                                        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                                            Text(ArabicUtils.toArabicDigits(jc.juz), style = MaterialTheme.typography.labelLarge, color = fg, fontWeight = FontWeight.Bold)
                                            Text("${ArabicUtils.toArabicDigits(jc.donePages)}/${ArabicUtils.toArabicDigits(jc.totalPages)}", style = MaterialTheme.typography.labelSmall, color = fg.copy(alpha = 0.85f))
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Wird Reminders
            item {
                SoftCard {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        SoftIconBadge(
                            icon = Icons.Filled.Notifications,
                            containerColor = colors.goldSurface,
                            iconColor = colors.goldAccent,
                            size = 40.dp,
                            iconSize = 19.dp,
                        )
                        Spacer(Modifier.width(12.dp))
                        Text("تذكيرات الورد اليومي", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    }
                    Spacer(Modifier.height(10.dp))

                    KhatmaReminderRow("تذكير الورد الأول", khatma.reminderTime, khatma.reminderEnabled, { enabled ->
                        if (enabled) ensureNotifPermission()
                        onUpdateKhatma { it.copy(reminderEnabled = enabled) }
                    }, { timePickerTarget = 1 })
                    HorizontalDivider(color = colors.border)
                    KhatmaReminderRow("تذكير الورد الثاني", khatma.reminderTime2, khatma.reminderEnabled2, { enabled ->
                        if (enabled) ensureNotifPermission()
                        onUpdateKhatma { it.copy(reminderEnabled2 = enabled) }
                    }, { timePickerTarget = 2 })
                    HorizontalDivider(color = colors.border)
                    KhatmaReminderRow("تذكير مسائي لطيف", khatma.eveningNudgeTime, khatma.eveningNudgeEnabled, { enabled ->
                        if (enabled) ensureNotifPermission()
                        onUpdateKhatma { it.copy(eveningNudgeEnabled = enabled) }
                    }, { timePickerTarget = 3 })

                    Spacer(Modifier.height(12.dp))
                    OutlinedButton(
                        onClick = {
                            ensureNotifPermission()
                            ReminderScheduler.sendTestNotification(context)
                        },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.fillMaxWidth().height(48.dp).testTag("test_notification_button"),
                    ) { Text("إرسال إشعار تجريبي") }
                }
            }
        }
    }

    if (timePickerTarget != null) {
        val current = when (timePickerTarget) {
            1 -> khatma.reminderTime
            2 -> khatma.reminderTime2
            else -> khatma.eveningNudgeTime
        }
        var input by remember(timePickerTarget) { mutableStateOf(current) }
        var err by remember { mutableStateOf<String?>(null) }
        AlertDialog(
            onDismissRequest = { timePickerTarget = null },
            title = { Text("ضبط وقت التذكير (HH:MM)") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(value = input, onValueChange = { input = it }, label = { Text("مثال: 08:00 أو 20:30") }, singleLine = true)
                    if (err != null) Text(err!!, color = colors.danger, style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = {
                Button(onClick = {
                    val latin = ArabicUtils.toLatinDigits(input).trim()
                    if (!ReminderScheduler.isValidTimeHHMM(latin)) err = "يرجى إدخال وقت بصيغة HH:MM (مثال 08:00)."
                    else {
                        val target = timePickerTarget
                        timePickerTarget = null
                        onUpdateKhatma {
                            when (target) {
                                1 -> it.copy(reminderTime = latin)
                                2 -> it.copy(reminderTime2 = latin)
                                else -> it.copy(eveningNudgeTime = latin)
                            }
                        }
                    }
                }) { Text("حفظ") }
            },
            dismissButton = { TextButton(onClick = { timePickerTarget = null }) { Text("إلغاء") } },
        )
    }
}

@Composable
private fun KhatmaReminderRow(
    title: String,
    time: String,
    enabled: Boolean,
    onToggle: (Boolean) -> Unit,
    onPickTime: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.bodyMedium, color = colors.onBackground)
            TextButton(onClick = onPickTime, contentPadding = PaddingValues(0.dp)) {
                Text("الوقت: ${ArabicUtils.toArabicDigits(time)}", color = colors.goldAccent)
            }
        }
        Switch(checked = enabled, onCheckedChange = onToggle)
    }
}
