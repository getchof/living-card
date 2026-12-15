// All dashboard text. t("key", { name: value }) fills {name} placeholders.
export const TEXT = {
  en: {
    dashFor: "Producer dashboard", dashStaff: "Staff & Connector dashboard",
    simple: "Larger & simpler", logout: "Sign out", producer: "Producer",
    tabHome: "Home", tabOrders: "Orders", tabProducts: "Products", tabPage: "My page", tabRegister: "+ New producer",
    saved: "Saved", save: "Save", uploaded: "Uploaded", uploading: "Uploading…", chooseFile: "Choose a file first", uploadFailed: "Upload failed",
    sample: "sample", aed: "AED", none: "—",
    in_stock: "In stock", low: "Low stock", out: "Out of stock",

    // Home
    noProducers: "No producers yet. Add one to get started.",
    visitorPage: "See my page", printCard: "Print my card", arView: "AR view",
    setupTitle: "Get ready in 3 steps", setupLead: "{n} of 3 done",
    set1: "Add your first product", set1d: "Take a photo and say what it is.",
    set2: "Tell your story", set2d: "A few sentences and your WhatsApp number.",
    set3: "Make your Living Card", set3d: "One tap, then print it.",
    start: "Start", done: "Done",
    todoTitle: "Waiting for you", newOrders: "New orders", reservations: "Reservations", questions: "Questions",
    visitsTitle: "Your visitors", kScans: "Scans", kUnique: "Visitors", kReturn: "Came back",
    sourcesTitle: "Where scans come from", noScans: "No scans yet. Print your card and scan it to try.",
    srcCard: "Festival card", srcPack: "Packaging", srcLink: "Direct link", srcAr: "AR view",
    allProducers: "All producers", open: "Open", hide: "Hide from public list", show: "Show on public list", hidden: "hidden",
    shownToast: "Shown on the public list", hiddenToast: "Hidden from the public list",
    rowStats: "{scans} scans · {orders} orders · {products} products",

    // Orders
    noOrders: "No open orders. They appear here when a visitor taps Order.",
    generalQ: "General question", st_new: "New", st_contacted: "Contacted", st_closed: "Completed",
    replyWhatsapp: "Reply on WhatsApp", replyEmail: "Reply by email",
    markContacted: "I've contacted them", markClosed: "Mark as completed", reopen: "Open again",
    completedN: "Completed ({n})",
    demandTitle: "Wanted from the next harvest", demandLead: "Plan what to pick, pack or make.",
    reservedBy: "reserved by {people}", waitingPeople: "{people} waiting", person: "1 person", people: "{n} people", anyProduct: "Any product",
    noReservations: "Nobody is waiting yet. Visitors can reserve from the next harvest on your page.",
    backInStock: "Back in stock: {names}. Time to tell the people waiting!",
    tellWhatsapp: "Tell them on WhatsApp", tellEmail: "Tell them by email", st_waiting: "Waiting", st_notified: "Told",
    remove: "Remove", confirmUnsub: "Remove this person from the waiting list?", toldN: "Already told ({n})",
    noQuestions: "No open questions. The assistant is managing on its own.",
    questionsLead: "The assistant couldn't answer these. Reply to the visitor, then write your answer here.",
    contactOf: "Contact: {contact}", notGiven: "not given", yourAnswer: "Your answer",
    teach: "Let the assistant use this answer next time", markAnswered: "Mark as answered",
    answeredN: "Answered ({n})", st_open: "Open", st_answered: "Answered",

    // Products
    addProduct: "+ Add a product", noProducts: "No products yet. Add your first one.", backToList: "← My products",
    preferTyping: "I'd rather type it", preferSpeaking: "I'd rather speak",
    snapTitle: "Add a product by talking",
    snapLead: "Take a photo, then say what it is, how big it is and the price. You check it before it goes live.",
    takePhoto: "Take a photo", changePhoto: "Change photo", photoAlt: "Product photo", speak: "Speak",
    tapTalk: "Tap and talk", listening: "Listening… tap to stop", talkAgain: "Tap to talk again",
    noVoice: "Voice isn't supported here. Type below.", micError: "Microphone: {error}",
    youSaid: "What you said (you can fix it here)", snapExample: "Khalas from our farm in Liwa, one kilo box, 45 dirhams",
    createListing: "Write my listing", writing: "Writing the listing…", snapNeed: "Take a photo or say something first",
    checkTitle: "Check and publish", byAi: "Written by AI, please check", byOffline: "Offline draft, please edit",
    nameEn: "Name in English", nameAr: "Name in Arabic", descEn: "Description in English", descAr: "Description in Arabic",
    category: "Category", catAuto: "Choose automatically", size: "Size", sizeHint: "e.g. 1 kg", price: "Price (AED)", availability: "Availability",
    market: "Other producers: {min}–{max} AED for this size ({n} producers).", marketFilled: "We filled in the middle price.",
    teachFact: "Also tell the assistant: “{fact}”", publish: "Publish", startOver: "Start over", published: "Published! It's on your page now.",
    noPrice: "No price yet", needName: "Please write a name", edit: "Edit", del: "Delete", confirmDel: "Delete this product?",
    addPhoto: "Add photo", photoSaved: "Photo saved", stockSaved: "Availability updated",
    priceGuide: "Compare my prices",
    pgLead: "Private: visitors never see this. Shown only when at least {n} other producers sell the same category.",
    perKg: "per kg", perItem: "per item", pgNoCat: "Choose a category to compare.", pgNoPrice: "Add a price to compare.", pgFew: "Not enough other sellers yet.",
    pgAbove: "{n}% above the middle price", pgBelow: "{n}% below the middle price", pgTypical: "About the same as others",
    pgOthers: "Others: {min}–{max} AED {unit}",

    // My page
    secStory: "Your story", secStoryD: "Name, story and WhatsApp",
    secVideo: "Your video", secVideoD: "Plays on your page and on the card",
    secCard: "Your Living Card", secCardD: "Make it, then print it",
    secFacts: "What the assistant may say", secFactsD: "Facts you approve",
    secVisit: "Visits and delivery", secVisitD: "Shown under “Good to know”",
    secMore: "Subtitles and sign language", secMoreD: "Optional",
    taglineEn: "Short line in English", taglineAr: "Short line in Arabic", storyEn: "Story in English", storyAr: "Story in Arabic",
    whatsapp: "WhatsApp number", location: "Location",
    pod: "Show “Made by a Person of Determination” on my page", podNote: "Only with the producer's own consent.",
    maps: "Google Maps link", visitEn: "Visits in English", visitAr: "Visits in Arabic",
    deliveryEn: "Delivery in English", deliveryAr: "Delivery in Arabic", seasonEn: "Season in English", seasonAr: "Season in Arabic",
    visitEx: "Visits by appointment, Friday and Saturday", deliveryEx: "UAE delivery, or collect in Liwa", seasonEx: "Fresh harvest June–August",
    videoLead: "30–60 seconds, filmed sideways, MP4 up to 80 MB.", videoHave: "You have a video.", videoNone: "No video yet.", watch: "Watch it",
    uploadVideo: "Upload video", videoUrl: "Or a YouTube link (doesn't play on the card)",
    factsLead: "One fact per line. The assistant answers only from these and your product list. Other questions come to you.",
    factsEx: "Keep dates in an airtight container. In the fridge they last about 6 months.",
    cardLead: "This is the front of your card. Visitors point their camera at it to see your video.",
    cardBuild: "Make my card", cardRebuild: "Make it again", cardReady: "Your card is ready.",
    cardWait: "This takes up to a minute. Keep this page open.",
    cardReprint: "If you make it again, print it again too, so the camera recognises it.",
    cardMade: "Your card is ready. Print it now.", cardFailed: "That didn't work: {error}",
    artTitle: "Use my own picture", artLead: "A detailed photo works best. Without one, you get your own Sadu pattern.", artSet: "Picture added.", uploadArt: "Upload picture",
    subsLead: "One block per line of speech: the time, then the words.", subsEn: "English subtitles", subsAr: "Arabic subtitles",
    signLead: "You can also add the same story in sign language.", signHave: "Sign-language video added.", uploadSign: "Upload sign-language video",

    // Register (staff)
    regTitle: "New producer", regLead: "Fill this in together with the producer. You can add the rest later.",
    connector: "Community Connector", noConnector: "None", isSample: "This is sample data", create: "Create producer", created: "Producer created. Follow the 3 steps.",
  },
};

let lang = "en";
export const setDashLang = (l) => (lang = TEXT[l] ? l : "en");
export const dashLang = () => lang;
export const t = (key, vars = {}) =>
  (TEXT[lang][key] ?? TEXT.en[key] ?? key).replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
