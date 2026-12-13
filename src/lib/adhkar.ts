/**
 * الأذكار: نصوص موثقة من «حصن المسلم» أساساً، وبجانب كل ذكر
 * مصدره. لا نص مخترع ولا نسبة مخمّنة — كل ذكر هنا مشهور
 * متواتر في حصن المسلم بلفظه ومصدره.
 *
 * أذكار الصباح والمساء المشتركة تُبنى من تعريفات واحدة
 * بصيغتي «أصبحنا/أمسينا» فلا يتكرر النص في الكود.
 *
 * تقدم اليوم يُحفظ محلياً مع تاريخه ويتصفر بتغيّر اليوم.
 */
import { getTodayDateString } from './arabic';

export type AdhkarCategoryId =
  | 'morning'
  | 'evening'
  | 'afterPrayer'
  | 'sleep'
  | 'waking';

export interface DhikrItem {
  id: string;
  text: string;
  /** عدد مرات التكرار. */
  count: number;
  /** المصدر كما يُعرض بجانب الذكر. */
  source: string;
  /** تنبيه قصير اختياري (مثل: بعد الفجر والمغرب). */
  note?: string;
}

export interface AdhkarCategory {
  id: AdhkarCategoryId;
  title: string;
  subtitle: string;
  items: DhikrItem[];
}

/* ---------- نصوص مشتركة ---------- */

const AYAT_AL_KURSI =
  'اللَّهُ لَا إِلَهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَنْ ذَا الَّذِي يَشْفَعُ عِنْدَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَؤُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ';

const AL_MUAWWIDHAT =
  'قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُنْ لَهُ كُفُوًا أَحَدٌ ۝\n' +
  'قُلْ أَعُوذُ بِرَبِّ الْفَلَقِ ۝ مِنْ شَرِّ مَا خَلَقَ ۝ وَمِنْ شَرِّ غَاسِقٍ إِذَا وَقَبَ ۝ وَمِنْ شَرِّ النَّفَّاثَاتِ فِي الْعُقَدِ ۝ وَمِنْ شَرِّ حَاسِدٍ إِذَا حَسَدَ ۝\n' +
  'قُلْ أَعُوذُ بِرَبِّ النَّاسِ ۝ مَلِكِ النَّاسِ ۝ إِلَهِ النَّاسِ ۝ مِنْ شَرِّ الْوَسْوَاسِ الْخَنَّاسِ ۝ الَّذِي يُوَسْوِسُ فِي صُدُورِ النَّاسِ ۝ مِنَ الْجِنَّةِ وَالنَّاسِ ۝';

const SAYYID_AL_ISTIGHFAR =
  'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ';

const LA_ILAHA_ILLA_ALLAH_WAHDAHU =
  'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ';

const ALIM_AL_GHAYB =
  'اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ، فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَى نَفْسِي سُوءًا أَوْ أَجُرَّهُ إِلَى مُسْلِمٍ';

/* ---------- الصباح والمساء (تعريف واحد بصيغتين) ---------- */

function morningEveningItems(isMorning: boolean): DhikrItem[] {
  const items: DhikrItem[] = [
    {
      id: 'ayat-al-kursi',
      text: AYAT_AL_KURSI,
      count: 1,
      source: 'سورة البقرة، الآية ٢٥٥ — حصن المسلم',
    },
    {
      id: 'muawwidhat',
      text: AL_MUAWWIDHAT,
      count: 3,
      source: 'رواه أبو داود والترمذي — حصن المسلم',
      note: 'الإخلاص والفلق والناس',
    },
    {
      id: 'asbahna-amsayna',
      text: isMorning
        ? 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ'
        : 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ',
      count: 1,
      source: 'رواه مسلم — حصن المسلم',
    },
    {
      id: 'allahumma-bika',
      text: isMorning
        ? 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ'
        : 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ',
      count: 1,
      source: 'رواه الترمذي — حصن المسلم',
    },
    {
      id: 'sayyid-istighfar',
      text: SAYYID_AL_ISTIGHFAR,
      count: 1,
      source: 'سيد الاستغفار — رواه البخاري',
    },
    {
      id: 'ashhaduka',
      text: isMorning
        ? 'اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ'
        : 'اللَّهُمَّ إِنِّي أَمْسَيْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّدًا عَبْدُكَ وَرَسُولُكَ',
      count: 4,
      source: 'رواه أبو داود — حصن المسلم',
    },
    {
      id: 'ma-asbaha-bi',
      text: isMorning
        ? 'اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ'
        : 'اللَّهُمَّ مَا أَمْسَى بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ',
      count: 1,
      source: 'رواه أبو داود — حصن المسلم',
    },
    {
      id: 'afini-fi-badani',
      text: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَهَ إِلَّا أَنْتَ',
      count: 3,
      source: 'رواه أبو داود وأحمد — حصن المسلم',
    },
    {
      id: 'hasbiya-allah',
      text: 'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ، عَلَيْهِ تَوَكَّلْتُ، وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ',
      count: 7,
      source: 'رواه أبو داود — حصن المسلم',
    },
    {
      id: 'bismillah-alladhi',
      text: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ، وَهُوَ السَّمِيعُ الْعَلِيمُ',
      count: 3,
      source: 'رواه أبو داود والترمذي وابن ماجه — حصن المسلم',
    },
    {
      id: 'raditu-billah',
      text: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا',
      count: 3,
      source: 'رواه أبو داود والترمذي — حصن المسلم',
    },
    {
      id: 'ya-hayyu-ya-qayyum',
      text: 'يَا حَيُّ يَا قَيُّومُ، بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ',
      count: 1,
      source: 'رواه الحاكم وصححه الذهبي — حصن المسلم',
    },
    {
      id: 'fitrat-al-islam',
      text: isMorning
        ? 'أَصْبَحْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ'
        : 'أَمْسَيْنَا عَلَى فِطْرَةِ الْإِسْلَامِ، وَعَلَى كَلِمَةِ الْإِخْلَاصِ، وَعَلَى دِينِ نَبِيِّنَا مُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ، وَعَلَى مِلَّةِ أَبِينَا إِبْرَاهِيمَ حَنِيفًا وَمَا كَانَ مِنَ الْمُشْرِكِينَ',
      count: 1,
      source: 'رواه أحمد — حصن المسلم',
    },
    {
      id: 'alim-al-ghayb',
      text: ALIM_AL_GHAYB,
      count: 1,
      source: 'رواه أبو داود والترمذي — حصن المسلم',
    },
    {
      id: 'la-ilaha-illa-allah-10',
      text: LA_ILAHA_ILLA_ALLAH_WAHDAHU,
      count: 10,
      source: 'رواه أبو داود وابن ماجه وأحمد — حصن المسلم',
    },
    {
      id: 'subhan-allah-wa-bihamdihi',
      text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
      count: 100,
      source: 'رواه مسلم — حصن المسلم',
    },
    {
      id: 'astaghfirullah-wa-atubu',
      text: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
      count: 100,
      source: 'متفق عليه — حصن المسلم',
    },
  ];
  if (isMorning) {
    items.push({
      id: 'ilman-nafia',
      text: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
      count: 1,
      source: 'رواه ابن ماجه — حصن المسلم',
      note: 'بعد صلاة الفجر',
    });
  } else {
    items.push({
      id: 'audhu-bi-kalimat',
      text: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ',
      count: 3,
      source: 'رواه مسلم — حصن المسلم',
    });
  }
  return items;
}

/* ---------- بعد الصلاة ---------- */

const AFTER_PRAYER_ITEMS: DhikrItem[] = [
  {
    id: 'astaghfirullah-3',
    text: 'أَسْتَغْفِرُ اللَّهَ',
    count: 3,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'allahumma-anta-al-salam',
    text: 'اللَّهُمَّ أَنْتَ السَّلَامُ، وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ',
    count: 1,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'la-mania-lima-atayt',
    text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ',
    count: 1,
    source: 'متفق عليه — حصن المسلم',
  },
  {
    id: 'la-hawla-wa-la-quwwa',
    text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ، لَا إِلَهَ إِلَّا اللَّهُ، وَلَا نَعْبُدُ إِلَّا إِيَّاهُ، لَهُ النِّعْمَةُ وَلَهُ الْفَضْلُ وَلَهُ الثَّنَاءُ الْحَسَنُ، لَا إِلَهَ إِلَّا اللَّهُ مُخْلِصِينَ لَهُ الدِّينَ وَلَوْ كَرِهَ الْكَافِرُونَ',
    count: 1,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'subhan-allah-33',
    text: 'سُبْحَانَ اللَّهِ',
    count: 33,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'alhamdu-lillah-33',
    text: 'الْحَمْدُ لِلَّهِ',
    count: 33,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'allahu-akbar-33',
    text: 'اللَّهُ أَكْبَرُ',
    count: 33,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'tamam-al-mia',
    text: LA_ILAHA_ILLA_ALLAH_WAHDAHU,
    count: 1,
    source: 'تمام المائة — رواه مسلم',
  },
  {
    id: 'ayat-al-kursi',
    text: AYAT_AL_KURSI,
    count: 1,
    source: 'سورة البقرة ٢٥٥ — رواه النسائي وصححه الألباني',
  },
  {
    id: 'muawwidhat',
    text: AL_MUAWWIDHAT,
    count: 1,
    source: 'رواه أبو داود والترمذي والنسائي — حصن المسلم',
    note: 'الإخلاص والفلق والناس',
  },
  {
    id: 'allahumma-ainni',
    text: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ وَشُكْرِكَ وَحُسْنِ عِبَادَتِكَ',
    count: 1,
    source: 'رواه أبو داود والنسائي — حصن المسلم',
  },
  {
    id: 'la-ilaha-illa-allah-10',
    text: LA_ILAHA_ILLA_ALLAH_WAHDAHU,
    count: 10,
    source: 'رواه الترمذي وأحمد — حصن المسلم',
    note: 'بعد الفجر والمغرب',
  },
];

/* ---------- النوم ---------- */

const SLEEP_ITEMS: DhikrItem[] = [
  {
    id: 'bismika-allahumma',
    text: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا',
    count: 1,
    source: 'متفق عليه — حصن المسلم',
  },
  {
    id: 'allahumma-qini',
    text: 'اللَّهُمَّ قِنِي عَذَابَكَ يَوْمَ تَبْعَثُ عِبَادَكَ',
    count: 3,
    source: 'رواه أبو داود والترمذي — حصن المسلم',
  },
  {
    id: 'bismika-rabbi',
    text: 'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ',
    count: 1,
    source: 'متفق عليه — حصن المسلم',
  },
  {
    id: 'allahumma-aslamtu',
    text: 'اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَوَجَّهْتُ وَجْهِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ',
    count: 1,
    source: 'متفق عليه — حصن المسلم',
    note: 'واجعلها آخر ما تقول',
  },
  {
    id: 'subhan-allah-33',
    text: 'سُبْحَانَ اللَّهِ',
    count: 33,
    source: 'متفق عليه — حصن المسلم',
  },
  {
    id: 'alhamdu-lillah-33',
    text: 'الْحَمْدُ لِلَّهِ',
    count: 33,
    source: 'متفق عليه — حصن المسلم',
  },
  {
    id: 'allahu-akbar-34',
    text: 'اللَّهُ أَكْبَرُ',
    count: 34,
    source: 'متفق عليه — حصن المسلم',
  },
  {
    id: 'ayat-al-kursi',
    text: AYAT_AL_KURSI,
    count: 1,
    source: 'سورة البقرة ٢٥٥ — رواه البخاري',
  },
  {
    id: 'khawatim-al-baqara',
    text: 'آمَنَ الرَّسُولُ بِمَا أُنْزِلَ إِلَيْهِ مِنْ رَبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِنْ رُسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ ۝ لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِنْ نَسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِنْ قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنْتَ مَوْلَانَا فَانْصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ ۝',
    count: 1,
    source: 'خواتيم سورة البقرة ٢٨٥-٢٨٦ — متفق عليه',
  },
  {
    id: 'muawwidhat-nafth',
    text: AL_MUAWWIDHAT,
    count: 3,
    source: 'رواه البخاري — حصن المسلم',
    note: 'انفث في كفيك وامسح بهما جسدك',
  },
  {
    id: 'surat-al-kafirun',
    text: 'قُلْ يَا أَيُّهَا الْكَافِرُونَ ۝ لَا أَعْبُدُ مَا تَعْبُدُونَ ۝ وَلَا أَنْتُمْ عَابِدُونَ مَا أَعْبُدُ ۝ وَلَا أَنَا عَابِدٌ مَا عَبَدْتُمْ ۝ وَلَا أَنْتُمْ عَابِدُونَ مَا أَعْبُدُ ۝ لَكُمْ دِينُكُمْ وَلِيَ دِينِ ۝',
    count: 1,
    source: 'سورة الكافرون — رواه أبو داود والترمذي',
  },
  {
    id: 'allahumma-rabb-al-samawat',
    text: 'اللَّهُمَّ رَبَّ السَّمَاوَاتِ وَرَبَّ الْأَرْضِ وَرَبَّ الْعَرْشِ الْعَظِيمِ، رَبَّنَا وَرَبَّ كُلِّ شَيْءٍ، فَالِقَ الْحَبِّ وَالنَّوَى، وَمُنْزِلَ التَّوْرَاةِ وَالْإِنْجِيلِ وَالْفُرْقَانِ، أَعُوذُ بِكَ مِنْ شَرِّ كُلِّ شَيْءٍ أَنْتَ آخِذٌ بِنَاصِيَتِهِ، اللَّهُمَّ أَنْتَ الْأَوَّلُ فَلَيْسَ قَبْلَكَ شَيْءٌ، وَأَنْتَ الْآخِرُ فَلَيْسَ بَعْدَكَ شَيْءٌ، وَأَنْتَ الظَّاهِرُ فَلَيْسَ فَوْقَكَ شَيْءٌ، وَأَنْتَ الْبَاطِنُ فَلَيْسَ دُونَكَ شَيْءٌ، اقْضِ عَنَّا الدَّيْنَ وَأَغْنِنَا مِنَ الْفَقْرِ',
    count: 1,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'alhamdu-lillah-alladhi-atamana',
    text: 'الْحَمْدُ لِلَّهِ الَّذِي أَطْعَمَنَا وَسَقَانَا وَكَفَانَا وَآوَانَا، فَكَمْ مِمَّنْ لَا كَافِيَ لَهُ وَلَا مُؤْوِيَ',
    count: 1,
    source: 'رواه مسلم — حصن المسلم',
  },
  {
    id: 'alim-al-ghayb',
    text: ALIM_AL_GHAYB,
    count: 1,
    source: 'رواه أبو داود والترمذي — حصن المسلم',
  },
];

/* ---------- الاستيقاظ ---------- */

const WAKING_ITEMS: DhikrItem[] = [
  {
    id: 'alhamdu-lillah-alladhi-ahyana',
    text: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا، وَإِلَيْهِ النُّشُورُ',
    count: 1,
    source: 'متفق عليه — حصن المسلم',
  },
  {
    id: 'alhamdu-lillah-alladhi-afani',
    text: 'الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ',
    count: 1,
    source: 'رواه الترمذي — حصن المسلم',
  },
  {
    id: 'taarra-min-al-layl',
    text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، الْحَمْدُ لِلَّهِ، وَسُبْحَانَ اللَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ، رَبِّ اغْفِرْ لِي',
    count: 1,
    source: 'رواه البخاري — حصن المسلم',
    note: 'عند الاستيقاظ ليلاً',
  },
];

export const ADHKAR_CATEGORIES: AdhkarCategory[] = [
  {
    id: 'morning',
    title: 'أذكار الصباح',
    subtitle: 'بعد صلاة الفجر حتى شروق الشمس',
    items: morningEveningItems(true),
  },
  {
    id: 'evening',
    title: 'أذكار المساء',
    subtitle: 'بعد صلاة العصر حتى غروب الشمس',
    items: morningEveningItems(false),
  },
  {
    id: 'afterPrayer',
    title: 'أذكار بعد الصلاة',
    subtitle: 'بعد السلام من كل صلاة مفروضة',
    items: AFTER_PRAYER_ITEMS,
  },
  {
    id: 'sleep',
    title: 'أذكار النوم',
    subtitle: 'عند إرادة النوم ليلاً',
    items: SLEEP_ITEMS,
  },
  {
    id: 'waking',
    title: 'أذكار الاستيقاظ',
    subtitle: 'عند الاستيقاظ من النوم',
    items: WAKING_ITEMS,
  },
];

/* ---------- تقدم اليوم ---------- */

export interface AdhkarProgress {
  /** يوم التقدم YYYY-MM-DD — بتغيّره يتصفر كل شيء. */
  date: string;
  /** counts[categoryId][itemId] = ما قيل حتى الآن. */
  counts: Partial<Record<AdhkarCategoryId, Record<string, number>>>;
}

export function emptyAdhkarProgress(today: string = getTodayDateString()): AdhkarProgress {
  return { date: today, counts: {} };
}

const CATEGORY_IDS: AdhkarCategoryId[] = [
  'morning',
  'evening',
  'afterPrayer',
  'sleep',
  'waking',
];

/** مدقق شكل التقدم المحفوظ — بنمط مدققات App.tsx (3-10). */
export function isValidAdhkarProgress(v: unknown): boolean {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const p = v as Record<string, unknown>;
  if (typeof p.date !== 'string') return false;
  if (typeof p.counts !== 'object' || p.counts === null || Array.isArray(p.counts)) {
    return false;
  }
  for (const [categoryId, items] of Object.entries(p.counts)) {
    if (!CATEGORY_IDS.includes(categoryId as AdhkarCategoryId)) return false;
    if (typeof items !== 'object' || items === null || Array.isArray(items)) return false;
    for (const value of Object.values(items)) {
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return false;
    }
  }
  return true;
}

/** تقدم اليوم فقط: تقدم يوم سابق يُعامل كأنه فارغ. */
function forToday(progress: AdhkarProgress, today: string): AdhkarProgress {
  return progress.date === today ? progress : emptyAdhkarProgress(today);
}

function findItem(categoryId: AdhkarCategoryId, itemId: string): DhikrItem | null {
  return (
    ADHKAR_CATEGORIES.find((c) => c.id === categoryId)?.items.find(
      (i) => i.id === itemId
    ) ?? null
  );
}

/** زيادة عدّاد ذكر واحد، تقف عند هدفه ولا تتجاوزه. */
export function incrementDhikr(
  progress: AdhkarProgress,
  categoryId: AdhkarCategoryId,
  itemId: string,
  today: string = getTodayDateString()
): AdhkarProgress {
  const base = forToday(progress, today);
  const item = findItem(categoryId, itemId);
  if (!item) return base;
  const current = base.counts[categoryId]?.[itemId] ?? 0;
  if (current >= item.count) return base;
  return {
    date: today,
    counts: {
      ...base.counts,
      [categoryId]: { ...base.counts[categoryId], [itemId]: current + 1 },
    },
  };
}

/** إنقاص عدّاد ذكر واحد (تصحيح ضغطة زائدة)، لا ينزل عن الصفر. */
export function decrementDhikr(
  progress: AdhkarProgress,
  categoryId: AdhkarCategoryId,
  itemId: string,
  today: string = getTodayDateString()
): AdhkarProgress {
  const base = forToday(progress, today);
  const current = base.counts[categoryId]?.[itemId] ?? 0;
  if (current <= 0) return base;
  return {
    date: today,
    counts: {
      ...base.counts,
      [categoryId]: { ...base.counts[categoryId], [itemId]: current - 1 },
    },
  };
}

/** تصفير قسم واحد (لأذكار بعد الصلاة خمس مرات في اليوم مثلاً). */
export function resetCategory(
  progress: AdhkarProgress,
  categoryId: AdhkarCategoryId,
  today: string = getTodayDateString()
): AdhkarProgress {
  const base = forToday(progress, today);
  const counts = { ...base.counts };
  delete counts[categoryId];
  return { date: today, counts };
}

export interface CategoryProgress {
  doneItems: number;
  totalItems: number;
  doneRepetitions: number;
  totalRepetitions: number;
  isComplete: boolean;
}

export function categoryProgress(
  progress: AdhkarProgress,
  categoryId: AdhkarCategoryId,
  today: string = getTodayDateString()
): CategoryProgress {
  const category = ADHKAR_CATEGORIES.find((c) => c.id === categoryId);
  const items = category?.items ?? [];
  const counts =
    progress.date === today ? (progress.counts[categoryId] ?? {}) : {};
  let doneItems = 0;
  let doneRepetitions = 0;
  let totalRepetitions = 0;
  for (const item of items) {
    const done = Math.min(counts[item.id] ?? 0, item.count);
    doneRepetitions += done;
    totalRepetitions += item.count;
    if (done >= item.count) doneItems += 1;
  }
  return {
    doneItems,
    totalItems: items.length,
    doneRepetitions,
    totalRepetitions,
    isComplete: items.length > 0 && doneItems === items.length,
  };
}

/** القسم الذي حان وقته حسب ساعة الجهاز، أو null. */
export function suggestedCategoryId(hour: number): AdhkarCategoryId | null {
  if (hour >= 4 && hour < 12) return 'morning';
  if (hour >= 15 && hour < 22) return 'evening';
  if (hour >= 22 || hour < 4) return 'sleep';
  return null;
}
