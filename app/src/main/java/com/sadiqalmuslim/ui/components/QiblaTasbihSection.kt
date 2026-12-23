package com.sadiqalmuslim.ui.components

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.display.DisplayManager
import android.view.Display
import android.view.Surface
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sadiqalmuslim.data.util.ArabicUtils
import com.sadiqalmuslim.data.util.PrayerSettings
import com.sadiqalmuslim.ui.theme.AmiriFontFamily
import com.sadiqalmuslim.ui.theme.LocalSadiqColors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

private const val KAABA_LAT = 21.422487
private const val KAABA_LON = 39.826206

private data class TasbihPhrase(val key: String, val text: String)

private val TASBIH_PHRASES = listOf(
    TasbihPhrase("subhanallah", "سُبْحَانَ اللَّهِ"),
    TasbihPhrase("alhamdulillah", "الْحَمْدُ لِلَّهِ"),
    TasbihPhrase("allahuakbar", "اللَّهُ أَكْبَرُ"),
    TasbihPhrase("lailaha", "لَا إِلَهَ إِلَّا اللَّهُ"),
    TasbihPhrase("istighfar", "أَسْتَغْفِرُ اللَّهَ"),
    TasbihPhrase("salawat", "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ"),
)

private val TASBIH_TARGETS = listOf(33, 99, 100, 0) // 0 = open

@Composable
fun QiblaTasbihSection(
    prayerSettings: PrayerSettings,
    tasbihCounts: Map<String, Int>,
    bottomPadding: Dp,
    onIncrementTasbih: (String) -> Unit,
    onResetTasbih: (String) -> Unit,
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 6.dp, bottom = bottomPadding + 24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            QiblaCompassCard(prayerSettings = prayerSettings)
        }
        item {
            ElectronicTasbihCard(
                tasbihCounts = tasbihCounts,
                onIncrement = onIncrementTasbih,
                onReset = onResetTasbih,
            )
        }
    }
}

@Composable
private fun QiblaCompassCard(prayerSettings: PrayerSettings) {
    val colors = LocalSadiqColors.current
    val context = LocalContext.current

    val qiblaBearing = remember(prayerSettings.latitude, prayerSettings.longitude) {
        computeQiblaBearing(prayerSettings.latitude, prayerSettings.longitude)
    }
    val distanceKm = remember(prayerSettings.latitude, prayerSettings.longitude) {
        computeDistanceKm(prayerSettings.latitude, prayerSettings.longitude, KAABA_LAT, KAABA_LON).roundToInt()
    }

    var deviceAzimuth by remember { mutableFloatStateOf(0f) }
    var sensorAvailable by remember { mutableStateOf(false) }

    DisposableEffect(context) {
        val sensorManager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        val displayManager = context.getSystemService(DisplayManager::class.java)
        val rotationSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        val accelSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        val magSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)

        val gravity = FloatArray(3)
        val geomag = FloatArray(3)
        var hasGravity = false
        var hasMag = false
        val rotMatrix = FloatArray(9)
        val remapped = FloatArray(9)
        val orientation = FloatArray(3)

        fun updateFromMatrix(raw: FloatArray) {
            val rotation = displayManager?.getDisplay(Display.DEFAULT_DISPLAY)?.rotation ?: Surface.ROTATION_0
            val (axisX, axisY) = when (rotation) {
                Surface.ROTATION_90 -> SensorManager.AXIS_Y to SensorManager.AXIS_MINUS_X
                Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X to SensorManager.AXIS_MINUS_Y
                Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y to SensorManager.AXIS_X
                else -> SensorManager.AXIS_X to SensorManager.AXIS_Y
            }
            SensorManager.remapCoordinateSystem(raw, axisX, axisY, remapped)
            SensorManager.getOrientation(remapped, orientation)
            val deg = ((Math.toDegrees(orientation[0].toDouble()) + 360.0) % 360.0).toFloat()
            deviceAzimuth = deg
        }

        val listener = object : SensorEventListener {
            override fun onSensorChanged(event: SensorEvent) {
                when (event.sensor.type) {
                    Sensor.TYPE_ROTATION_VECTOR -> {
                        SensorManager.getRotationMatrixFromVector(rotMatrix, event.values)
                        updateFromMatrix(rotMatrix)
                    }
                    Sensor.TYPE_ACCELEROMETER -> {
                        System.arraycopy(event.values, 0, gravity, 0, 3)
                        hasGravity = true
                        if (hasMag && SensorManager.getRotationMatrix(rotMatrix, null, gravity, geomag)) {
                            updateFromMatrix(rotMatrix)
                        }
                    }
                    Sensor.TYPE_MAGNETIC_FIELD -> {
                        System.arraycopy(event.values, 0, geomag, 0, 3)
                        hasMag = true
                        if (hasGravity && SensorManager.getRotationMatrix(rotMatrix, null, gravity, geomag)) {
                            updateFromMatrix(rotMatrix)
                        }
                    }
                }
            }

            override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}
        }

        if (rotationSensor != null) {
            sensorAvailable = true
            sensorManager.registerListener(listener, rotationSensor, SensorManager.SENSOR_DELAY_UI)
        } else if (accelSensor != null && magSensor != null) {
            sensorAvailable = true
            sensorManager.registerListener(listener, accelSensor, SensorManager.SENSOR_DELAY_UI)
            sensorManager.registerListener(listener, magSensor, SensorManager.SENSOR_DELAY_UI)
        } else {
            sensorAvailable = false
        }

        onDispose {
            sensorManager?.unregisterListener(listener)
        }
    }

    val deltaAngle = ((qiblaBearing - deviceAzimuth + 540f) % 360f) - 180f
    val isAligned = sensorAvailable && abs(deltaAngle) <= 6f
    val smoothNeedle by animateFloatAsState(
        targetValue = if (sensorAvailable) deltaAngle else qiblaBearing,
        animationSpec = spring(stiffness = 120f, dampingRatio = 0.8f),
        label = "qibla_needle",
    )

    SoftCard(contentPadding = 18.dp) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(Icons.Filled.Explore, contentDescription = null, tint = colors.primaryAction, modifier = Modifier.size(22.dp))
                Column {
                    Text("اتجاه القبلة", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
                    Text(
                        text = "${prayerSettings.locationLabel} · ${ArabicUtils.toArabicDigits(distanceKm)} كم إلى مكة",
                        style = MaterialTheme.typography.bodySmall,
                        color = colors.onSurfaceMuted,
                    )
                }
            }
            Surface(
                shape = RoundedCornerShape(50),
                color = if (isAligned) colors.primarySoft else colors.goldSurface,
            ) {
                Text(
                    text = "${ArabicUtils.toArabicDigits(qiblaBearing.roundToInt())}°",
                    style = MaterialTheme.typography.labelLarge,
                    color = if (isAligned) colors.primaryAction else colors.goldAccent,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                )
            }
        }

        Spacer(Modifier.height(14.dp))

        Box(
            modifier = Modifier.fillMaxWidth().height(190.dp),
            contentAlignment = Alignment.Center,
        ) {
            val ringColor = if (isAligned) colors.primaryAction else colors.border
            val goldColor = colors.goldAccent
            val needleColor = if (isAligned) colors.primaryAction else colors.goldAccent
            val bgCircle = if (isAligned) colors.primarySoft.copy(alpha = 0.45f) else colors.surfaceVariant.copy(alpha = 0.35f)
            val tickColor = colors.onSurfaceMuted.copy(alpha = 0.55f)

            Canvas(modifier = Modifier.size(180.dp)) {
                val radius = size.minDimension / 2f
                val center = Offset(size.width / 2f, size.height / 2f)

                drawCircle(color = bgCircle, radius = radius - 4f, center = center)
                drawCircle(
                    color = ringColor,
                    radius = radius - 4f,
                    center = center,
                    style = Stroke(width = if (isAligned) 6f else 3f),
                )

                // Cardinal ticks
                for (i in 0 until 12) {
                    val deg = i * 30f
                    val isCardinal = i % 3 == 0
                    rotate(degrees = deg, pivot = center) {
                        drawLine(
                            color = if (i == 0) goldColor else tickColor,
                            start = Offset(center.x, center.y - radius + 10f),
                            end = Offset(center.x, center.y - radius + if (isCardinal) 26f else 18f),
                            strokeWidth = if (isCardinal) 5f else 2.5f,
                            cap = StrokeCap.Round,
                        )
                    }
                }

                // Rotating Qibla arrow
                rotate(degrees = smoothNeedle, pivot = center) {
                    val arrow = Path().apply {
                        moveTo(center.x, center.y - radius + 24f)
                        lineTo(center.x - 18f, center.y + 8f)
                        lineTo(center.x, center.y - 6f)
                        lineTo(center.x + 18f, center.y + 8f)
                        close()
                    }
                    drawPath(path = arrow, color = needleColor)
                    drawCircle(color = goldColor, radius = 10f, center = center)
                }
            }
        }

        Spacer(Modifier.height(6.dp))

        Text(
            text = when {
                isAligned -> "أنت الآن متجه نحو القبلة الشريفة"
                sensorAvailable -> "أدر الهاتف حتى يشير السهم إلى الأعلى نحو الكعبة"
                else -> "لا يتوفر مستشعر بوصلة على هذا الجهاز. زاوية القبلة من الشمال الحقيقي هي ${ArabicUtils.toArabicDigits(qiblaBearing.roundToInt())}°."
            },
            style = MaterialTheme.typography.bodySmall,
            color = if (isAligned) colors.primaryAction else colors.onSurfaceMuted,
            textAlign = TextAlign.Center,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun ElectronicTasbihCard(
    tasbihCounts: Map<String, Int>,
    onIncrement: (String) -> Unit,
    onReset: (String) -> Unit,
) {
    val colors = LocalSadiqColors.current
    val haptic = LocalHapticFeedback.current
    var selectedPhrase by remember { mutableStateOf(TASBIH_PHRASES.first()) }
    var target by remember { mutableIntStateOf(33) }

    val count = tasbihCounts[selectedPhrase.key] ?: 0
    val inCycle = if (target > 0) count % target else count
    val cycles = if (target > 0) count / target else 0
    val progress = if (target > 0) (inCycle.toFloat() / target.toFloat()).coerceIn(0f, 1f) else 0f

    SoftCard(contentPadding = 18.dp) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("المسبحة الإلكترونية", style = MaterialTheme.typography.titleMedium, color = colors.onBackground)
            IconButton(
                onClick = {
                    onReset(selectedPhrase.key)
                    haptic.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                },
                modifier = Modifier.testTag("tasbih_reset_button"),
            ) {
                Icon(Icons.Filled.Refresh, contentDescription = "تصفير العداد", tint = colors.onSurfaceMuted)
            }
        }

        Spacer(Modifier.height(8.dp))

        // Phrase selector chips
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            TASBIH_PHRASES.forEach { phrase ->
                val selected = phrase.key == selectedPhrase.key
                FilterChip(
                    selected = selected,
                    onClick = { selectedPhrase = phrase },
                    label = { Text(phrase.text) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = colors.primarySoft,
                        selectedLabelColor = colors.primaryAction,
                    ),
                    modifier = Modifier.defaultMinSize(minHeight = 48.dp),
                )
            }
        }

        Spacer(Modifier.height(8.dp))

        // Target chips
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            TASBIH_TARGETS.forEach { t ->
                val selected = target == t
                Surface(
                    onClick = { target = t },
                    shape = RoundedCornerShape(50),
                    color = if (selected) colors.goldSurface else colors.surfaceVariant.copy(alpha = 0.6f),
                    border = if (selected) BorderStroke(1.dp, colors.goldAccent) else null,
                    modifier = Modifier.weight(1f).defaultMinSize(minHeight = 48.dp),
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = if (t == 0) "مفتوح" else ArabicUtils.toArabicDigits(t),
                            style = MaterialTheme.typography.labelLarge,
                            color = if (selected) colors.goldAccent else colors.onBackground,
                        )
                    }
                }
            }
        }

        Spacer(Modifier.height(16.dp))

        // Active phrase + large tactile circular tap button
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(
                text = selectedPhrase.text,
                fontFamily = AmiriFontFamily,
                fontSize = 26.sp,
                color = colors.primaryAction,
                textAlign = TextAlign.Center,
            )
            Spacer(Modifier.height(12.dp))

            val primary = colors.primaryAction
            val track = colors.surfaceVariant
            Box(
                contentAlignment = Alignment.Center,
                modifier = Modifier.size(164.dp),
            ) {
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val stroke = Stroke(width = 14f, cap = StrokeCap.Round)
                    drawArc(
                        color = track,
                        startAngle = -90f,
                        sweepAngle = 360f,
                        useCenter = false,
                        style = stroke,
                    )
                    if (target > 0) {
                        drawArc(
                            color = primary,
                            startAngle = -90f,
                            sweepAngle = 360f * progress,
                            useCenter = false,
                            style = stroke,
                        )
                    }
                }
                Surface(
                    onClick = {
                        val nextCount = count + 1
                        onIncrement(selectedPhrase.key)
                        val completedCycle = target > 0 && nextCount % target == 0
                        haptic.performHapticFeedback(
                            if (completedCycle) HapticFeedbackType.LongPress else HapticFeedbackType.TextHandleMove,
                        )
                    },
                    shape = CircleShape,
                    color = colors.primarySoft,
                    modifier = Modifier.size(134.dp).testTag("tasbih_tap_button"),
                ) {
                    Column(
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Text(
                            text = ArabicUtils.toArabicDigits(if (target > 0 && count > 0 && inCycle == 0) target else inCycle),
                            fontSize = 40.sp,
                            fontWeight = FontWeight.Bold,
                            color = colors.primaryAction,
                        )
                        if (target > 0) {
                            Text(
                                text = "من ${ArabicUtils.toArabicDigits(target)}",
                                style = MaterialTheme.typography.labelSmall,
                                color = colors.onSurfaceMuted,
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(10.dp))
            Text(
                text = "المجموع: ${ArabicUtils.toArabicDigits(count)}" +
                    if (target > 0) "  •  الدورات المكتملة: ${ArabicUtils.toArabicDigits(cycles)}" else "",
                style = MaterialTheme.typography.bodySmall,
                color = colors.onSurfaceMuted,
            )
        }
    }
}

private fun computeQiblaBearing(latDeg: Double, lonDeg: Double): Float {
    val lat1 = Math.toRadians(latDeg)
    val lat2 = Math.toRadians(KAABA_LAT)
    val dLon = Math.toRadians(KAABA_LON - lonDeg)
    val y = sin(dLon) * cos(lat2)
    val x = cos(lat1) * sin(lat2) - sin(lat1) * cos(lat2) * cos(dLon)
    return (((Math.toDegrees(atan2(y, x)) + 360.0) % 360.0)).toFloat()
}

private fun computeDistanceKm(lat1Deg: Double, lon1Deg: Double, lat2Deg: Double, lon2Deg: Double): Double {
    val r = 6371.0
    val dLat = (lat2Deg - lat1Deg) * PI / 180.0
    val dLon = (lon2Deg - lon1Deg) * PI / 180.0
    val a = sin(dLat / 2) * sin(dLat / 2) +
        cos(lat1Deg * PI / 180.0) * cos(lat2Deg * PI / 180.0) *
        sin(dLon / 2) * sin(dLon / 2)
    return 2 * r * atan2(sqrt(a), sqrt(1 - a))
}
