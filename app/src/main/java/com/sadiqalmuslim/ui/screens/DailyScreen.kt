package com.sadiqalmuslim.ui.screens

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.LocationOn
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Notifications
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.sadiqalmuslim.R
import com.sadiqalmuslim.data.util.AdhkarCategoryId
import com.sadiqalmuslim.data.util.AdhkarData
import com.sadiqalmuslim.data.util.AdhkarProgress
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.AsrMadhab
import com.sadiqalmuslim.data.util.DhikrItem
import com.sadiqalmuslim.data.util.LocationSource
import com.sadiqalmuslim.data.util.PrayerCalculator
import com.sadiqalmuslim.data.util.PrayerId
import com.sadiqalmuslim.data.util.PrayerMethodId
import com.sadiqalmuslim.data.util.PrayerSettings
import com.sadiqalmuslim.ui.components.HeritageScreenHeader
import com.sadiqalmuslim.ui.components.PillSegmentSwitcher
import com.sadiqalmuslim.ui.components.QiblaTasbihSection
import com.sadiqalmuslim.ui.components.SoftCard
import com.sadiqalmuslim.ui.components.SoftIconBadge
import com.sadiqalmuslim.ui.theme.AmiriFontFamily
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import kotlinx.coroutines.delay
import java.util.Calendar
import java.util.Date

private enum class DailySegment { PRAYERS, ADHKAR, QIBLA_TASBIH }

@Composable
fun DailyScreen(
    prayerSettings: PrayerSettings,
    adhkarProgress: AdhkarProgress,
    tasbihCounts: Map<String, Int> = emptyMap(),
    bottomPadding: Dp,
    onOpenSettings: () -> Unit,
    onUpdatePrayerSettings: ((PrayerSettings) -> PrayerSettings) -> Unit,
    onIncrementDhikr: (AdhkarCategoryId, String) -> Unit,
    onDecrementDhikr: (AdhkarCategoryId, String) -> Unit,
    onResetDhikrCategory: (AdhkarCategoryId) -> Unit,
    onIncrementTasbih: (String) -> Unit = {},
    onResetTasbih: (String) -> Unit = {},
) {
    val colors = LocalSadiqColors.current
    var segment by remember { mutableStateOf(DailySegment.PRAYERS) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.background),
    ) {
        HeritageScreenHeader(
            title = "يومي",
            subtitle = "مواقيت الصلاة والأذكار والقبلة والتسبيح",
            onOpenSettings = onOpenSettings,
        )

        PillSegmentSwitcher(
            options = listOf(
                DailySegment.PRAYERS to "الصلاة",
                DailySegment.ADHKAR to "الأذكار",
                DailySegment.QIBLA_TASBIH to "قبلة وتسبيح",
            ),
            selected = segment,
            onSelect = { segment = it },
            testTagPrefix = "daily_tab",
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp),
        )

        Spacer(Modifier.height(6.dp))

        when (segment) {
            DailySegment.PRAYERS -> PrayerTimesSection(
                prayerSettings = prayerSettings,
                bottomPadding = bottomPadding,
                onUpdatePrayerSettings = onUpdatePrayerSettings,
            )
            DailySegment.ADHKAR -> AdhkarSection(
                adhkarProgress = adhkarProgress,
                bottomPadding = bottomPadding,
                onIncrementDhikr = onIncrementDhikr,
                onDecrementDhikr = onDecrementDhikr,
                onResetCategory = onResetDhikrCategory,
            )
            DailySegment.QIBLA_TASBIH -> QiblaTasbihSection(
                prayerSettings = prayerSettings,
                tasbihCounts = tasbihCounts,
                bottomPadding = bottomPadding,
                onIncrementTasbih = onIncrementTasbih,
                onResetTasbih = onResetTasbih,
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PrayerTimesSection(
    prayerSettings: PrayerSettings,
    bottomPadding: Dp,
    onUpdatePrayerSettings: ((PrayerSettings) -> PrayerSettings) -> Unit,
) {
    val colors = LocalSadiqColors.current
    val context = LocalContext.current
    var nowMillis by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var locationNotice by remember { mutableStateOf<String?>(null) }
    var showCityMenu by remember { mutableStateOf(false) }
    var showMethodMenu by remember { mutableStateOf(false) }
    var showCustomDialog by remember { mutableStateOf(false) }
    var settingsExpanded by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        while (true) {
            nowMillis = System.currentTimeMillis()
            delay(1000L)
        }
    }

    val dayTimes = remember(nowMillis / 60_000L, prayerSettings) {
        PrayerCalculator.computeDay(Date(nowMillis), prayerSettings)
    }
    val nextPrayer = remember(nowMillis / 1000L, prayerSettings) {
        PrayerCalculator.nextPrayer(nowMillis, prayerSettings)
    }
    val currentId = remember(nowMillis / 1000L, dayTimes) {
        PrayerCalculator.currentPrayerId(nowMillis, dayTimes)
    }
    val tzOffset = PrayerCalculator.displayTzOffsetHours(prayerSettings)

    val locationLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions(),
    ) { perms ->
        val granted = perms[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            perms[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            val loc = readLastKnownLocation(context)
            if (loc != null) {
                onUpdatePrayerSettings {
                    it.copy(
                        locationLabel = "موقعي الحالي",
                        latitude = loc.latitude,
                        longitude = loc.longitude,
                        source = LocationSource.DEVICE,
                        cityId = null,
                    )
                }
                locationNotice = "تم تحديث المواقيت حسب موقع الجهاز."
            } else {
                locationNotice = "تعذر تحديد موقع الجهاز حالياً. اختر مدينة أو أدخل الإحداثيات يدوياً."
            }
        } else {
            locationNotice = "لم يتم منح صلاحية الموقع. يمكنك اختيار مدينة سورية أو إدخال الإحداثيات."
        }
    }

    val notifLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        if (granted) {
            onUpdatePrayerSettings { it.copy(notificationsEnabled = true) }
        } else {
            locationNotice = "يلزم منح صلاحية الإشعارات لتنبيهات مواقيت الصلاة."
        }
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding + 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        // Hero Next Prayer card with subtle heritage parchment texture
        item {
            val heroShape = RoundedCornerShape(24.dp)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .shadow(
                        elevation = if (colors.isDark) 0.dp else 8.dp,
                        shape = heroShape,
                        ambientColor = colors.shadowTint.copy(alpha = 0.14f),
                        spotColor = colors.shadowTint.copy(alpha = 0.18f),
                    )
                    .clip(heroShape)
                    .background(colors.goldSurface),
            ) {
                if (!colors.isDark) {
                    Image(
                        painter = painterResource(R.drawable.img_prayer_banner),
                        contentDescription = null,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.matchParentSize(),
                        alpha = 0.88f,
                    )
                }
                Box(
                    modifier = Modifier
                        .matchParentSize()
                        .background(
                            Brush.horizontalGradient(
                                listOf(
                                    colors.primarySoft.copy(alpha = if (colors.isDark) 0.55f else 0.16f),
                                    colors.surface.copy(alpha = if (colors.isDark) 0.88f else 0.2f),
                                )
                            )
                        ),
                )
                Column(modifier = Modifier.padding(22.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .background(colors.primarySoft, RoundedCornerShape(50))
                                .padding(horizontal = 10.dp, vertical = 4.dp),
                        ) {
                            Icon(Icons.Filled.Schedule, contentDescription = null, tint = colors.primaryAction, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("الصلاة القادمة", style = MaterialTheme.typography.labelMedium, color = colors.primaryAction)
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Filled.LocationOn, contentDescription = null, tint = colors.onSurfaceMuted, modifier = Modifier.size(15.dp))
                            Spacer(Modifier.width(3.dp))
                            Text(prayerSettings.locationLabel, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                        }
                    }
                    Spacer(Modifier.height(14.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.Bottom,
                    ) {
                        Text(
                            text = nextPrayer.id.label + if (nextPrayer.isTomorrow) " (غداً)" else "",
                            style = MaterialTheme.typography.displaySmall,
                            color = colors.onBackground,
                        )
                        Text(
                            text = PrayerCalculator.formatClock(nextPrayer.timeMillis, tzOffset),
                            style = MaterialTheme.typography.headlineSmall,
                            color = colors.primaryAction,
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = PrayerCalculator.countdownLabel(nextPrayer.timeMillis - nowMillis),
                        style = MaterialTheme.typography.titleSmall,
                        color = colors.goldAccent,
                    )
                }
            }
        }

        // Daily Prayer Timings Card
        item {
            SoftCard(contentPadding = 8.dp) {
                PrayerId.entries.forEachIndexed { idx, id ->
                    val t = dayTimes.times[id] ?: return@forEachIndexed
                    val isNext = id == nextPrayer.id && !nextPrayer.isTomorrow
                    val isCurrent = id == currentId
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .background(
                                when {
                                    isNext -> colors.primarySoft
                                    isCurrent -> colors.goldSurface.copy(alpha = 0.55f)
                                    else -> colors.surface
                                }
                            )
                            .padding(horizontal = 14.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Box(
                                modifier = Modifier
                                    .width(4.dp)
                                    .height(22.dp)
                                    .background(
                                        when {
                                            isNext -> colors.primaryAction
                                            isCurrent -> colors.goldAccent
                                            else -> colors.surfaceVariant
                                        },
                                        RoundedCornerShape(2.dp),
                                    ),
                            )
                            Spacer(Modifier.width(12.dp))
                            Text(
                                text = id.label,
                                style = MaterialTheme.typography.titleMedium,
                                color = if (isNext) colors.primaryAction else colors.onBackground,
                                fontWeight = if (isNext) FontWeight.Bold else FontWeight.Medium,
                            )
                            if (isNext) {
                                Spacer(Modifier.width(8.dp))
                                Text(
                                    text = "القادمة",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = colors.primaryAction,
                                    modifier = Modifier
                                        .background(colors.surface, RoundedCornerShape(50))
                                        .padding(horizontal = 8.dp, vertical = 2.dp),
                                )
                            }
                        }
                        Text(
                            text = PrayerCalculator.formatClock(t, tzOffset),
                            style = MaterialTheme.typography.titleMedium,
                            color = if (isNext) colors.primaryAction else colors.onBackground,
                        )
                    }
                    if (idx < PrayerId.entries.lastIndex && !isNext) {
                        HorizontalDivider(
                            color = colors.border,
                            modifier = Modifier.padding(horizontal = 18.dp),
                        )
                    }
                }
            }
        }

        // Collapsible Location & Method Settings Card
        item {
            SoftCard(contentPadding = 16.dp) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { settingsExpanded = !settingsExpanded }
                        .padding(vertical = 2.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    SoftIconBadge(
                        icon = Icons.Filled.LocationOn,
                        containerColor = colors.goldSurface,
                        iconColor = colors.goldAccent,
                        size = 42.dp,
                    )
                    Spacer(Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text("الموقع وإعدادات الحساب", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                        Text(
                            "${prayerSettings.locationLabel} · ${prayerSettings.method.label}",
                            style = MaterialTheme.typography.bodySmall,
                            color = colors.onSurfaceMuted,
                            maxLines = 1,
                        )
                    }
                    Icon(
                        if (settingsExpanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore,
                        contentDescription = if (settingsExpanded) "طي الإعدادات" else "تعديل الإعدادات",
                        tint = colors.onSurfaceMuted,
                    )
                }

                AnimatedVisibility(visible = settingsExpanded) {
                    Column(
                        modifier = Modifier.padding(top = 14.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Box {
                                Surface(
                                    onClick = { showCityMenu = true },
                                    shape = RoundedCornerShape(14.dp),
                                    color = colors.surfaceVariant,
                                    modifier = Modifier.testTag("prayer_city_picker"),
                                ) {
                                    Text(
                                        "المدينة: ${if (prayerSettings.source == LocationSource.CITY) prayerSettings.locationLabel else "سورية"}",
                                        style = MaterialTheme.typography.labelLarge,
                                        color = colors.onBackground,
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                    )
                                }
                                DropdownMenu(expanded = showCityMenu, onDismissRequest = { showCityMenu = false }) {
                                    PrayerCalculator.SYRIAN_CITIES.forEach { city ->
                                        DropdownMenuItem(
                                            text = { Text(city.name) },
                                            onClick = {
                                                showCityMenu = false
                                                onUpdatePrayerSettings {
                                                    it.copy(
                                                        locationLabel = city.name,
                                                        latitude = city.latitude,
                                                        longitude = city.longitude,
                                                        source = LocationSource.CITY,
                                                        cityId = city.id,
                                                    )
                                                }
                                                locationNotice = "التوقيت معروض بتوقيت سوريا (UTC+3)."
                                            },
                                        )
                                    }
                                }
                            }

                            Surface(
                                onClick = {
                                    val hasFine = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                    val hasCoarse = ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
                                    if (hasFine || hasCoarse) {
                                        val loc = readLastKnownLocation(context)
                                        if (loc != null) {
                                            onUpdatePrayerSettings {
                                                it.copy(
                                                    locationLabel = "موقعي الحالي",
                                                    latitude = loc.latitude,
                                                    longitude = loc.longitude,
                                                    source = LocationSource.DEVICE,
                                                    cityId = null,
                                                )
                                            }
                                            locationNotice = "تم تحديث المواقيت حسب موقع الجهاز."
                                        } else {
                                            locationNotice = "تعذر العثور على آخر موقع معروف للجهاز."
                                        }
                                    } else {
                                        locationLauncher.launch(
                                            arrayOf(Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION),
                                        )
                                    }
                                },
                                shape = RoundedCornerShape(14.dp),
                                color = colors.primarySoft,
                                modifier = Modifier.testTag("prayer_gps_button"),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Icon(Icons.Filled.MyLocation, contentDescription = null, tint = colors.primaryAction, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("موقعي", style = MaterialTheme.typography.labelLarge, color = colors.primaryAction)
                                }
                            }

                            Surface(
                                onClick = { showCustomDialog = true },
                                shape = RoundedCornerShape(14.dp),
                                color = colors.surfaceVariant,
                                modifier = Modifier.testTag("prayer_custom_coords_button"),
                            ) {
                                Text(
                                    "إحداثيات يدوية",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = colors.onBackground,
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                )
                            }
                        }

                        if (!locationNotice.isNullOrBlank()) {
                            Text(locationNotice!!, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                        }

                        Box {
                            Surface(
                                onClick = { showMethodMenu = true },
                                shape = RoundedCornerShape(14.dp),
                                color = colors.surfaceVariant,
                                modifier = Modifier.fillMaxWidth().testTag("prayer_method_picker"),
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Text("طريقة الحساب: ${prayerSettings.method.label}", style = MaterialTheme.typography.labelLarge, color = colors.onBackground, maxLines = 1)
                                    Icon(Icons.Filled.ExpandMore, contentDescription = null, tint = colors.onSurfaceMuted)
                                }
                            }
                            DropdownMenu(expanded = showMethodMenu, onDismissRequest = { showMethodMenu = false }) {
                                PrayerMethodId.entries.forEach { method ->
                                    DropdownMenuItem(
                                        text = { Text(method.label) },
                                        onClick = {
                                            showMethodMenu = false
                                            onUpdatePrayerSettings { it.copy(method = method) }
                                        },
                                    )
                                }
                            }
                        }

                        Text("مذهب صلاة العصر", style = MaterialTheme.typography.labelLarge, color = colors.onSurfaceMuted)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            AsrMadhab.entries.forEach { madhab ->
                                FilterChip(
                                    selected = prayerSettings.asrMadhab == madhab,
                                    onClick = { onUpdatePrayerSettings { it.copy(asrMadhab = madhab) } },
                                    label = { Text(madhab.label, style = MaterialTheme.typography.labelMedium) },
                                    modifier = Modifier.weight(1f),
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = colors.primarySoft,
                                        selectedLabelColor = colors.primaryAction,
                                    ),
                                )
                            }
                        }

                        HorizontalDivider(color = colors.border)

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
                                Icon(Icons.Filled.Notifications, contentDescription = null, tint = colors.goldAccent, modifier = Modifier.size(18.dp))
                                Spacer(Modifier.width(8.dp))
                                Column {
                                    Text("تنبيهات الصلاة", style = MaterialTheme.typography.titleSmall, color = colors.onBackground)
                                    Text("إشعار محلي عند دخول وقت كل صلاة مفروضة", style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                                }
                            }
                            Switch(
                                checked = prayerSettings.notificationsEnabled,
                                onCheckedChange = { enable ->
                                    if (enable && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
                                        if (!granted) {
                                            notifLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
                                            return@Switch
                                        }
                                    }
                                    onUpdatePrayerSettings { it.copy(notificationsEnabled = enable) }
                                },
                                modifier = Modifier.testTag("prayer_notifications_switch"),
                            )
                        }
                    }
                }
            }
        }
    }

    if (showCustomDialog) {
        CustomLocationDialog(
            initialLabel = prayerSettings.locationLabel,
            initialLat = prayerSettings.latitude,
            initialLng = prayerSettings.longitude,
            onDismiss = { showCustomDialog = false },
            onSave = { label, lat, lng ->
                showCustomDialog = false
                onUpdatePrayerSettings {
                    it.copy(
                        locationLabel = label.ifBlank { "موقع مخصص" },
                        latitude = lat,
                        longitude = lng,
                        source = LocationSource.CUSTOM,
                        cityId = null,
                    )
                }
                locationNotice = "تم حفظ الإحداثيات المخصصة."
            },
        )
    }
}

private fun readLastKnownLocation(context: Context): Location? = runCatching {
    val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    val providers = listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER)
    providers.mapNotNull { provider ->
        runCatching { lm.getLastKnownLocation(provider) }.getOrNull()
    }.maxByOrNull { it.time }
}.getOrNull()

@Composable
private fun CustomLocationDialog(
    initialLabel: String,
    initialLat: Double,
    initialLng: Double,
    onDismiss: () -> Unit,
    onSave: (String, Double, Double) -> Unit,
) {
    var label by remember { mutableStateOf(initialLabel) }
    var latText by remember { mutableStateOf(initialLat.toString()) }
    var lngText by remember { mutableStateOf(initialLng.toString()) }
    var error by remember { mutableStateOf<String?>(null) }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("إدخال الإحداثيات يدوياً") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(value = label, onValueChange = { label = it }, label = { Text("اسم المدينة") }, singleLine = true)
                OutlinedTextField(
                    value = latText,
                    onValueChange = { latText = it },
                    label = { Text("خط العرض (-90 إلى 90)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                )
                OutlinedTextField(
                    value = lngText,
                    onValueChange = { lngText = it },
                    label = { Text("خط الطول (-180 إلى 180)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                )
                if (error != null) Text(error!!, color = LocalSadiqColors.current.danger, style = MaterialTheme.typography.bodySmall)
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val lat = ArabicUtils.toLatinDigits(latText).trim().toDoubleOrNull()
                    val lng = ArabicUtils.toLatinDigits(lngText).trim().toDoubleOrNull()
                    if (lat == null || lat !in -90.0..90.0 || lng == null || lng !in -180.0..180.0) {
                        error = "يرجى إدخال إحداثيات صالحة."
                    } else onSave(label.trim(), lat, lng)
                },
            ) { Text("حفظ") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("إلغاء") } },
    )
}

@Composable
private fun AdhkarSection(
    adhkarProgress: AdhkarProgress,
    bottomPadding: Dp,
    onIncrementDhikr: (AdhkarCategoryId, String) -> Unit,
    onDecrementDhikr: (AdhkarCategoryId, String) -> Unit,
    onResetCategory: (AdhkarCategoryId) -> Unit,
) {
    val colors = LocalSadiqColors.current
    val currentHour = remember { Calendar.getInstance().get(Calendar.HOUR_OF_DAY) }
    val suggested = remember(currentHour) { AdhkarData.suggestedCategoryId(currentHour) }
    var selectedCategoryId by remember { mutableStateOf(suggested ?: AdhkarCategoryId.MORNING) }
    val today = ArabicUtils.getTodayDateString()
    val effectiveProgress = AdhkarData.forToday(adhkarProgress, today)
    val activeCategory = remember(selectedCategoryId) { AdhkarData.CATEGORIES.first { it.id == selectedCategoryId } }
    val summary = AdhkarData.categoryProgress(effectiveProgress, selectedCategoryId, today)
    val catCounts = effectiveProgress.counts[selectedCategoryId].orEmpty()

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding + 24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                items(AdhkarData.CATEGORIES, key = { it.id.name }) { cat ->
                    val catSummary = AdhkarData.categoryProgress(effectiveProgress, cat.id, today)
                    val isSuggested = cat.id == suggested
                    val isSelected = cat.id == selectedCategoryId
                    FilterChip(
                        selected = isSelected,
                        onClick = { selectedCategoryId = cat.id },
                        label = {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(cat.title)
                                if (catSummary.isComplete) {
                                    Spacer(Modifier.width(5.dp))
                                    Icon(Icons.Filled.CheckCircle, contentDescription = "مكتمل", tint = colors.success, modifier = Modifier.size(16.dp))
                                } else if (isSuggested) {
                                    Spacer(Modifier.width(6.dp))
                                    Text("وقته الآن", style = MaterialTheme.typography.labelSmall, color = colors.goldAccent)
                                }
                            }
                        },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = colors.primarySoft,
                            selectedLabelColor = colors.primaryAction,
                        ),
                    )
                }
            }
        }

        item {
            SoftCard {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(activeCategory.title, style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                        Text(activeCategory.subtitle, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted)
                    }
                    Surface(
                        onClick = { onResetCategory(selectedCategoryId) },
                        shape = CircleShape,
                        color = colors.surfaceVariant,
                        modifier = Modifier.testTag("adhkar_reset_button"),
                    ) {
                        Box(modifier = Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                            Icon(Icons.Filled.Refresh, contentDescription = "إعادة تعيين العدادات", tint = colors.onSurfaceMuted, modifier = Modifier.size(20.dp))
                        }
                    }
                }
                Spacer(Modifier.height(12.dp))
                val ratio = if (summary.totalRepetitions > 0) summary.doneRepetitions.toFloat() / summary.totalRepetitions.toFloat() else 0f
                LinearProgressIndicator(
                    progress = { ratio.coerceIn(0f, 1f) },
                    modifier = Modifier.fillMaxWidth().height(8.dp).clip(RoundedCornerShape(4.dp)),
                    color = if (summary.isComplete) colors.success else colors.primaryAction,
                    trackColor = colors.surfaceVariant,
                )
                Spacer(Modifier.height(8.dp))
                Text(
                    text = if (summary.isComplete) "تقبّل الله طاعتك — أتممت ${activeCategory.title}"
                    else "${ArabicUtils.toArabicDigits(summary.doneItems)} من ${ArabicUtils.toArabicDigits(summary.totalItems)} أذكار مكتملة",
                    style = MaterialTheme.typography.bodySmall,
                    color = if (summary.isComplete) colors.success else colors.onSurfaceMuted,
                )
            }
        }

        items(activeCategory.items, key = { "${selectedCategoryId.name}_${it.id}" }) { item ->
            val currentCount = (catCounts[item.id] ?: 0).coerceAtMost(item.count)
            DhikrCard(
                item = item,
                currentCount = currentCount,
                onTapIncrement = { onIncrementDhikr(selectedCategoryId, item.id) },
                onDecrement = { onDecrementDhikr(selectedCategoryId, item.id) },
            )
        }
    }
}

@Composable
private fun DhikrCard(
    item: DhikrItem,
    currentCount: Int,
    onTapIncrement: () -> Unit,
    onDecrement: () -> Unit,
) {
    val colors = LocalSadiqColors.current
    val isDone = currentCount >= item.count
    val ratio = (currentCount.toFloat() / item.count.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)

    SoftCard(
        color = if (isDone) colors.surfaceVariant.copy(alpha = 0.72f) else colors.surface,
        elevation = if (isDone) 0.dp else 3.dp,
        contentPadding = 0.dp,
        onClick = if (!isDone) onTapIncrement else null,
        modifier = Modifier.testTag("dhikr_card_${item.id}"),
    ) {
        Column(modifier = Modifier.padding(18.dp)) {
            Text(
                text = item.text,
                fontFamily = AmiriFontFamily,
                fontSize = 22.sp,
                lineHeight = 40.sp,
                color = if (isDone) colors.onSurfaceMuted else colors.onBackground,
                textAlign = TextAlign.Right,
                modifier = Modifier.fillMaxWidth(),
            )
            if (!item.note.isNullOrBlank()) {
                Spacer(Modifier.height(8.dp))
                Text(item.note, style = MaterialTheme.typography.bodySmall, color = colors.goldAccent)
            }
            Spacer(Modifier.height(12.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(item.source, style = MaterialTheme.typography.bodySmall, color = colors.onSurfaceMuted, modifier = Modifier.weight(1f))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (currentCount > 0) {
                        IconButton(onClick = onDecrement) {
                            Icon(Icons.Filled.Remove, contentDescription = "إنقاص العد", tint = colors.onSurfaceMuted)
                        }
                    }
                    Button(
                        onClick = onTapIncrement,
                        enabled = !isDone,
                        shape = RoundedCornerShape(50),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (isDone) colors.success else colors.primaryAction,
                            contentColor = colors.onPrimaryAction,
                            disabledContainerColor = colors.success.copy(alpha = 0.16f),
                            disabledContentColor = colors.success,
                        ),
                    ) {
                        if (isDone) {
                            Icon(Icons.Filled.CheckCircle, contentDescription = "مكتمل", modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(5.dp))
                            Text("مكتمل")
                        } else {
                            Text("${ArabicUtils.toArabicDigits(currentCount)} / ${ArabicUtils.toArabicDigits(item.count)}")
                            Spacer(Modifier.width(5.dp))
                            Icon(Icons.Filled.Add, contentDescription = "زيادة العد", modifier = Modifier.size(16.dp))
                        }
                    }
                }
            }
        }
        LinearProgressIndicator(
            progress = { ratio },
            modifier = Modifier.fillMaxWidth().height(3.dp),
            color = if (isDone) colors.success else colors.goldAccent,
            trackColor = colors.surfaceVariant,
        )
    }
}
