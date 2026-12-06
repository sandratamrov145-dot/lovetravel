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
  },
  common: {
    comingSoon: "Страница в разработке.",
    notFound: "Страница не найдена",
    backHome: "На главную",
  },
};

export default ru;
