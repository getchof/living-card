// Shared helpers: language, visitor id, API calls.
export const I18N = {
  en: {
    platform: "Dhafra Connect",
    meetMaker: "Meet the maker",
    noVideo: "The producer's introduction video will play here.",
    story: "Their story",
    products: "Products",
    in_stock: "In stock",
    low: "Low stock",
    out: "Out of stock",
    orderAgain: "Order again",
    askTitle: "Ask about these products",
    askPlaceholder: "Type your question…",
    send: "Send",
    speak: "🎤",
    listening: "Listening…",
    suggestions: ["How should I store this?", "Which product do you recommend?", "How do I reorder from home?"],
    offline: "offline answer",
    handoverPrompt: "Want a person from the producer's team to reply?",
    handoverContact: "Your phone or email",
    handoverSend: "Send to the team",
    handoverDone: "Sent. The producer's team will reply to you directly.",
    quantity: "Quantity",
    yourName: "Your name",
    contact: "Your phone or email",
    message: "Message",
    submit: "Send order",
    orderNote: "No payment is taken here. The producer confirms price and delivery with you directly.",
    welcomeBack: "Welcome back! You've visited {n} times. Here's what's available now.",
    sampleNote: "Sample producer for demonstration. Products and stock are illustrative.",
    supportedBy: "Supported by Community Connector",
    viewAR: "Bring the card to life",
    arHint: "Point your camera at the front of your Living Card",
    arTipsTitle: "Can't find the card? Try this:",
    arTip1: "Hold the phone 20–30 cm away so the whole card fills the frame.",
    arTip2: "Use good light, without glare or shadows on the card.",
    arTip3: "Use the printed card. A card on a screen often doesn't work.",
    arTip4: "Hold still for 2–3 seconds.",
    arNoVideo: "This maker hasn't added a video yet.",
    arReadStory: "Read their story",
    arAsk: "Ask a question",
    infoLocation: "Location",
    directions: "Get directions",
    infoVisits: "Farm visits",
    infoDelivery: "Delivery & collection",
    infoSeason: "Season",
    share: "Share",
    shareText: "Meet this Al Dhafra producer on The Living Card",
    linkCopied: "Link copied",
    sentTitle: "Sent to {name}",
    sentWhatsapp: "Want a faster reply? You can also message them on WhatsApp.",
    sentNext: "What happens next: the producer contacts you at {contact} to confirm price and delivery. No payment is taken here.",
    notifySentTitle: "You're on the list",
    reserveSentTitle: "Reserved: {qty} × {product}",
    notifySentNext: "We'll message you at {contact} when it's ready. You can leave the list at any time.",
    trackOrders: "See my orders",
    backToProducts: "Back to products",
    backHome: "All producers",
    arNoTarget: "AR isn't set up for this producer yet.",
    arError: "The camera couldn't start. Allow camera access, or use the regular page.",
    arOpenPage: "Open the regular page",
    signIn: "Sign in",
    savedCard: "★ Saved to My Living Cards",
    notListed: "This producer is currently hidden from the public list.",
    readAloud: "🔊 Read aloud",
    stopReading: "⏹ Stop reading",
    largeText: "Aa Larger text",
    contrast: "◐ High contrast",
    a11yBar: "Accessibility",
    signVersion: "🤟 Sign language version",
    standardVersion: "▶ Standard version",
    podBadge: "Made by a Person of Determination",
    notifyLead: "No payment now. The producer messages you when it's ready.",
    reserveNone: "Just tell me when it's ready",
    notifyAny: "Any product",
    notifyConsent: "I agree that this producer may contact me about new stock.",
    notifySubmit: "Reserve",
    priceLabel: "Price",
    order: "Order",
    madeInDhafra: "Made in Al Dhafra",
    reserve: "Reserve next harvest",
    kindNow: "Order now",
    kindNext: "Next harvest",
    close: "Close",
    addNote: "Add your name or a message",
    speakLabel: "Ask by voice",
    anyHarvest: "Tell me about the next harvest",
    goodToKnow: "Good to know",
    noStory: "The producer will add their story soon.",
    noProducts: "No products yet. Check back soon.",
    saveLead: "Keep this producer for later?",
    saveCard: "Save this card",
    trackTitle: "Want to follow this order?",
    trackLead: "Create a free account and it will be there. No email needed.",
    createAccount: "Create an account",
    askPrice: "Ask for the price",
    noThanks: "No thanks",
    lang: "العربية",
  },
  ar: {
    platform: "ظفرة كونكت",
    meetMaker: "تعرّف على المنتج",
    noVideo: "سيُعرض هنا فيديو تعريفي بالمنتج.",
    story: "قصتهم",
    products: "المنتجات",
    in_stock: "متوفر",
    low: "كمية محدودة",
    out: "غير متوفر",
    orderAgain: "اطلب مرة أخرى",
    askTitle: "اسأل عن المنتجات",
    askPlaceholder: "اكتب سؤالك…",
    send: "إرسال",
    speak: "🎤",
    listening: "جارٍ الاستماع…",
    suggestions: ["كيف أحفظ هذا المنتج؟", "أي منتج تنصح به؟", "كيف أطلب من المنزل؟"],
    offline: "إجابة بدون اتصال",
    handoverPrompt: "هل تريد أن يرد عليك شخص من فريق المنتج؟",
    handoverContact: "رقم هاتفك أو بريدك",
    handoverSend: "أرسل إلى الفريق",
    handoverDone: "تم الإرسال. سيرد عليك فريق المنتج مباشرة.",
    quantity: "الكمية",
    yourName: "اسمك",
    contact: "هاتفك أو بريدك الإلكتروني",
    message: "رسالة",
    submit: "أرسل الطلب",
    orderNote: "لا يتم الدفع هنا. سيؤكد المنتج السعر والتوصيل معك مباشرة.",
    welcomeBack: "أهلاً بعودتك! هذه زيارتك رقم {n}. إليك المتوفر الآن.",
    sampleNote: "منتج تجريبي للعرض. المنتجات والكميات توضيحية.",
    viewAR: "أحيِ البطاقة",
    arHint: "وجّه الكاميرا نحو واجهة البطاقة الحية",
    arTipsTitle: "لا تظهر البطاقة؟ جرّب ما يلي:",
    arTip1: "أمسك الهاتف على بُعد 20–30 سم لتملأ البطاقة كلها الإطار.",
    arTip2: "استخدم إضاءة جيدة دون لمعان أو ظلال على البطاقة.",
    arTip3: "استخدم البطاقة المطبوعة، فالبطاقة على الشاشة غالباً لا تعمل.",
    arTip4: "ثبّت الهاتف لمدة 2–3 ثوانٍ.",
    arNoVideo: "لم يُضف هذا الصانع فيديو بعد.",
    arReadStory: "اقرأ قصته",
    arAsk: "اطرح سؤالاً",
    infoLocation: "الموقع",
    directions: "الاتجاهات",
    infoVisits: "زيارة المزرعة",
    infoDelivery: "التوصيل والاستلام",
    infoSeason: "الموسم",
    share: "مشاركة",
    shareText: "تعرّف على هذا المنتج من الظفرة عبر البطاقة الحية",
    linkCopied: "تم نسخ الرابط",
    sentTitle: "تم الإرسال إلى {name}",
    sentWhatsapp: "تريد رداً أسرع؟ يمكنك أيضاً مراسلتهم عبر واتساب.",
    sentNext: "الخطوة التالية: سيتواصل معك المنتج على {contact} لتأكيد السعر والتوصيل. لا يتم الدفع هنا.",
    notifySentTitle: "أنت على القائمة",
    reserveSentTitle: "تم الحجز: {qty} × {product}",
    notifySentNext: "سنراسلك على {contact} عندما يصبح جاهزاً. يمكنك مغادرة القائمة في أي وقت.",
    trackOrders: "شاهد طلباتي",
    backToProducts: "العودة إلى المنتجات",
    backHome: "كل المنتجين",
    arNoTarget: "لم يتم إعداد الواقع المعزز لهذا المنتج بعد.",
    arError: "تعذّر تشغيل الكاميرا. اسمح بالوصول إلى الكاميرا أو استخدم الصفحة العادية.",
    arOpenPage: "افتح الصفحة العادية",
    supportedBy: "بدعم من الموصّل المجتمعي",
    signIn: "تسجيل الدخول",
    savedCard: "★ محفوظة في بطاقاتي الحية",
    notListed: "هذا المنتج مخفي حالياً من القائمة العامة.",
    readAloud: "🔊 اقرأ بصوت عالٍ",
    stopReading: "⏹ إيقاف القراءة",
    largeText: "Aa نص أكبر",
    contrast: "◐ تباين عالٍ",
    a11yBar: "إمكانية الوصول",
    signVersion: "🤟 نسخة بلغة الإشارة",
    standardVersion: "▶ النسخة العادية",
    podBadge: "صُنع بيد أحد أصحاب الهمم",
    notifyLead: "لا دفع الآن. سيراسلك المنتج عندما يصبح جاهزاً.",
    reserveNone: "أخبرني فقط عندما يصبح جاهزاً",
    notifyAny: "أي منتج",
    notifyConsent: "أوافق على أن يتواصل معي هذا المنتج بشأن المخزون الجديد.",
    notifySubmit: "احجز",
    priceLabel: "السعر",
    order: "اطلب",
    madeInDhafra: "صُنع في الظفرة",
    reserve: "احجز من الحصاد القادم",
    kindNow: "اطلب الآن",
    kindNext: "الحصاد القادم",
    close: "إغلاق",
    addNote: "أضف اسمك أو رسالة",
    speakLabel: "اسأل بصوتك",
    anyHarvest: "أخبرني عن الحصاد القادم",
    goodToKnow: "معلومات مفيدة",
    noStory: "سيضيف المنتج قصته قريباً.",
    noProducts: "لا توجد منتجات بعد. عُد قريباً.",
    saveLead: "هل تريد الاحتفاظ بهذا المنتج؟",
    saveCard: "احفظ البطاقة",
    trackTitle: "هل تريد متابعة هذا الطلب؟",
    trackLead: "أنشئ حساباً مجانياً وستجده هناك. لا حاجة إلى بريد إلكتروني.",
    createAccount: "أنشئ حساباً",
    askPrice: "اسأل عن السعر",
    noThanks: "لا، شكراً",
    lang: "English",
  },
};

export function getLang() {
  const q = new URLSearchParams(location.search).get("lang");
  return q === "ar" || q === "en" ? q : localStorage.getItem("lc_lang") || (navigator.language.startsWith("ar") ? "ar" : "en");
}
export function setLang(lang) {
  localStorage.setItem("lc_lang", lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}

export function visitorId() {
  let id = localStorage.getItem("lc_visitor");
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem("lc_visitor", id);
  }
  return id;
}

// The server answers in English; these are the messages people can actually run into.
const ERRORS_AR = {
  "Add a photo or describe the product": "أضف صورة أو صف المنتج",
  "Contact (phone or email) is required": "الهاتف أو البريد الإلكتروني مطلوب",
  "Phone or email is required": "الهاتف أو البريد الإلكتروني مطلوب",
  "File too large": "الملف كبير جداً",
  "Login required": "يرجى تسجيل الدخول",
  "Please sign in": "يرجى تسجيل الدخول",
  "Login is disabled until ADMIN_PASSWORD is set on the server.": "الدخول معطّل حتى يتم ضبط كلمة مرور الفريق على الخادم.",
  "Map link must start with https://": "يجب أن يبدأ رابط الخريطة بـ https://",
  "Password must be at least 6 characters": "كلمة المرور ٦ أحرف على الأقل",
  "Photo must be JPG, PNG or WebP": "يجب أن تكون الصورة بصيغة JPG أو PNG أو WebP",
  "Please agree to be contacted": "يرجى الموافقة على التواصل معك",
  "Please enter your farm or shop name": "يرجى كتابة اسم مزرعتك أو متجرك",
  "Producer not found": "لم يُعثر على المنتِج",
  "Product not found": "لم يُعثر على المنتج",
  "Server error": "حدث خطأ. حاول مرة أخرى.",
  "That username is taken": "اسم المستخدم هذا مستخدَم",
  "Too many requests, please wait a minute.": "محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.",
  "Username: 3–24 characters, letters, numbers, . _ or -": "اسم المستخدم: من ٣ إلى ٢٤ حرفاً إنجليزياً أو رقماً أو . _ -",
  "Wrong password": "كلمة المرور غير صحيحة",
  "Wrong username or password": "اسم المستخدم أو كلمة المرور غير صحيحة",
};
const localError = (msg) => (document.documentElement.lang === "ar" ? ERRORS_AR[msg] ?? msg : msg);

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && location.pathname.startsWith("/dashboard")) {
    location.href = `/account?next=${encodeURIComponent(location.pathname)}`;
    throw new Error("Login required");
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(localError(data.error || "Server error"));
  return data;
}

export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function toast(msg, ms = 2600) {
  let el = document.querySelector(".toast");
  if (!el) {
    el = document.createElement("div");
    el.className = "toast";
    document.body.append(el);
  }
  el.textContent = msg;
  el.style.display = "block";
  clearTimeout(el._t);
  el._t = setTimeout(() => (el.style.display = "none"), ms);
}
