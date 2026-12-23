package com.sadiqalmuslim.data.util

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.FileProvider
import androidx.core.content.res.ResourcesCompat
import com.sadiqalmuslim.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream

object ShareHelper {
    suspend fun shareAyahAsImage(
        context: Context,
        ayahText: String,
        surahName: String,
        ayahNumber: Int,
        isDark: Boolean,
    ): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            val width = 1080
            val pad = 84
            val bgColor = if (isDark) 0xFF0A0A0A.toInt() else 0xFFFDFBF5.toInt()
            val fgColor = if (isDark) 0xFFF5F5F5.toInt() else 0xFF1A1A1A.toInt()
            val goldColor = if (isDark) 0xFFF0C75E.toInt() else 0xFFB8860B.toInt()
            val mutedColor = if (isDark) 0xFFA3A3A3.toInt() else 0xFF666666.toInt()

            val quranTypeface = ResourcesCompat.getFont(context, R.font.amiri)
            val uiTypeface = ResourcesCompat.getFont(context, R.font.cairo)

            val ayahPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
                color = fgColor
                textSize = 54f
                typeface = quranTypeface
            }
            val textWidth = width - pad * 2 - 48
            val ayahLayout = StaticLayout.Builder
                .obtain("﴿ $ayahText ﴾", 0, ayahText.length + 4, ayahPaint, textWidth)
                .setAlignment(Layout.Alignment.ALIGN_CENTER)
                .setLineSpacing(24f, 1.35f)
                .build()

            val headerHeight = 140
            val footerHeight = 150
            val height = (headerHeight + ayahLayout.height + footerHeight + pad * 2).coerceAtLeast(680)

            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.drawColor(bgColor)

            // Double golden border
            val outerBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = goldColor
                style = Paint.Style.STROKE
                strokeWidth = 5f
                alpha = 180
            }
            val innerBorder = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = goldColor
                style = Paint.Style.STROKE
                strokeWidth = 2f
                alpha = 120
            }
            canvas.drawRoundRect(RectF(36f, 36f, width - 36f, height - 36f), 28f, 28f, outerBorder)
            canvas.drawRoundRect(RectF(52f, 52f, width - 52f, height - 52f), 20f, 20f, innerBorder)

            val metaPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = goldColor
                textSize = 34f
                textAlign = Paint.Align.CENTER
                typeface = uiTypeface
                isFakeBoldText = true
            }
            val cleanName = ArabicUtils.cleanSurahName(surahName)
            canvas.drawText(
                "سورة $cleanName  •  الآية ${ArabicUtils.toArabicDigits(ayahNumber)}",
                width / 2f,
                pad + 76f,
                metaPaint,
            )

            canvas.save()
            canvas.translate((width - textWidth) / 2f, (pad + headerHeight).toFloat())
            ayahLayout.draw(canvas)
            canvas.restore()

            val brandPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = mutedColor
                textSize = 26f
                textAlign = Paint.Align.CENTER
                typeface = uiTypeface
            }
            canvas.drawText("صديق المسلم — المصحف الشريف", width / 2f, height - pad - 24f, brandPaint)

            val dir = File(context.cacheDir, "shared_images").apply { mkdirs() }
            val file = File(dir, "ayah_${System.currentTimeMillis()}.png")
            FileOutputStream(file).use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
            bitmap.recycle()

            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
                type = "image/png"
                putExtra(Intent.EXTRA_STREAM, uri)
                putExtra(Intent.EXTRA_TEXT, "$ayahText — سورة $cleanName (${ArabicUtils.toArabicDigits(ayahNumber)})")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            val chooser = Intent.createChooser(intent, "مشاركة الآية").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(chooser)
            true
        }.getOrDefault(false)
    }

    fun shareBackupJson(context: Context, jsonText: String): Boolean = runCatching {
        val dir = File(context.cacheDir, "backups").apply { mkdirs() }
        val file = File(dir, "sadiq-al-muslim-backup.json")
        file.writeText(jsonText, Charsets.UTF_8)
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "application/json"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_TITLE, "sadiq-al-muslim-backup.json")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(intent, "حفظ أو مشاركة النسخة الاحتياطية").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
        true
    }.getOrDefault(false)
}
