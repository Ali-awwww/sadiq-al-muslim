package com.sadiqalmuslim.data.util

import com.sadiqalmuslim.data.model.KhatmaState
import com.sadiqalmuslim.data.model.PageLogEntry
import com.sadiqalmuslim.data.model.QuranMeta
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

data class ReadingStreak(
    val current: Int,
    val longest: Int,
)

data class JuzCompletion(
    val juz: Int,
    val startPage: Int,
    val endPage: Int,
    val totalPages: Int,
    val donePages: Int,
) {
    val isComplete: Boolean get() = donePages >= totalPages && totalPages > 0
    val isPartial: Boolean get() = donePages > 0 && donePages < totalPages
}

data class KhatmaPlanStatus(
    val planDays: Int,
    val startedOn: String,
    val daysElapsed: Int,
    val daysLeft: Int,
    val daysOverdue: Int,
    val expectedPages: Int,
    val actualPages: Int,
    val pagesDiff: Int,
    val dailyNeeded: Int,
    val isComplete: Boolean,
    val isOverdue: Boolean,
)

object KhatmaLogic {
    val PLAN_DAYS = listOf(30, 60, 90, 180, 365)

    val DEFAULT_JUZ_START_PAGES = listOf(
        1, 22, 42, 62, 82, 102, 122, 142, 162, 182, 202, 222, 242, 262, 282, 302,
        322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
    )

    fun countUniqueCompleted(pages: List<Int>): Int =
        pages.asSequence().filter { it in 1..604 }.toSet().size

    fun pagesReadToday(state: KhatmaState, today: String = ArabicUtils.getTodayDateString()): Int =
        if (state.todayDate == today) state.pagesReadToday else 0

    fun nextUnreadPageFrom(completedPages: List<Int>, fromPage: Int): Int? {
        val done = completedPages.toSet()
        for (p in fromPage.coerceAtLeast(1)..604) {
            if (p !in done) return p
        }
        return null
    }

    fun applyLogPages(prev: KhatmaState, delta: Int, today: String, lastReadPage: Int): KhatmaState {
        val todayCount = if (prev.todayDate == today) prev.pagesReadToday else 0
        val nextSet = prev.completedPages.filter { it in 1..604 }.toMutableSet()
        val log = prev.pageLog.toMutableList()

        if (delta > 0) {
            val page = nextUnreadPageFrom(prev.completedPages, lastReadPage)
                ?: return prev.copy(todayDate = today, pagesReadToday = todayCount)
            nextSet.add(page)
            log.add(PageLogEntry(page, today))
            return prev.copy(
                todayDate = today,
                pagesReadToday = todayCount + 1,
                completedPages = nextSet.sorted(),
                pageLog = log,
            )
        }

        if (delta < 0) {
            if (todayCount <= 0) return prev.copy(todayDate = today, pagesReadToday = 0)
            var removePage = log.lastOrNull { it.date == today }?.page
            if (removePage == null) {
                removePage = nextSet.maxOrNull() ?: return prev.copy(todayDate = today, pagesReadToday = todayCount)
            }
            nextSet.remove(removePage)
            val idx = log.indexOfFirst { it.page == removePage }
            if (idx >= 0) log.removeAt(idx)
            return prev.copy(
                todayDate = today,
                pagesReadToday = (todayCount - 1).coerceAtLeast(0),
                completedPages = nextSet.sorted(),
                pageLog = log,
            )
        }
        return prev
    }

    fun markPageCompleted(prev: KhatmaState, page: Int, today: String): KhatmaState {
        if (page !in 1..604 || page in prev.completedPages) return prev
        val todayCount = if (prev.todayDate == today) prev.pagesReadToday else 0
        return prev.copy(
            todayDate = today,
            pagesReadToday = todayCount + 1,
            completedPages = (prev.completedPages + page).distinct().sorted(),
            pageLog = prev.pageLog + PageLogEntry(page, today),
        )
    }

    fun unmarkPageCompleted(prev: KhatmaState, page: Int, today: String): KhatmaState {
        if (page !in prev.completedPages) return prev
        val todayCount = if (prev.todayDate == today) prev.pagesReadToday else 0
        val log = prev.pageLog.toMutableList()
        val idx = log.indexOfFirst { it.page == page }
        val loggedToday = idx >= 0 && log[idx].date == today
        if (idx >= 0) log.removeAt(idx)
        return prev.copy(
            todayDate = today,
            pagesReadToday = if (loggedToday) (todayCount - 1).coerceAtLeast(0) else todayCount,
            completedPages = prev.completedPages.filter { it != page },
            pageLog = log,
        )
    }

    fun planDailyPages(remainingPages: Int, days: Int): Int {
        if (remainingPages <= 0) return 0
        return max(1, ceil(remainingPages.toDouble() / days.coerceAtLeast(1).toDouble()).toInt())
    }

    fun applyPlan(prev: KhatmaState, days: Int, today: String): KhatmaState {
        val completed = countUniqueCompleted(prev.completedPages)
        val remaining = 604 - completed
        val dailyGoal = if (remaining <= 0) prev.dailyGoalPages else planDailyPages(remaining, days)
        return prev.copy(
            dailyGoalPages = dailyGoal,
            khatmaPlanDays = days,
            khatmaPlanStartedOn = today,
            khatmaPlanStartCompleted = completed,
        )
    }

    fun clearPlan(prev: KhatmaState): KhatmaState = prev.copy(
        khatmaPlanDays = null,
        khatmaPlanStartedOn = null,
        khatmaPlanStartCompleted = null,
    )

    fun getPlanStatus(state: KhatmaState, today: String): KhatmaPlanStatus? {
        val planDays = state.khatmaPlanDays?.takeIf { it in PLAN_DAYS } ?: return null
        val startedOn = state.khatmaPlanStartedOn ?: return null
        val startDay = ArabicUtils.dateKeyToDayNumber(startedOn) ?: return null
        val todayDay = ArabicUtils.dateKeyToDayNumber(today) ?: return null
        val elapsed = (todayDay - startDay).coerceAtLeast(0L).toInt()
        val left = (planDays - elapsed).coerceAtLeast(0)
        val startCompleted = (state.khatmaPlanStartCompleted ?: 0).coerceIn(0, 604)
        val remainingAtStart = 604 - startCompleted
        val expected = (startCompleted + (remainingAtStart * (elapsed.toDouble() / planDays).coerceAtMost(1.0)).roundToInt())
            .coerceAtMost(604)
        val actual = countUniqueCompleted(state.completedPages)
        val remaining = (604 - actual).coerceAtLeast(0)
        val dailyNeeded = when {
            remaining == 0 -> 0
            left > 0 -> ceil(remaining.toDouble() / left.toDouble()).toInt()
            else -> remaining
        }
        return KhatmaPlanStatus(
            planDays = planDays,
            startedOn = startedOn,
            daysElapsed = elapsed,
            daysLeft = left,
            daysOverdue = if (remaining > 0) (elapsed - planDays).coerceAtLeast(0) else 0,
            expectedPages = expected,
            actualPages = actual,
            pagesDiff = actual - expected,
            dailyNeeded = dailyNeeded,
            isComplete = remaining == 0,
            isOverdue = remaining > 0 && left == 0,
        )
    }

    fun computeReadingStreak(pageLog: List<PageLogEntry>, today: String): ReadingStreak {
        val days = pageLog.mapNotNull { ArabicUtils.dateKeyToDayNumber(it.date) }.toSet()
        val todayDay = ArabicUtils.dateKeyToDayNumber(today) ?: return ReadingStreak(0, 0)
        if (days.isEmpty()) return ReadingStreak(0, 0)

        var longest = 0
        for (d in days) {
            if ((d - 1) !in days) {
                var run = 1
                while ((d + run) in days) run++
                if (run > longest) longest = run
            }
        }
        var cursor = if (todayDay in days) todayDay else todayDay - 1
        var current = 0
        while (cursor in days) {
            current++
            cursor--
        }
        return ReadingStreak(current, longest)
    }

    fun getJuzStartPages(meta: QuranMeta?): List<Int> {
        val juzRefs = meta?.juzs?.references
        val pageRefs = meta?.pages?.references
        if (juzRefs != null && juzRefs.size == 30 && pageRefs != null && pageRefs.size >= 604) {
            val derived = juzRefs.map { ArabicUtils.resolvePageFromMeta(pageRefs, it.surah, it.ayah) }
            val valid = derived.size == 30 && derived.withIndex().all { (i, p) ->
                p in 1..604 && (i == 0 || p > derived[i - 1])
            }
            if (valid) return derived
        }
        return DEFAULT_JUZ_START_PAGES
    }

    fun computeJuzCompletion(completedPages: List<Int>, meta: QuranMeta?): List<JuzCompletion> {
        val starts = getJuzStartPages(meta)
        val doneSet = completedPages.filter { it in 1..604 }.toSet()
        return starts.mapIndexed { idx, start ->
            val end = if (idx + 1 < starts.size) starts[idx + 1] - 1 else 604
            var done = 0
            for (p in start..end) if (p in doneSet) done++
            JuzCompletion(
                juz = idx + 1,
                startPage = start,
                endPage = end,
                totalPages = end - start + 1,
                donePages = done,
            )
        }
    }
}
