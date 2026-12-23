package com.sadiqalmuslim.data.util

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
enum class AdhkarCategoryId {
    @SerialName("morning") MORNING,
    @SerialName("evening") EVENING,
    @SerialName("afterPrayer") AFTER_PRAYER,
    @SerialName("sleep") SLEEP,
    @SerialName("waking") WAKING,
}

data class DhikrItem(
    val id: String,
    val text: String,
    val count: Int,
    val source: String,
    val note: String? = null,
)

data class AdhkarCategory(
    val id: AdhkarCategoryId,
    val title: String,
    val subtitle: String,
    val items: List<DhikrItem>,
)

@Serializable
data class AdhkarProgress(
    val date: String = ArabicUtils.getTodayDateString(),
    val counts: Map<AdhkarCategoryId, Map<String, Int>> = emptyMap(),
)

data class CategoryProgressSummary(
    val doneItems: Int,
    val totalItems: Int,
    val doneRepetitions: Int,
    val totalRepetitions: Int,
    val isComplete: Boolean,
)

object AdhkarData {
    private const val AYAT_AL_KURSI =
        "اللَّهُ لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَؤُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ"

    private const val AL_MUAWWIDHAT =
        "قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ ۝\n" +
            "قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِنْ شَرِّ مَا خَلَقَ ۝ وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ ۝\n" +
            "قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَهِ النَّاسِ ۝ مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ ۝"

    private const val SAYYID_AL_ISTIGHFAR =
        "اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ"

    private const val LA_ILAHA_ILLA_ALLAH_WAHDAHU =
        "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ"

    private const val ALIM_AL_GHAYB =
        "اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِي سُوءًا أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ"

    private fun morningEveningItems(isMorning: Boolean): List<DhikrItem> {
        val base = mutableListOf(
            DhikrItem("ayat-al-kursi", AYAT_AL_KURSI, 1, "سورة البقرة، الآية ٢٥٥ — حصن المسلم"),
            DhikrItem("muawwidhat", AL_MUAWWIDHAT, 3, "رواه أبو داود والترمذي — حصن المسلم", "الإخلاص والفلق والناس"),
            DhikrItem(
                "asbahna-amsayna",
                if (isMorning) {
                    "أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ"
                } else {
                    "أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ"
                },
                1,
                "رواه مسلم — حصن المسلم",
            ),
            DhikrItem(
                "allahumma-bika",
                if (isMorning) {
                    "اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ"
                } else {
                    "اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ"
                },
                1,
                "رواه الترمذي — حصن المسلم",
            ),
            DhikrItem("sayyid-istighfar", SAYYID_AL_ISTIGHFAR, 1, "سيد الاستغفار — رواه البخاري"),
            DhikrItem(
                "ashhaduka",
                if (isMorning) {
                    "اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ"
                } else {
                    "اللَّهُمَّ إِنِّي أَمْسَيْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ"
                },
                4,
                "رواه أبو داود — حصن المسلم",
            ),
            DhikrItem(
                "ma-asbaha-bi",
                if (isMorning) {
                    "اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ"
                } else {
                    "اللَّهُمَّ مَا أَمْسَى بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ"
                },
                1,
                "رواه أبو داود — حصن المسلم",
            ),
            DhikrItem(
                "afini-fi-badani",
                "اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَهَ إِلَّا أَنْتَ",
                3,
                "رواه أبو داود وأحمد — حصن المسلم",
            ),
            DhikrItem(
                "hasbiya-allah",
                "حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ، وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ",
                7,
                "رواه أبو داود — حصن المسلم",
            ),
            DhikrItem(
                "bismillah-alladhi",
                "بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ",
                3,
                "رواه أبو داود والترمذي وابن ماجه — حصن المسلم",
            ),
            DhikrItem(
                "raditu-billah",
                "رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا",
                3,
                "رواه أبو داود والترمذي — حصن المسلم",
            ),
            DhikrItem(
                "ya-hayyu-ya-qayyum",
                "يَا حَيُّ يَا قَيُّومُ، بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ",
                1,
                "رواه الحاكم وصححه الذهبي — حصن المسلم",
            ),
            DhikrItem(
                "fitrat-al-islam",
                if (isMorning) {
                    "أَصْبَحْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ"
                } else {
                    "أَمْسَيْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ"
                },
                1,
                "رواه أحمد — حصن المسلم",
            ),
            DhikrItem("alim-al-ghayb", ALIM_AL_GHAYB, 1, "رواه أبو داود والترمذي — حصن المسلم"),
            DhikrItem("la-ilaha-illa-allah-10", LA_ILAHA_ILLA_ALLAH_WAHDAHU, 10, "رواه أبو داود وابن ماجه وأحمد — حصن المسلم"),
            DhikrItem("subhan-allah-wa-bihamdihi", "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ", 100, "رواه مسلم — حصن المسلم"),
            DhikrItem("astaghfirullah-wa-atubu", "أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ", 100, "متفق عليه — حصن المسلم"),
        )
        if (isMorning) {
            base.add(
                DhikrItem(
                    "ilman-nafia",
                    "اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا",
                    1,
                    "رواه ابن ماجه — حصن المسلم",
                    "بعد صلاة الفجر",
                )
            )
        } else {
            base.add(
                DhikrItem(
                    "audhu-bi-kalimat",
                    "أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ",
                    3,
                    "رواه مسلم — حصن المسلم",
                )
            )
        }
        return base
    }

    val CATEGORIES: List<AdhkarCategory> = listOf(
        AdhkarCategory(AdhkarCategoryId.MORNING, "أذكار الصباح", "بعد صلاة الفجر حتى شروق الشمس", morningEveningItems(true)),
        AdhkarCategory(AdhkarCategoryId.EVENING, "أذكار المساء", "بعد صلاة العصر حتى غروب الشمس", morningEveningItems(false)),
        AdhkarCategory(
            AdhkarCategoryId.AFTER_PRAYER,
            "أذكار بعد الصلاة",
            "بعد السلام من كل صلاة مفروضة",
            listOf(
                DhikrItem("astaghfirullah-3", "أَسْتَغْفِرُ اللَّهَ", 3, "رواه مسلم — حصن المسلم"),
                DhikrItem("allahumma-anta-al-salam", "اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ", 1, "رواه مسلم — حصن المسلم"),
                DhikrItem("la-mania-lima-atayt", "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ", 1, "متفق عليه — حصن المسلم"),
                DhikrItem("la-hawla-wa-la-quwwa", "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ، لَا إِلَهَ إِلَّا اللَّهُ، وَلَا نَعْبُدُ إِلَّا إِيَّاهُ، لَهُ النِّعْمَةُ وَلَهُ الْفَضْلُ وَلَهُ الثَّنَاءُ الْحَسَنُ، لَا إِلَهَ إِلَّا اللَّهُ مُخْلِصِينَ لَهُ الدِّينَ وَلَوْ كَرِهَ الْكَافِرُونَ", 1, "رواه مسلم — حصن المسلم"),
                DhikrItem("subhan-allah-33", "سُبْحَانَ اللَّهِ", 33, "رواه مسلم — حصن المسلم"),
                DhikrItem("alhamdu-lillah-33", "الْحَمْدُ لِلَّهِ", 33, "رواه مسلم — حصن المسلم"),
                DhikrItem("allahu-akbar-33", "اللَّهُ أَكْبَرُ", 33, "رواه مسلم — حصن المسلم"),
                DhikrItem("tamam-al-mia", LA_ILAHA_ILLA_ALLAH_WAHDAHU, 1, "تمام المائة — رواه مسلم"),
                DhikrItem("ayat-al-kursi", AYAT_AL_KURSI, 1, "سورة البقرة ٢٥٥ — رواه النسائي وصححه الألباني"),
                DhikrItem("muawwidhat", AL_MUAWWIDHAT, 1, "رواه أبو داود والترمذي والنسائي — حصن المسلم", "الإخلاص والفلق والناس"),
                DhikrItem("allahumma-ainni", "اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ", 1, "رواه أبو داود والنسائي — حصن المسلم"),
                DhikrItem("la-ilaha-illa-allah-10", LA_ILAHA_ILLA_ALLAH_WAHDAHU, 10, "رواه الترمذي وأحمد — حصن المسلم", "بعد الفجر والمغرب"),
            ),
        ),
        AdhkarCategory(
            AdhkarCategoryId.SLEEP,
            "أذكار النوم",
            "عند إرادة النوم ليلاً",
            listOf(
                DhikrItem("bismika-allahumma", "بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا", 1, "متفق عليه — حصن المسلم"),
                DhikrItem("allahumma-qini", "اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ", 3, "رواه أبو داود والترمذي — حصن المسلم"),
                DhikrItem("bismika-rabbi", "بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ", 1, "متفق عليه — حصن المسلم"),
                DhikrItem("allahumma-aslamtu", "اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَوَجَّهْتُ وَجْهِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ", 1, "متفق عليه — حصن المسلم", "واجعلها آخر ما تقول"),
                DhikrItem("subhan-allah-33", "سُبْحَانَ اللَّهِ", 33, "متفق عليه — حصن المسلم"),
                DhikrItem("alhamdu-lillah-33", "الْحَمْدُ لِلَّهِ", 33, "متفق عليه — حصن المسلم"),
                DhikrItem("allahu-akbar-34", "اللَّهُ أَكْبَرُ", 34, "متفق عليه — حصن المسلم"),
                DhikrItem("ayat-al-kursi", AYAT_AL_KURSI, 1, "سورة البقرة ٢٥٥ — رواه البخاري"),
                DhikrItem("khawatim-al-baqara", "آمَنَ الرَّسُولُ بِمَا أُنْزِلَ إِلَيْهِ مِنْ رَبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِنْ رُسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ ۝ لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِنْ نَسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِنْ قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنْتَ مَوْلَانَا فَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ ۝", 1, "خواتيم سورة البقرة ٢٨٥-٢٨٦ — متفق عليه"),
                DhikrItem("muawwidhat-nafth", AL_MUAWWIDHAT, 3, "رواه البخاري — حصن المسلم", "انفث في كفيك وامسح بهما جسدك"),
                DhikrItem("surat-al-kafirun", "قُلْ يَا أَيُّهَا الْكَافِرُونَ ۝ لَا أَعْبُدُ مَا تَعْبُدُونَ ۝ وَلَا أَنْتُمْ عَابِدُونَ مَا أَعْبُدُ ۝ وَلَا أَنَا عَابِدٌ مَا عَبَدْتُمْ ۝ وَلَا أَنْتُمْ عَابِدُونَ مَا أَعْبُدُ ۝ لَكُمْ دِينُكُمْ وَلِيَ دِينِ ۝", 1, "سورة الكافرون — رواه أبو داود والترمذي"),
                DhikrItem("allahumma-rabb-al-samawat", "اللَّهُمَّ رَبَّ السَّمَاوَاتِ وَرَبَّ الْأَرْضِ وَرَبَّ الْعَرْشِ الْعَظِيمِ، رَبَّنَا وَرَبَّ كُلِّ شَيْءٍ، فَالِقَ الْحَبِّ وَالنَّوَى، وَمُنْزِلَ التَّوْرَاةِ وَالْإِنْجِيلِ وَالْفُرْقَانِ، أَعُوذُ بِكَ مِنْ شَرِّ كُلِّ شَيْءٍ أَنْتَ آخِذٌ بِنَاصِيَتِهِ، اللَّهُمَّ أَنْتَ الْأَوَّلُ فَلَيْسَ قَبْلَكَ شَيْءٌ، وَأَنْتَ الْآخِرُ فَلَيْسَ بَعْدَكَ شَيْءٌ، وَأَنْتَ الظَّاهِرُ فَلَيْسَ فَوْقَكَ شَيْءٌ، وَأَنْتَ الْبَاطِنُ فَلَيْسَ دُونَكَ شَيْءٌ، اقْضِ عَنَّا الدَّيْنَ وَأَغْنِنَا مِنَ الْفَقْرِ", 1, "رواه مسلم — حصن المسلم"),
                DhikrItem("alhamdu-lillah-alladhi-atamana", "الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا وَكَفَانَا وَآوَانَا، فَكَمْ مِمَّنْ لَا كَافِيَ لَهُ وَلَا مُؤْوِيَ", 1, "رواه مسلم — حصن المسلم"),
                DhikrItem("alim-al-ghayb", ALIM_AL_GHAYB, 1, "رواه أبو داود والترمذي — حصن المسلم"),
            ),
        ),
        AdhkarCategory(
            AdhkarCategoryId.WAKING,
            "أذكار الاستيقاظ",
            "عند الاستيقاظ من النوم",
            listOf(
                DhikrItem("alhamdu-lillah-alladhi-ahyana", "الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ", 1, "متفق عليه — حصن المسلم"),
                DhikrItem("alhamdu-lillah-alladhi-afani", "الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ", 1, "رواه الترمذي — حصن المسلم"),
                DhikrItem("taarra-min-al-layl", "لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، الْحَمْدُ لِلَّهِ، وَسُبْحَانَ اللَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ، رَبِّ اغْفِرْ لِي", 1, "رواه البخاري — حصن المسلم", "عند الاستيقاظ ليلاً"),
            ),
        ),
    )

    fun forToday(progress: AdhkarProgress, today: String = ArabicUtils.getTodayDateString()): AdhkarProgress =
        if (progress.date == today) progress else AdhkarProgress(date = today, counts = emptyMap())

    fun increment(progress: AdhkarProgress, categoryId: AdhkarCategoryId, itemId: String, today: String = ArabicUtils.getTodayDateString()): AdhkarProgress {
        val base = forToday(progress, today)
        val item = CATEGORIES.firstOrNull { it.id == categoryId }?.items?.firstOrNull { it.id == itemId } ?: return base
        val catMap = base.counts[categoryId].orEmpty()
        val current = catMap[itemId] ?: 0
        if (current >= item.count) return base
        val nextCatMap = catMap.toMutableMap().apply { put(itemId, current + 1) }
        val nextCounts = base.counts.toMutableMap().apply { put(categoryId, nextCatMap) }
        return AdhkarProgress(date = today, counts = nextCounts)
    }

    fun decrement(progress: AdhkarProgress, categoryId: AdhkarCategoryId, itemId: String, today: String = ArabicUtils.getTodayDateString()): AdhkarProgress {
        val base = forToday(progress, today)
        val catMap = base.counts[categoryId].orEmpty()
        val current = catMap[itemId] ?: 0
        if (current <= 0) return base
        val nextCatMap = catMap.toMutableMap().apply { put(itemId, current - 1) }
        val nextCounts = base.counts.toMutableMap().apply { put(categoryId, nextCatMap) }
        return AdhkarProgress(date = today, counts = nextCounts)
    }

    fun resetCategory(progress: AdhkarProgress, categoryId: AdhkarCategoryId, today: String = ArabicUtils.getTodayDateString()): AdhkarProgress {
        val base = forToday(progress, today)
        val nextCounts = base.counts.toMutableMap().apply { remove(categoryId) }
        return AdhkarProgress(date = today, counts = nextCounts)
    }

    fun categoryProgress(progress: AdhkarProgress, categoryId: AdhkarCategoryId, today: String = ArabicUtils.getTodayDateString()): CategoryProgressSummary {
        val items = CATEGORIES.firstOrNull { it.id == categoryId }?.items.orEmpty()
        val counts = if (progress.date == today) progress.counts[categoryId].orEmpty() else emptyMap()
        var doneItems = 0
        var doneReps = 0
        var totalReps = 0
        for (item in items) {
            val done = (counts[item.id] ?: 0).coerceAtMost(item.count)
            doneReps += done
            totalReps += item.count
            if (done >= item.count) doneItems++
        }
        return CategoryProgressSummary(
            doneItems = doneItems,
            totalItems = items.size,
            doneRepetitions = doneReps,
            totalRepetitions = totalReps,
            isComplete = items.isNotEmpty() && doneItems == items.size,
        )
    }

    fun suggestedCategoryId(hour: Int): AdhkarCategoryId? = when (hour) {
        in 4..11 -> AdhkarCategoryId.MORNING
        in 15..21 -> AdhkarCategoryId.EVENING
        in 22..23, in 0..3 -> AdhkarCategoryId.SLEEP
        else -> null
    }
}
