import type { Dictionary } from "./en";

const he: Dictionary = {
  meta: {
    description: "טיולים שאבלינה מעצבת: מסלולים, מועדים, מלונות ומחירים.",
  },
  nav: {
    trips: "טיולים",
    regions: "אזורים",
    blog: "בלוג",
    gallery: "גלריה",
    about: "הכירו את אבלינה",
    contact: "יצירת קשר",
    search: "חיפוש",
    language: "שפה",
    menu: "תפריט",
    skip: "דילוג לתוכן",
    close: "סגירה",
  },
  footer: {
    blog: "בלוג",
    rights: "כל הזכויות שמורות.",
  },
  home: {
    heroTitle: "טיולים שמעוצבים באהבה",
    heroText: "טיולים בקבוצות קטנות שאבלינה מתכננת, מהמסלול ועד המלון האחרון.",
    heroCta: "גלו את הטיולים",
    upcoming: "טיולים קרובים",
    toTrip: "למסלול ולפרטים",
    notifyWhenOpen: "עדכנו אותי כשההרשמה נפתחת",
  },
  trips: {
    title: "כל הטיולים",
    allDates: "לכל המועדים",
    allFull: "כל המועדים מלאים",
    joinWaitlist: "הצטרפו לרשימת ההמתנה",
    planning: "בתכנון",
    full: "מלא",
    open: "פתוח להרשמה",
    nights: (n: number) => (n === 1 ? "לילה אחד" : `${n} לילות`),
    pricePerPerson: "מחיר ליחיד",
    pricePerCouple: "מחיר כולל לזוג",
    seatsLeft: (n: number) => (n === 1 ? "נותר מקום אחד" : `נותרו ${n} מקומות`),
    talkToEvelina: "דברו עם אבלינה",
    changesNote: "ייתכנו שינויים במסלול או במלונות בין המועדים.",
    selectDeparture: "בחירת מועד",
  },
  common: {
    comingSoon: "העמוד בבנייה.",
    notFound: "העמוד לא נמצא",
    backHome: "חזרה לעמוד הבית",
  },
};

export default he;
