package com.sadiqalmuslim.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.sadiqalmuslim.data.model.Reciter
import com.sadiqalmuslim.data.model.ThemeMode
import com.sadiqalmuslim.data.remote.QuranApiClient
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.ui.theme.LocalSadiqColors

@Composable
fun OnboardingWizard(
    reciters: List<Reciter>,
    recitersLoading: Boolean,
    recitersError: String?,
    onRetryReciters: () -> Unit,
    initialReciterId: Int,
    initialTheme: ThemeMode,
    initialDailyGoal: Int,
    initialReminderEnabled: Boolean,
    initialReminderTime: String,
    onDone: (reciterId: Int, theme: ThemeMode, goal: Int, reminderEnabled: Boolean, reminderTime: String) -> Unit,
    onSkip: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    var step by remember { mutableIntStateOf(0) } // 0: reciter, 1: theme, 2: goal
    var selectedReciterId by remember { mutableIntStateOf(initialReciterId) }
    var selectedTheme by remember { mutableStateOf(initialTheme) }
    var dailyGoal by remember { mutableIntStateOf(initialDailyGoal.coerceIn(1, 100)) }
    var reminderEnabled by remember { mutableStateOf(initialReminderEnabled) }
    val reminderTime = remember { mutableStateOf(initialReminderTime) }

    val stepTitles = listOf("اختر القارئ الافتراضي", "اختر مظهر القراءة", "الهدف اليومي والتذكير")

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background.copy(alpha = 0.98f))
            .padding(20.dp),
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(24.dp),
            color = colors.surface,
            border = BorderStroke(1.dp, colors.border),
            shadowElevation = 8.dp,
        ) {
            Column(modifier = Modifier.padding(20.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "أهلاً بك في صديق المسلم",
                        style = MaterialTheme.typography.titleMedium,
                        color = colors.onBackground,
                    )
                    TextButton(
                        onClick = onSkip,
                        modifier = Modifier.testTag("onboarding_skip"),
                    ) {
                        Text("تخطي", color = colors.onSurfaceMuted)
                    }
                }

                // Step indicators
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    repeat(3) { i ->
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .height(4.dp)
                                .background(
                                    if (i <= step) colors.primaryAction else colors.border,
                                    RoundedCornerShape(4.dp),
                                )
                        )
                    }
                }

                Text(
                    text = stepTitles[step],
                    style = MaterialTheme.typography.headlineSmall,
                    color = colors.onBackground,
                    modifier = Modifier.padding(top = 8.dp, bottom = 12.dp),
                )

                Box(modifier = Modifier.height(300.dp).fillMaxWidth()) {
                    when (step) {
                        0 -> {
                            val listToDisplay = if (reciters.isNotEmpty()) {
                                reciters.map { it.id to it.name }
                            } else {
                                QuranApiClient.ALLOWED_RECITER_IDS.map { it to (QuranApiClient.RECITER_NAMES[it] ?: "") }
                            }
                            Column {
                                if (recitersLoading && reciters.isEmpty()) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.padding(bottom = 8.dp),
                                    ) {
                                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("جارٍ جلب قائمة القرّاء...", style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                    }
                                } else if (recitersError != null && reciters.isEmpty()) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.padding(bottom = 8.dp),
                                    ) {
                                        Text("تم عرض القائمة المحلية.", style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                        TextButton(onClick = onRetryReciters) { Text("إعادة المحاولة") }
                                    }
                                }
                                LazyColumn(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    items(listToDisplay) { (id, name) ->
                                        val selected = id == selectedReciterId
                                        Surface(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .clickable { selectedReciterId = id },
                                            shape = RoundedCornerShape(14.dp),
                                            color = if (selected) colors.primaryAction.copy(alpha = 0.08f) else colors.surfaceVariant,
                                            border = BorderStroke(if (selected) 1.5.dp else 1.dp, if (selected) colors.primaryAction else colors.border),
                                        ) {
                                            Row(
                                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                                verticalAlignment = Alignment.CenterVertically,
                                            ) {
                                                Text(name, modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge, color = colors.onBackground)
                                                if (selected) {
                                                    Icon(Icons.Filled.Check, contentDescription = "مختار", tint = colors.primaryAction, modifier = Modifier.size(20.dp))
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        1 -> {
                            val options = listOf(
                                ThemeMode.LIGHT to ("فاتح" to "أبيض نقي مع خطوط سوداء واضحة"),
                                ThemeMode.SEPIA to ("ورقي (سيبيا)" to "ورق دافئ مريح للقراءة الطويلة"),
                                ThemeMode.DARK to ("داكن" to "أسود كامل مريح للعين ليلاً"),
                                ThemeMode.SYSTEM to ("حسب النظام" to "يتبع مظهر جهازك تلقائياً"),
                            )
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                options.forEach { (mode, descPair) ->
                                    val selected = selectedTheme == mode
                                    Surface(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .clickable { selectedTheme = mode },
                                        shape = RoundedCornerShape(14.dp),
                                        color = if (selected) colors.primaryAction.copy(alpha = 0.08f) else colors.surfaceVariant,
                                        border = BorderStroke(if (selected) 1.5.dp else 1.dp, if (selected) colors.primaryAction else colors.border),
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(14.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                        ) {
                                            Column(modifier = Modifier.weight(1f)) {
                                                Text(descPair.first, style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                                Text(descPair.second, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                            }
                                            if (selected) {
                                                Box(
                                                    modifier = Modifier
                                                        .size(26.dp)
                                                        .background(colors.primaryAction, CircleShape),
                                                    contentAlignment = Alignment.Center,
                                                ) {
                                                    Icon(Icons.Filled.Check, contentDescription = "مختار", tint = colors.onPrimaryAction, modifier = Modifier.size(16.dp))
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        2 -> {
                            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = colors.surfaceVariant,
                                    border = BorderStroke(1.dp, colors.border),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Column(
                                        modifier = Modifier.padding(16.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                    ) {
                                        Text("عدد الصفحات يومياً", style = MaterialTheme.typography.labelLarge, color = colors.onSurfaceMuted)
                                        Spacer(modifier = Modifier.height(10.dp))
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            IconButton(onClick = { if (dailyGoal > 1) dailyGoal-- }) {
                                                Icon(Icons.Filled.Remove, contentDescription = "إنقاص", tint = colors.onBackground)
                                            }
                                            Text(
                                                text = ArabicUtils.pagesLabel(dailyGoal),
                                                style = MaterialTheme.typography.headlineSmall,
                                                color = colors.onBackground,
                                                modifier = Modifier.padding(horizontal = 20.dp),
                                            )
                                            IconButton(onClick = { if (dailyGoal < 100) dailyGoal++ }) {
                                                Icon(Icons.Filled.Add, contentDescription = "زيادة", tint = colors.onBackground)
                                            }
                                        }
                                        Text(
                                            text = "تُتمّ الختمة خلال ${ArabicUtils.daysLabel((604 + dailyGoal - 1) / dailyGoal)} تقريباً",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = colors.onSurfaceMuted,
                                        )
                                    }
                                }

                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = colors.surfaceVariant,
                                    border = BorderStroke(1.dp, colors.border),
                                    modifier = Modifier.fillMaxWidth(),
                                ) {
                                    Row(
                                        modifier = Modifier.padding(16.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text("تذكير الورد اليومي", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                            Text("إشعار يومي عند الساعة ${ArabicUtils.toArabicDigits(reminderTime.value)}", style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                        }
                                        Switch(
                                            checked = reminderEnabled,
                                            onCheckedChange = { reminderEnabled = it },
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(16.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    if (step > 0) {
                        OutlinedButton(
                            onClick = { step-- },
                            modifier = Modifier.weight(1f),
                        ) {
                            Text("السابق")
                        }
                    }
                    Button(
                        onClick = {
                            if (step < 2) {
                                step++
                            } else {
                                onDone(selectedReciterId, selectedTheme, dailyGoal, reminderEnabled, reminderTime.value)
                            }
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.primaryAction,
                            contentColor = colors.onPrimaryAction,
                        ),
                        modifier = Modifier
                            .weight(1f)
                            .testTag("onboarding_next"),
                    ) {
                        Text(if (step < 2) "التالي" else "ابدأ القراءة")
                    }
                }
            }
        }
    }
}
