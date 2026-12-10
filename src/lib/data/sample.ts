// TEST DATA ONLY — synthetic prices and dates (spec §8: "מחירים סינתטיים המסומנים כנתוני בדיקה").
// Used until the Supabase project is connected. Covers the acceptance fixtures:
// one trip in two categories, two departures on the same trip (one with day/hotel/price/note
// overrides), a full departure, a trip in planning, two stays and a connecting flight.

import type { Category, Departure, Destination, FxToIls, Hotel, SearchSettings, Trip, TripCategoryLink } from "@/lib/domain/types";

const L = (en: string, ru: string, he: string) => ({ en, ru, he });

export const categories: Category[] = [
  { id: "cat-europe", slug: "europe", parentId: null, name: L("Europe", "Европа", "אירופה"), order: 1, visible: true },
  { id: "cat-usa", slug: "usa", parentId: null, name: L("USA", "США", "ארה״ב"), order: 2, visible: true },
  { id: "cat-south-america", slug: "south-america", parentId: null, name: L("South America", "Южная Америка", "דרום אמריקה"), order: 3, visible: true },
  { id: "cat-asia", slug: "asia", parentId: null, name: L("Asia", "Азия", "אסיה"), order: 4, visible: true },
  { id: "cat-france", slug: "france", parentId: "cat-europe", name: L("France", "Франция", "צרפת"), order: 1, visible: true },
  { id: "cat-italy", slug: "italy", parentId: "cat-europe", name: L("Italy", "Италия", "איטליה"), order: 2, visible: true },
  { id: "cat-christmas", slug: "christmas", parentId: "cat-europe", name: L("Christmas trips", "Рождественские туры", "טיולי כריסמס"), order: 3, visible: true },
];

/** trip ↔ category with per-category manual order and pin (spec "סדר הכרטיסים בכל קטגוריה"). */
export const tripCategories: TripCategoryLink[] = [
  { tripId: "trip-alsace", categoryId: "cat-europe", order: 1, pinned: false },
  { tripId: "trip-alsace", categoryId: "cat-france", order: 1, pinned: true },
  { tripId: "trip-alsace", categoryId: "cat-christmas", order: 1, pinned: false },
  { tripId: "trip-tuscany", categoryId: "cat-europe", order: 2, pinned: true },
  { tripId: "trip-tuscany", categoryId: "cat-italy", order: 1, pinned: false },
  { tripId: "trip-japan", categoryId: "cat-asia", order: 1, pinned: false },
];

/** Destinations with names/aliases in three languages and coordinates (search matching + distance). */
export const destinations: Destination[] = [
  { id: "dest-france", parentId: null, kind: "country", name: L("France", "Франция", "צרפת"), aliases: [], keywords: [], lat: 46.6, lng: 2.4 },
  { id: "dest-alsace", parentId: "dest-france", kind: "region", name: L("Alsace", "Эльзас", "אלזס"), aliases: [], keywords: ["christmas markets", "рождественские ярмарки", "שווקי חג המולד"], lat: 48.3, lng: 7.44 },
  { id: "dest-colmar", parentId: "dest-alsace", kind: "city", name: L("Colmar", "Кольмар", "קולמר"), aliases: [], keywords: [], lat: 48.079, lng: 7.358 },
  { id: "dest-strasbourg", parentId: "dest-alsace", kind: "city", name: L("Strasbourg", "Страсбург", "שטרסבורג"), aliases: ["Strassburg", "סטרסבורג"], keywords: [], lat: 48.573, lng: 7.752 },
  { id: "dest-paris", parentId: "dest-france", kind: "city", name: L("Paris", "Париж", "פריז"), aliases: ["פאריז"], keywords: [], lat: 48.857, lng: 2.352 },
  { id: "dest-basel", parentId: null, kind: "city", name: L("Basel", "Базель", "באזל"), aliases: ["Bâle"], keywords: [], lat: 47.56, lng: 7.588 },
  { id: "dest-italy", parentId: null, kind: "country", name: L("Italy", "Италия", "איטליה"), aliases: [], keywords: [], lat: 42.8, lng: 12.6 },
  { id: "dest-tuscany", parentId: "dest-italy", kind: "region", name: L("Tuscany", "Тоскана", "טוסקנה"), aliases: ["Toscana"], keywords: [], lat: 43.4, lng: 11.1 },
  { id: "dest-florence", parentId: "dest-tuscany", kind: "city", name: L("Florence", "Флоренция", "פירנצה"), aliases: ["Firenze"], keywords: [], lat: 43.77, lng: 11.256 },
  { id: "dest-japan", parentId: null, kind: "country", name: L("Japan", "Япония", "יפן"), aliases: [], keywords: [], lat: 36.2, lng: 138.25 },
  { id: "dest-kyoto", parentId: "dest-japan", kind: "city", name: L("Kyoto", "Киото", "קיוטו"), aliases: [], keywords: ["sakura", "сакура", "סאקורה"], lat: 35.011, lng: 135.768 },
];

/** Admin search thresholds (spec "גבולות להצעת חלופות"). TEST values. */
export const searchSettings: SearchSettings = { maxDistanceKm: 250, maxWeekShift: 3 };

/** TEST exchange rates (ILS per unit), for sorting only. */
export const fxToIls: FxToIls = { ILS: 1, USD: 3.7, EUR: 4.0 };

/** Mobile search screen: destinations suggested before typing, and recommended trips (manual order). */
export const searchSuggestions = {
  destinationIds: ["dest-alsace", "dest-tuscany", "dest-japan", "dest-paris"],
  tripIds: ["trip-alsace", "trip-tuscany"],
};

/** TEST contact details for the WhatsApp / email links (not real). */
export const contact = { whatsapp: "972500000000", email: "evelina@example.test" };

export const hotels: Hotel[] = [
  {
    id: "hotel-colmar",
    name: "Hôtel Le Maréchal",
    imageUrl: null,
    evelinaNote: L(
      "[TEST] Right on the canals of Little Venice.",
      "[ТЕСТ] Прямо на каналах Маленькой Венеции.",
      "[בדיקה] ממש על התעלות של ונציה הקטנה.",
    ),
    rating: { source: "google", score: 4.6, scale: 5, reviewsUrl: null },
  },
  {
    id: "hotel-strasbourg",
    name: "Hôtel Cour du Corbeau",
    imageUrl: null,
    evelinaNote: null,
    rating: null, // EXT-01: no rating → rating row hidden, hotel still shown
  },
  {
    id: "hotel-strasbourg-alt",
    name: "Hôtel Régent Petite France",
    imageUrl: null,
    evelinaNote: null,
    rating: { source: "booking", score: 8.9, scale: 10, reviewsUrl: null },
  },
  { id: "hotel-florence", name: "Hotel Brunelleschi", imageUrl: null, evelinaNote: null, rating: null },
];

export const trips: Trip[] = [
  {
    id: "trip-alsace",
    slug: "alsace-christmas-markets",
    status: "active",
    title: L("Alsace Christmas Markets", "Рождественские ярмарки Эльзаса", "שווקי חג המולד באלזס"),
    summary: L(
      "Colmar, Strasbourg and the wine villages in December lights.",
      "Кольмар, Страсбург и винные деревни в декабрьских огнях.",
      "קולמר, שטרסבורג וכפרי היין באורות דצמבר.",
    ),
    description: L(
      "[TEST] A five-day winter journey through Alsace.",
      "[ТЕСТ] Пятидневное зимнее путешествие по Эльзасу.",
      "[בדיקה] מסע חורפי בן חמישה ימים באלזס.",
    ),
    heroImageUrl: "https://images.unsplash.com/photo-1543589077-47d81606c1bf?w=1600&q=70",
    destinationIds: ["dest-colmar", "dest-strasbourg"],
    seasonEstimate: null,
    guideLanguage: L("Russian", "Русский", "רוסית"),
    groupSize: L("Up to 16 travelers", "До 16 путешественников", "עד 16 מטיילים"),
    walkingLevel: "moderate",
    walkingNote: L(
      "About 3 hours of walking a day on cobblestones, with breaks.",
      "Около 3 часов ходьбы в день по брусчатке, с перерывами.",
      "כ־3 שעות הליכה ביום על אבני מרצפת, עם הפסקות.",
    ),
    included: [L("Hotels with breakfast", "Отели с завтраками", "מלונות עם ארוחת בוקר"), L("Flights", "Перелёты", "טיסות")],
    extras: [L("Travel insurance", "Страховка", "ביטוח נסיעות")],
    flightsIncluded: true,
    paymentTerms: L(
      "[TEST] Deposit 30%, balance 45 days before departure.",
      "[ТЕСТ] Предоплата 30%, остаток за 45 дней до выезда.",
      "[בדיקה] מקדמה 30%, יתרה 45 יום לפני היציאה.",
    ),
    days: [
      {
        id: "day-a1",
        order: 1,
        destination: L("Colmar", "Кольмар", "קולמר"),
        highlight: L("Arrival and Little Venice", "Прилёт и Маленькая Венеция", "נחיתה וונציה הקטנה"),
        body: L("[TEST] Evening walk.", "[ТЕСТ] Вечерняя прогулка.", "[בדיקה] סיור ערב."),
      },
      {
        id: "day-a2",
        order: 2,
        destination: L("Wine route", "Винная дорога", "דרך היין"),
        highlight: L("Riquewihr and Kaysersberg", "Рикевир и Кайзерсберг", "ריקוויר וקייזרסברג"),
        body: L("[TEST] Villages and tasting.", "[ТЕСТ] Деревни и дегустация.", "[בדיקה] כפרים וטעימות."),
      },
      {
        id: "day-a3",
        order: 3,
        destination: L("Colmar", "Кольмар", "קולמר"),
        highlight: L("Christmas markets", "Рождественские ярмарки", "שווקי חג המולד"),
        body: L("[TEST] Free day.", "[ТЕСТ] Свободный день.", "[בדיקה] יום חופשי."),
      },
      {
        id: "day-a4",
        order: 4,
        destination: L("Strasbourg", "Страсбург", "שטרסבורג"),
        highlight: L("Cathedral and Petite France", "Собор и Маленькая Франция", "הקתדרלה ופטיט פראנס"),
        body: L("[TEST] Old town.", "[ТЕСТ] Старый город.", "[בדיקה] העיר העתיקה."),
      },
      {
        id: "day-a5",
        order: 5,
        destination: L("Strasbourg", "Страсбург", "שטרסבורג"),
        highlight: L("Flight home", "Вылет домой", "טיסה הביתה"),
        body: L("[TEST] Transfer to the airport.", "[ТЕСТ] Трансфер в аэропорт.", "[בדיקה] העברה לשדה."),
      },
    ],
    stays: [
      { id: "stay-a1", order: 1, hotelId: "hotel-colmar", town: L("Colmar", "Кольмаре", "קולמר"), nights: 3 },
      { id: "stay-a2", order: 2, hotelId: "hotel-strasbourg", town: L("Strasbourg", "Страсбурге", "שטרסבורג"), nights: 1 },
    ],
  },
  {
    id: "trip-tuscany",
    slug: "tuscany-spring",
    status: "active",
    title: L("Tuscany in Spring", "Тоскана весной", "טוסקנה באביב"),
    summary: L("Florence, Siena and the hills.", "Флоренция, Сиена и холмы.", "פירנצה, סיינה והגבעות."),
    description: L("[TEST] Spring in Tuscany.", "[ТЕСТ] Весна в Тоскане.", "[בדיקה] אביב בטוסקנה."),
    heroImageUrl: "https://images.unsplash.com/photo-1523906834658-6e24ef2386f9?w=1600&q=70",
    destinationIds: ["dest-florence"],
    seasonEstimate: null,
    guideLanguage: L("Russian", "Русский", "רוסית"),
    groupSize: L("12–16 travelers", "12–16 путешественников", "12–16 מטיילים"),
    walkingLevel: "easy",
    walkingNote: L("Short walks.", "Короткие прогулки.", "הליכות קצרות."),
    included: [L("Hotels", "Отели", "מלונות")],
    extras: [L("Flights", "Перелёты", "טיסות")],
    flightsIncluded: false,
    paymentTerms: L("[TEST] Deposit 25%.", "[ТЕСТ] Предоплата 25%.", "[בדיקה] מקדמה 25%."),
    days: [
      {
        id: "day-t1",
        order: 1,
        destination: L("Florence", "Флоренция", "פירנצה"),
        highlight: L("Duomo", "Дуомо", "הדואומו"),
        body: L("[TEST]", "[ТЕСТ]", "[בדיקה]"),
      },
    ],
    stays: [{ id: "stay-t1", order: 1, hotelId: "hotel-florence", town: L("Florence", "Флоренции", "פירנצה"), nights: 6 }],
  },
  {
    id: "trip-japan",
    slug: "japan-autumn",
    status: "planning",
    title: L("Japan in Autumn", "Япония осенью", "יפן בסתיו"),
    summary: L("Kyoto maples and Tokyo lights.", "Клёны Киото и огни Токио.", "עלי השלכת בקיוטו ואורות טוקיו."),
    description: L("[TEST] In planning.", "[ТЕСТ] В планах.", "[בדיקה] בתכנון."),
    heroImageUrl: "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=1600&q=70",
    destinationIds: ["dest-kyoto"],
    seasonEstimate: L("Autumn 2027", "Осень 2027", "סתיו 2027"),
    guideLanguage: L("Russian", "Русский", "רוסית"),
    groupSize: L("Up to 14 travelers", "До 14 путешественников", "עד 14 מטיילים"),
    walkingLevel: "challenging",
    walkingNote: L("Many stairs at temples.", "Много лестниц в храмах.", "הרבה מדרגות במקדשים."),
    included: [],
    extras: [],
    flightsIncluded: null,
    paymentTerms: L("", "", ""),
    days: [],
    stays: [],
  },
];

export const departures: Departure[] = [
  {
    id: "dep-alsace-1",
    tripId: "trip-alsace",
    published: true,
    startDate: "2026-12-14",
    endDate: "2026-12-18",
    registrationState: "full", // full departure → waiting list
    currency: "EUR",
    priceSingle: 189000,
    priceCouple: 349000,
    showPriceSingle: true,
    showPriceCouple: true,
    available: 0,
    showAvailable: true,
    note: null,
    dayOverrides: [],
    stayOverrides: [],
    flights: [],
    baggage: {},
  },
  {
    id: "dep-alsace-2",
    tripId: "trip-alsace",
    published: true,
    startDate: "2026-12-20",
    endDate: "2026-12-24",
    registrationState: "open",
    currency: "ILS",
    priceSingle: 790000,
    priceCouple: null, // CAT-01: no couple price on this departure
    showPriceSingle: true,
    showPriceCouple: false,
    available: 5,
    showAvailable: true,
    note: L(
      "[TEST] On this date the last night is at a different hotel.",
      "[ТЕСТ] В эту дату последняя ночь в другом отеле.",
      "[בדיקה] במועד זה הלילה האחרון במלון אחר.",
    ),
    // TRIP-01: overrides for one day and one stay on this departure only
    dayOverrides: [
      {
        dayId: "day-a3",
        highlight: L("Christmas Eve dinner", "Рождественский ужин", "ארוחת ערב חג המולד"),
      },
    ],
    stayOverrides: [{ stayId: "stay-a2", hotelId: "hotel-strasbourg-alt" }],
    // TRIP-03: connection, different baggage, next-day arrival on return
    flights: [
      {
        id: "f1",
        direction: "outbound",
        order: 1,
        airline: "Lufthansa",
        flightNumber: "LH 687",
        fromAirport: "TLV",
        toAirport: "FRA",
        departLocal: "2026-12-20T05:10",
        departTz: "Asia/Jerusalem",
        arriveLocal: "2026-12-20T08:45",
        arriveTz: "Europe/Berlin",
      },
      {
        id: "f2",
        direction: "outbound",
        order: 2,
        airline: "Lufthansa",
        flightNumber: "LH 1026",
        fromAirport: "FRA",
        toAirport: "BSL",
        departLocal: "2026-12-20T10:30",
        departTz: "Europe/Berlin",
        arriveLocal: "2026-12-20T11:25",
        arriveTz: "Europe/Zurich",
      },
      {
        id: "f3",
        direction: "return",
        order: 1,
        airline: "Lufthansa",
        flightNumber: "LH 686",
        fromAirport: "FRA",
        toAirport: "TLV",
        departLocal: "2026-12-24T22:15",
        departTz: "Europe/Berlin",
        arriveLocal: "2026-12-25T03:20",
        arriveTz: "Asia/Jerusalem",
      },
    ],
    baggage: {
      outbound: L("Personal item and 23 kg suitcase", "Личная вещь и чемодан до 23 кг", "תיק אישי ומזוודה עד 23 ק״ג"),
      return: L("Personal item only", "Только личная вещь", "תיק אישי בלבד"),
    },
  },
  {
    id: "dep-tuscany-1",
    tripId: "trip-tuscany",
    published: true,
    startDate: "2027-04-10",
    endDate: "2027-04-16",
    registrationState: "open",
    currency: "USD",
    priceSingle: 240000,
    priceCouple: 450000,
    showPriceSingle: false,
    showPriceCouple: true,
    available: 8,
    showAvailable: false, // count stored but hidden from the public
    note: null,
    dayOverrides: [],
    stayOverrides: [],
    flights: [],
    baggage: {},
  },
];
