import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Flame,
  GraduationCap,
  Home,
  Layers,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Sun,
  TrendingUp,
  Upload,
  User,
  Volume2,
  VolumeX,
  XCircle,
} from "lucide-react";

// ============================================================================
// TYPES & CONSTANTS
// ============================================================================
type Gender = "m" | "f" | "n" | "pl";
type NavTab = "home" | "reviews" | "tutor" | "progress" | "reference";
type LessonStep = 0 | 1 | 2 | 3 | 4;
type ThemeMode = "dark" | "light";
type TutorScenario = "tanishuv" | "oila" | "dokon" | "yol";

interface WordItem {
  id: string;
  day: number;
  ru: string;
  uz: string;
  gender?: Gender;
  exampleRu: string;
  exampleUz: string;
}

interface DayLesson {
  day: number;
  week: 1 | 2 | 3 | 4;
  topicUz: string;
  isTestDay?: boolean;
  testDescriptionUz?: string;
  grammarTitleUz: string;
  grammarRuleUz: string;
  grammarExamples: Array<{ ru: string; uz: string }>;
  speakingPromptUz: string;
  speakingTargetRu: string;
  words: WordItem[];
}

interface SrsCardState {
  box: 1 | 2 | 3 | 4 | 5;
  nextReviewAt: number;
  misses: number;
  correctCount: number;
  lastReviewedAt?: number;
}

interface DayScoreState {
  bestScore: number;
  completedSteps: number[];
  lastAttemptAt?: number;
}

interface UserProfile {
  name: string;
  city: string;
  role: string;
}

interface UserProgress {
  theme: ThemeMode;
  profile: UserProfile;
  srsCards: Record<string, SrsCardState>;
  dayScores: Record<number, DayScoreState>;
  streak: {
    count: number;
    lastStudyDate: string;
    todayMinutes: number;
    todayDate: string;
  };
}

interface ExerciseItem {
  id: string;
  type:
    | "mc_ru_uz"
    | "mc_uz_ru"
    | "typing"
    | "dictation"
    | "gender"
    | "agreement"
    | "conjugation"
    | "sentence_builder";
  promptUz: string;
  promptRu?: string;
  audioText?: string;
  options?: string[];
  correctAnswer: string;
  tokens?: string[];
  explanationUz: string;
  wordId?: string;
}

interface TutorMessage {
  id: string;
  role: "user" | "model";
  text: string;
}

const STORAGE_KEY = "rus_tili_30_kun_v1";
const LEITNER_INTERVAL_DAYS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1,
  2: 2,
  3: 4,
  4: 8,
  5: 16,
};
const HARD_CYRILLIC_LETTERS = ["ы", "щ", "ж", "ь", "ъ", "ё"];
const DAILY_GOAL_MINUTES = 60;

// ============================================================================
// DAILY LONGER READING TEXTS (DAYS 1–30)
// ============================================================================
const DAILY_READINGS: Record<
  number,
  { titleUz: string; ru: string; uz: string }
> = {
  1: {
    titleUz: "Mening uyim va shahrim",
    ru: "Да, это дом. Это мама, а это папа. Дома мама, папа и кот. Вот стол. Кот там, а мама здесь. Банк там. Парк тоже там. А метро здесь. Да, это хороший дом и хороший парк.",
    uz: "Ha, bu uy. Bu ona, bu esa ota. Uyda ona, ota va mushuk bor. Mana stol. Mushuk u yerda, ona esa bu yerda. Bank u yerda. Park ham u yerda. Metro esa bu yerda. Ha, bu yaxshi uy va yaxshi park.",
  },
  2: {
    titleUz: "Ertalabki salomlashish",
    ru: "Здравствуйте! Привет, мама! Привет, папа! Как дела? Спасибо, хорошо! А как дела, кот? Плохо? Нет, хорошо! Извините, пожалуйста, где метро? Метро там. Спасибо большое! До свидания! Пока!",
    uz: "Assalomu alaykum! Salom, ona! Salom, ota! Ishlar qalay? Rahmat, yaxshi! Mushukning ishlari qalay? Yomonmi? Yo'q, yaxshi! Kechirasiz, iltimos, metro qayerda? Metro u yerda. Katta rahmat! Ko'rishguncha! Xayr!",
  },
  3: {
    titleUz: "Kim kim?",
    ru: "Привет! Я студент. Ты тоже студент? Кто он? Он врач. А кто она? Она мама. Она дома. Кто они? Они папа и мама. Они тоже дома. А что это? Это окно, оно большое. Мы здесь, а вы там.",
    uz: "Salom! Men talabaman. Sen ham talabamisan? U kim? U shifokor. U ayol kim? U ona. U uyda. Ular kim? Ular ota va ona. Ular ham uyda. Bu nima? Bu deraza, u katta. Biz bu yerdamiz, siz esa u yerdasiz.",
  },
  4: {
    titleUz: "Tanishuv hikoyasi",
    ru: "Здравствуйте! Меня зовут Али. Моё имя Али. Я из Узбекистана. Узбекистан — моя страна, а Ташкент — мой город. Я студент. У меня есть друг. Его зовут Тимур. Он врач, а его работа в городе. Моя мама — учитель.",
    uz: "Assalomu alaykum! Mening ismim Ali. Mening ismim Ali. Men O'zbekistondanman. O'zbekiston — mening mamlakatim, Toshkent esa mening shahrim. Men talabaman. Mening do'stim bor. Uning ismi Timur. U shifokor, ishi shaharda. Mening onam — o'qituvchi.",
  },
  5: {
    titleUz: "Tillar haqida",
    ru: "Привет! Я студент и я учу русский язык. Узбекский язык — мой родной язык. Я говорю по-узбекски очень хорошо. По-русски я говорю немного, но я уже понимаю. Мой друг говорит по-английски и по-русски. Он тоже знает много слов. Это очень хорошо!",
    uz: "Salom! Men talabaman va rus tilini o'rganyapman. O'zbek tili — mening ona tilim. Men o'zbekcha juda yaxshi gapiraman. Ruscha ozgina gapiraman, lekin allaqachon tushunaman. Do'stim inglizcha va ruscha gapiradi. U ham ko'p so'zlarni biladi. Bu juda yaxshi!",
  },
  6: {
    titleUz: "Mening xonamdagi narsalar",
    ru: "Вот мой дом. Здесь стол и стул. Стол — он большой, стул — он удобный. На столе лежит книга, тетрадь и ручка. Книга — она интересная. Рядом стоит моя сумка, а в сумке телефон. Окно — оно чистое, а дверь — она новая. На улице стоит машина.",
    uz: "Mana mening uyim. Bu yerda stol va stul bor. Stol katta, stul qulay. Stol ustida kitob, daftar va ruchka yotibdi. Kitob qiziqarli. Yonida mening sumkam turibdi, sumkada esa telefon bor. Deraza toza, eshik esa yangi. Ko'chada mashina turibdi.",
  },
  7: {
    titleUz: "Savollar va javoblar",
    ru: "Привет! Кто это? Это мой друг. А что это? Это новая книга и тетрадь. Где телефон? Телефон здесь, на столе. А где сумка? Сумка там, около двери. Какой это город? Это красивый город. У меня есть вопрос, но я уже знаю ответ!",
    uz: "Salom! Bu kim? Bu mening do'stim. Bu nima? Bu yangi kitob va daftar. Telefon qayerda? Telefon bu yerda, stol ustida. Sumka qayerda? Sumka u yerda, eshik yonida. Bu qanday shahar? Bu chiroyli shahar. Menda savol bor, lekin javobini allaqachon bilaman!",
  },
  8: {
    titleUz: "Sinfdagi buyumlar soni",
    ru: "В классе есть один большой стол и два стула. На столе лежат одна книга, две ручки и три тетради. У окна стоят четыре студента и пять студенток. Наш урок длится шестьдесят минут, а дома у нас семь новых слов. Вот восемь вопросов, девять ответов и десять примеров.",
    uz: "Sinfda bitta katta stol va ikkita stul bor. Stol ustida bitta kitob, ikkita ruchka va uchta daftar turibdi. Deraza yonida to'rtta talaba yigit va beshta talaba qiz turibdi. Darsimiz oltmish daqiqa davom etadi, uyda esa yettita yangi so'zimiz bor. Mana sakkizta savol, to'qqizta javob va o'nta misol.",
  },
  9: {
    titleUz: "Bozorda narx so'rash",
    ru: "Здравствуйте! Сколько стоит эта книга? Она стоит двадцать тысяч сумов. Это дёшево или дорого? Для хорошей книги это очень дёшево! А сколько стоит эта большая сумка? Сумка стоит сто тысяч. Цена высокая, это дорого. Но у меня есть деньги, спасибо!",
    uz: "Assalomu alaykum! Bu kitob qancha turadi? U yigirma ming so'm turadi. Bu arzonmi yoki qimmat? Yaxshi kitob uchun bu juda arzon! Bu katta sumka qancha turadi? Sumka yuz ming turadi. Narxi baland, bu qimmat. Lekin menda pul bor, rahmat!",
  },
  10: {
    titleUz: "Katta va ahil oilam",
    ru: "Меня зовут Сардор. У меня есть большая семья. Мои родители — мама и папа — очень добрые. Папа работает врачом, а мама — учительница. У меня есть брат и сестра. Брат уже студент, а сестра ещё в школе. Моя бабушка и мой дедушка живут рядом. У них есть сын и дочь.",
    uz: "Mening ismim Sardor. Mening katta oilam bor. Ota-onam — onam va otam — juda mehribon. Otam shifokor bo'lib ishlaydi, onam esa o'qituvchi. Mening akam va singlim bor. Akam allaqachon talaba, singlim esa hali maktabda. Buvim va bobom yaqinimizda yashaydilar. Ularning o'g'li va qizi bor.",
  },
  11: {
    titleUz: "Bizning narsalarimiz",
    ru: "Это наш дом, а это наша семья. Мой папа здесь, его машина стоит у дома. Моя мама на кухне, её телефон лежит на столе. Вот моё окно и мой компьютер. Твой брат звонит? Где твоя ручка? Ваш вопрос очень важный, а их ответ правильный.",
    uz: "Bu bizning uyimiz, bu esa bizning oilamiz. Mening otam bu yerda, uning mashinasi uy yonida turibdi. Mening onam oshxonada, uning telefoni stol ustida yotibdi. Mana mening derazam va kompyuterim. Sening akang qo'ng'iroq qilyaptimi? Sening ruchkang qayerda? Sizning savolingiz juda muhim, ularning javobi esa to'g'ri.",
  },
  12: {
    titleUz: "Shahar va odamlar ta'rifi",
    ru: "Ташкент — очень красивый и большой город. Здесь есть высокие дома, новые парки и старые улицы. Наш учитель — добрый и умный человек. Мой друг — молодой врач, а его сестра — маленькая девочка. У нас есть новый телефон, но он дорогой.",
    uz: "Toshkent — juda chiroyli va katta shahar. Bu yerda baland uylar, yangi parklar va eski ko'chalar bor. Bizning o'qituvchimiz — mehribon va aqlli inson. Do'stim — yosh shifokor, uning singlisi esa kichkina qizaloq. Bizda yangi telefon bor, lekin u qimmat.",
  },
  13: {
    titleUz: "Ranglar dunyosi",
    ru: "В моём доме всё разного цвета. Стол — жёлтый, стул — белый, а диван — серый. Мой новый телефон чёрный, а ручка синяя. В саду растут зелёные деревья и красные яблоки. Я люблю яркий цвет, но тёмный цвет тоже красивый.",
    uz: "Mening uyimda hamma narsa har xil rangda. Stol sariq, stul oq, divan esa kulrang. Mening yangi telefonim qora, ruchkam esa ko'k. Bog'da yashil daraxtlar va qizil olmalar o'sadi. Men yorqin rangni yaxshi ko'raman, lekin to'q rang ham chiroyli.",
  },
  14: {
    titleUz: "Bugungi kun va vaqt",
    ru: "Сегодня хороший день. Сейчас утро, я дома и пью чай. Вчера у меня был урок русского языка. Один урок длится один час и десять минут. Завтра я иду в парк с другом. Вечером вся семья отдыхает, а ночью все спят.",
    uz: "Bugun yaxshi kun. Hozir ertalab, men uydaman va choy ichyapman. Kecha menda rus tili darsi bor edi. Bitta dars bir soat va o'n daqiqa davom etadi. Ertaga do'stim bilan parkka boraman. Kechqurun butun oila dam oladi, tunda esa hamma uxlaydi.",
  },
  15: {
    titleUz: "Mening ish kunim",
    ru: "Каждое утро я завтракаю в восемь часов. Потом я работаю в офисе. Я читаю письма и пишу ответы. Мой друг тоже работает здесь. Что ты делаешь вечером? Вечером мы гуляем в парке, слушаем музыку и отдыхаем. Иногда мы играем в шахматы и думаем о работе.",
    uz: "Har kuni ertalab soat sakkizda nonushta qilaman. Keyin ofisda ishlayman. Xatlarni o'qiyman va javoblar yozaman. Do'stim ham shu yerda ishlaydi. Kechqurun nima qilasan? Kechqurun biz parkda sayr qilamiz, musiqa tinglaymiz va dam olamiz. Ba'zan shaxmat o'ynaymiz va ish haqida o'ylaymiz.",
  },
  16: {
    titleUz: "Oila kechasi",
    ru: "Вечером вся семья дома. Мама готовит вкусный плов на кухне. Папа смотрит новости по телевизору. Я учу новые русские слова, а сестра звонит подруге. Мы очень любим нашу семью. Ночью кот спит на диване, а завтра утром мы ходим в парк.",
    uz: "Kechqurun butun oila uyda bo'ladi. Ona oshxonada mazali palov tayyorlaydi. Ota televizorda yangiliklar ko'radi. Men yangi ruscha so'zlarni o'rganaman, singlim esa dugonasiga qo'ng'iroq qiladi. Biz oilamizni juda yaxshi ko'ramiz. Tunda mushuk divanda uxlaydi, ertaga ertalab esa parkka boramiz.",
  },
  17: {
    titleUz: "Nima istayman va nima qila olaman",
    ru: "Я живу в Ташкенте и хочу хорошо говорить по-русски. Каждый день я могу читать и писать немного. Утром я ем хлеб и пью чай. Потом я еду на работу на метро, а друг идёт в университет пешком. Мне нужно учить грамматику. Можно задать вам один вопрос?",
    uz: "Men Toshkentda yashayman va ruscha yaxshi gapirishni xohlayman. Har kuni ozgina o'qiy olaman va yoza olaman. Ertalab non yeyman va choy ichaman. Keyin metroda ishga boraman, do'stim esa universitetga piyoda ketadi. Menga grammatikani o'rganish kerak. Sizga bitta savol bersam bo'ladimi?",
  },
  18: {
    titleUz: "Ertalabki dasturxon",
    ru: "На столе лежит свежий хлеб, сахар и красное яблоко. Утром я ем хлеб и пью горячий чай без сахара. Моя сестра любит кофе с молоком, а брат пьёт только воду. На обед мама готовит вкусный суп, мясо и рыбу. Я очень люблю домашнюю еду.",
    uz: "Stol ustida yangi non, shakar va qizil olma bor. Ertalab men non yeyman va shakarsiz issiq choy ichaman. Singlim sutli qahvani yaxshi ko'radi, akam esa faqat suv ichadi. Tushlikka ona mazali sho'rva, go'sht va baliq tayyorlaydi. Men uy taomlarini juda yaxshi ko'raman.",
  },
  19: {
    titleUz: "Restoranda tushlik",
    ru: "Сегодня я очень голодный и иду в ресторан. Здравствуйте! Можно меню, пожалуйста? Я хочу заказать узбекский плов, зелёный салат и картошку. У вас есть свежие овощи и фрукты? Также мне нравится сыр и яйцо на завтрак. Официант приносит заказ — плов очень вкусный!",
    uz: "Bugun men juda ochman va restoranga boraman. Assalomu alaykum! Iltimos, menyuni bersangiz bo'ladimi? Men o'zbek palovi, yashil salat va kartoshka buyurtma qilmoqchiman. Sizda yangi sabzavot va mevalar bormi? Nonushtaga menga pishloq va tuxum ham yoqadi. Ofitsiant buyurtmani keltiradi — palov juda mazali!",
  },
  20: {
    titleUz: "Do'kondagi xarid",
    ru: "Сегодня я иду в магазин и на рынок. Мне нужна новая одежда и большая сумка. Продавец в магазине очень добрый. Какой у вас размер? — спрашивает он. У нас сегодня хорошая скидка! Я иду в аптеку, потом на кассу, беру пакет и получаю сдачу.",
    uz: "Bugun men do'konga va bozorga boraman. Menga yangi kiyim va katta sumka kerak. Do'kondagi sotuvchi juda mehribon. Razmeringiz qaysi? — deb so'raydi u. Bizda bugun yaxshi chegirma bor! Men dorixonaga, keyin kassaga boraman, paket olaman va qaytimni olaman.",
  },
  21: {
    titleUz: "Shahrimiz bo'ylab sayohat",
    ru: "Я живу в красивом городе. В центре города есть университет, большая гостиница и уютное кафе. Моя сестра учится в школе на нашей улице, а дядя работает в больнице. Остановка автобуса рядом с домом. Завтра мой друг едет на вокзал и в аэропорт.",
    uz: "Men chiroyli shaharda yashayman. Shahar markazida universitet, katta mehmonxona va shinam kafe bor. Singlim ko'chamizdagi maktabda o'qiydi, amakim esa kasalxonada ishlaydi. Avtobus bekati uyimiz yonida. Ertaga do'stim vokzalga va aeroportga boradi.",
  },
  22: {
    titleUz: "Vokzalga yo'l",
    ru: "Извините, пожалуйста, где находится вокзал? Это далеко или близко? Недалеко! Идите прямо по этой улице, потом поверните направо, а затем налево. Рядом с магазином есть остановка. Вы можете поехать на автобусе или на такси. Билет на автобус стоит недорого, дорога очень хорошая.",
    uz: "Kechirasiz, iltimos, vokzal qayerda joylashgan? Bu uzoqmi yoki yaqinmi? Uzoq emas! Shu ko'cha bo'ylab to'g'riga yuring, keyin o'ngga, so'ngra chapga buriling. Do'kon yonida bekat bor. Avtobusda yoki taksida ketishingiz mumkin. Avtobus chiptasi arzon turadi, yo'l juda yaxshi.",
  },
  23: {
    titleUz: "Mening xonadonim",
    ru: "Наша квартира находится на пятом этаже. В доме работает новый лифт. У нас есть светлая комната, большая кухня и чистая ванная. В комнате стоят кровать и мягкий диван, а стена белая. У меня есть ключ от двери. Вечером мы включаем свет и отдыхаем дома.",
    uz: "Bizning xonadonimiz beshinchi qavatda joylashgan. Uyda yangi lift ishlaydi. Bizda yorug' xona, katta oshxona va toza hammom bor. Xonada krovat va yumshoq divan turibdi, devori esa oq. Menda eshik kaliti bor. Kechqurun chiroqni yoqamiz va uyda dam olamiz.",
  },
  24: {
    titleUz: "Shifokor qabulida",
    ru: "Здравствуйте, доктор! Мне сегодня плохо. У меня болит голова, спина и немного болят глаза. Вчера у меня тоже болела рука и нога. Я не хочу быть больным, здоровье очень важно! Доктор слушает сердце и говорит: «Вам нужно лекарство и отдых».",
    uz: "Assalomu alaykum, shifokor! Bugun ahvolim yomon. Boshim, belim og'riyapti va ko'zlarim ham biroz og'riyapti. Kecha qo'lim va oyog'im ham og'rigan edi. Men kasal bo'lishni xohlamayman, sog'liq juda muhim! Shifokor yuragimni eshitib: «Sizga dori va dam olish kerak», — deydi.",
  },
  25: {
    titleUz: "Yil fasllari va ob-havo",
    ru: "Какая сегодня погода? Сегодня светит яркое солнце и на улице тепло. Я люблю весну и осень. Летом в нашем городе очень жарко, а зимой холодно. Иногда зимой идёт белый снег, дует холодный ветер или идёт дождь. Но хорошая погода всегда радует нас!",
    uz: "Bugun ob-havo qanday? Bugun yorqin quyosh porlayapti va ko'chada iliq. Men bahor va kuzni yaxshi ko'raman. Yozda shahrimizda juda issiq, qishda esa sovuq bo'ladi. Ba'zan qishda oq qor yog'adi, sovuq shamol esadi yoki yomg'ir yog'adi. Lekin yaxshi ob-havo bizni doim xursand qiladi!",
  },
  26: {
    titleUz: "Mening odatiy kunim",
    ru: "Я встаю очень рано, в шесть часов. Сначала я умываюсь и завтракаю. Я всегда учу новые слова утром и никогда не пропускаю урок. Потом я иду на работу. Днём я часто пью чай с коллегами, а иногда работаю до поздна. Вечером я уже дома, но хочу читать ещё одну книгу.",
    uz: "Men juda erta, soat oltida turaman. Avval yuvinaman va nonushta qilaman. Ertalab doim yangi so'zlarni o'rganaman va hech qachon dars qoldirmayman. Keyin ishga boraman. Kunduzi hamkasblarim bilan tez-tez choy ichaman, ba'zan esa kechgacha ishlayman. Kechqurun allaqachon uydaman, lekin yana bir kitob o'qimoqchiman.",
  },
  27: {
    titleUz: "O'qish va ish jarayoni",
    ru: "Я учусь в университете и работаю в большой компании. Сегодня у нас интересный урок и важная встреча. На следующей неделе будет трудный экзамен. Я работаю на компьютере, использую быстрый интернет и читаю новое сообщение от руководителя. Наш новый проект приносит хорошую зарплату.",
    uz: "Men universitetda o'qiyman va katta kompaniyada ishlayman. Bugun bizda qiziqarli dars va muhim uchrashuv bor. Kelasi hafta qiyin imtihon bo'ladi. Men kompyuterda ishlayman, tez internetdan foydalanaman va rahbardan kelgan yangi xabarni o'qiyman. Yangi loyihamiz yaxshi maosh keltiradi.",
  },
  28: {
    titleUz: "Nega rus tilini o'rganamiz?",
    ru: "Когда ты учишься? Я учусь каждый день, утром и вечером. Почему ты учишь русский язык? Потому что мне нравится учиться вместе с друзьями. Куда ты идёшь сейчас? Я иду домой. Откуда ты знаешь столько слов? Если учить по десять слов в день, всё получается легко!",
    uz: "Qachon o'qiysan? Men har kuni, ertalab va kechqurun o'qiyman. Nega rus tilini o'rganyapsan? Chunki menga do'stlarim bilan birga o'qish yoqadi. Hozir qayerga ketyapsan? Uyga ketyapman. Shuncha so'zni qayerdan bilasan? Agar kuniga o'ntadan so'z yodlasang, hammasi oson chiqadi!",
  },
  29: {
    titleUz: "Bugungi kayfiyatim",
    ru: "Сегодня был трудный, но очень важный день. Утром я был очень занят, а к вечеру немного устал. Моя сестра тоже устала, она сейчас отдыхает. Зато сейчас я свободный и готов к новому уроку. Мне нравится интересный фильм. Правда в том, что я очень рад своим успехам!",
    uz: "Bugun qiyin, lekin juda muhim kun bo'ldi. Ertalab juda band edim, kechqurunga kelib esa biroz charchadim. Singlim ham charchadi, u hozir dam olyapti. Lekin hozir men bo'shman va yangi darsga tayyorman. Menga qiziqarli film yoqadi. Haqiqat shundaki, men o'z yutuqlarimdan juda xursandman!",
  },
  30: {
    titleUz: "30 kunlik yakuniy hikoya",
    ru: "Привет! Вот и прошёл тридцатый день. Теперь я знаю триста русских слов! На улице гуляют разные люди: мужчины, женщины и маленькие дети. Один человек помогает маме, другой ждёт автобус, а кто-то ищет ключ. Я открываю окно, смотрю на город и улыбаюсь. Утром я не закрываю книгу — я продолжаю учить русский язык каждый день!",
    uz: "Salom! Mana o'ttizinchi kun ham o'tdi. Endi men uch yuzta ruscha so'zni bilaman! Ko'chada turli odamlar sayr qilmoqda: erkaklar, ayollar va kichik bolalar. Bir inson onasiga yordam beryapti, boshqasi avtobus kutyapti, kimdir esa kalitni izlayapti. Men derazani ochaman, shaharga qarayman va tabassum qilaman. Ertalab kitobni yopmayman — har kuni rus tilini o'rganishda davom etaman!",
  },
};

// ============================================================================
// GRAMMAR MA'LUMOTNOMA TABLES
// ============================================================================
const CONJUGATION_REGULAR = [
  { pronoun: "я", conj1: "работаю", conj2: "говорю" },
  { pronoun: "ты", conj1: "работаешь", conj2: "говоришь" },
  { pronoun: "он/она", conj1: "работает", conj2: "говорит" },
  { pronoun: "мы", conj1: "работаем", conj2: "говорим" },
  { pronoun: "вы", conj1: "работаете", conj2: "говорите" },
  { pronoun: "они", conj1: "работают", conj2: "говорят" },
];

const CONJUGATION_IRREGULAR = [
  { pronoun: "я", хотеть: "хочу", мочь: "могу", жить: "живу", есть: "ем", пить: "пью", идти: "иду", ехать: "еду" },
  { pronoun: "ты", хотеть: "хочешь", мочь: "можешь", жить: "живёшь", есть: "ешь", пить: "пьёшь", идти: "идёшь", ехать: "едешь" },
  { pronoun: "он/она", хотеть: "хочет", мочь: "может", жить: "живёт", есть: "ест", пить: "пьёт", идти: "идёт", ехать: "едет" },
  { pronoun: "мы", хотеть: "хотим", мочь: "можем", жить: "живём", есть: "едим", пить: "пьём", идти: "идём", ехать: "едем" },
  { pronoun: "вы", хотеть: "хотите", мочь: "можете", жить: "живёте", есть: "едите", пить: "пьёте", идти: "идёте", ехать: "едете" },
  { pronoun: "они", хотеть: "хотят", мочь: "могут", жить: "живут", есть: "едят", пить: "пьют", идти: "идут", ехать: "едут" },
];

const GENDER_REFERENCE_ROWS = [
  { label: "Ot tugashi", m: "undosh", f: "-а / -я", n: "-о / -е" },
  { label: "Misol", m: "стол", f: "книга", n: "окно" },
  { label: "Мой", m: "мой стол", f: "моя книга", n: "моё окно" },
  { label: "Sifat", m: "новый", f: "новая", n: "новое" },
  { label: "Bir/Ikki", m: "один / два", f: "одна / две", n: "одно / два" },
  { label: "Qisqa sifat", m: "рад, занят", f: "рада, занята", n: "радо, занято" },
];

const WEEKLY_DIALOGS: Record<
  TutorScenario,
  { week: number; titleUz: string; lines: Array<{ speaker: string; ru: string; uz: string }> }
> = {
  tanishuv: {
    week: 1,
    titleUz: "1-hafta: Tanishuv",
    lines: [
      { speaker: "A", ru: "Привет! Как тебя зовут?", uz: "Salom! Isming nima?" },
      { speaker: "B", ru: "Привет! Меня зовут Али. А тебя?", uz: "Salom! Mening ismim Ali. Sening-chi?" },
      { speaker: "A", ru: "Меня зовут Сара. Ты студент?", uz: "Mening ismim Sara. Sen talabamisan?" },
      { speaker: "B", ru: "Да, я студент. Я говорю по-русски немного.", uz: "Ha, men talabaman. Men ruscha ozgina gapiraman." },
    ],
  },
  oila: {
    week: 2,
    titleUz: "2-hafta: Oila",
    lines: [
      { speaker: "A", ru: "У тебя есть брат?", uz: "Sening akang/ukang bormi?" },
      { speaker: "B", ru: "Да, у меня есть брат и сестра. Мой брат большой, а моя сестра маленькая.", uz: "Ha, mening akam va singlim bor. Akam katta, singlim esa kichik." },
      { speaker: "A", ru: "Сколько им лет?", uz: "Ular necha yoshda?" },
    ],
  },
  dokon: {
    week: 3,
    titleUz: "3-hafta: Do'kon",
    lines: [
      { speaker: "A", ru: "Добрый день! Мне нужна сумка.", uz: "Xayrli kun! Menga sumka kerak." },
      { speaker: "B", ru: "Какая сумка? Большая или маленькая?", uz: "Qanday sumka? Kattami yoki kichikmi?" },
      { speaker: "A", ru: "Маленькая. Сколько она стоит?", uz: "Kichigi. U qancha turadi?" },
    ],
  },
  yol: {
    week: 4,
    titleUz: "4-hafta: Shahar va yo'l so'rash",
    lines: [
      { speaker: "A", ru: "Извините, где находится вокзал?", uz: "Kechirasiz, vokzal qayerda joylashgan?" },
      { speaker: "B", ru: "Идите прямо, потом налево. Это недалеко.", uz: "To'g'riga yuring, keyin chapga. Bu uzoq emas." },
      { speaker: "A", ru: "Спасибо большое!", uz: "Katta rahmat!" },
    ],
  },
};

const WEEK_TITLES: Record<1 | 2 | 3 | 4, string> = {
  1: "1-HAFTA: Alifbo, tanishuv, род asoslari",
  2: "2-HAFTA: Sonlar, oila, sifatlar",
  3: "3-HAFTA: Настоящее время (present tense) – asosiy hafta",
  4: "4-HAFTA: Muloqot va mustahkamlash",
};

function w(
  day: number,
  idx: number,
  ru: string,
  uz: string,
  exampleRu: string,
  exampleUz: string,
  gender?: Gender
): WordItem {
  return { id: `d${day}_w${idx}`, day, ru, uz, gender, exampleRu, exampleUz };
}

// ============================================================================
// FULL 30-DAY CURRICULUM (300 WORDS VERBATIM FROM PDF)
// ============================================================================
const DAYS_CURRICULUM: DayLesson[] = [
  // 1-HAFTA
  {
    day: 1,
    week: 1,
    topicUz: "Alifbo 1 (o'xshash harflar)",
    grammarTitleUz: "O'xshash harflar va urg'u (ударение)",
    grammarRuleUz:
      "А О У Э И Ы М Т К Н П С Р Л Б Д В З Г – o'qish va talaffuz. Ударение (urg'u) tushunchasi: rus tilida urg'uli unli cho'zilib va aniq talaffuz qilinadi, urg'usiz «о» esa ko'pincha «а» ga yaqin o'qiladi.",
    grammarExamples: [
      { ru: "ма́ма", uz: "ona (urg'u 1-bo'g'inda)" },
      { ru: "па́па", uz: "ota" },
      { ru: "дом", uz: "uy (m)" },
      { ru: "стол", uz: "stol (m)" },
      { ru: "метро́", uz: "metro (n)" },
    ],
    speakingPromptUz: "So'zlarni baland o'qish, har birini 3 marta takrorlang.",
    speakingTargetRu: "Мама, папа, дом, кот, стол, банк, парк, метро.",
    words: [
      w(1, 1, "да", "ha", "Да, это дом.", "Ha, bu uy."),
      w(1, 2, "нет", "yo'q", "Нет, это парк.", "Yo'q, bu park."),
      w(1, 3, "мама", "ona", "Моя мама дома.", "Mening onam uyda.", "f"),
      w(1, 4, "папа", "ota", "Папа в банке.", "Ota bankda.", "m"),
      w(1, 5, "дом", "uy", "Это наш дом.", "Bu bizning uyimiz.", "m"),
      w(1, 6, "кот", "mushuk", "Кот дома.", "Mushuk uyda.", "m"),
      w(1, 7, "стол", "stol", "Это большой стол.", "Bu katta stol.", "m"),
      w(1, 8, "банк", "bank", "Банк там.", "Bank u yerda.", "m"),
      w(1, 9, "парк", "park", "Парк здесь.", "Park bu yerda.", "m"),
      w(1, 10, "метро", "metro", "Метро близко.", "Metro yaqin.", "n"),
    ],
  },
  {
    day: 2,
    week: 1,
    topicUz: "Alifbo 2 + salomlashish",
    grammarTitleUz: "Qolgan harflar va qiyin tovushlar",
    grammarRuleUz:
      "Ж Ш Щ Ч Ц Х Ф Ю Я Ё Й Ь Ъ. Qiyin harflar: Ы (chuqur i), Щ (yumshoq shch), Ж (qattiq j), Ь (yumshatish belgisi – oldingi undoshni yumshatadi).",
    grammarExamples: [
      { ru: "Привет! Как дела?", uz: "Salom! Ishlar qalay?" },
      { ru: "Хорошо, спасибо!", uz: "Yaxshi, rahmat!" },
      { ru: "Здравствуйте!", uz: "Assalomu alaykum! (rasmiy)" },
      { ru: "Извините, пожалуйста.", uz: "Kechirasiz, iltimos." },
      { ru: "До свидания!", uz: "Ko'rishguncha!" },
    ],
    speakingPromptUz: "Salomlashish dialogini baland ovozda takrorlang.",
    speakingTargetRu: "Привет! Как дела? Хорошо, спасибо!",
    words: [
      w(2, 1, "привет", "salom", "Привет! Как дела?", "Salom! Ishlar qalay?"),
      w(2, 2, "здравствуйте", "assalomu alaykum", "Здравствуйте, учитель!", "Assalomu alaykum, ustoz!"),
      w(2, 3, "пока", "xayr", "Пока, друг!", "Xayr, do'stim!"),
      w(2, 4, "до свидания", "ko'rishguncha", "До свидания, мама!", "Ko'rishguncha, ona!"),
      w(2, 5, "спасибо", "rahmat", "Спасибо, хорошо.", "Rahmat, yaxshi."),
      w(2, 6, "пожалуйста", "marhamat/iltimos", "Пожалуйста, вот книга.", "Marhamat, mana kitob."),
      w(2, 7, "извините", "kechirasiz", "Извините, где метро?", "Kechirasiz, metro qayerda?"),
      w(2, 8, "хорошо", "yaxshi", "Всё хорошо.", "Hammasi yaxshi."),
      w(2, 9, "плохо", "yomon", "Сегодня плохо.", "Bugun yomon."),
      w(2, 10, "Как дела?", "ishlar qalay?", "Привет! Как дела?", "Salom! Ishlar qalay?"),
    ],
  },
  {
    day: 3,
    week: 1,
    topicUz: "Olmoshlar",
    grammarTitleUz: "Kishilik olmoshlari va «быть» fe'li",
    grammarRuleUz:
      "Я студент. Ты студент. Он врач. Она врач. Hozirgi zamonda (Present tense) «быть» (bo'lmoq) fe'li ishlatilmaydi, shunchaki olmosh + ot qo'yiladi.",
    grammarExamples: [
      { ru: "Я студент.", uz: "Men talabaman." },
      { ru: "Ты врач?", uz: "Sen shifokormisan?" },
      { ru: "Он учитель.", uz: "U o'qituvchi (erkak)." },
      { ru: "Она студентка.", uz: "U talaba qiz." },
      { ru: "Кто вы?", uz: "Siz kimsiz?" },
    ],
    speakingPromptUz: "Кто он? Кто она? Кто вы? – 10 ta o'rtoq yoki oila a'zosi haqida ayting.",
    speakingTargetRu: "Я студент. Он врач. Она учитель. Кто это?",
    words: [
      w(3, 1, "я", "men", "Я дома.", "Men uydaman."),
      w(3, 2, "ты", "sen", "Ты студент?", "Sen talabamisan?"),
      w(3, 3, "он", "u (m)", "Он врач.", "U shifokor.", "m"),
      w(3, 4, "она", "u (f)", "Она мама.", "U ona.", "f"),
      w(3, 5, "оно", "u (n)", "Оно здесь.", "U bu yerda.", "n"),
      w(3, 6, "мы", "biz", "Мы дома.", "Biz uydamiz."),
      w(3, 7, "вы", "siz/sizlar", "Вы учитель?", "Siz o'qituvchimisiz?"),
      w(3, 8, "они", "ular", "Они здесь.", "Ular bu yerda."),
      w(3, 9, "кто", "kim", "Кто это?", "Bu kim?"),
      w(3, 10, "что", "nima", "Что это?", "Bu nima?"),
    ],
  },
  {
    day: 4,
    week: 1,
    topicUz: "Tanishuv",
    grammarTitleUz: "Ism va kelib chiqishni aytish",
    grammarRuleUz:
      "Меня зовут… (Mening ismim…) · Как вас/тебя зовут? (Ismingiz/isming nima?) · Я из Узбекистана (Men O'zbekistondanman — jumla modeli sifatida).",
    grammarExamples: [
      { ru: "Меня зовут Али.", uz: "Mening ismim Ali." },
      { ru: "Как тебя зовут?", uz: "Sening isming nima?" },
      { ru: "Как вас зовут?", uz: "Sizning ismingiz nima?" },
      { ru: "Я из Узбекистана.", uz: "Men O'zbekistondanman." },
      { ru: "Мой друг — врач.", uz: "Mening do'stim — shifokor." },
    ],
    speakingPromptUz: "O'zingizni tanishtiring: ism, shahar, kasb haqida 5 ta gap ayting.",
    speakingTargetRu: "Привет! Меня зовут Али. Я из Узбекистана. Я студент.",
    words: [
      w(4, 1, "имя", "ism", "Моё имя Али.", "Mening ismim Ali.", "n"),
      w(4, 2, "меня зовут", "mening ismim", "Меня зовут Сара.", "Mening ismim Sara."),
      w(4, 3, "друг", "do'st", "Он мой друг.", "U mening do'stim.", "m"),
      w(4, 4, "студент", "talaba", "Я студент.", "Men talabaman.", "m"),
      w(4, 5, "студентка", "talaba qiz", "Она студентка.", "U talaba qiz.", "f"),
      w(4, 6, "учитель", "o'qituvchi", "Мой папа учитель.", "Mening otam o'qituvchi.", "m"),
      w(4, 7, "врач", "shifokor", "Она хороший врач.", "U yaxshi shifokor.", "m"),
      w(4, 8, "работа", "ish", "Моя работа здесь.", "Mening ishim bu yerda.", "f"),
      w(4, 9, "город", "shahar", "Ташкент — красивый город.", "Toshkent — chiroyli shahar.", "m"),
      w(4, 10, "страна", "mamlakat", "Узбекистан — моя страна.", "O'zbekiston — mening mamlakatim.", "f"),
    ],
  },
  {
    day: 5,
    week: 1,
    topicUz: "Til haqida",
    grammarTitleUz: "1-shaxs fe'l va inkor «не»",
    grammarRuleUz:
      "Я говорю по-русски. Я понимаю. Я знаю. (Verb + «я» shakli). Inkor yasash uchun fe'ldan oldin «не» qo'yiladi: Я не понимаю.",
    grammarExamples: [
      { ru: "Я говорю по-русски.", uz: "Men ruscha gapiraman." },
      { ru: "Я не понимаю.", uz: "Men tushunmayapman." },
      { ru: "Вы говорите по-русски?", uz: "Siz ruscha gapirasizmi?" },
      { ru: "Да, немного.", uz: "Ha, ozgina." },
      { ru: "Я тоже знаю узбекский язык.", uz: "Men ham o'zbek tilini bilaman." },
    ],
    speakingPromptUz: "— Вы говорите по-русски? — Да, немного. Dialogini mashq qiling.",
    speakingTargetRu: "Вы говорите по-русски? Да, я говорю немного.",
    words: [
      w(5, 1, "язык", "til", "Русский язык интересный.", "Rus tili qiziqarli.", "m"),
      w(5, 2, "русский", "ruscha", "Я учу русский язык.", "Men rus tilini o'rganyapman."),
      w(5, 3, "узбекский", "o'zbekcha", "Мой родной язык узбекский.", "Mening ona tilim o'zbekcha."),
      w(5, 4, "английский", "inglizcha", "Он знает английский.", "U inglizchani biladi."),
      w(5, 5, "говорить", "gapirmoq", "Я говорю по-русски.", "Men ruscha gapiraman."),
      w(5, 6, "понимать", "tushunmoq", "Я понимаю вас.", "Men sizni tushunyapman."),
      w(5, 7, "знать", "bilmoq", "Я знаю это слово.", "Men bu so'zni bilaman."),
      w(5, 8, "немного", "ozgina", "Я говорю немного.", "Men ozgina gapiraman."),
      w(5, 9, "очень", "juda", "Очень хорошо!", "Juda yaxshi!"),
      w(5, 10, "тоже", "ham", "Я тоже студент.", "Men ham talabaman."),
    ],
  },
  {
    day: 6,
    week: 1,
    topicUz: "Род (jins) – asosiy qoida",
    grammarTitleUz: "Мужской (m), женский (f), средний (n) род",
    grammarRuleUz:
      "m = undosh bilan tugaydi (стол, дом). f = -а / -я bilan tugaydi (книга, сумка). n = -о / -е bilan tugaydi (окно, слово). Ь bilan tugaganlar yodlanadi: тетрадь (f), дверь (f), учитель (m).",
    grammarExamples: [
      { ru: "стол — он (m)", uz: "stol — undosh (erkak jinsi)" },
      { ru: "книга — она (f)", uz: "kitob — -а tugashi (ayol jinsi)" },
      { ru: "окно — оно (n)", uz: "deraza — -о tugashi (o'rta jins)" },
      { ru: "тетрадь — она (f)", uz: "daftar — -ь (yodlanadi, f)" },
      { ru: "учитель — он (m)", uz: "o'qituvchi — -ь (yodlanadi, m)" },
    ],
    speakingPromptUz: "Xonadagi 10 narsani ko'rsatib род ayting: «стол – он (m)».",
    speakingTargetRu: "Стол — он. Книга — она. Окно — оно.",
    words: [
      w(6, 1, "книга", "kitob", "Это моя книга.", "Bu mening kitobim.", "f"),
      w(6, 2, "ручка", "ruchka", "Где ручка?", "Ruchka qayerda?", "f"),
      w(6, 3, "тетрадь", "daftar", "Тетрадь на столе.", "Daftar stol ustida.", "f"),
      w(6, 4, "сумка", "sumka", "Сумка здесь.", "Sumka bu yerda.", "f"),
      w(6, 5, "телефон", "telefon", "Мой телефон там.", "Mening telefonim u yerda.", "m"),
      w(6, 6, "окно", "deraza", "Окно большое.", "Deraza katta.", "n"),
      w(6, 7, "дверь", "eshik", "Дверь там.", "Eshik u yerda.", "f"),
      w(6, 8, "стул", "stul", "Это стул.", "Bu stul.", "m"),
      w(6, 9, "машина", "mashina", "Новая машина.", "Yangi mashina.", "f"),
      w(6, 10, "слово", "so'z", "Новое слово.", "Yangi so'z.", "n"),
    ],
  },
  {
    day: 7,
    week: 1,
    topicUz: "Test kuni + «Это» va «Где»",
    isTestDay: true,
    testDescriptionUz: "1–6-kun so'zlari (60+ ta) + 5 ta род savoli.",
    grammarTitleUz: "«Это» va «Где» savol modellari",
    grammarRuleUz:
      "Это стол. Это книга. (Bu nima? — Это + ot). Где телефон? Здесь / там. (Qayerda? — Bu yerda / u yerda).",
    grammarExamples: [
      { ru: "Это стол.", uz: "Bu stol." },
      { ru: "Это книга.", uz: "Bu kitob." },
      { ru: "Где телефон?", uz: "Telefon qayerda?" },
      { ru: "Телефон здесь.", uz: "Telefon bu yerda." },
      { ru: "Банк там, а парк здесь.", uz: "Bank u yerda, park esa bu yerda." },
    ],
    speakingPromptUz: "1-hafta dialogini va «Где?» savollarini mashq qiling.",
    speakingTargetRu: "Это книга. Где телефон? Телефон здесь.",
    words: [
      w(7, 1, "вопрос", "savol", "Хороший вопрос.", "Yaxshi savol.", "m"),
      w(7, 2, "ответ", "javob", "Я знаю ответ.", "Men javobni bilaman.", "m"),
      w(7, 3, "здесь", "bu yerda", "Мама здесь.", "Ona bu yerda."),
      w(7, 4, "там", "u yerda", "Метро там.", "Metro u yerda."),
      w(7, 5, "это", "bu", "Это мой дом.", "Bu mening uyim."),
      w(7, 6, "где", "qayerda", "Где сумка?", "Sumka qayerda?"),
      w(7, 7, "какой", "qanday", "Какой это город?", "Bu qanday shahar?"),
      w(7, 8, "и", "va", "Мама и папа.", "Ona va ota."),
      w(7, 9, "но", "lekin", "Я понимаю, но не говорю.", "Tushunaman, lekin gapirmayman."),
      w(7, 10, "или", "yoki", "Чай или кофе?", "Choy yoki qahva?"),
    ],
  },
  // 2-HAFTA
  {
    day: 8,
    week: 2,
    topicUz: "Sonlar 1–10",
    grammarTitleUz: "1 va 2 sonlarining род bilan moslashuvi",
    grammarRuleUz:
      "один (m) / одна (f) / одно (n). Два (m, n) / две (f). Три… десять sonlari jinsga qarab o'zgarmaydi.",
    grammarExamples: [
      { ru: "один стол", uz: "bitta stol (m)" },
      { ru: "одна книга", uz: "bitta kitob (f)" },
      { ru: "одно окно", uz: "bitta deraza (n)" },
      { ru: "две ручки", uz: "ikkita ruchka (f)" },
      { ru: "два стула", uz: "ikkita stul (m)" },
    ],
    speakingPromptUz: "Один стол, одна книга, одно окно. Две ручки, два стула — baland o'qing.",
    speakingTargetRu: "Один стол, одна книга, одно окно. Две ручки, два стула.",
    words: [
      w(8, 1, "один", "1", "Один стол и один стул.", "Bitta stol va bitta stul."),
      w(8, 2, "два", "2", "Два друга.", "Ikkita do'st."),
      w(8, 3, "три", "3", "Три книги.", "Uchta kitob."),
      w(8, 4, "четыре", "4", "Четыре слова.", "To'rtta so'z."),
      w(8, 5, "пять", "5", "Пять минут.", "Beshta daqiqa."),
      w(8, 6, "шесть", "6", "Шесть часов.", "Olti soat."),
      w(8, 7, "семь", "7", "Семь дней.", "Yetti kun."),
      w(8, 8, "восемь", "8", "Восемь уроков.", "Sakkizta dars."),
      w(8, 9, "девять", "9", "Девять вопросов.", "To'qqizta savol."),
      w(8, 10, "десять", "10", "Десять слов.", "O'nta so'z."),
    ],
  },
  {
    day: 9,
    week: 2,
    topicUz: "Katta sonlar va pul",
    grammarTitleUz: "Narx so'rash modeli",
    grammarRuleUz:
      "Сколько стоит…? (Qancha turadi?) · Это стоит… (Bu … turadi). Arzon va qimmat so'zlarini narx baholashda ishlating.",
    grammarExamples: [
      { ru: "Сколько стоит книга?", uz: "Kitob qancha turadi?" },
      { ru: "Это стоит сто рублей.", uz: "Bu yuz rubl turadi." },
      { ru: "Это очень дорого.", uz: "Bu juda qimmat." },
      { ru: "Здесь дёшево.", uz: "Bu yerda arzon." },
      { ru: "У меня есть деньги.", uz: "Menda pul bor." },
    ],
    speakingPromptUz: "«Сколько стоит книга? – 20 000 сум» kabi 10 ta narx ayting.",
    speakingTargetRu: "Сколько стоит книга? Это стоит двадцать тысяч.",
    words: [
      w(9, 1, "двадцать", "20", "Двадцать минут.", "Yigirma daqiqa."),
      w(9, 2, "тридцать", "30", "Тридцать дней.", "O'ttiz kun."),
      w(9, 3, "сто", "100", "Сто слов.", "Yuzta so'z."),
      w(9, 4, "тысяча", "1000", "Одна тысяча.", "Bir ming.", "f"),
      w(9, 5, "сколько", "qancha", "Сколько стоит?", "Qancha turadi?"),
      w(9, 6, "стоит", "turadi", "Сколько это стоит?", "Bu qancha turadi?"),
      w(9, 7, "деньги", "pul", "Где деньги?", "Pul qayerda?", "pl"),
      w(9, 8, "цена", "narx", "Хорошая цена.", "Yaxshi narx.", "f"),
      w(9, 9, "дорого", "qimmat", "Это дорого.", "Bu qimmat."),
      w(9, 10, "дёшево", "arzon", "Это дёшево.", "Bu arzon."),
    ],
  },
  {
    day: 10,
    week: 2,
    topicUz: "Oila",
    grammarTitleUz: "«Менда бор» (У меня есть…) modeli",
    grammarRuleUz:
      "У меня есть брат (Menda aka/uka bor). У тебя есть сестра? (Senda opa/singil bormi?). У него нет… (Unda … yo'q).",
    grammarExamples: [
      { ru: "У меня есть брат.", uz: "Mening akam/ukam bor." },
      { ru: "У тебя есть сестра?", uz: "Opang/singling bormi?" },
      { ru: "Моя семья большая.", uz: "Mening oilam katta." },
      { ru: "Бабушка и дедушка дома.", uz: "Buvi va bobo uyda." },
      { ru: "У него есть сын и дочь.", uz: "Uning o'g'li va qizi bor." },
    ],
    speakingPromptUz: "Oilangiz haqida 6 ta gap ayting: У меня есть… У меня нет…",
    speakingTargetRu: "У меня есть семья: мама, папа, брат и сестра.",
    words: [
      w(10, 1, "брат", "aka/uka", "Мой брат студент.", "Mening akam talaba.", "m"),
      w(10, 2, "сестра", "opa/singil", "У меня есть сестра.", "Mening singlim bor.", "f"),
      w(10, 3, "сын", "o'g'il", "Это мой сын.", "Bu mening o'g'lim.", "m"),
      w(10, 4, "дочь", "qiz farzand", "Её дочь здесь.", "Uning qizi bu yerda.", "f"),
      w(10, 5, "муж", "er", "Её муж врач.", "Uning eri shifokor.", "m"),
      w(10, 6, "жена", "xotin", "Его жена учитель.", "Uning xotini o'qituvchi.", "f"),
      w(10, 7, "бабушка", "buvi", "Моя бабушка добрая.", "Mening buvim mehribon.", "f"),
      w(10, 8, "дедушка", "bobo", "Мой дедушка дома.", "Mening bobom uyda.", "m"),
      w(10, 9, "семья", "oila", "Большая семья.", "Katta oila.", "f"),
      w(10, 10, "родители", "ota-ona", "Мои родители здесь.", "Mening ota-onam bu yerda.", "pl"),
    ],
  },
  {
    day: 11,
    week: 2,
    topicUz: "Egalik olmoshlari",
    grammarTitleUz: "Мой (m), моя (f), моё (n) moslashuvi",
    grammarRuleUz:
      "Egalik olmoshi narsaning jinsiga qarab tanlanadi: мой дом (m), моя книга (f), моё окно (n). Его (uning, erkak), её (uning, ayol), их (ularning) o'zgarmaydi.",
    grammarExamples: [
      { ru: "Это мой брат.", uz: "Bu mening akam." },
      { ru: "Это моя сестра.", uz: "Bu mening singlim." },
      { ru: "Это моё окно.", uz: "Bu mening derazam." },
      { ru: "Где твой телефон?", uz: "Sening telefoning qayerda?" },
      { ru: "Это наш город.", uz: "Bu bizning shahrimiz." },
    ],
    speakingPromptUz: "Это мой брат. Это моя сестра. Это моё окно — o'zgarishlarni ayting.",
    speakingTargetRu: "Это мой брат. Это моя сестра. Это моё окно.",
    words: [
      w(11, 1, "мой", "mening (m)", "Мой стол здесь.", "Mening stolim bu yerda.", "m"),
      w(11, 2, "моя", "mening (f)", "Моя сумка там.", "Mening sumkam u yerda.", "f"),
      w(11, 3, "моё", "mening (n)", "Моё имя Али.", "Mening ismim Ali.", "n"),
      w(11, 4, "твой", "sening", "Это твой друг?", "Bu sening do'stingmi?", "m"),
      w(11, 5, "твоя", "sening (f)", "Где твоя книга?", "Sening kitobing qayerda?", "f"),
      w(11, 6, "наш", "bizning", "Наш дом большой.", "Bizning uyimiz katta.", "m"),
      w(11, 7, "ваш", "sizning", "Ваш вопрос хороший.", "Sizning savolingiz yaxshi.", "m"),
      w(11, 8, "его", "uning (erkak)", "Это его машина.", "Bu uning mashinasi."),
      w(11, 9, "её", "uning (ayol)", "Это её ручка.", "Bu uning ruchkasi."),
      w(11, 10, "их", "ularning", "Это их семья.", "Bu ularning oilasi."),
    ],
  },
  {
    day: 12,
    week: 2,
    topicUz: "Sifatlar (jins bo'yicha)",
    grammarTitleUz: "Sifatlarning rod tugashlari",
    grammarRuleUz:
      "m: -ый/-ой/-ий (новый, большой). f: -ая/-яя (новая, большая). n: -ое/-ее (новое, большое). Ko'plik: -ые/-ие (новые).",
    grammarExamples: [
      { ru: "Это большой дом.", uz: "Bu katta uy (m)." },
      { ru: "Это большая книга.", uz: "Bu katta kitob (f)." },
      { ru: "Это большое окно.", uz: "Bu katta deraza (n)." },
      { ru: "Новый телефон.", uz: "Yangi telefon (m)." },
      { ru: "Красивая страна.", uz: "Chiroyli mamlakat (f)." },
    ],
    speakingPromptUz: "Это большой дом. Это большая книга. Это большое окно — mashq qiling.",
    speakingTargetRu: "Это большой дом. Это большая книга. Это большое окно.",
    words: [
      w(12, 1, "большой", "katta", "Большой город.", "Katta shahar."),
      w(12, 2, "маленький", "kichik", "Маленький кот.", "Kichik mushuk."),
      w(12, 3, "новый", "yangi", "Новый телефон.", "Yangi telefon."),
      w(12, 4, "старый", "eski", "Старый дом.", "Eski uy."),
      w(12, 5, "красивый", "chiroyli", "Красивый парк.", "Chiroyli park."),
      w(12, 6, "добрый", "mehribon", "Добрый учитель.", "Mehribon o'qituvchi."),
      w(12, 7, "умный", "aqlli", "Умный студент.", "Aqlli talaba."),
      w(12, 8, "молодой", "yosh", "Молодой врач.", "Yosh shifokor."),
      w(12, 9, "высокий", "baland", "Высокий стол.", "Baland stol."),
      w(12, 10, "дорогой", "qimmat", "Дорогой телефон.", "Qimmat telefon."),
    ],
  },
  {
    day: 13,
    week: 2,
    topicUz: "Ranglar",
    grammarTitleUz: "«Какой цвет?» va sifat + ot moslashuvi",
    grammarRuleUz:
      "Какой цвет? (Qaysi rang?) Sifat ot jinsiga moslashadi: красный стол (m), красная сумка (f), красное яблоко (n).",
    grammarExamples: [
      { ru: "красный стол", uz: "qizil stol (m)" },
      { ru: "красная сумка", uz: "qizil sumka (f)" },
      { ru: "красное яблоко", uz: "qizil olma (n)" },
      { ru: "белая книга", uz: "oq kitob (f)" },
      { ru: "чёрный кот", uz: "qora mushuk (m)" },
    ],
    speakingPromptUz: "Atrofdagi 10 ta narsani rang bilan ta'riflang.",
    speakingTargetRu: "Красный стол, синяя ручка, белая книга, чёрный телефон.",
    words: [
      w(13, 1, "красный", "qizil", "Красный цвет.", "Qizil rang."),
      w(13, 2, "синий", "ko'k", "Синий телефон.", "Ko'k telefon."),
      w(13, 3, "белый", "oq", "Белый дом.", "Oq uy."),
      w(13, 4, "чёрный", "qora", "Чёрный кот.", "Qora mushuk."),
      w(13, 5, "зелёный", "yashil", "Зелёный парк.", "Yashil park."),
      w(13, 6, "жёлтый", "sariq", "Жёлтый стол.", "Sariq stol."),
      w(13, 7, "серый", "kulrang", "Серый город.", "Kulrang shahar."),
      w(13, 8, "цвет", "rang", "Какой это цвет?", "Bu qaysi rang?", "m"),
      w(13, 9, "яркий", "yorqin", "Яркий цвет.", "Yorqin rang."),
      w(13, 10, "тёмный", "to'q", "Тёмный дом.", "To'q rangli uy."),
    ],
  },
  {
    day: 14,
    week: 2,
    topicUz: "Test kuni + vaqt",
    isTestDay: true,
    testDescriptionUz: "1–13-kun so'zlari (tasodifiy 70 ta) + род + egalik olmoshlari.",
    grammarTitleUz: "Kun va vaqt birliklari",
    grammarRuleUz:
      "Сегодня понедельник (Bugun dushanba). Сейчас вечер (Hozir kechqurun). Vaqt so'zlari bilan bugungi kunni tasvirlang.",
    grammarExamples: [
      { ru: "Сегодня хороший день.", uz: "Bugun yaxshi kun." },
      { ru: "Сейчас утро.", uz: "Hozir ertalab." },
      { ru: "Завтра будет урок.", uz: "Ertaga dars bo'ladi." },
      { ru: "Вчера я работал.", uz: "Kecha men ishladim." },
      { ru: "Один час и десять минут.", uz: "Bir soat va o'n daqiqa." },
    ],
    speakingPromptUz: "2-hafta oila dialogini va vaqt so'zlarini ayting.",
    speakingTargetRu: "Сегодня хороший день. Сейчас утро. У меня есть брат и сестра.",
    words: [
      w(14, 1, "день", "kun", "Добрый день!", "Xayrli kun!", "m"),
      w(14, 2, "ночь", "tun", "Спокойной ночи!", "Xayrli tun!", "f"),
      w(14, 3, "утро", "ertalab", "Доброе утро!", "Xayrli tong!", "n"),
      w(14, 4, "вечер", "kechqurun", "Добрый вечер!", "Xayrli kech!", "m"),
      w(14, 5, "сегодня", "bugun", "Сегодня тепло.", "Bugun iliq."),
      w(14, 6, "завтра", "ertaga", "Завтра я свободен.", "Ertaga men bo'shman."),
      w(14, 7, "вчера", "kecha", "Вчера было холодно.", "Kecha sovuq edi."),
      w(14, 8, "сейчас", "hozir", "Сейчас я дома.", "Hozir men uydaman."),
      w(14, 9, "час", "soat", "Один час.", "Bir soat.", "m"),
      w(14, 10, "минута", "daqiqa", "Пять минут.", "Besh daqiqa.", "f"),
    ],
  },
  // 3-HAFTA
  {
    day: 15,
    week: 3,
    topicUz: "1-спряжение (-ать / -ять)",
    grammarTitleUz: "Hozirgi zamon: 1-tuslanish",
    grammarRuleUz:
      "работать → я работаю · ты работаешь · он/она работает · мы работаем · вы работаете · они работают. Qoida: asos + -ю, -ешь, -ет, -ем, -ете, -ют.",
    grammarExamples: [
      { ru: "Я работаю в банке.", uz: "Men bankda ishlayman." },
      { ru: "Ты читаешь книгу.", uz: "Sen kitob o'qiyapsan." },
      { ru: "Он пишет письмо.", uz: "U xat yozyapti." },
      { ru: "Мы гуляем в парке.", uz: "Biz parkda sayr qilyapmiz." },
      { ru: "Они слушают музыку.", uz: "Ular musiqa tinglashyapti." },
    ],
    speakingPromptUz: "Я читаю. Ты пишешь. Он слушает. Fe'llarni 6 ta shaxsda ayting.",
    speakingTargetRu: "Я работаю, ты работаешь, он работает, мы работаем, вы работаете, они работают.",
    words: [
      w(15, 1, "делать", "qilmoq", "Что ты делаешь?", "Nima qilyapsan?"),
      w(15, 2, "работать", "ishlamoq", "Я работаю здесь.", "Men bu yerda ishlayman."),
      w(15, 3, "читать", "o'qimoq", "Я читаю книгу.", "Men kitob o'qiyapman."),
      w(15, 4, "писать", "yozmoq", "Ты пишешь слово.", "Sen so'z yozyapsan."),
      w(15, 5, "думать", "o'ylamoq", "Я так думаю.", "Men shunday o'ylayman."),
      w(15, 6, "гулять", "sayr qilmoq", "Мы гуляем в парке.", "Biz parkda sayr qilyapmiz."),
      w(15, 7, "отдыхать", "dam olmoq", "Вечером я отдыхаю.", "Kechqurun dam olaman."),
      w(15, 8, "играть", "o'ynamoq", "Дети играют.", "Bolalar o'ynashyapti."),
      w(15, 9, "слушать", "tinglamoq", "Они слушают урок.", "Ular darsni tinglashyapti."),
      w(15, 10, "завтракать", "nonushta qilmoq", "Я завтракаю утром.", "Men ertalab nonushta qilaman."),
    ],
  },
  {
    day: 16,
    week: 3,
    topicUz: "2-спряжение (-ить / -еть)",
    grammarTitleUz: "Hozirgi zamon: 2-tuslanish",
    grammarRuleUz:
      "говорить → я говорю · ты говоришь · он говорит · мы говорим · вы говорите · они говорят. Qoida: -ю/-у, -ишь, -ит, -им, -ите, -ят/-ат.",
    grammarExamples: [
      { ru: "Я смотрю фильм.", uz: "Men film ko'ryapman." },
      { ru: "Мы любим чай.", uz: "Biz choyni yaxshi ko'ramiz." },
      { ru: "Они готовят плов.", uz: "Ular palov tayyorlashyapti." },
      { ru: "Ты учишь русский язык.", uz: "Sen rus tilini o'rganyapsan." },
      { ru: "Он звонит маме.", uz: "U onasiga qo'ng'iroq qilyapti." },
    ],
    speakingPromptUz: "Я смотрю фильм. Мы любим чай. Они готовят плов.",
    speakingTargetRu: "Я смотрю фильм. Мы любим чай. Они готовят плов.",
    words: [
      w(16, 1, "смотреть", "qaramoq", "Я смотрю телевизор.", "Men televizor ko'ryapman."),
      w(16, 2, "любить", "yaxshi ko'rmoq", "Я люблю свою семью.", "Men oilamni yaxshi ko'raman."),
      w(16, 3, "учить", "o'rganmoq", "Мы учим слова.", "Biz so'zlarni o'rganyapmiz."),
      w(16, 4, "видеть", "ko'rmoq", "Я вижу дом.", "Men uyni ko'ryapman."),
      w(16, 5, "спать", "uxlamoq", "Кот спит.", "Mushuk uxlayapti."),
      w(16, 6, "готовить", "tayyorlamoq", "Мама готовит суп.", "Ona sho'rva tayyorlayapti."),
      w(16, 7, "звонить", "qo'ng'iroq qilmoq", "Я звоню другу.", "Do'stimga qo'ng'iroq qilyapman."),
      w(16, 8, "платить", "to'lamoq", "Я плачу картой.", "Karta bilan to'layapman."),
      w(16, 9, "просить", "so'ramoq", "Он просит помочь.", "U yordam so'rayapti."),
      w(16, 10, "ходить", "yurmoq/bormoq", "Я хожу в школу.", "Men maktabga boraman."),
    ],
  },
  {
    day: 17,
    week: 3,
    topicUz: "Noto'g'ri fe'llar + modal",
    grammarTitleUz: "Noto'g'ri fe'llar va modal konstruksiyalar",
    grammarRuleUz:
      "хочу/хочешь/хочет/хотим/хотите/хотят · могу/можешь/может/можем/можете/могут · живу/живёшь/живёт/живём/живёте/живут. Modal + infinitive: Я хочу работать. Мне нужно… Можно?",
    grammarExamples: [
      { ru: "Я хочу работать.", uz: "Men ishlashni xohlayman." },
      { ru: "Ты можешь говорить.", uz: "Sen gapira olasan." },
      { ru: "Я живу в Ташкенте.", uz: "Men Toshkentda yashayman." },
      { ru: "Мне нужно учить слова.", uz: "Menga so'zlarni o'rganish kerak." },
      { ru: "Можно войти?", uz: "Kirish mumkinmi?" },
    ],
    speakingPromptUz: "Я хочу… Я могу… Мне нужно… — har biriga 3 tadan gap tuzing.",
    speakingTargetRu: "Я хочу говорить по-русски. Я могу читать. Мне нужно учить слова.",
    words: [
      w(17, 1, "жить", "yashamoq", "Я живу здесь.", "Men bu yerda yashayman."),
      w(17, 2, "хотеть", "xohlamoq", "Я хочу чай.", "Men choy xohlayman."),
      w(17, 3, "мочь", "qila olmoq", "Я могу помочь.", "Men yordam bera olaman."),
      w(17, 4, "идти", "bormoq (piyoda)", "Я иду домой.", "Men uyga ketyapman."),
      w(17, 5, "ехать", "bormoq (transport)", "Мы едем на такси.", "Biz taksida ketyapmiz."),
      w(17, 6, "есть", "yemoq", "Я ем хлеб.", "Men non yeyapman."),
      w(17, 7, "пить", "ichmoq", "Я пью воду.", "Men suv ichyapman."),
      w(17, 8, "уметь", "uddalamoq", "Я умею писать.", "Men yozishni bilaman."),
      w(17, 9, "нужно", "kerak", "Мне нужно работать.", "Menga ishlash kerak."),
      w(17, 10, "можно", "mumkin", "Можно вопрос?", "Savol berish mumkinmi?"),
    ],
  },
  {
    day: 18,
    week: 3,
    topicUz: "Ovqat 1",
    grammarTitleUz: "Tushum kelishigi (f: -а → -у)",
    grammarRuleUz:
      "Я ем хлеб. Я пью воду. Ayol jinsi (f) -а bilan tugasa, fe'ldan keyin -у ga o'zgaradi: вода → воду, книга → книгу. m va n o'zgarmaydi.",
    grammarExamples: [
      { ru: "Я ем хлеб.", uz: "Men non yeyapman (m, o'zgarmaydi)." },
      { ru: "Я пью воду.", uz: "Men suv ichyapman (вода → воду)." },
      { ru: "Ты читаешь книгу.", uz: "Sen kitob o'qiyapsan (книга → книгу)." },
      { ru: "Он пьёт чай без сахара.", uz: "U shakarsiz choy ichadi." },
      { ru: "Мы едим суп и мясо.", uz: "Biz sho'rva va go'sht yeyapmiz." },
    ],
    speakingPromptUz: "Что ты ешь? Что ты пьёшь? — har kunlik ovqatlanish haqida ayting.",
    speakingTargetRu: "Утром я ем хлеб и пью чай. Днём я пью воду.",
    words: [
      w(18, 1, "хлеб", "non", "Свежий хлеб.", "Yangi non.", "m"),
      w(18, 2, "вода", "suv", "Я пью воду.", "Men suv ichyapman.", "f"),
      w(18, 3, "чай", "choy", "Горячий чай.", "Issiq choy.", "m"),
      w(18, 4, "кофе", "qahva", "Я люблю кофе.", "Men qahvani yaxshi ko'raman.", "m"),
      w(18, 5, "молоко", "sut", "Кот пьёт молоко.", "Mushuk sut ichyapti.", "n"),
      w(18, 6, "мясо", "go'sht", "Мы готовим мясо.", "Biz go'sht tayyorlayapmiz.", "n"),
      w(18, 7, "рыба", "baliq", "Вкусная рыба.", "Mazali baliq.", "f"),
      w(18, 8, "суп", "sho'rva", "Я ем суп.", "Men sho'rva yeyapman.", "m"),
      w(18, 9, "яблоко", "olma", "Красное яблоко.", "Qizil olma.", "n"),
      w(18, 10, "сахар", "shakar", "Чай и сахар.", "Choy va shakar.", "m"),
    ],
  },
  {
    day: 19,
    week: 3,
    topicUz: "Ovqat 2 + restoran",
    grammarTitleUz: "Yoqtirish va xohish modellari",
    grammarRuleUz:
      "Я люблю + ot. Я хочу + ot. Мне нравится + ot/fe'l (Menga … yoqadi). Restoranda buyurtma berishda «Можно меню?» iborasidan foydalaning.",
    grammarExamples: [
      { ru: "Я люблю плов.", uz: "Men palovni yaxshi ko'raman." },
      { ru: "Я хочу салат и плов.", uz: "Men salat va palov xohlayman." },
      { ru: "Мне нравится этот суп.", uz: "Menga bu sho'rva yoqadi." },
      { ru: "Можно меню, пожалуйста?", uz: "Iltimos, menyu mumkinmi?" },
      { ru: "Я очень голодный.", uz: "Men juda ochman." },
    ],
    speakingPromptUz: "Restoranda buyurtma berish dialogini mashq qiling.",
    speakingTargetRu: "Здравствуйте! Можно меню? Я хочу плов и салат. Очень вкусно!",
    words: [
      w(19, 1, "плов", "palov", "Вкусный узбекский плов.", "Mazali o'zbek palovi.", "m"),
      w(19, 2, "овощи", "sabzavotlar", "Свежие овощи.", "Yangi sabzavotlar.", "pl"),
      w(19, 3, "фрукты", "mevalar", "Я люблю фрукты.", "Men mevalarni yaxshi ko'raman.", "pl"),
      w(19, 4, "сыр", "pishloq", "Утром я ем сыр.", "Ertalab pishloq yeyman.", "m"),
      w(19, 5, "яйцо", "tuxum", "Одно яйцо.", "Bitta tuxum.", "n"),
      w(19, 6, "картошка", "kartoshka", "Я готовлю картошку.", "Men kartoshka tayyorlayapman.", "f"),
      w(19, 7, "салат", "salat", "Зелёный салат.", "Yashil salat.", "m"),
      w(19, 8, "вкусный", "mazali", "Плов очень вкусный.", "Palov juda mazali."),
      w(19, 9, "голодный", "och", "Я голодный.", "Men ochman."),
      w(19, 10, "меню", "menyu", "Дайте меню, пожалуйста.", "Iltimos, menyuni bering.", "n"),
    ],
  },
  {
    day: 20,
    week: 3,
    topicUz: "Do'kon",
    grammarTitleUz: "Мне нужен / нужна / нужно + ot",
    grammarRuleUz:
      "Мне нужен (m) / нужна (f) / нужно (n) + ot (Menga … kerak). Я хочу купить + ot (Men … sotib olmoqchiman).",
    grammarExamples: [
      { ru: "Мне нужна сумка.", uz: "Menga sumka kerak (f)." },
      { ru: "Мне нужен телефон.", uz: "Menga telefon kerak (m)." },
      { ru: "Мне нужно окно.", uz: "Menga deraza kerak (n)." },
      { ru: "Я хочу купить одежду.", uz: "Men kiyim sotib olmoqchiman." },
      { ru: "Где касса?", uz: "Kassa qayerda?" },
    ],
    speakingPromptUz: "Мне нужна сумка. Мне нужен телефон. Мне нужно окно — род bilan mashq qiling.",
    speakingTargetRu: "Добрый день! Мне нужна сумка. Сколько она стоит?",
    words: [
      w(20, 1, "магазин", "do'kon", "Я иду в магазин.", "Men do'konga ketyapman.", "m"),
      w(20, 2, "рынок", "bozor", "Рынок рядом.", "Bozor yonida.", "m"),
      w(20, 3, "аптека", "dorixona", "Где аптека?", "Dorixona qayerda?", "f"),
      w(20, 4, "одежда", "kiyim", "Красивая одежда.", "Chiroyli kiyim.", "f"),
      w(20, 5, "продавец", "sotuvchi", "Продавец в магазине.", "Sotuvchi do'konda.", "m"),
      w(20, 6, "касса", "kassa", "Касса там.", "Kassa u yerda.", "f"),
      w(20, 7, "пакет", "paket", "Мне нужен пакет.", "Menga paket kerak.", "m"),
      w(20, 8, "размер", "razmer", "Какой размер?", "Qaysi razmer?", "m"),
      w(20, 9, "скидка", "chegirma", "Сегодня есть скидка.", "Bugun chegirma bor.", "f"),
      w(20, 10, "сдача", "qaytim", "Вот ваша сдача.", "Mana qaytimingiz.", "f"),
    ],
  },
  {
    day: 21,
    week: 3,
    topicUz: "Test kuni + shahar",
    isTestDay: true,
    testDescriptionUz: "1–20-kun so'zlari (tasodifiy 70 ta) + present tense 10 ta gap.",
    grammarTitleUz: "Joy bildiruvchi «в / на + ot (-е)»",
    grammarRuleUz:
      "Joyni aytish uchun: в/на + ot (-е): в школе, в Ташкенте, на вокзале. Я в… / Я живу в… modellari bilan ishlatiladi.",
    grammarExamples: [
      { ru: "Я в школе.", uz: "Men maktabdaman." },
      { ru: "Я живу в Ташкенте.", uz: "Men Toshkentda yashayman." },
      { ru: "Мы на вокзале.", uz: "Biz vokzaldaman." },
      { ru: "Он учится в университете.", uz: "U universitetda o'qiydi." },
      { ru: "Кафе в центре.", uz: "Kafe markazda." },
    ],
    speakingPromptUz: "3-hafta do'kon dialogini va shahar joylarini ayting.",
    speakingTargetRu: "Я живу в Ташкенте. Я иду в центр.",
    words: [
      w(21, 1, "улица", "ko'cha", "Широкая улица.", "Keng ko'cha.", "f"),
      w(21, 2, "школа", "maktab", "Дети в школе.", "Bolalar maktabda.", "f"),
      w(21, 3, "больница", "kasalxona", "Врач в больнице.", "Shifokor kasalxonada.", "f"),
      w(21, 4, "вокзал", "vokzal", "Где вокзал?", "Vokzal qayerda?", "m"),
      w(21, 5, "остановка", "bekat", "Остановка рядом.", "Bekat yonida.", "f"),
      w(21, 6, "гостиница", "mehmonxona", "Мы в гостинице.", "Biz mehmonxonadamiz.", "f"),
      w(21, 7, "аэропорт", "aeroport", "Я еду в аэропорт.", "Aeroportga ketyapman.", "m"),
      w(21, 8, "кафе", "kafe", "Мы сидим в кафе.", "Biz kafeda o'tiribmiz.", "n"),
      w(21, 9, "университет", "universitet", "Университет в центре.", "Universitet markazda.", "m"),
      w(21, 10, "центр", "markaz", "Центр города.", "Shahar markazi.", "m"),
    ],
  },
  // 4-HAFTA
  {
    day: 22,
    week: 4,
    topicUz: "Yo'l so'rash",
    grammarTitleUz: "Yo'nalish va joy so'rash",
    grammarRuleUz:
      "Где…? (Qayerda?) · Как пройти…? (Qanday borsa bo'ladi?) · Прямо, налево, направо (To'g'ri, chapga, o'ngga).",
    grammarExamples: [
      { ru: "Извините, где вокзал?", uz: "Kechirasiz, vokzal qayerda?" },
      { ru: "Как пройти в центр?", uz: "Markazga qanday borsa bo'ladi?" },
      { ru: "Идите прямо, потом налево.", uz: "To'g'riga yuring, keyin chapga." },
      { ru: "Автобус рядом.", uz: "Avtobus yonida." },
      { ru: "Это далеко или близко?", uz: "Bu uzoqmi yoki yaqinmi?" },
    ],
    speakingPromptUz: "Yo'l so'rash va ko'rsatish dialogini mashq qiling.",
    speakingTargetRu: "Извините, где находится вокзал? Идите прямо, потом налево.",
    words: [
      w(22, 1, "налево", "chapga", "Поверните налево.", "Chapga buriling."),
      w(22, 2, "направо", "o'ngga", "Идите направо.", "O'ngga yuring."),
      w(22, 3, "прямо", "to'g'ri", "Идите прямо.", "To'g'riga yuring."),
      w(22, 4, "далеко", "uzoq", "Аэропорт далеко.", "Aeroport uzoqda."),
      w(22, 5, "близко", "yaqin", "Метро близко.", "Metro yaqin."),
      w(22, 6, "рядом", "yonida", "Аптека рядом.", "Dorixona yonida."),
      w(22, 7, "автобус", "avtobus", "Где автобус?", "Avtobus qayerda?", "m"),
      w(22, 8, "такси", "taksi", "Я еду на такси.", "Taksida ketyapman.", "n"),
      w(22, 9, "билет", "chipta", "Мне нужен билет.", "Menga chipta kerak.", "m"),
      w(22, 10, "дорога", "yo'l", "Хорошая дорога.", "Yaxshi yo'l.", "f"),
    ],
  },
  {
    day: 23,
    week: 4,
    topicUz: "Uy",
    grammarTitleUz: "Bor/yo'q (есть / нет) va inkor",
    grammarRuleUz:
      "В комнате есть… (Xonada … bor) / В комнате нет… (Xonada … yo'q). Inkor: Я не работаю. У меня нет…",
    grammarExamples: [
      { ru: "В комнате есть диван.", uz: "Xonada divan bor." },
      { ru: "В комнате нет стола.", uz: "Xonada stol yo'q." },
      { ru: "Кухня большая.", uz: "Oshxona katta." },
      { ru: "У меня нет ключа.", uz: "Menda kalit yo'q." },
      { ru: "В доме есть лифт.", uz: "Uyda lift bor." },
    ],
    speakingPromptUz: "Uyingizni 8 ta gapda tasvirlab bering.",
    speakingTargetRu: "У меня есть большая комната и кухня. В комнате есть кровать и диван.",
    words: [
      w(23, 1, "комната", "xona", "Светлая комната.", "Yorug' xona.", "f"),
      w(23, 2, "кухня", "oshxona", "Мама на кухне.", "Ona oshxonada.", "f"),
      w(23, 3, "кровать", "krovat", "Большая кровать.", "Katta krovat.", "f"),
      w(23, 4, "диван", "divan", "Новый диван.", "Yangi divan.", "m"),
      w(23, 5, "стена", "devor", "Белая стена.", "Oq devor.", "f"),
      w(23, 6, "ванная", "hammom", "Ванная справа.", "Hammom o'ngda.", "f"),
      w(23, 7, "ключ", "kalit", "Где мой ключ?", "Kalitim qayerda?", "m"),
      w(23, 8, "этаж", "qavat", "Пятый этаж.", "Beshinchi qavat.", "m"),
      w(23, 9, "свет", "yorug'lik", "Включи свет.", "Chiroqni yoq.", "m"),
      w(23, 10, "лифт", "lift", "Лифт работает.", "Lift ishlayapti.", "m"),
    ],
  },
  {
    day: 24,
    week: 4,
    topicUz: "Tana va salomatlik",
    grammarTitleUz: "Og'riq va holatni aytish",
    grammarRuleUz:
      "У меня болит голова (Boshim og'riyapti). Мне плохо (Ahvolim yomon). Present tense: болеть (болит — birlik, болят — ko'plik).",
    grammarExamples: [
      { ru: "У меня болит голова.", uz: "Boshim og'riyapti." },
      { ru: "У меня болят глаза.", uz: "Ko'zlarim og'riyapti." },
      { ru: "Мне плохо.", uz: "O'zimni yomon his qilyapman." },
      { ru: "Мне нужно лекарство.", uz: "Menga dori kerak." },
      { ru: "Берегите здоровье!", uz: "Sog'lig'ingizni asrang!" },
    ],
    speakingPromptUz: "Shifokor qabulidagi dialogni mashq qiling.",
    speakingTargetRu: "Здравствуйте, доктор. У меня болит голова. Мне нужно лекарство.",
    words: [
      w(24, 1, "голова", "bosh", "Болит голова.", "Bosh og'riyapti.", "f"),
      w(24, 2, "рука", "qo'l", "Болит рука.", "Qo'l og'riyapti.", "f"),
      w(24, 3, "нога", "oyoq", "Болит нога.", "Oyoq og'riyapti.", "f"),
      w(24, 4, "глаз", "ko'z", "Болит глаз.", "Ko'z og'riyapti.", "m"),
      w(24, 5, "сердце", "yurak", "Здоровое сердце.", "Sog'lom yurak.", "n"),
      w(24, 6, "спина", "bel", "Болит спина.", "Bel og'riyapti.", "f"),
      w(24, 7, "болеть", "og'rimoq", "У меня болит зуб.", "Tishim og'riyapti."),
      w(24, 8, "здоровье", "sog'liq", "Как ваше здоровье?", "Sog'lig'ingiz qalay?", "n"),
      w(24, 9, "лекарство", "dori", "Купить лекарство.", "Dori sotib olmoq.", "n"),
      w(24, 10, "больной", "kasal", "Он больной.", "U kasal."),
    ],
  },
  {
    day: 25,
    week: 4,
    topicUz: "Ob-havo",
    grammarTitleUz: "Shaxssiz gaplar (kim yo'q)",
    grammarRuleUz:
      "Холодно (Sovuq). Жарко (Issiq). Идёт дождь (Yomg'ir yog'yapti). Идёт снег (Qor yog'yapti). Bunday gaplarda ega (kim?) bo'lmaydi.",
    grammarExamples: [
      { ru: "Сегодня тепло.", uz: "Bugun iliq." },
      { ru: "На улице холодно.", uz: "Ko'chada sovuq." },
      { ru: "Идёт дождь.", uz: "Yomg'ir yog'yapti." },
      { ru: "Зимой идёт снег.", uz: "Qishda qor yog'adi." },
      { ru: "Летом очень жарко.", uz: "Yozda juda issiq." },
    ],
    speakingPromptUz: "Какая сегодня погода? — bugungi ob-havoni tasvirlang.",
    speakingTargetRu: "Сегодня хорошая погода. Светит солнце, тепло.",
    words: [
      w(25, 1, "погода", "ob-havo", "Какая погода?", "Ob-havo qanday?", "f"),
      w(25, 2, "солнце", "quyosh", "Яркое солнце.", "Yorqin quyosh.", "n"),
      w(25, 3, "дождь", "yomg'ir", "Идёт сильный дождь.", "Kuchli yomg'ir yog'yapti.", "m"),
      w(25, 4, "снег", "qor", "Белый снег.", "Oq qor.", "m"),
      w(25, 5, "ветер", "shamol", "Холодный ветер.", "Sovuq shamol.", "m"),
      w(25, 6, "холодно", "sovuq", "Зимой холодно.", "Qishda sovuq."),
      w(25, 7, "тепло", "iliq", "Сегодня тепло.", "Bugun iliq."),
      w(25, 8, "жарко", "issiq", "Летом жарко.", "Yozda issiq."),
      w(25, 9, "зима", "qish", "Холодная зима.", "Sovuq qish.", "f"),
      w(25, 10, "лето", "yoz", "Жаркое лето.", "Issiq yoz.", "n"),
    ],
  },
  {
    day: 26,
    week: 4,
    topicUz: "Kun tartibi",
    grammarTitleUz: "So'z tartibi va chastota ravishlari",
    grammarRuleUz:
      "So'z tartibi: Я всегда завтракаю в семь. Chastota ravishlari (всегда, часто, иногда, никогда) odatda fe'ldan oldin keladi.",
    grammarExamples: [
      { ru: "Я всегда завтракаю рано.", uz: "Men doim erta nonushta qilaman." },
      { ru: "Мы часто гуляем в парке.", uz: "Biz tez-tez parkda sayr qilamiz." },
      { ru: "Иногда я пью кофе.", uz: "Ba'zan men qahva ichaman." },
      { ru: "Сначала работа, потом отдых.", uz: "Avval ish, keyin dam." },
      { ru: "Уже поздно.", uz: "Allaqachon kech bo'ldi." },
    ],
    speakingPromptUz: "Kun tartibingizni 10 ta gapda aytib bering.",
    speakingTargetRu: "Сначала я завтракаю, потом я работаю. Вечером я часто читаю.",
    words: [
      w(26, 1, "всегда", "doim", "Я всегда читаю.", "Men doim o'qiyman."),
      w(26, 2, "часто", "tez-tez", "Он часто звонит.", "U tez-tez qo'ng'iroq qiladi."),
      w(26, 3, "иногда", "ba'zan", "Иногда я устаю.", "Ba'zan charchayman."),
      w(26, 4, "никогда", "hech qachon", "Я никогда не опаздываю.", "Men hech qachon kechikmayman."),
      w(26, 5, "потом", "keyin", "Потом я иду домой.", "Keyin uyga boraman."),
      w(26, 6, "сначала", "avval", "Сначала урок.", "Avval dars."),
      w(26, 7, "рано", "erta", "Я встаю рано.", "Men erta turaman."),
      w(26, 8, "поздно", "kech", "Уже поздно.", "Allaqachon kech."),
      w(26, 9, "уже", "allaqachon", "Я уже дома.", "Men allaqachon uydaman."),
      w(26, 10, "ещё", "yana", "Ещё один вопрос.", "Yana bitta savol."),
    ],
  },
  {
    day: 27,
    week: 4,
    topicUz: "Ish va o'qish",
    grammarTitleUz: "-ся qo'shimchali fe'llar",
    grammarRuleUz:
      "-ся fe'llar: Я учусь. Он занимается. Tuslanishi: учусь, учишься, учится, учимся, учитесь, учатся.",
    grammarExamples: [
      { ru: "Я учусь в университете.", uz: "Men universitetda o'qiyman." },
      { ru: "Ты хорошо учишься.", uz: "Sen yaxshi o'qiysan." },
      { ru: "Он занимается русским.", uz: "U rus tili bilan shug'ullanyapti." },
      { ru: "У нас сегодня экзамен.", uz: "Bizda bugun imtihon." },
      { ru: "Я работаю в компании.", uz: "Men kompaniyada ishlayman." },
    ],
    speakingPromptUz: "Я учусь в… Я работаю в… — o'qish va ishingiz haqida gapiring.",
    speakingTargetRu: "Я учусь в университете и работаю в компании.",
    words: [
      w(27, 1, "урок", "dars", "Интересный урок.", "Qiziqarli dars.", "m"),
      w(27, 2, "экзамен", "imtihon", "Трудный экзамен.", "Qiyin imtihon.", "m"),
      w(27, 3, "проект", "loyiha", "Новый проект.", "Yangi loyiha.", "m"),
      w(27, 4, "компьютер", "kompyuter", "Я работаю на компьютере.", "Kompyuterda ishlayman.", "m"),
      w(27, 5, "интернет", "internet", "Быстрый интернет.", "Tez internet.", "m"),
      w(27, 6, "сообщение", "xabar", "Новое сообщение.", "Yangi xabar.", "n"),
      w(27, 7, "встреча", "uchrashuv", "Важная встреча.", "Muhim uchrashuv.", "f"),
      w(27, 8, "компания", "kompaniya", "Большая компания.", "Katta kompaniya.", "f"),
      w(27, 9, "зарплата", "maosh", "Хорошая зарплата.", "Yaxshi maosh.", "f"),
      w(27, 10, "учиться", "o'qimoq (o'quvchi sifatida)", "Я учусь каждый день.", "Har kuni o'qiyman."),
    ],
  },
  {
    day: 28,
    week: 4,
    topicUz: "Test kuni + savol so'zlari",
    isTestDay: true,
    testDescriptionUz: "1–27-kun so'zlari (270 tadan tasodifiy 100 ta).",
    grammarTitleUz: "Savol so'zlari va bog'lovchilar",
    grammarRuleUz:
      "Почему? — Потому что… (Nega? — Chunki…). Когда? (Qachon?), Куда? (Qayerga?), Откуда? (Qayerdan?), Как? (Qanday?).",
    grammarExamples: [
      { ru: "Почему ты учишь русский?", uz: "Nega rus tilini o'rganyapsan?" },
      { ru: "Потому что это интересно.", uz: "Chunki bu qiziqarli." },
      { ru: "Откуда вы?", uz: "Siz qayerdansiz?" },
      { ru: "Куда вы идёте?", uz: "Qayerga ketyapsiz?" },
      { ru: "Мы работаем вместе.", uz: "Biz birga ishlaymiz." },
    ],
    speakingPromptUz: "Savol so'zlari bilan mini-intervyu mashq qiling.",
    speakingTargetRu: "Почему ты учишь русский? Потому что это интересно.",
    words: [
      w(28, 1, "почему", "nega", "Почему вы здесь?", "Nega bu yerdasiz?"),
      w(28, 2, "когда", "qachon", "Когда урок?", "Dars qachon?"),
      w(28, 3, "куда", "qayerga", "Куда ты идёшь?", "Qayerga ketyapsan?"),
      w(28, 4, "откуда", "qayerdan", "Откуда ты?", "Qayerdansan?"),
      w(28, 5, "как", "qanday", "Как это сказать?", "Buni qanday aytish kerak?"),
      w(28, 6, "потому что", "chunki", "Потому что я хочу знать.", "Chunki bilishni xohlayman."),
      w(28, 7, "если", "agar", "Если есть время, приходи.", "Vaqt bo'lsa, kel."),
      w(28, 8, "только", "faqat", "Только сегодня.", "Faqat bugun."),
      w(28, 9, "вместе", "birga", "Мы учимся вместе.", "Biz birga o'qiymiz."),
      w(28, 10, "всё", "hammasi", "Всё понятно.", "Hammasi tushunarli."),
    ],
  },
  {
    day: 29,
    week: 4,
    topicUz: "His-tuyg'u (qisqa sifatlar – род!)",
    grammarTitleUz: "Qisqa sifatlarning jinsga moslashuvi",
    grammarRuleUz:
      "Он рад / Она рада / Оно радо. Он занят / Она занята. Я устал (m) / Я устала (f). Ayol jinsida oxiriga -а qo'shiladi!",
    grammarExamples: [
      { ru: "Он рад, она рада.", uz: "U xursand (m / f)." },
      { ru: "Я занят / Я занята.", uz: "Men bandman (m / f)." },
      { ru: "Я устал / Я устала.", uz: "Men charchadim (m / f)." },
      { ru: "Я готов к уроку.", uz: "Men darsga tayyorman." },
      { ru: "Мне нравится эта книга.", uz: "Menga bu kitob yoqadi." },
    ],
    speakingPromptUz: "Mening kayfiyatim… 6 ta gap, erkak va ayol shaklida ayting.",
    speakingTargetRu: "Я рад. Я не устал. Сейчас я свободен и готов.",
    words: [
      w(29, 1, "рад", "xursand", "Я очень рад!", "Men juda xursandman!"),
      w(29, 2, "устал", "charchagan", "Сегодня я устал.", "Bugun charchadim."),
      w(29, 3, "занят", "band", "Извините, я занят.", "Kechirasiz, men bandman."),
      w(29, 4, "готов", "tayyor", "Завтрак готов.", "Nonushta tayyor."),
      w(29, 5, "свободный", "bo'sh", "Я сегодня свободный.", "Men bugun bo'shman."),
      w(29, 6, "интересный", "qiziqarli", "Интересный вопрос.", "Qiziqarli savol."),
      w(29, 7, "трудный", "qiyin", "Трудный день.", "Qiyin kun."),
      w(29, 8, "важный", "muhim", "Важный урок.", "Muhim dars."),
      w(29, 9, "правда", "haqiqat", "Это правда.", "Bu haqiqat.", "f"),
      w(29, 10, "нравиться", "yoqmoq", "Мне нравится музыка.", "Menga musiqa yoqadi."),
    ],
  },
  {
    day: 30,
    week: 4,
    topicUz: "Yakuniy kun + ko'plik",
    isTestDay: true,
    testDescriptionUz: "Yakuniy imtihon: 300 so'zdan 100 ta tasodifiy + 2 daqiqalik monolog «О себе».",
    grammarTitleUz: "Ko'plik shakli va yakuniy takrorlash",
    grammarRuleUz:
      "Ko'plik (множественное число): m va f uchun -ы/-и (столы, книги); n uchun -а/-я (окна, слова). Takrorlash: род + present tense.",
    grammarExamples: [
      { ru: "стол → столы", uz: "stol → stollar" },
      { ru: "книга → книги", uz: "kitob → kitoblar" },
      { ru: "окно → окна", uz: "deraza → derazalar" },
      { ru: "человек → люди", uz: "inson → odamlar (istisno)" },
      { ru: "Мы помогаем друзьям.", uz: "Biz do'stlarga yordam beramiz." },
    ],
    speakingPromptUz: "2 daqiqalik monolog «О себе» (ism, oila, shahar, ish/o'qish, kun tartibi, nima yoqadi).",
    speakingTargetRu: "Меня зовут Али. Я живу в Ташкенте. У меня есть семья. Я учусь и работаю.",
    words: [
      w(30, 1, "мужчина", "erkak", "Добрый мужчина.", "Mehribon erkak.", "m"),
      w(30, 2, "женщина", "ayol", "Умная женщина.", "Aqlli ayol.", "f"),
      w(30, 3, "ребёнок", "bola", "Маленький ребёнок.", "Kichkina bola.", "m"),
      w(30, 4, "человек", "inson", "Хороший человек.", "Yaxshi inson.", "m"),
      w(30, 5, "люди", "odamlar", "Люди в парке.", "Odamlar parkda.", "pl"),
      w(30, 6, "помогать", "yordam bermoq", "Я помогаю маме.", "Men onamga yordam beraman."),
      w(30, 7, "ждать", "kutmoq", "Я жду автобус.", "Men avtobus kutyapman."),
      w(30, 8, "искать", "izlamoq", "Я ищу ключ.", "Men kalitni izlayapman."),
      w(30, 9, "открывать", "ochmoq", "Я открываю окно.", "Men derazani ochyapman."),
      w(30, 10, "закрывать", "yopmoq", "Я закрываю дверь.", "Men eshikni yopyapman."),
    ],
  },
];

const ALL_WORDS: WordItem[] = DAYS_CURRICULUM.flatMap((d) => d.words);
const WORDS_BY_ID: Record<string, WordItem> = Object.fromEntries(
  ALL_WORDS.map((word) => [word.id, word])
);

// ============================================================================
// STORAGE (LOCALSTORAGE + IN-MEMORY FALLBACK) & HELPERS
// ============================================================================
let memoryStorageFallback: string | null = null;

function safeReadStorage(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return memoryStorageFallback;
  }
}

function safeWriteStorage(val: string): void {
  memoryStorageFallback = val;
  try {
    window.localStorage.setItem(STORAGE_KEY, val);
  } catch {
    // Graceful in-memory fallback when localStorage is unavailable
  }
}

function getTodayDateStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function createInitialProgress(): UserProgress {
  const today = getTodayDateStr();
  return {
    theme: "dark",
    profile: { name: "", city: "Toshkent", role: "talaba" },
    srsCards: {},
    dayScores: {},
    streak: {
      count: 0,
      lastStudyDate: "",
      todayMinutes: 0,
      todayDate: today,
    },
  };
}

function loadUserProgress(): UserProgress {
  const raw = safeReadStorage();
  if (!raw) return createInitialProgress();
  try {
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const base = createInitialProgress();
    const today = getTodayDateStr();
    const streak = parsed.streak || base.streak;
    return {
      theme: parsed.theme === "light" ? "light" : "dark",
      profile: {
        name: parsed.profile?.name || "",
        city: parsed.profile?.city || "Toshkent",
        role: parsed.profile?.role || "talaba",
      },
      srsCards: parsed.srsCards || {},
      dayScores: parsed.dayScores || {},
      streak: {
        count: typeof streak.count === "number" ? streak.count : 0,
        lastStudyDate: streak.lastStudyDate || "",
        todayMinutes: streak.todayDate === today ? streak.todayMinutes || 0 : 0,
        todayDate: today,
      },
    };
  } catch {
    return createInitialProgress();
  }
}

function normalizeRussianInput(text: string): string {
  return text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[\u0301]/g, "")
    .replace(/[.,!?;:"'«»—–-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripStressMarks(text: string): string {
  return text.replace(/[\u0301]/g, "");
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function isSpeakingSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

function speakRussian(text: string, slow = false): void {
  if (!isSpeakingSupported()) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(stripStressMarks(text));
    utter.lang = "ru-RU";
    utter.rate = slow ? 0.65 : 0.85;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore synthesis errors gracefully
  }
}

function isSpeechRecSupported(): boolean {
  if (typeof window === "undefined") return false;
  const wAny = window as unknown as Record<string, unknown>;
  return Boolean(wAny.SpeechRecognition || wAny.webkitSpeechRecognition);
}

interface WordDiffPart {
  word: string;
  status: "matched" | "missing" | "extra";
}

function computeSpeechDiff(target: string, spoken: string): {
  score: number;
  parts: WordDiffPart[];
} {
  const targetTokens = normalizeRussianInput(target).split(" ").filter(Boolean);
  const spokenTokens = normalizeRussianInput(spoken).split(" ").filter(Boolean);
  if (targetTokens.length === 0) return { score: 0, parts: [] };

  const spokenUsed = new Set<number>();
  const parts: WordDiffPart[] = [];
  let matchedCount = 0;

  for (const t of targetTokens) {
    const idx = spokenTokens.findIndex((s, i) => s === t && !spokenUsed.has(i));
    if (idx !== -1) {
      spokenUsed.add(idx);
      matchedCount += 1;
      parts.push({ word: t, status: "matched" });
    } else {
      parts.push({ word: t, status: "missing" });
    }
  }
  spokenTokens.forEach((s, i) => {
    if (!spokenUsed.has(i)) {
      parts.push({ word: s, status: "extra" });
    }
  });

  const score = Math.round((matchedCount / targetTokens.length) * 100);
  return { score, parts };
}

// ============================================================================
// PROGRAMMATIC EXERCISE GENERATORS (7 EXERCISE TYPES)
// ============================================================================
const CONJUGATION_PROMPTS: Array<{
  dayMin: number;
  pronoun: string;
  infinitive: string;
  answer: string;
  uzHint: string;
}> = [
  { dayMin: 5, pronoun: "Я", infinitive: "говорить", answer: "говорю", uzHint: "men gapiraman" },
  { dayMin: 5, pronoun: "Я", infinitive: "понимать", answer: "понимаю", uzHint: "men tushunaman" },
  { dayMin: 15, pronoun: "Я", infinitive: "работать", answer: "работаю", uzHint: "men ishlayman" },
  { dayMin: 15, pronoun: "Ты", infinitive: "работать", answer: "работаешь", uzHint: "sen ishlaysan" },
  { dayMin: 15, pronoun: "Он", infinitive: "работать", answer: "работает", uzHint: "u ishlaydi" },
  { dayMin: 15, pronoun: "Мы", infinitive: "работать", answer: "работаем", uzHint: "biz ishlaymiz" },
  { dayMin: 15, pronoun: "Вы", infinitive: "работать", answer: "работаете", uzHint: "siz ishlaysiz" },
  { dayMin: 15, pronoun: "Они", infinitive: "работать", answer: "работают", uzHint: "ular ishlaydilar" },
  { dayMin: 16, pronoun: "Ты", infinitive: "говорить", answer: "говоришь", uzHint: "sen gapirasan" },
  { dayMin: 16, pronoun: "Она", infinitive: "говорить", answer: "говорит", uzHint: "u gapiradi" },
  { dayMin: 16, pronoun: "Мы", infinitive: "говорить", answer: "говорим", uzHint: "biz gapiramiz" },
  { dayMin: 16, pronoun: "Вы", infinitive: "говорить", answer: "говорите", uzHint: "siz gapirasiz" },
  { dayMin: 16, pronoun: "Они", infinitive: "говорить", answer: "говорят", uzHint: "ular gapirishadi" },
  { dayMin: 17, pronoun: "Я", infinitive: "хотеть", answer: "хочу", uzHint: "men xohlayman" },
  { dayMin: 17, pronoun: "Ты", infinitive: "хотеть", answer: "хочешь", uzHint: "sen xohlaysan" },
  { dayMin: 17, pronoun: "Они", infinitive: "хотеть", answer: "хотят", uzHint: "ular xohlashadi" },
  { dayMin: 17, pronoun: "Я", infinitive: "мочь", answer: "могу", uzHint: "men qila olaman" },
  { dayMin: 17, pronoun: "Мы", infinitive: "мочь", answer: "можем", uzHint: "biz qila olamiz" },
  { dayMin: 17, pronoun: "Я", infinitive: "жить", answer: "живу", uzHint: "men yashayman" },
  { dayMin: 17, pronoun: "Он", infinitive: "жить", answer: "живёт", uzHint: "u yashaydi" },
  { dayMin: 17, pronoun: "Я", infinitive: "есть", answer: "ем", uzHint: "men yeyman" },
  { dayMin: 17, pronoun: "Они", infinitive: "есть", answer: "едят", uzHint: "ular yeyishadi" },
  { dayMin: 17, pronoun: "Я", infinitive: "пить", answer: "пью", uzHint: "men ichaman" },
  { dayMin: 17, pronoun: "Я", infinitive: "идти", answer: "иду", uzHint: "men ketyapman (piyoda)" },
  { dayMin: 17, pronoun: "Мы", infinitive: "ехать", answer: "едем", uzHint: "biz ketyapmiz (transport)" },
];

const AGREEMENT_ITEMS: Array<{
  dayMin: number;
  prompt: string;
  options: string[];
  answer: string;
  explanationUz: string;
}> = [
  { dayMin: 6, prompt: "___ книга", options: ["мой", "моя", "моё"], answer: "моя", explanationUz: "«книга» -а bilan tugaydi → ayol jinsi (f) → моя." },
  { dayMin: 6, prompt: "___ стол", options: ["мой", "моя", "моё"], answer: "мой", explanationUz: "«стол» undosh bilan tugaydi → erkak jinsi (m) → мой." },
  { dayMin: 6, prompt: "___ окно", options: ["мой", "моя", "моё"], answer: "моё", explanationUz: "«окно» -о bilan tugaydi → o'rta jins (n) → моё." },
  { dayMin: 8, prompt: "___ ручка", options: ["один", "одна", "одно"], answer: "одна", explanationUz: "«ручка» (f) bilan «одна» ishlatiladi." },
  { dayMin: 8, prompt: "___ ручки", options: ["два", "две"], answer: "две", explanationUz: "Ayol jinsidagi otlar bilan «две» ishlatiladi." },
  { dayMin: 11, prompt: "___ сестра", options: ["мой", "моя", "моё"], answer: "моя", explanationUz: "«сестра» (f) → моя." },
  { dayMin: 12, prompt: "___ дом", options: ["новый", "новая", "новое"], answer: "новый", explanationUz: "«дом» (m) uchun sifat -ый bilan tugaydi: новый." },
  { dayMin: 12, prompt: "___ сумка", options: ["новый", "новая", "новое"], answer: "новая", explanationUz: "«сумка» (f) uchun sifat -ая bilan tugaydi: новая." },
  { dayMin: 12, prompt: "___ слово", options: ["новый", "новая", "новое"], answer: "новое", explanationUz: "«слово» (n) uchun sifat -ое bilan tugaydi: новое." },
  { dayMin: 13, prompt: "___ яблоко", options: ["красный", "красная", "красное"], answer: "красное", explanationUz: "«яблоко» (n) uchun sifat -ое bilan tugaydi: красное." },
  { dayMin: 20, prompt: "Мне ___ сумка.", options: ["нужен", "нужна", "нужно"], answer: "нужна", explanationUz: "«сумка» (f) → нужна." },
  { dayMin: 20, prompt: "Мне ___ телефон.", options: ["нужен", "нужна", "нужно"], answer: "нужен", explanationUz: "«телефон» (m) → нужен." },
  { dayMin: 29, prompt: "Она ___.", options: ["рад", "рада", "радо"], answer: "рада", explanationUz: "Ayol jinsi (она) uchun qisqa sifat -а oladi: рада." },
];

function buildMcRuUz(word: WordItem, pool: WordItem[], idx: number): ExerciseItem {
  const distractors = shuffleArray(pool.filter((p) => p.id !== word.id))
    .slice(0, 3)
    .map((d) => d.uz);
  return {
    id: `mc_ru_${word.id}_${idx}`,
    type: "mc_ru_uz",
    promptUz: "Ruscha so'zning o'zbekcha tarjimasini toping:",
    promptRu: word.ru,
    audioText: word.ru,
    options: shuffleArray([word.uz, ...distractors]),
    correctAnswer: word.uz,
    explanationUz: `«${word.ru}» — o'zbekchada «${word.uz}» degani.`,
    wordId: word.id,
  };
}

function buildMcUzRu(word: WordItem, pool: WordItem[], idx: number): ExerciseItem {
  const distractors = shuffleArray(pool.filter((p) => p.id !== word.id))
    .slice(0, 3)
    .map((d) => d.ru);
  return {
    id: `mc_uz_${word.id}_${idx}`,
    type: "mc_uz_ru",
    promptUz: `«${word.uz}» so'zining ruscha tarjimasini tanlang:`,
    options: shuffleArray([word.ru, ...distractors]),
    correctAnswer: word.ru,
    explanationUz: `«${word.uz}» rus tilida «${word.ru}» bo'ladi.`,
    wordId: word.id,
  };
}

function buildTypingExercise(word: WordItem, idx: number): ExerciseItem {
  return {
    id: `type_${word.id}_${idx}`,
    type: "typing",
    promptUz: `Rus tilida yozing: «${word.uz}»`,
    audioText: word.ru,
    correctAnswer: word.ru,
    explanationUz: `To'g'ri yozilishi: «${word.ru}» (${word.uz}).`,
    wordId: word.id,
  };
}

function buildDictationExercise(word: WordItem, idx: number): ExerciseItem {
  return {
    id: `dict_${word.id}_${idx}`,
    type: "dictation",
    promptUz: "Audioni eshiting va ruscha so'zni yozing:",
    audioText: word.ru,
    correctAnswer: word.ru,
    explanationUz: `Audio: «${word.ru}» — ${word.uz}.`,
    wordId: word.id,
  };
}

function buildGenderExercise(word: WordItem, idx: number): ExerciseItem {
  const g = word.gender === "f" ? "f" : word.gender === "n" ? "n" : "m";
  const reason =
    g === "m"
      ? "undosh (yoki erkak jinsi -ь) bilan tugagan"
      : g === "f"
      ? "-а / -я (yoki ayol jinsi -ь) bilan tugagan"
      : "-о / -е bilan tugagan";
  return {
    id: `gen_${word.id}_${idx}`,
    type: "gender",
    promptUz: "Ushbu otning jinsini (род) tanlang:",
    promptRu: word.ru,
    audioText: word.ru,
    options: ["m", "f", "n"],
    correctAnswer: g,
    explanationUz: `«${word.ru}» (${word.uz}) — ${g.toUpperCase()} jinsi (${reason}).`,
    wordId: word.id,
  };
}

function buildSentenceBuilder(word: WordItem, idx: number): ExerciseItem {
  const clean = stripStressMarks(word.exampleRu).replace(/[.!?]+$/g, "").trim();
  const tokens = clean.split(/\s+/).filter(Boolean);
  const shuffled = tokens.length > 1 ? shuffleArray(tokens) : tokens;
  return {
    id: `sb_${word.id}_${idx}`,
    type: "sentence_builder",
    promptUz: `So'zlardan to'g'ri ruscha gap tuzing («${word.exampleUz}»):`,
    audioText: word.exampleRu,
    tokens: shuffled,
    correctAnswer: tokens.join(" "),
    explanationUz: `To'g'ri gap: «${word.exampleRu}» — ${word.exampleUz}.`,
    wordId: word.id,
  };
}

function generateGrammarExercises(lesson: DayLesson): ExerciseItem[] {
  const pool = ALL_WORDS.filter((x) => x.day <= Math.max(lesson.day, 2));
  const dayWords = shuffleArray(lesson.words);
  const items: ExerciseItem[] = [];

  // 1. Agreement or Conjugation
  const agPool = AGREEMENT_ITEMS.filter((a) => a.dayMin <= lesson.day);
  const conjPool = CONJUGATION_PROMPTS.filter((c) => c.dayMin <= lesson.day);

  if (lesson.day >= 15 && conjPool.length > 0) {
    const c = conjPool[lesson.day % conjPool.length];
    items.push({
      id: `gram_conj_${lesson.day}`,
      type: "conjugation",
      promptUz: `Fe'lni to'g'ri tuslang (${c.uzHint}):`,
      promptRu: `${c.pronoun} ___ (${c.infinitive})`,
      correctAnswer: c.answer,
      explanationUz: `${c.pronoun} ${c.answer} (${c.infinitive} → ${c.uzHint}).`,
    });
  } else if (agPool.length > 0) {
    const a = agPool[lesson.day % agPool.length];
    items.push({
      id: `gram_ag_${lesson.day}`,
      type: "agreement",
      promptUz: "Mos keluvchi shaklni tanlang:",
      promptRu: a.prompt,
      options: a.options,
      correctAnswer: a.answer,
      explanationUz: a.explanationUz,
    });
  } else {
    items.push(buildMcRuUz(dayWords[0], pool, 1));
  }

  // 2. Gender exercise if noun exists
  const nouns = dayWords.filter(
    (x) => x.gender === "m" || x.gender === "f" || x.gender === "n"
  );
  if (nouns.length > 0) {
    items.push(buildGenderExercise(nouns[0], 2));
  } else {
    items.push(buildMcUzRu(dayWords[1] || dayWords[0], pool, 2));
  }

  // 3. Dictation
  items.push(buildDictationExercise(dayWords[2] || dayWords[0], 3));

  // 4. Sentence builder
  const multiWordExample =
    dayWords.find((x) => x.exampleRu.trim().split(/\s+/).length >= 3) ||
    dayWords[3] ||
    dayWords[0];
  items.push(buildSentenceBuilder(multiWordExample, 4));

  // 5. Typing
  items.push(buildTypingExercise(dayWords[4] || dayWords[0], 5));

  return items;
}

function generateReviewExercises(day: number, srsCards: Record<string, SrsCardState>): ExerciseItem[] {
  if (day <= 1) return [];
  const prevWords = ALL_WORDS.filter((x) => x.day < day);
  // Prioritize due / weak words from previous days
  const now = Date.now();
  const sorted = [...prevWords].sort((a, b) => {
    const sa = srsCards[a.id];
    const sb = srsCards[b.id];
    const aDue = !sa || sa.nextReviewAt <= now ? 0 : 1;
    const bDue = !sb || sb.nextReviewAt <= now ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    const aPrev = a.day === day - 1 ? 0 : 1;
    const bPrev = b.day === day - 1 ? 0 : 1;
    return aPrev - bPrev;
  });

  const selected = sorted.slice(0, 10);
  const exercises: ExerciseItem[] = selected.map((word, idx) =>
    idx % 2 === 0 ? buildMcRuUz(word, prevWords, idx) : buildMcUzRu(word, prevWords, idx)
  );
  // + 3 sentences
  selected.slice(0, 3).forEach((word, idx) => {
    exercises.push(buildSentenceBuilder(word, 100 + idx));
  });
  return exercises;
}

function generateMiniQuizExercises(lesson: DayLesson): ExerciseItem[] {
  if (lesson.isTestDay) {
    const learnedPool = ALL_WORDS.filter((x) => x.day <= lesson.day);
    const targetCount = lesson.day >= 28 ? Math.min(100, learnedPool.length) : Math.min(70, learnedPool.length);
    const picked = shuffleArray(learnedPool).slice(0, targetCount);
    const items: ExerciseItem[] = picked.map((word, i) => {
      if (i % 5 === 4 && (word.gender === "m" || word.gender === "f" || word.gender === "n")) {
        return buildGenderExercise(word, i);
      }
      if (i % 4 === 3) {
        return buildTypingExercise(word, i);
      }
      return i % 2 === 0 ? buildMcRuUz(word, learnedPool, i) : buildMcUzRu(word, learnedPool, i);
    });
    // Add extra grammar/conjugation questions on test days
    const extraConj = CONJUGATION_PROMPTS.filter((c) => c.dayMin <= lesson.day);
    if (lesson.day >= 21 && extraConj.length > 0) {
      shuffleArray(extraConj)
        .slice(0, 5)
        .forEach((c, idx) => {
          items.push({
            id: `test_conj_${lesson.day}_${idx}`,
            type: "conjugation",
            promptUz: `Fe'lni hozirgi zamonda yozing (${c.uzHint}):`,
            promptRu: `${c.pronoun} ___ (${c.infinitive})`,
            correctAnswer: c.answer,
            explanationUz: `${c.pronoun} ${c.answer} (${c.infinitive}).`,
          });
        });
    }
    return items;
  }

  // Standard day: 10 words translation + gender checks
  const pool = ALL_WORDS.filter((x) => x.day <= Math.max(lesson.day, 2));
  return shuffleArray(lesson.words).map((word, idx) => {
    if (idx % 3 === 2 && (word.gender === "m" || word.gender === "f" || word.gender === "n")) {
      return buildGenderExercise(word, idx);
    }
    return idx % 2 === 0 ? buildMcRuUz(word, pool, idx) : buildMcUzRu(word, pool, idx);
  });
}

// ============================================================================
// UI SUBCOMPONENTS
// ============================================================================
function GenderTag({ gender }: { gender?: Gender }) {
  if (!gender) return null;
  const meta: Record<Gender, { label: string; cls: string }> = {
    m: {
      label: "m · erkak",
      cls: "text-sky-700 dark:text-sky-300 border-sky-300/70 dark:border-sky-700/70 bg-sky-50 dark:bg-sky-950/50",
    },
    f: {
      label: "f · ayol",
      cls: "text-rose-700 dark:text-rose-300 border-rose-300/70 dark:border-rose-700/70 bg-rose-50 dark:bg-rose-950/50",
    },
    n: {
      label: "n · o'rta",
      cls: "text-amber-700 dark:text-amber-300 border-amber-300/70 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/50",
    },
    pl: {
      label: "pl · ko'plik",
      cls: "text-emerald-700 dark:text-emerald-300 border-emerald-300/70 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50",
    },
  };
  const info = meta[gender];
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${info.cls}`}
    >
      {info.label}
    </span>
  );
}

function AudioControls({
  text,
  compact = false,
}: {
  text: string;
  compact?: boolean;
}) {
  const supported = isSpeakingSupported();
  if (!supported) {
    return (
      <span className="text-xs text-slate-500 dark:text-slate-400">
        Audio qo'llab-quvvatlanmaydi
      </span>
    );
  }
  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={() => speakRussian(text, false)}
        className="min-h-[44px] px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        aria-label={`Eshitish: ${text}`}
      >
        <Volume2 className="w-4 h-4" />
        {!compact && <span>Eshitish</span>}
      </button>
      <button
        type="button"
        onClick={() => speakRussian(text, true)}
        className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        title="Sekin talaffuz (0.65x)"
      >
        <span>0.65x</span>
      </button>
    </div>
  );
}

function CyrillicHelperBar({
  onInsert,
}: {
  onInsert: (letter: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-2">
      <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
        Qiyin harflar:
      </span>
      {HARD_CYRILLIC_LETTERS.map((ch) => (
        <button
          key={ch}
          type="button"
          onClick={() => onInsert(ch)}
          className="font-cyrillic min-w-[44px] min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 hover:bg-sky-500/20 text-slate-900 dark:text-slate-100 text-lg font-bold transition-colors cursor-pointer"
        >
          {ch}
        </button>
      ))}
    </div>
  );
}

// ============================================================================
// SPEECH RECOGNITION PRONUNCIATION CHECKER
// ============================================================================
function PronunciationChecker({
  targetRu,
  onCompleted,
}: {
  targetRu: string;
  onCompleted?: (score: number) => void;
}) {
  const supported = useMemo(() => isSpeechRecSupported(), []);
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [diffResult, setDiffResult] = useState<{
    score: number;
    parts: WordDiffPart[];
  } | null>(null);
  const recRef = useRef<any>(null);

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop?.();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    setErrorMsg("");
    const wAny = window as unknown as Record<string, any>;
    const SpeechRec = wAny.SpeechRecognition || wAny.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg("Brauzeringiz ovozli tekshiruvni qo'llab-quvvatlamaydi.");
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = "ru-RU";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      recRef.current = rec;
      setListening(true);

      rec.onresult = (event: any) => {
        const spoken = event?.results?.[0]?.[0]?.transcript || "";
        setTranscript(spoken);
        const diff = computeSpeechDiff(targetRu, spoken);
        setDiffResult(diff);
        setListening(false);
        onCompleted?.(diff.score);
      };
      rec.onerror = (event: any) => {
        setListening(false);
        setErrorMsg(
          event?.error === "not-allowed"
            ? "Mikrofonga ruxsat berilmadi. Brauzer sozlamalaridan ruxsat bering."
            : "Ovozni tanib bo'lmadi. Qayta urinib ko'ring."
        );
      };
      rec.onend = () => {
        setListening(false);
      };
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg("Mikrofonni ishga tushirib bo'lmadi.");
    }
  }, [onCompleted, targetRu]);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stop?.();
      } catch {
        // ignore
      }
    };
  }, []);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
          Talaffuzni tekshirish (ru-RU)
        </div>
        {supported ? (
          <button
            type="button"
            onClick={listening ? stopListening : startListening}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              listening
                ? "bg-rose-600 hover:bg-rose-500 text-white"
                : "bg-emerald-600 hover:bg-emerald-500 text-white"
            }`}
          >
            {listening ? (
              <>
                <Square className="w-4 h-4" />
                <span>To'xtatish...</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>Mikrofon bilan o'qish</span>
              </>
            )}
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
            <MicOff className="w-4 h-4" />
            <span>Ovozli tanish brauzerda mavjud emas — baland o'qib mashq qiling.</span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="text-xs text-rose-600 dark:text-rose-400 flex items-center gap-1.5">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {transcript && diffResult && (
        <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-sm">
            <span className="text-slate-600 dark:text-slate-400">
              Siz aytdingiz:{" "}
              <span className="font-cyrillic font-semibold text-slate-900 dark:text-slate-100">
                {transcript}
              </span>
            </span>
            <span
              className={`font-mono-num font-bold ${
                diffResult.score >= 75
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-400"
              }`}
            >
              {diffResult.score}% moslik
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {diffResult.parts.map((part, idx) => (
              <span
                key={`${part.word}_${idx}`}
                className={`font-cyrillic px-2 py-0.5 rounded-md text-sm font-medium border ${
                  part.status === "matched"
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300"
                    : part.status === "missing"
                    ? "bg-rose-500/15 border-rose-500/40 text-rose-700 dark:text-rose-300 line-through"
                    : "bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300"
                }`}
              >
                {part.word}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SINGLE-EXERCISE RUNNER (NEVER SHOWS MORE THAN ONE EXERCISE AT A TIME)
// ============================================================================
function SingleExerciseRunner({
  exercises,
  onRecordWordResult,
  onFinish,
  finishLabel = "Davom etish",
}: {
  exercises: ExerciseItem[];
  onRecordWordResult: (wordId: string, correct: boolean) => void;
  onFinish: (scorePercent: number, correctCount: number, total: number) => void;
  finishLabel?: string;
}) {
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [typedValue, setTypedValue] = useState("");
  const [builtTokens, setBuiltTokens] = useState<string[]>([]);
  const [availableTokens, setAvailableTokens] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{
    isCorrect: boolean;
    messageUz: string;
  } | null>(null);
  const [done, setDone] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const current = exercises[index];

  useEffect(() => {
    setSelectedOption(null);
    setTypedValue("");
    setFeedback(null);
    if (current?.type === "sentence_builder" && current.tokens) {
      setBuiltTokens([]);
      setAvailableTokens([...current.tokens]);
    }
    if (current?.type === "dictation" && current.audioText) {
      speakRussian(current.audioText, false);
    }
  }, [index, current]);

  if (exercises.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
        <p className="text-slate-600 dark:text-slate-300">Mashqlar topilmadi.</p>
        <button
          type="button"
          onClick={() => onFinish(100, 0, 0)}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer"
        >
          {finishLabel}
        </button>
      </div>
    );
  }

  if (done) {
    const percent = Math.round((correctCount / exercises.length) * 100);
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-4">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 mx-auto">
          <Award className="w-7 h-7" />
        </div>
        <h3 className="text-xl font-bold text-slate-900 dark:text-white">
          Natija:{" "}
          <span className="font-mono-num">
            {correctCount}/{exercises.length} ({percent}%)
          </span>
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {percent >= 80
            ? "Ajoyib! Mavzuni 80%+ darajada muvaffaqiyatli o'zlashtirdingiz."
            : "Yaxshi urinish! 80% dan yuqori natija uchun xato qilingan so'zlarni takrorlash tavsiya etiladi."}
        </p>
        <button
          type="button"
          onClick={() => onFinish(percent, correctCount, exercises.length)}
          className="min-h-[48px] w-full sm:w-auto px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <span>{finishLabel}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    );
  }

  const submitAnswer = (userAnswer: string) => {
    if (feedback || !current) return;
    const isCorrect =
      normalizeRussianInput(userAnswer) ===
      normalizeRussianInput(current.correctAnswer);

    if (isCorrect) {
      setCorrectCount((c) => c + 1);
    }
    if (current.wordId) {
      onRecordWordResult(current.wordId, isCorrect);
    }
    setFeedback({
      isCorrect,
      messageUz: current.explanationUz,
    });
  };

  const handleInsertLetter = (ch: string) => {
    if (feedback) return;
    const input = inputRef.current;
    if (!input) {
      setTypedValue((v) => v + ch);
      return;
    }
    const start = input.selectionStart ?? typedValue.length;
    const end = input.selectionEnd ?? typedValue.length;
    const next = typedValue.slice(0, start) + ch + typedValue.slice(end);
    setTypedValue(next);
    setTimeout(() => {
      input.focus();
      input.setSelectionRange(start + ch.length, start + ch.length);
    }, 0);
  };

  const handlePickToken = (tokenIdx: number) => {
    if (feedback) return;
    const token = availableTokens[tokenIdx];
    setBuiltTokens((prev) => [...prev, token]);
    setAvailableTokens((prev) => prev.filter((_, i) => i !== tokenIdx));
  };

  const handleRemoveBuiltToken = (builtIdx: number) => {
    if (feedback) return;
    const token = builtTokens[builtIdx];
    setAvailableTokens((prev) => [...prev, token]);
    setBuiltTokens((prev) => prev.filter((_, i) => i !== builtIdx));
  };

  const handleNext = () => {
    if (index + 1 >= exercises.length) {
      setDone(true);
    } else {
      setIndex((i) => i + 1);
    }
  };

  const progressPct = Math.round(((index + (feedback ? 1 : 0)) / exercises.length) * 100);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      {/* Progress bar */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>
            Mashq <span className="font-mono-num">{index + 1}</span> /{" "}
            <span className="font-mono-num">{exercises.length}</span>
          </span>
          <span className="font-mono-num">
            To'g'ri: {correctCount}
          </span>
        </div>
        <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-sky-500 transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${Math.max(0.03, progressPct / 100)})` }}
          />
        </div>
      </div>

      {/* Prompt */}
      <div className="space-y-3">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          {current.promptUz}
        </p>

        {current.promptRu && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-4">
            <span className="font-cyrillic text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-wide">
              {current.promptRu}
            </span>
            {current.audioText && <AudioControls text={current.audioText} compact />}
          </div>
        )}

        {current.type === "dictation" && current.audioText && (
          <div className="flex items-center gap-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-4">
            <AudioControls text={current.audioText} />
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Eshitganingizni kirill harflarida yozing (ё = е qabul qilinadi)
            </span>
          </div>
        )}
      </div>

      {/* Answer Inputs */}
      {(current.type === "mc_ru_uz" ||
        current.type === "mc_uz_ru" ||
        current.type === "gender" ||
        current.type === "agreement") &&
        current.options && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {current.options.map((opt) => {
              const isSelected = selectedOption === opt;
              const isRightOpt =
                normalizeRussianInput(opt) ===
                normalizeRussianInput(current.correctAnswer);

              let btnCls =
                "border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-sky-500 text-slate-900 dark:text-slate-100";
              if (feedback) {
                if (isRightOpt) {
                  btnCls =
                    "border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
                } else if (isSelected && !feedback.isCorrect) {
                  btnCls =
                    "border-rose-500 bg-rose-500/15 text-rose-700 dark:text-rose-300";
                }
              }

              const displayLabel =
                current.type === "gender"
                  ? opt === "m"
                    ? "m — мужской (erkak)"
                    : opt === "f"
                    ? "f — женский (ayol)"
                    : "n — средний (o'rta)"
                  : opt;

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => {
                    setSelectedOption(opt);
                    submitAnswer(opt);
                  }}
                  className={`min-h-[48px] px-4 py-3 rounded-xl border text-left font-medium transition-colors cursor-pointer ${
                    current.type === "mc_uz_ru" || current.type === "agreement"
                      ? "font-cyrillic text-xl"
                      : "text-base"
                  } ${btnCls}`}
                >
                  {displayLabel}
                </button>
              );
            })}
          </div>
        )}

      {(current.type === "typing" ||
        current.type === "dictation" ||
        current.type === "conjugation") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (typedValue.trim()) submitAnswer(typedValue);
          }}
          className="space-y-3"
        >
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              ref={inputRef}
              type="text"
              value={typedValue}
              disabled={Boolean(feedback)}
              onChange={(e) => setTypedValue(e.target.value)}
              placeholder="Ruscha javobni yozing..."
              className="font-cyrillic flex-1 min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
              autoComplete="off"
              autoCapitalize="none"
            />
            {!feedback && (
              <button
                type="submit"
                disabled={!typedValue.trim()}
                className="min-h-[48px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                Tekshirish
              </button>
            )}
          </div>
          {!feedback && <CyrillicHelperBar onInsert={handleInsertLetter} />}
        </form>
      )}

      {current.type === "sentence_builder" && (
        <div className="space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const raw = e.dataTransfer.getData("text/plain");
              const idx = Number(raw);
              if (!Number.isNaN(idx) && availableTokens[idx] !== undefined) {
                handlePickToken(idx);
              }
            }}
            className="min-h-[60px] p-3 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-wrap gap-2 items-center"
          >
            {builtTokens.length === 0 ? (
              <span className="text-xs text-slate-400">
                So'zlarni tartib bilan bosing yoki bu yerga tortib qo'ying...
              </span>
            ) : (
              builtTokens.map((tok, i) => (
                <button
                  key={`${tok}_${i}`}
                  type="button"
                  disabled={Boolean(feedback)}
                  onClick={() => handleRemoveBuiltToken(i)}
                  className="font-cyrillic min-h-[40px] px-3 py-1.5 rounded-lg bg-sky-600 text-white text-lg font-medium cursor-pointer"
                >
                  {tok}
                </button>
              ))
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {availableTokens.map((tok, i) => (
              <button
                key={`${tok}_avail_${i}`}
                type="button"
                draggable={!feedback}
                onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
                disabled={Boolean(feedback)}
                onClick={() => handlePickToken(i)}
                className="font-cyrillic min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-sky-500 text-slate-900 dark:text-slate-100 text-lg font-medium cursor-pointer"
              >
                {tok}
              </button>
            ))}
          </div>

          {!feedback && (
            <button
              type="button"
              disabled={builtTokens.length === 0}
              onClick={() => submitAnswer(builtTokens.join(" "))}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              Gapni tekshirish
            </button>
          )}
        </div>
      )}

      {/* Instant Feedback */}
      {feedback && (
        <div
          className={`rounded-xl border p-4 space-y-3 ${
            feedback.isCorrect
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : "border-rose-500/40 bg-rose-500/10 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.isCorrect ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 text-sm">
              <div className="font-bold">
                {feedback.isCorrect ? "To'g'ri!" : "Xato"}
              </div>
              <p>{feedback.messageUz}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[44px] w-full sm:w-auto px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{index + 1 >= exercises.length ? "Natijani ko'rish" : "Keyingi savol"}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// DAILY READING CARD (LONGER PASSAGE PER DAY)
// ============================================================================
function DailyReadingCard({ day }: { day: number }) {
  const reading = DAILY_READINGS[day];
  const [showUz, setShowUz] = useState(false);

  useEffect(() => {
    setShowUz(false);
  }, [day]);

  if (!reading) return null;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-sky-600 dark:text-sky-400">
            Kunlik o'qish matni · {day}-kun
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {reading.titleUz}
          </h2>
        </div>
        <AudioControls text={reading.ru} />
      </div>

      <p className="font-cyrillic text-xl sm:text-[22px] leading-relaxed text-slate-900 dark:text-slate-100 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-4">
        {reading.ru}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setShowUz((v) => !v)}
          className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        >
          {showUz ? "O'zbekcha tarjimani yashirish" : "O'zbekcha tarjimani ko'rish"}
        </button>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Matnni baland ovozda o'qing va talaffuzni tekshiring
        </span>
      </div>

      {showUz && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-500/5 p-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
          {reading.uz}
        </div>
      )}

      <PronunciationChecker targetRu={reading.ru} />
    </div>
  );
}

// ============================================================================
// DAY 30 MONOLOGUE WORKSPACE ("О себе" — 2 MIN TIMER)
// ============================================================================
function Day30MonologueStudio({ profile }: { profile: UserProfile }) {
  const [secondsLeft, setSecondsLeft] = useState(120);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const sampleMonologue = `Меня зовут ${profile.name || "Али"}. Я живу в городе ${
    profile.city || "Ташкент"
  }. Я ${profile.role || "студент"}. У меня есть семья: мама, папа, брат и сестра. Утром я всегда завтракаю и учу русский язык. Мне нравится читать книги и гулять в парке.`;

  return (
    <div className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-bold text-slate-900 dark:text-white">
            2 daqiqalik yakuniy monolog: «О себе»
          </h4>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Quyidagi 6 band bo'yicha rus tilida to'xtamasdan gapiring
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono-num text-2xl font-bold text-sky-600 dark:text-sky-400 px-3 py-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
            {mins}:{secs}
          </span>
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {running ? <Square className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{running ? "To'xtatish" : "Taymer"}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSecondsLeft(120);
            }}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm cursor-pointer"
            aria-label="Taymerni qayta o'rnatish"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-slate-700 dark:text-slate-300">
        {[
          "1. Ism (Меня зовут…)",
          "2. Shahar (Я живу в…)",
          "3. Oila (У меня есть…)",
          "4. Ish/O'qish (Я учусь / работаю)",
          "5. Kun tartibi (Сначала… потом…)",
          "6. Nima yoqadi (Мне нравится…)",
        ].map((item) => (
          <div
            key={item}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            {item}
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Namuna matn:
          </span>
          <AudioControls text={sampleMonologue} compact />
        </div>
        <p className="font-cyrillic text-lg leading-relaxed text-slate-900 dark:text-slate-100">
          {sampleMonologue}
        </p>
      </div>

      <PronunciationChecker targetRu={sampleMonologue} />
    </div>
  );
}

// ============================================================================
// MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadUserProgress());
  const [activeTab, setActiveTab] = useState<NavTab>("home");
  const [activeDay, setActiveDay] = useState<number | null>(null);
  const [lessonStep, setLessonStep] = useState<LessonStep>(0);
  const [softLockDismissed, setSoftLockDismissed] = useState(false);

  // Sync auth state (Bearer token stored strictly in React memory)
  const [syncToken, setSyncToken] = useState<string | null>(null);
  const [syncUsername, setSyncUsername] = useState<string | null>(null);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string>("");

  // Save progress to localStorage / fallback whenever changed
  useEffect(() => {
    safeWriteStorage(JSON.stringify(progress));
  }, [progress]);

  // Apply Dark/Light theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (progress.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [progress.theme]);

  // Track active study minutes toward 60-min daily goal
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (activeDay !== null || activeTab === "reviews" || activeTab === "tutor") {
        const today = getTodayDateStr();
        setProgress((prev) => {
          const prevMin =
            prev.streak.todayDate === today ? prev.streak.todayMinutes : 0;
          return {
            ...prev,
            streak: {
              ...prev.streak,
              todayDate: today,
              todayMinutes: prevMin + 1,
            },
          };
        });
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [activeDay, activeTab]);

  // Update streak + SRS card on any answered word
  const recordWordResult = useCallback((wordId: string, isCorrect: boolean) => {
    const now = Date.now();
    const today = getTodayDateStr();

    setProgress((prev) => {
      const existing = prev.srsCards[wordId] || {
        box: 1 as const,
        nextReviewAt: now,
        misses: 0,
        correctCount: 0,
      };
      const nextBox: 1 | 2 | 3 | 4 | 5 = isCorrect
        ? (Math.min(5, existing.box + 1) as 1 | 2 | 3 | 4 | 5)
        : 1;
      const intervalMs = LEITNER_INTERVAL_DAYS[nextBox] * 24 * 60 * 60 * 1000;

      // Streak calculation
      let nextStreakCount = prev.streak.count;
      if (prev.streak.lastStudyDate !== today) {
        const yesterday = new Date(Date.now() - 86_400_000)
          .toISOString()
          .slice(0, 10);
        nextStreakCount =
          prev.streak.lastStudyDate === yesterday ? prev.streak.count + 1 : 1;
      }

      return {
        ...prev,
        srsCards: {
          ...prev.srsCards,
          [wordId]: {
            box: nextBox,
            nextReviewAt: now + intervalMs,
            misses: existing.misses + (isCorrect ? 0 : 1),
            correctCount: existing.correctCount + (isCorrect ? 1 : 0),
            lastReviewedAt: now,
          },
        },
        streak: {
          ...prev.streak,
          count: nextStreakCount,
          lastStudyDate: today,
        },
      };
    });
  }, []);

  const markWordLearned = useCallback((wordId: string) => {
    const now = Date.now();
    setProgress((prev) => {
      if (prev.srsCards[wordId]) return prev;
      return {
        ...prev,
        srsCards: {
          ...prev.srsCards,
          [wordId]: {
            box: 1,
            nextReviewAt: now + LEITNER_INTERVAL_DAYS[1] * 86_400_000,
            misses: 0,
            correctCount: 1,
            lastReviewedAt: now,
          },
        },
      };
    });
  }, []);

  const completeLessonStep = useCallback((day: number, step: LessonStep) => {
    setProgress((prev) => {
      const cur = prev.dayScores[day] || { bestScore: 0, completedSteps: [] };
      const steps = cur.completedSteps.includes(step)
        ? cur.completedSteps
        : [...cur.completedSteps, step];
      return {
        ...prev,
        dayScores: {
          ...prev.dayScores,
          [day]: { ...cur, completedSteps: steps },
        },
      };
    });
  }, []);

  const saveDayQuizScore = useCallback((day: number, scorePercent: number) => {
    const today = getTodayDateStr();
    setProgress((prev) => {
      const cur = prev.dayScores[day] || { bestScore: 0, completedSteps: [] };
      const steps = cur.completedSteps.includes(4)
        ? cur.completedSteps
        : [...cur.completedSteps, 4];
      const yesterday = new Date(Date.now() - 86_400_000)
        .toISOString()
        .slice(0, 10);
      const nextStreak =
        prev.streak.lastStudyDate === today
          ? prev.streak.count
          : prev.streak.lastStudyDate === yesterday
          ? prev.streak.count + 1
          : 1;

      return {
        ...prev,
        dayScores: {
          ...prev.dayScores,
          [day]: {
            bestScore: Math.max(cur.bestScore, scorePercent),
            completedSteps: steps,
            lastAttemptAt: Date.now(),
          },
        },
        streak: {
          ...prev.streak,
          count: nextStreak,
          lastStudyDate: today,
        },
      };
    });
  }, []);

  // Derived metrics
  const stats = useMemo(() => {
    let mastered = 0;
    let learning = 0;
    const now = Date.now();
    const dueIds: string[] = [];

    for (const word of ALL_WORDS) {
      const card = progress.srsCards[word.id];
      if (!card) continue;
      if (card.box >= 4) mastered += 1;
      else learning += 1;
      if (card.nextReviewAt <= now) {
        dueIds.push(word.id);
      }
    }
    const newCount = ALL_WORDS.length - mastered - learning;
    const learnedCount = mastered + learning;
    const weakWords = ALL_WORDS.filter(
      (word) => (progress.srsCards[word.id]?.misses || 0) > 0
    ).sort(
      (a, b) =>
        (progress.srsCards[b.id]?.misses || 0) -
        (progress.srsCards[a.id]?.misses || 0)
    );

    const recommendedDay =
      DAYS_CURRICULUM.find(
        (d) => (progress.dayScores[d.day]?.bestScore || 0) < 80
      )?.day || 30;

    return {
      mastered,
      learning,
      newCount,
      learnedCount,
      dueIds,
      weakWords,
      recommendedDay,
    };
  }, [progress.srsCards, progress.dayScores]);

  const openDay = useCallback((dayNum: number) => {
    setActiveDay(dayNum);
    setLessonStep(0);
    setSoftLockDismissed(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  // ============================================================================
  // LESSON VIEW (5 STEPS)
  // ============================================================================
  const activeLesson = useMemo(
    () => DAYS_CURRICULUM.find((d) => d.day === activeDay) || null,
    [activeDay]
  );

  const reviewExercises = useMemo(
    () =>
      activeLesson
        ? generateReviewExercises(activeLesson.day, progress.srsCards)
        : [],
    [activeLesson] // stable per lesson open
  );

  const grammarExercises = useMemo(
    () => (activeLesson ? generateGrammarExercises(activeLesson) : []),
    [activeLesson]
  );

  const quizExercises = useMemo(
    () => (activeLesson ? generateMiniQuizExercises(activeLesson) : []),
    [activeLesson]
  );

  const [wordCardIdx, setWordCardIdx] = useState(0);
  useEffect(() => {
    setWordCardIdx(0);
  }, [activeDay, lessonStep]);

  const renderLessonView = () => {
    if (!activeLesson) return null;
    const prevDayScore =
      activeLesson.day > 1
        ? progress.dayScores[activeLesson.day - 1]?.bestScore || 0
        : 100;
    const showSoftLockWarning =
      activeLesson.day > 1 && prevDayScore < 80 && !softLockDismissed;

    const stepLabels = [
      "1. Takrorlash",
      "2. Yangi so'zlar",
      "3. Grammatika",
      "4. O'qish va gapirish",
      activeLesson.isTestDay ? "5. Haftalik test" : "5. Mini-test",
    ];
    const currentNewWord = activeLesson.words[wordCardIdx];
    const weeklyScenarioForDay =
      activeLesson.week === 1
        ? WEEKLY_DIALOGS.tanishuv
        : activeLesson.week === 2
        ? WEEKLY_DIALOGS.oila
        : activeLesson.week === 3
        ? WEEKLY_DIALOGS.dokon
        : WEEKLY_DIALOGS.yol;

    return (
      <div className="space-y-5">
        {/* Top Back + Day Title */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setActiveDay(null)}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kurs xaritasi</span>
          </button>

          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {activeLesson.week}-hafta ·{" "}
              {activeLesson.isTestDay ? "Test kuni" : "Kunlik dars"}
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {activeLesson.day}-kun: {activeLesson.topicUz}
            </h1>
          </div>
        </div>

        {/* Soft-Lock Warning if previous day < 80% */}
        {showSoftLockWarning && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              <div className="space-y-1 text-sm">
                <div className="font-bold text-amber-800 dark:text-amber-200">
                  {activeLesson.day - 1}-kun natijasi 80% dan past ({prevDayScore}%)
                </div>
                <p className="text-amber-700 dark:text-amber-300 text-xs">
                  Mustahkam o'zlashtirish uchun avval {activeLesson.day - 1}-kunni takrorlash tavsiya etiladi, lekin xohlasangiz davom etishingiz mumkin.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openDay(activeLesson.day - 1)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Oldingi kunni takrorlash
              </button>
              <button
                type="button"
                onClick={() => setSoftLockDismissed(true)}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Davom etish
              </button>
            </div>
          </div>
        )}

        {/* 5-Step Progress Strip */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-3">
          <div className="grid grid-cols-5 gap-1.5">
            {stepLabels.map((lbl, idx) => {
              const s = idx as LessonStep;
              const isActive = lessonStep === s;
              const isDone =
                progress.dayScores[activeLesson.day]?.completedSteps.includes(s);
              return (
                <button
                  key={lbl}
                  type="button"
                  onClick={() => setLessonStep(s)}
                  className={`min-h-[44px] px-2 py-2 rounded-xl text-xs font-medium text-center transition-colors cursor-pointer truncate ${
                    isActive
                      ? "bg-sky-600 text-white"
                      : isDone
                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                  }`}
                  title={lbl}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-transform duration-200 origin-left"
              style={{ transform: `scaleX(${(lessonStep + 1) / 5})` }}
            />
          </div>
        </div>

        {/* STEP 0: REVIEW */}
        {lessonStep === 0 && (
          <div className="space-y-4">
            {activeLesson.day === 1 ? (
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-sky-500/15 text-sky-500 flex items-center justify-center mx-auto">
                  <BookOpen className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  1-kun: Xush kelibsiz!
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                  Bugun kursning birinchi kuni bo'lgani uchun kechagi takrorlanadigan so'zlar hali yo'q. To'g'ridan-to'g'ri yangi so'zlarga o'ting!
                </p>
                <button
                  type="button"
                  onClick={() => {
                    completeLessonStep(1, 0);
                    setLessonStep(1);
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <span>Yangi so'zlarga o'tish</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-sm text-slate-600 dark:text-slate-300">
                  Kechagi va oldingi kunlardan 10 ta so'z + 3 ta gapni takrorlang:
                </div>
                <SingleExerciseRunner
                  exercises={reviewExercises}
                  onRecordWordResult={recordWordResult}
                  finishLabel="Yangi so'zlarga o'tish"
                  onFinish={() => {
                    completeLessonStep(activeLesson.day, 0);
                    setLessonStep(1);
                  }}
                />
              </div>
            )}
          </div>
        )}

        {/* STEP 1: NEW WORDS (10 CARDS) */}
        {lessonStep === 1 && currentNewWord && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Yangi so'z <span className="font-mono-num">{wordCardIdx + 1}</span> /{" "}
                  <span className="font-mono-num">{activeLesson.words.length}</span>
                </span>
                <GenderTag gender={currentNewWord.gender} />
              </div>

              <div className="text-center py-4 space-y-3">
                <div className="font-cyrillic text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tracking-wide">
                  {currentNewWord.ru}
                </div>
                <div className="text-xl font-semibold text-sky-600 dark:text-sky-400">
                  {currentNewWord.uz}
                </div>
                <div className="pt-2 flex justify-center">
                  <AudioControls text={currentNewWord.ru} />
                </div>
              </div>

              <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-cyrillic text-lg font-medium text-slate-900 dark:text-white">
                    {currentNewWord.exampleRu}
                  </div>
                  <div className="text-sm text-slate-600 dark:text-slate-300">
                    {currentNewWord.exampleUz}
                  </div>
                </div>
                <AudioControls text={currentNewWord.exampleRu} compact />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={wordCardIdx === 0}
                  onClick={() => setWordCardIdx((i) => Math.max(0, i - 1))}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-40 text-sm font-medium cursor-pointer"
                >
                  ← Oldingi
                </button>

                {wordCardIdx + 1 < activeLesson.words.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      markWordLearned(currentNewWord.id);
                      setWordCardIdx((i) => i + 1);
                    }}
                    className="min-h-[48px] px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Keyingi so'z</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      activeLesson.words.forEach((wd) => markWordLearned(wd.id));
                      completeLessonStep(activeLesson.day, 1);
                      setLessonStep(2);
                    }}
                    className="min-h-[48px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <span>Grammatikaga o'tish</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Quick word index */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {activeLesson.words.map((wd, idx) => (
                <button
                  key={wd.id}
                  type="button"
                  onClick={() => setWordCardIdx(idx)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    idx === wordCardIdx
                      ? "border-sky-500 bg-sky-500/15"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
                  }`}
                >
                  <div className="font-cyrillic text-base font-bold text-slate-900 dark:text-white truncate">
                    {wd.ru}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {wd.uz}
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* STEP 2: GRAMMAR */}
        {lessonStep === 2 && (
          <div className="space-y-5">

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {activeLesson.grammarTitleUz}
              </h2>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {activeLesson.grammarRuleUz}
              </p>

              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  5 ta misol (bosib eshiting):
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeLesson.grammarExamples.map((ex, i) => (
                    <div
                      key={i}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 p-3 flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="font-cyrillic text-lg font-bold text-slate-900 dark:text-white">
                          {ex.ru}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {ex.uz}
                        </div>
                      </div>
                      <AudioControls text={ex.ru} compact />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                5 ta amaliy mashq:
              </h3>
              <SingleExerciseRunner
                exercises={grammarExercises}
                onRecordWordResult={recordWordResult}
                finishLabel="Gapirish mashqiga o'tish"
                onFinish={() => {
                  completeLessonStep(activeLesson.day, 2);
                  setLessonStep(3);
                }}
              />
            </div>
          </div>
        )}

        {/* STEP 3: DAILY READING TEXT + SPEAKING */}
        {lessonStep === 3 && (
          <div className="space-y-5">
            <DailyReadingCard day={activeLesson.day} />

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Gapirish amaliyoti (Speaking)
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {activeLesson.speakingPromptUz}
              </p>

              <div className="rounded-xl bg-slate-100 dark:bg-slate-800/80 p-4 flex flex-wrap items-center justify-between gap-3">
                <span className="font-cyrillic text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                  {activeLesson.speakingTargetRu}
                </span>
                <AudioControls text={activeLesson.speakingTargetRu} />
              </div>

              <PronunciationChecker targetRu={activeLesson.speakingTargetRu} />
            </div>

            {activeLesson.day === 30 && (
              <Day30MonologueStudio profile={progress.profile} />
            )}

            {/* Weekly Dialog Preview */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {weeklyScenarioForDay.titleUz} — namuna dialog
              </h3>
              <div className="space-y-2">
                {weeklyScenarioForDay.lines.map((line, i) => (
                  <div
                    key={i}
                    className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-cyrillic text-lg font-semibold text-slate-900 dark:text-white">
                        {line.speaker}: {line.ru}
                      </div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">
                        {line.uz}
                      </div>
                    </div>
                    <AudioControls text={line.ru} compact />
                  </div>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                completeLessonStep(activeLesson.day, 3);
                setLessonStep(4);
              }}
              className="min-h-[48px] w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {activeLesson.isTestDay ? "Haftalik testni boshlash" : "Mini-testni boshlash"}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* STEP 4: MINI-QUIZ / WEEKLY TEST */}
        {lessonStep === 4 && (
          <div className="space-y-3">
            {activeLesson.isTestDay && (
              <div className="rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-800 dark:text-sky-200">
                <strong>{activeLesson.day}-kun testi:</strong>{" "}
                {activeLesson.testDescriptionUz}
              </div>
            )}
            <SingleExerciseRunner
              exercises={quizExercises}
              onRecordWordResult={recordWordResult}
              finishLabel="Darsni yakunlash va xaritaga qaytish"
              onFinish={(scorePercent) => {
                saveDayQuizScore(activeLesson.day, scorePercent);
                setActiveDay(null);
              }}
            />
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // HOME VIEW (DASHBOARD + 4-WEEK 30-DAY COURSE PATH)
  // ============================================================================
  const [editingProfile, setEditingProfile] = useState(false);

  const renderHomeView = () => {
    const goalPct = Math.min(
      100,
      Math.round((progress.streak.todayMinutes / DAILY_GOAL_MINUTES) * 100)
    );
    const totalPct = Math.round((stats.learnedCount / 300) * 100);
    const ringCircumference = 2 * Math.PI * 36;
    const ringOffset = ringCircumference * (1 - stats.learnedCount / 300);

    return (
      <div className="space-y-6">
        {/* Top Hero Metrics Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Today's Lesson Primary Anchor */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-sky-600 dark:text-sky-400">
                  Tavsiya etilgan bugungi dars · {stats.recommendedDay}-kun
                </div>
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white text-balance">
                  {DAYS_CURRICULUM[stats.recommendedDay - 1].topicUz}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  5 bosqich: Takrorlash · 10 yangi so'z · Grammatika · Gapirish · Test
                </p>
              </div>

              {/* 300-word Progress Ring */}
              <div className="flex items-center gap-3">
                <div className="relative w-20 h-20 flex items-center justify-center">
                  <svg className="w-20 h-20 -rotate-90" viewBox="0 0 88 88">
                    <circle
                      cx="44"
                      cy="44"
                      r="36"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      className="text-slate-200 dark:text-slate-800"
                    />
                    <circle
                      cx="44"
                      cy="44"
                      r="36"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="text-sky-500 transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute text-center">
                    <div className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                      {totalPct}%
                    </div>
                  </div>
                </div>
                <div className="text-xs space-y-0.5">
                  <div className="font-mono-num font-bold text-base text-slate-900 dark:text-white">
                    {stats.learnedCount} / 300
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">so'z o'rganildi</div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => openDay(stats.recommendedDay)}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4" />
                <span>{stats.recommendedDay}-kun darsini boshlash</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("reviews")}
                className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
              >
                <Layers className="w-4 h-4 text-sky-500" />
                <span>
                  Bugungi takrorlash (
                  <span className="font-mono-num font-bold">{stats.dueIds.length}</span>)
                </span>
              </button>
            </div>
          </div>

          {/* Streak + Daily 60-min Goal + Optional Profile */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Flame className="w-4 h-4 text-amber-500" />
                  <span>Seriya (Streak)</span>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white mt-1">
                  {progress.streak.count} kun
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <Calendar className="w-4 h-4 text-sky-500" />
                  <span>Kunlik maqsad</span>
                </div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white mt-1">
                  {progress.streak.todayMinutes}/{DAILY_GOAL_MINUTES}m
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-transform origin-left"
                  style={{ transform: `scaleX(${Math.max(0.02, goalPct / 100)})` }}
                />
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
              {!editingProfile ? (
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                    <User className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate">
                      {progress.profile.name
                        ? `${progress.profile.name} · ${progress.profile.city}`
                        : "Profil: Ism va shahar kiritilmagan"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingProfile(true)}
                    className="text-sky-600 dark:text-sky-400 font-semibold whitespace-nowrap cursor-pointer"
                  >
                    Tahrirlash
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-1.5">
                    <input
                      type="text"
                      value={progress.profile.name}
                      onChange={(e) =>
                        setProgress((p) => ({
                          ...p,
                          profile: { ...p.profile, name: e.target.value },
                        }))
                      }
                      placeholder="Ismingiz"
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      value={progress.profile.city}
                      onChange={(e) =>
                        setProgress((p) => ({
                          ...p,
                          profile: { ...p.profile, city: e.target.value },
                        }))
                      }
                      placeholder="Shahar"
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                    <input
                      type="text"
                      value={progress.profile.role}
                      onChange={(e) =>
                        setProgress((p) => ({
                          ...p,
                          profile: { ...p.profile, role: e.target.value },
                        }))
                      }
                      placeholder="Kasb"
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingProfile(false)}
                    className="w-full py-1.5 rounded-lg bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Saqlash
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* 4 Weeks · 30 Day Course Path */}
        <div className="space-y-6">
          {([1, 2, 3, 4] as const).map((weekNum) => {
            const weekDays = DAYS_CURRICULUM.filter((d) => d.week === weekNum);
            return (
              <section key={weekNum} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    {WEEK_TITLES[weekNum]}
                  </h2>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {weekDays.length} kun ·{" "}
                    <span className="font-mono-num">{weekDays.length * 10}</span> so'z
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {weekDays.map((d) => {
                    const score = progress.dayScores[d.day]?.bestScore;
                    const passed = typeof score === "number" && score >= 80;
                    const prevScore =
                      d.day > 1 ? progress.dayScores[d.day - 1]?.bestScore || 0 : 100;
                    const hasSoftWarning = d.day > 1 && prevScore < 80;

                    return (
                      <button
                        key={d.day}
                        type="button"
                        onClick={() => openDay(d.day)}
                        className={`text-left rounded-2xl border p-4 transition-colors flex flex-col justify-between gap-3 cursor-pointer ${
                          passed
                            ? "border-emerald-500/40 bg-emerald-500/5 hover:border-emerald-500"
                            : d.day === stats.recommendedDay
                            ? "border-sky-500 bg-sky-500/10 hover:bg-sky-500/15"
                            : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-400 dark:hover:border-slate-600"
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                              {d.day}-kun
                            </span>
                            <span>
                              {d.isTestDay
                                ? "Test kuni"
                                : "10 so'z"}
                            </span>
                          </div>
                          <div className="font-semibold text-sm text-slate-900 dark:text-white">
                            {d.topicUz}
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-xs pt-2 border-t border-slate-200/70 dark:border-slate-800">
                          {passed ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span className="font-mono-num">{score}%</span> O'zlashtirildi
                            </span>
                          ) : typeof score === "number" && score > 0 ? (
                            <span className="font-mono-num text-amber-600 dark:text-amber-400 font-medium">
                              Eng yaxshi: {score}% (&lt;80%)
                            </span>
                          ) : hasSoftWarning ? (
                            <span className="text-slate-500 dark:text-slate-400">
                              Ochiq (tavsiya: {d.day - 1}-kun)
                            </span>
                          ) : (
                            <span className="text-sky-600 dark:text-sky-400 font-medium">
                              Boshlash →
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    );
  };

  // ============================================================================
  // TODAY'S REVIEWS (LEITNER SRS BOXES 1–5 + WEAK WORDS)
  // ============================================================================
  const [reviewMode, setReviewMode] = useState<"due" | "weak">("due");
  const [flashIdx, setFlashIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const renderReviewsView = () => {
    const deck =
      reviewMode === "due"
        ? stats.dueIds.map((id) => WORDS_BY_ID[id]).filter(Boolean)
        : stats.weakWords;

    const currentCard = deck[flashIdx % Math.max(1, deck.length)];
    const cardState = currentCard ? progress.srsCards[currentCard.id] : undefined;

    const boxCounts = [1, 2, 3, 4, 5].map(
      (b) =>
        Object.values(progress.srsCards).filter((c) => c.box === b).length
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Bugungi takrorlash (SRS)
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Leitner 5 quti: 1 / 2 / 4 / 8 / 16 kunlik intervallar
            </p>
          </div>

          <div className="flex gap-1 p-1 rounded-xl bg-slate-200 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => {
                setReviewMode("due");
                setFlashIdx(0);
                setFlipped(false);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                reviewMode === "due"
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Bugun ({stats.dueIds.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setReviewMode("weak");
                setFlashIdx(0);
                setFlipped(false);
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                reviewMode === "weak"
                  ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300"
              }`}
            >
              Qiyin so'zlar ({stats.weakWords.length})
            </button>
          </div>
        </div>

        {/* Leitner Box Summary */}
        <div className="grid grid-cols-5 gap-2">
          {[1, 2, 3, 4, 5].map((box, i) => (
            <div
              key={box}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 text-center"
            >
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {box}-quti ({LEITNER_INTERVAL_DAYS[box as 1 | 2 | 3 | 4 | 5]}k)
              </div>
              <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                {boxCounts[i]}
              </div>
            </div>
          ))}
        </div>

        {deck.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {reviewMode === "due"
                ? "Bugun takrorlanadigan so'z yo'q!"
                : "Hozircha xato qilingan so'zlar yo'q"}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
              Yangi darslarni o'tganingiz sari so'zlar avtomatik ravishda Leitner takrorlash jadvaliga qo'shiladi.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold cursor-pointer"
            >
              Kurs xaritasiga o'tish
            </button>
          </div>
        ) : (
          currentCard && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 max-w-2xl mx-auto">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono-num">
                  {(flashIdx % deck.length) + 1} / {deck.length} ·{" "}
                  {cardState?.box || 1}-quti
                </span>
                <GenderTag gender={currentCard.gender} />
              </div>

              <div className="py-6 text-center space-y-4">
                <div className="font-cyrillic text-4xl font-bold text-slate-900 dark:text-white">
                  {currentCard.ru}
                </div>
                <div className="flex justify-center">
                  <AudioControls text={currentCard.ru} />
                </div>

                {flipped ? (
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="text-2xl font-bold text-sky-600 dark:text-sky-400">
                      {currentCard.uz}
                    </div>
                    <div className="font-cyrillic text-base text-slate-700 dark:text-slate-300">
                      {currentCard.exampleRu}
                    </div>
                    <div className="text-xs text-slate-500">
                      {currentCard.exampleUz}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold cursor-pointer"
                  >
                    Tarjimani ko'rish
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    recordWordResult(currentCard.id, false);
                    setFlipped(false);
                    setFlashIdx((i) => i + 1);
                  }}
                  className="min-h-[48px] px-4 py-3 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold text-sm cursor-pointer"
                >
                  Unutdim (1-quti)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    recordWordResult(currentCard.id, true);
                    setFlipped(false);
                    setFlashIdx((i) => i + 1);
                  }}
                  className="min-h-[48px] px-4 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm cursor-pointer"
                >
                  Bilaman (keyingi quti)
                </button>
              </div>
            </div>
          )
        )}
      </div>
    );
  };

  // ============================================================================
  // AI TUTOR VIEW (GEMINI PROXY WITH SCENARIOS + AUTO TTS)
  // ============================================================================
  const [tutorDay, setTutorDay] = useState<number>(stats.recommendedDay);
  const [tutorScenario, setTutorScenario] = useState<TutorScenario>("tanishuv");
  const [tutorAutoAudio, setTutorAutoAudio] = useState(true);
  const [tutorInput, setTutorInput] = useState("");
  const [tutorLoading, setTutorLoading] = useState(false);
  const [tutorError, setTutorError] = useState("");
  const [tutorRemaining, setTutorRemaining] = useState<number | null>(null);
  const [tutorMessages, setTutorMessages] = useState<TutorMessage[]>([
    {
      id: "init_tutor",
      role: "model",
      text: "Привет! Я твой учитель русского языка. Как тебя зовут?\n(Salom! Men sening rus tili ustozingman. Isming nima?)",
    },
  ]);
  const tutorInputRef = useRef<HTMLInputElement | null>(null);

  const sendTutorMessage = async (textToSend?: string) => {
    const msg = (textToSend ?? tutorInput).trim();
    if (!msg || tutorLoading) return;
    setTutorError("");
    const userMsg: TutorMessage = {
      id: `u_${Date.now()}`,
      role: "user",
      text: msg,
    };
    const nextMessages = [...tutorMessages, userMsg];
    setTutorMessages(nextMessages);
    if (!textToSend) setTutorInput("");
    setTutorLoading(true);

    const allowedVocab = ALL_WORDS.filter((x) => x.day <= tutorDay)
      .map((x) => `${x.ru} (${x.uz})`)
      .join(", ");

    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: msg,
          currentDay: tutorDay,
          scenario: tutorScenario,
          learnerName: progress.profile.name,
          allowedVocabulary: allowedVocab,
          history: tutorMessages.slice(-12).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTutorError(data.error || "AI ustoz javob bera olmadi.");
        setTutorLoading(false);
        return;
      }

      const replyText = String(data.reply || "");
      setTutorMessages((prev) => [
        ...prev,
        { id: `m_${Date.now()}`, role: "model", text: replyText },
      ]);
      if (typeof data.remaining === "number") {
        setTutorRemaining(data.remaining);
      }
      if (tutorAutoAudio && replyText) {
        // Speak Russian portion cleanly
        const russianLines = replyText
          .split("\n")
          .filter((line) => /[а-яё]/i.test(line))
          .slice(0, 2)
          .join(". ");
        if (russianLines) speakRussian(russianLines, false);
      }
    } catch {
      setTutorError("Server bilan aloqa uzildi. Internetni tekshiring.");
    } finally {
      setTutorLoading(false);
    }
  };

  const renderTutorView = () => {
    const scenarios: Array<{ id: TutorScenario; label: string }> = [
      { id: "tanishuv", label: "1-hafta: Tanishuv" },
      { id: "oila", label: "2-hafta: Oila" },
      { id: "dokon", label: "3-hafta: Do'kon" },
      { id: "yol", label: "4-hafta: Yo'l so'rash" },
    ];

    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-sky-500" />
                <span>AI Ustoz (Rol o'ynash)</span>
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Faqat 1–{tutorDay}-kun so'zlari bilan qisqa ruscha suhbat
                {tutorRemaining !== null && (
                  <span className="font-mono-num"> · Bugun qoldi: {tutorRemaining}/50</span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 dark:text-slate-400">
                Daraja:
              </label>
              <select
                value={tutorDay}
                onChange={(e) => setTutorDay(Number(e.target.value))}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
              >
                {DAYS_CURRICULUM.map((d) => (
                  <option key={d.day} value={d.day}>
                    {d.day}-kun ({d.day * 10} so'z)
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setTutorAutoAudio((v) => !v)}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                title="Avtomatik ovozli o'qish"
              >
                {tutorAutoAudio ? (
                  <>
                    <Volume2 className="w-4 h-4 text-sky-500" />
                    <span className="hidden sm:inline">Ovoz yoqilgan</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="w-4 h-4 text-slate-400" />
                    <span className="hidden sm:inline">Ovoz o'chiq</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {scenarios.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setTutorScenario(s.id)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  tutorScenario === s.id
                    ? "bg-sky-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chat Thread */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 min-h-[320px] max-h-[440px] overflow-y-auto">
          {tutorMessages.map((m) => (
            <div
              key={m.id}
              className={`flex ${
                m.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap space-y-2 ${
                  m.role === "user"
                    ? "bg-sky-600 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                }`}
              >
                <div className="font-cyrillic leading-relaxed">{m.text}</div>
                {m.role === "model" && (
                  <button
                    type="button"
                    onClick={() => speakRussian(m.text, false)}
                    className="inline-flex items-center gap-1 text-xs text-sky-600 dark:text-sky-400 font-medium cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Eshitish</span>
                  </button>
                )}
              </div>
            </div>
          ))}
          {tutorLoading && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              AI ustoz yozmoqda...
            </div>
          )}
        </div>

        {tutorError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
            {tutorError}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendTutorMessage();
          }}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2"
        >
          <div className="flex gap-2">
            <input
              ref={tutorInputRef}
              type="text"
              maxLength={500}
              value={tutorInput}
              onChange={(e) => setTutorInput(e.target.value)}
              placeholder="Rus tilida javob yozing (masalan: Привет! Меня зовут Али.)"
              className="font-cyrillic flex-1 min-h-[48px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-base text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
            <button
              type="submit"
              disabled={!tutorInput.trim() || tutorLoading}
              className="min-h-[48px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Yuborish</span>
            </button>
          </div>
          <CyrillicHelperBar
            onInsert={(ch) => setTutorInput((prev) => (prev + ch).slice(0, 500))}
          />
        </form>
      </div>
    );
  };

  // ============================================================================
  // GRAMMAR REFERENCE VIEW (MA'LUMOTNOMA)
  // ============================================================================
  const renderReferenceView = () => (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Grammar ma'lumotnoma
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Hozirgi zamon tuslanishi, noto'g'ri fe'llar, род (jins) jadvali va haftalik dialoglar
        </p>
      </div>

      {/* 1. Regular Conjugation */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 overflow-x-auto">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Present tense (настоящее время)
        </h2>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2 pr-4">Shaxs</th>
              <th className="py-2 pr-4">1-спряжение (-ать/-ять)</th>
              <th className="py-2">2-спряжение (-ить/-еть)</th>
            </tr>
          </thead>
          <tbody>
            {CONJUGATION_REGULAR.map((row) => (
              <tr
                key={row.pronoun}
                className="border-b border-slate-100 dark:border-slate-800/70"
              >
                <td className="font-cyrillic py-2.5 pr-4 font-semibold">{row.pronoun}</td>
                <td className="font-cyrillic py-2.5 pr-4 text-sky-600 dark:text-sky-400 font-medium">
                  <button
                    type="button"
                    onClick={() => speakRussian(`${row.pronoun} ${row.conj1}`)}
                    className="hover:underline cursor-pointer"
                  >
                    {row.conj1}
                  </button>
                </td>
                <td className="font-cyrillic py-2.5 text-emerald-600 dark:text-emerald-400 font-medium">
                  <button
                    type="button"
                    onClick={() => speakRussian(`${row.pronoun} ${row.conj2}`)}
                    className="hover:underline cursor-pointer"
                  >
                    {row.conj2}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 2. Irregular Verbs */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 overflow-x-auto">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Noto'g'ri fe'llar (7 ta asosiy fe'l)
        </h2>
        <table className="w-full text-sm text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 font-cyrillic">
              <th className="py-2 pr-3"></th>
              <th className="py-2 pr-3">хотеть</th>
              <th className="py-2 pr-3">мочь</th>
              <th className="py-2 pr-3">жить</th>
              <th className="py-2 pr-3">есть</th>
              <th className="py-2 pr-3">пить</th>
              <th className="py-2 pr-3">идти</th>
              <th className="py-2">ехать</th>
            </tr>
          </thead>
          <tbody>
            {CONJUGATION_IRREGULAR.map((row) => (
              <tr
                key={row.pronoun}
                className="border-b border-slate-100 dark:border-slate-800/70 font-cyrillic"
              >
                <td className="py-2.5 pr-3 font-semibold text-slate-500 dark:text-slate-400">
                  {row.pronoun}
                </td>
                {(
                  ["хотеть", "мочь", "жить", "есть", "пить", "идти", "ехать"] as const
                ).map((verb) => (
                  <td key={verb} className="py-2.5 pr-3 text-slate-900 dark:text-slate-100">
                    <button
                      type="button"
                      onClick={() => speakRussian(`${row.pronoun} ${row[verb]}`)}
                      className="hover:text-sky-500 cursor-pointer"
                    >
                      {row[verb]}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 3. Gender Table */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3 overflow-x-auto">
        <h2 className="text-base font-bold text-slate-900 dark:text-white">
          Род (jins) jadvali
        </h2>
        <table className="w-full text-sm text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
              <th className="py-2 pr-4">Kategoriya</th>
              <th className="py-2 pr-4">m (мужской)</th>
              <th className="py-2 pr-4">f (женский)</th>
              <th className="py-2">n (средний)</th>
            </tr>
          </thead>
          <tbody>
            {GENDER_REFERENCE_ROWS.map((row) => (
              <tr
                key={row.label}
                className="border-b border-slate-100 dark:border-slate-800/70"
              >
                <td className="py-2.5 pr-4 font-semibold text-slate-700 dark:text-slate-300">
                  {row.label}
                </td>
                <td className="font-cyrillic py-2.5 pr-4">{row.m}</td>
                <td className="font-cyrillic py-2.5 pr-4">{row.f}</td>
                <td className="font-cyrillic py-2.5">{row.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  // ============================================================================
  // PROGRESS & CLOUD SYNC VIEW (NATIJALAR)
  // ============================================================================
  const [authMode, setAuthMode] = useState<"login" | "register">("register");
  const [authUser, setAuthUser] = useState("");
  const [authPass, setAuthPass] = useState("");
  const [authLoading, setAuthLoading] = useState(false);
  const [importError, setImportError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleCloudAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncStatusMsg("");
    setAuthLoading(true);
    try {
      const endpoint =
        authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: authUser, password: authPass }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSyncStatusMsg(data.error || "Xatolik yuz berdi.");
        setAuthLoading(false);
        return;
      }
      setSyncToken(data.token);
      setSyncUsername(data.username);
      setAuthPass("");

      if (authMode === "login") {
        const pRes = await fetch("/api/progress", {
          headers: { Authorization: `Bearer ${data.token}` },
        });
        const pData = await pRes.json();
        if (pRes.ok && pData.progress) {
          setProgress(pData.progress);
          setSyncStatusMsg("Serverdagi ma'lumotlaringiz muvaffaqiyatli yuklandi.");
        } else {
          setSyncStatusMsg("Kirish muvaffaqiyatli! Hozirgi progressni serverga saqlashingiz mumkin.");
        }
      } else {
        await fetch("/api/progress", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.token}`,
          },
          body: JSON.stringify({ progress }),
        });
        setSyncStatusMsg("Hisob yaratildi va joriy progress bazaga saqlandi.");
      }
    } catch {
      setSyncStatusMsg("Server bilan aloqa o'rnatilmadi.");
    } finally {
      setAuthLoading(false);
    }
  };

  const pushToCloud = async () => {
    if (!syncToken) return;
    setSyncStatusMsg("Saqlanmoqda...");
    try {
      const res = await fetch("/api/progress", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${syncToken}`,
        },
        body: JSON.stringify({ progress }),
      });
      const data = await res.json();
      setSyncStatusMsg(
        res.ok
          ? "Progress server SQLite bazasiga saqlandi."
          : data.error || "Saqlashda xatolik."
      );
    } catch {
      setSyncStatusMsg("Serverga ulanib bo'lmadi.");
    }
  };

  const pullFromCloud = async () => {
    if (!syncToken) return;
    setSyncStatusMsg("Yuklanmoqda...");
    try {
      const res = await fetch("/api/progress", {
        headers: { Authorization: `Bearer ${syncToken}` },
      });
      const data = await res.json();
      if (res.ok && data.progress) {
        setProgress(data.progress);
        setSyncStatusMsg("Progress bazadan yuklandi.");
      } else {
        setSyncStatusMsg("Bazadan saqlangan progress topilmadi.");
      }
    } catch {
      setSyncStatusMsg("Serverga ulanib bo'lmadi.");
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(progress, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rus-tili-30-kun-${getTodayDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError("");
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as UserProgress;
        if (!parsed || typeof parsed !== "object" || !parsed.srsCards || !parsed.dayScores) {
          setImportError("JSON fayl formati noto'g'ri.");
          return;
        }
        setProgress(parsed);
        setImportError("Ma'lumotlar muvaffaqiyatli tiklandi!");
      } catch {
        setImportError("JSON faylni o'qishda xatolik yuz berdi.");
      }
    };
    reader.readAsText(file);
  };

  const renderProgressView = () => {
    const weekStats = ([1, 2, 3, 4] as const).map((weekNum) => {
      const days = DAYS_CURRICULUM.filter((d) => d.week === weekNum);
      const scored = days
        .map((d) => progress.dayScores[d.day]?.bestScore)
        .filter((s): s is number => typeof s === "number" && s > 0);
      const avg =
        scored.length > 0
          ? Math.round(scored.reduce((a, b) => a + b, 0) / scored.length)
          : 0;
      return { weekNum, completed: scored.length, total: days.length, avg };
    });

    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Natijalar va saqlash
        </h1>

        {/* 300-word breakdown */}
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Yangi</div>
            <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {stats.newCount}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs text-sky-600 dark:text-sky-400">O'rganilmoqda</div>
            <div className="font-mono-num text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1">
              {stats.learning}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="text-xs text-emerald-600 dark:text-emerald-400">O'zlashtirilgan</div>
            <div className="font-mono-num text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">
              {stats.mastered}
            </div>
          </div>
        </div>

        {/* Per-Week Scores */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Haftalik natijalar
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {weekStats.map((wItem) => (
              <div
                key={wItem.weekNum}
                className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {wItem.weekNum}-hafta
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                    {wItem.completed}/{wItem.total} kun bajarildi
                  </div>
                </div>
                <div className="font-mono-num text-lg font-bold text-sky-600 dark:text-sky-400">
                  {wItem.avg}%
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Server SQLite Sync */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {syncToken ? (
                  <Cloud className="w-5 h-5 text-emerald-500" />
                ) : (
                  <CloudOff className="w-5 h-5 text-slate-400" />
                )}
                <span>Serverda saqlash (SQLite)</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Boshqa qurilmada davom ettirish uchun natijalaringizni server bazasiga saqlang
              </p>
            </div>
          </div>

          {!syncToken ? (
            <form onSubmit={handleCloudAuth} className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAuthMode("register")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    authMode === "register"
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800"
                  }`}
                >
                  Yangi hisob
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode("login")}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    authMode === "login"
                      ? "bg-sky-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800"
                  }`}
                >
                  Kirish
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={authUser}
                  onChange={(e) => setAuthUser(e.target.value)}
                  placeholder="Login (a-z, 0-9)"
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <input
                  type="password"
                  value={authPass}
                  onChange={(e) => setAuthPass(e.target.value)}
                  placeholder="Parol (min 6 belgi)"
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm"
                />
                <button
                  type="submit"
                  disabled={authLoading}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold cursor-pointer"
                >
                  {authLoading
                    ? "Kuting..."
                    : authMode === "register"
                    ? "Ro'yxatdan o'tish"
                    : "Kirish"}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">
                Ulangan: <strong>{syncUsername}</strong>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={pushToCloud}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Serverga saqlash
                </button>
                <button
                  type="button"
                  onClick={pullFromCloud}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Serverdan yuklash
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSyncToken(null);
                    setSyncUsername(null);
                    setSyncStatusMsg("");
                  }}
                  className="min-h-[44px] px-3 py-2 rounded-xl text-xs text-rose-500 cursor-pointer"
                >
                  Chiqish
                </button>
              </div>
            </div>
          )}

          {syncStatusMsg && (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {syncStatusMsg}
            </p>
          )}
        </div>

        {/* JSON Export / Import */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            JSON zaxira nusxa (Export / Import)
          </h2>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExportJson}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>JSON yuklab olish</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>JSON dan tiklash</span>
            </button>
          </div>
          {importError && (
            <p className="text-xs text-sky-600 dark:text-sky-400">{importError}</p>
          )}
        </div>

        {/* Weak Words List */}
        {stats.weakWords.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Eng ko'p xato qilingan so'zlar
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {stats.weakWords.slice(0, 15).map((wd) => (
                <div
                  key={wd.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="font-cyrillic text-lg font-bold text-slate-900 dark:text-white">
                      {wd.ru}
                    </span>{" "}
                    <span className="text-sm text-slate-500 dark:text-slate-400">
                      — {wd.uz}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono-num text-xs text-rose-500 font-semibold">
                      {progress.srsCards[wd.id]?.misses} xato
                    </span>
                    <AudioControls text={wd.ru} compact />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // SHELL: HEADER (MA'LUMOTNOMA + THEME TOGGLE) + 4-TAB BOTTOM BAR
  // ============================================================================
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-24">
      {/* Compact Sticky Header (<= 56px) */}
      <header className="sticky top-0 z-30 h-14 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setActiveDay(null);
              setActiveTab("home");
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 flex items-center gap-2 cursor-pointer"
          >
            <GraduationCap className="w-5 h-5 text-sky-500" />
            <span>Rus tili 30 kun</span>
          </button>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveDay(null);
                setActiveTab("reference");
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeDay === null && activeTab === "reference"
                  ? "bg-sky-600 text-white"
                  : "border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Ma'lumotnoma</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setProgress((prev) => ({
                  ...prev,
                  theme: prev.theme === "dark" ? "light" : "dark",
                }))
              }
              aria-label="Mavzuni almashtirish"
              className="min-w-[40px] min-h-[40px] p-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center cursor-pointer"
            >
              {progress.theme === "dark" ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-700" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-6">
        {activeDay !== null
          ? renderLessonView()
          : activeTab === "home"
          ? renderHomeView()
          : activeTab === "reviews"
          ? renderReviewsView()
          : activeTab === "tutor"
          ? renderTutorView()
          : activeTab === "progress"
          ? renderProgressView()
          : renderReferenceView()}
      </main>

      {/* Fixed Bottom Navigation (4 Primary Tabs) */}
      <nav
        aria-label="Asosiy navigatsiya"
        className="fixed bottom-0 left-0 right-0 z-40 h-16 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-950/95 backdrop-blur-md"
      >
        <div className="max-w-3xl mx-auto h-full grid grid-cols-4 items-center">
          {(
            [
              { id: "home", label: "Bosh sahifa", icon: Home },
              {
                id: "reviews",
                label:
                  stats.dueIds.length > 0
                    ? `Takrorlash (${stats.dueIds.length})`
                    : "Takrorlash",
                icon: Layers,
              },
              { id: "tutor", label: "AI Ustoz", icon: MessageCircle },
              { id: "progress", label: "Natijalar", icon: TrendingUp },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeDay === null && activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveDay(null);
                  setActiveTab(tab.id);
                }}
                className={`min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                  isActive
                    ? "text-sky-600 dark:text-sky-400"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="truncate max-w-[90px]">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
