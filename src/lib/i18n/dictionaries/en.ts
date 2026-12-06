// Interface strings (fallback defaults). Per the spec every visitor-facing text must be
// editable in the CMS — these values are the seed/fallback until the CMS overrides them.
const en = {
  meta: {
    description: "Trips designed by Evelina — itineraries, dates, hotels and prices.",
  },
  nav: {
    trips: "Trips",
    regions: "Regions",
    blog: "Blog",
    gallery: "Gallery",
    about: "Meet Evelina",
    contact: "Contact",
    search: "Search",
    language: "Language",
    menu: "Menu",
    skip: "Skip to content",
    close: "Close",
  },
  footer: {
    blog: "Blog",
    rights: "All rights reserved.",
  },
  home: {
    heroTitle: "Journeys designed with love",
    heroText: "Small-group trips planned by Evelina, from the route to the last hotel.",
    heroCta: "Explore the trips",
    upcoming: "Upcoming trips",
    toTrip: "Itinerary & details",
    notifyWhenOpen: "Notify me when registration opens",
  },
  trips: {
    title: "All trips",
    allDates: "All dates",
    allFull: "All dates are full",
    joinWaitlist: "Join the waiting list",
    planning: "In planning",
    full: "Full",
    open: "Open",
    nights: (n: number) => (n === 1 ? "1 night" : `${n} nights`),
    pricePerPerson: "Per person",
    pricePerCouple: "Total per couple",
    seatsLeft: (n: number) => (n === 1 ? "1 place left" : `${n} places left`),
    talkToEvelina: "Talk to Evelina",
    changesNote: "The itinerary and hotels may change between departures.",
    selectDeparture: "Choose a departure",
  },
  common: {
    comingSoon: "This page is being built.",
    notFound: "Page not found",
    backHome: "Back to home",
  },
};

export default en;
export type Dictionary = typeof en;
