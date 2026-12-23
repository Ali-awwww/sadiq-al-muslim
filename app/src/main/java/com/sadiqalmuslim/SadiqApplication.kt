package com.sadiqalmuslim

import android.app.Application
import coil.ImageLoader
import coil.ImageLoaderFactory
import coil.decode.SvgDecoder
import com.sadiqalmuslim.notifications.ReminderScheduler

class SadiqApplication : Application(), ImageLoaderFactory {
    override fun onCreate() {
        super.onCreate()
        ReminderScheduler.ensureChannels(this)
    }

    override fun newImageLoader(): ImageLoader =
        ImageLoader.Builder(this)
            .components {
                add(SvgDecoder.Factory())
            }
            .crossfade(true)
            .build()
}
