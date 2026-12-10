import type { Dictionary } from "./en";

const nightsRu = (n: number) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} ночь`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} ночи`;
  return `${n} ночей`;
};

const seatsRu = (n: number) => {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `Осталось ${n} место`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `Осталось ${n} места`;
  return `Осталось ${n} мест`;
};

/** Russian plural of «день». */
const ruDays = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "день" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "дня" : "дней");

const ru: Dictionary = {
  meta: {
    description: "Путешествия, созданные Эвелиной: маршруты, даты, отели и цены.",
  },
  nav: {
    trips: "Туры",
    regions: "Регионы",
    blog: "Блог",
    gallery: "Галерея",
    about: "Знакомьтесь, Эвелина",
    contact: "Контакты",
    search: "Поиск",
    language: "Язык",
    menu: "Меню",
    skip: "Перейти к содержанию",
    close: "Закрыть",
  },
  footer: {
    blog: "Блог",
    rights: "Все права защищены.",
  },
  home: {
    heroTitle: "Путешествия, созданные с любовью",
    heroText: "Туры в небольших группах, которые Эвелина продумывает от маршрута до последнего отеля.",
    heroCta: "Смотреть туры",
    upcoming: "Ближайшие туры",
    toTrip: "Маршрут и детали",
    notifyWhenOpen: "Сообщите мне, когда откроется запись",
  },
  trips: {
    title: "Все туры",
    allDates: "Все даты",
    allFull: "Все даты заполнены",
    joinWaitlist: "Записаться в лист ожидания",
    planning: "В планах",
    full: "Мест нет",
    open: "Открыта запись",
    nights: nightsRu,
    pricePerPerson: "За человека",
    pricePerCouple: "Всего за пару",
    seatsLeft: seatsRu,
    talkToEvelina: "Написать Эвелине",
    changesNote: "Маршрут и отели могут отличаться в разные даты.",
    selectDeparture: "Выберите дату",
    contactMessage: (title: string, dates: string | null, url: string) =>
      `Здравствуйте, Эвелина! Меня интересует тур «${title}»${dates ? `, выезд ${dates}` : ""}. ${url}`,
  },
  catalog: {
    allIn: (name: string) => `Все туры: ${name}`,
    sortLabel: "Сортировка",
    sort: {
      default: "Рекомендуемые",
      "price-asc": "Цена: по возрастанию",
      "price-desc": "Цена: по убыванию",
      "nights-asc": "Ночей: сначала меньше",
      "nights-desc": "Ночей: сначала больше",
    },
    priceKind: "Сравнивать",
    single: "Цену за человека",
    couple: "Цену за пару",
    apply: "Применить",
    subcategories: "Смотрите также",
    empty: "Здесь пока нет туров.",
    regions: "Регионы и темы",
  },
  search: {
    title: "Поиск туров",
    destination: "Направление",
    destinationPlaceholder: "Куда хотите поехать?",
    from: "С",
    to: "По",
    party: "Путешественников",
    submit: "Найти",
    clear: "Сбросить",
    suggested: "Популярные направления",
    allDestinations: "Все направления",
    recommended: "Рекомендуемые туры",
    kind: { country: "Страна", region: "Регион", city: "Город" },
    results: "Доступные туры",
    upcoming: "Все ближайшие туры",
    alternatives: "Нет тура, который подходит по всем параметрам. Вот самые близкие варианты:",
    full: "Даты без мест",
    fullHint: "На эти даты мест нет. Запишитесь в лист ожидания, и Эвелина свяжется с вами, если место освободится.",
    earlier: (days: number) => `На ${days} ${ruDays(days)} раньше ваших дат`,
    later: (days: number) => `На ${days} ${ruDays(days)} позже ваших дат`,
    nearby: (km: number, place: string) => `Рядом с вашим направлением: ${place}, примерно ${km} км`,
    moreDates: (n: number) => `Ещё подходящих дат: ${n}`,
    noResults: "Пока нет тура, который подходит под этот запрос.",
    notifyCta: "Сообщите мне, когда появится подходящий тур",
    errors: {
      invertedRange: "Дата окончания раньше даты начала.",
      invalidDate: "Проверьте даты.",
      invalidParty: "Укажите число путешественников (1 или больше).",
    },
  },
  forms: {
    fullName: "Имя и фамилия",
    phone: "Телефон",
    email: "E-mail",
    emailHint: "Необязательно, если только вы не хотите получить ответ по почте.",
    channel: "Как Эвелине с вами связаться?",
    channels: { whatsapp: "WhatsApp", phone: "Звонок", email: "E-mail" },
    message: "Сообщение",
    partySize: "На сколько путешественников нужно место?",
    requestLegend: "Что вы хотите?",
    wantsThis: "Место, которое освободится на этом выезде",
    wantsNext: "Следующий выезд",
    departure: "Выезд",
    chooseDeparture: "Выберите выезд",
    submit: "Отправить",
    sending: "Отправляем…",
    required: "обязательно",
    contactTitle: "Написать Эвелине",
    contactIntro: "Оставьте свои данные, и Эвелина свяжется с вами.",
    waitlistTitle: "Записаться в лист ожидания",
    waitlistIntro: "Если места освободятся, Эвелина свяжется с ожидающими по порядку.",
    notifyOpenTitle: "Сообщите, когда откроется запись",
    notifyMatchTitle: "Сообщите, когда появится подходящий тур",
    yourSearch: "Ваш поиск",
    thanksTitle: "Спасибо! Ваша заявка получена.",
    emailCopy: "Подтверждение отправлено на вашу почту.",
    contactSoon: "Эвелина скоро свяжется с вами.",
    whatsapp: "WhatsApp Эвелине",
    emailLink: "Письмо Эвелине",
    orLeaveDetails: "Или оставьте свои данные, и Эвелина свяжется с вами",
    errors: {
      required: "Заполните это поле.",
      invalidPhone: "Проверьте номер телефона.",
      invalidEmail: "Проверьте адрес e-mail.",
      emailForChannel: "Укажите e-mail, чтобы получить ответ по почте.",
      invalidParty: "Укажите целое число путешественников, от 1.",
      chooseRequest: "Выберите хотя бы один вариант.",
      chooseDeparture: "Выберите выезд.",
      tooLong: "Слишком длинный текст.",
      rateLimited: "Слишком много заявок. Попробуйте через несколько минут.",
      generic: "Что-то пошло не так. Попробуйте ещё раз.",
      check: "Проверьте отмеченные поля.",
    },
  },
  common: {
    comingSoon: "Страница в разработке.",
    notFound: "Страница не найдена",
    backHome: "На главную",
  },
};

export default ru;
