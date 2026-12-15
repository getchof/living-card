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
    orderTitle: "Order again / send an inquiry",
    product: "Product",
    general: "General question",
    quantity: "Quantity",
    yourName: "Your name",
    contact: "Phone or email (required)",
    message: "Message",
    submit: "Send inquiry",
    orderNote: "No payment is taken here. The producer confirms price and delivery with you directly.",
    orderDone: "Thank you! The producer has received your inquiry and will contact you.",
    whatsapp: "Chat on WhatsApp",
    welcomeBack: "Welcome back! You've visited {n} times. Here's what's available now.",
    recommended: "Suggested",
    sampleNote: "Sample producer for demonstration. Products and stock are illustrative.",
    supportedBy: "Supported by Community Connector",
    viewAR: "📷 Bring the card to life (AR)",
    arHint: "Point your camera at the front of your Living Card",
    arSound: "🔊 Tap for sound",
    arAsk: "Ask a question",
    madeInDhafra: "Made in Al Dhafra",
    infoLocation: "Location",
    directions: "Get directions",
    infoVisits: "Farm visits",
    infoDelivery: "Delivery & collection",
    infoSeason: "Season",
    perUnit: "per",
    share: "Share",
    shareText: "Meet this Al Dhafra producer on The Living Card",
    linkCopied: "Link copied",
    navStory: "Story",
    navProducts: "Products",
    navAsk: "Ask",
    navOrder: "Order",
    contactProducer: "Contact",
    sentTitle: "Sent to {name}",
    sentWhatsapp: "Want a faster reply? You can also message them on WhatsApp.",
    sentNext: "What happens next: the producer contacts you at {contact} to confirm price and delivery. No payment is taken here.",
    notifySentTitle: "You're on the list",
    reserveSentTitle: "Reserved: {qty} × {product}",
    notifySentNext: "We'll message you at {contact} when it's ready. You can leave the list at any time.",
    trackOrders: "Track it in My account",
    signInToTrack: "Sign in to track your orders",
    backToProducts: "← Back to products",
    sendAnother: "Send another",
    backHome: "All producers",
    arNoTarget: "AR isn't set up for this producer yet.",
    arError: "The camera couldn't start. Allow camera access, or use the regular page.",
    arOpenPage: "Open the regular page",
    signIn: "Sign in",
    savedCard: "⭐ Saved to My Living Cards",
    notListed: "This producer is currently hidden from the public list.",
    readAloud: "🔊 Read aloud",
    stopReading: "⏹ Stop reading",
    largeText: "Aa Larger text",
    contrast: "◐ High contrast",
    a11yBar: "Accessibility",
    signVersion: "🤟 Sign language version",
    standardVersion: "▶ Standard version",
    podBadge: "Made by a Person of Determination",
    notifyMe: "🔔 Notify me",
    notifyTitle: "🔔 Reserve from the next harvest",
    notifyLead: "Tell the producer what you'd like from the next harvest or restock. No payment now: they message you when it's ready, and you confirm then.",
    reserveQty: "How many would you like? (optional)",
    reserveNone: "Just tell me",
    notifyAny: "Any product",
    notifyConsent: "I agree that this producer may contact me about new stock.",
    notifySubmit: "Notify me",
    notifyDone: "Done! The producer will let you know.",
    priceLabel: "Price",
    availabilityLabel: "Availability",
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
    orderTitle: "اطلب مرة أخرى / أرسل استفساراً",
    product: "المنتج",
    general: "سؤال عام",
    quantity: "الكمية",
    yourName: "اسمك",
    contact: "الهاتف أو البريد (مطلوب)",
    message: "رسالة",
    submit: "أرسل الاستفسار",
    orderNote: "لا يتم الدفع هنا. سيؤكد المنتج السعر والتوصيل معك مباشرة.",
    orderDone: "شكراً لك! استلم المنتج استفسارك وسيتواصل معك.",
    whatsapp: "تواصل عبر واتساب",
    welcomeBack: "أهلاً بعودتك! هذه زيارتك رقم {n}. إليك المتوفر الآن.",
    recommended: "مقترح",
    sampleNote: "منتج تجريبي للعرض. المنتجات والكميات توضيحية.",
    viewAR: "📷 أحيِ البطاقة (واقع معزز)",
    arHint: "وجّه الكاميرا نحو واجهة البطاقة الحية",
    arSound: "🔊 اضغط لتشغيل الصوت",
    arAsk: "اطرح سؤالاً",
    madeInDhafra: "صُنع في الظفرة",
    infoLocation: "الموقع",
    directions: "الاتجاهات",
    infoVisits: "زيارة المزرعة",
    infoDelivery: "التوصيل والاستلام",
    infoSeason: "الموسم",
    perUnit: "لكل",
    share: "مشاركة",
    shareText: "تعرّف على هذا المنتج من الظفرة عبر البطاقة الحية",
    linkCopied: "تم نسخ الرابط",
    navStory: "القصة",
    navProducts: "المنتجات",
    navAsk: "اسأل",
    navOrder: "اطلب",
    contactProducer: "تواصل",
    sentTitle: "تم الإرسال إلى {name}",
    sentWhatsapp: "تريد رداً أسرع؟ يمكنك أيضاً مراسلتهم عبر واتساب.",
    sentNext: "الخطوة التالية: سيتواصل معك المنتج على {contact} لتأكيد السعر والتوصيل. لا يتم الدفع هنا.",
    notifySentTitle: "أنت على القائمة",
    reserveSentTitle: "تم الحجز: {qty} × {product}",
    notifySentNext: "سنراسلك على {contact} عندما يصبح جاهزاً. يمكنك مغادرة القائمة في أي وقت.",
    trackOrders: "تابع طلبك في حسابي",
    signInToTrack: "سجّل الدخول لمتابعة طلباتك",
    backToProducts: "→ العودة إلى المنتجات",
    sendAnother: "إرسال طلب آخر",
    backHome: "كل المنتجين",
    arNoTarget: "لم يتم إعداد الواقع المعزز لهذا المنتج بعد.",
    arError: "تعذّر تشغيل الكاميرا. اسمح بالوصول إلى الكاميرا أو استخدم الصفحة العادية.",
    arOpenPage: "افتح الصفحة العادية",
    supportedBy: "بدعم من الموصّل المجتمعي",
    signIn: "تسجيل الدخول",
    savedCard: "⭐ حُفظت في بطاقاتي الحية",
    notListed: "هذا المنتج مخفي حالياً من القائمة العامة.",
    readAloud: "🔊 اقرأ بصوت عالٍ",
    stopReading: "⏹ إيقاف القراءة",
    largeText: "Aa نص أكبر",
    contrast: "◐ تباين عالٍ",
    a11yBar: "إمكانية الوصول",
    signVersion: "🤟 نسخة بلغة الإشارة",
    standardVersion: "▶ النسخة العادية",
    podBadge: "صُنع بيد أحد أصحاب الهمم",
    notifyMe: "🔔 أبلغني",
    notifyTitle: "🔔 احجز من الحصاد القادم",
    notifyLead: "أخبر المنتج بما تريده من الحصاد أو المخزون القادم. لا دفع الآن: سيراسلك عندما يصبح جاهزاً وتؤكد حينها.",
    reserveQty: "كم تريد؟ (اختياري)",
    reserveNone: "أخبرني فقط",
    notifyAny: "أي منتج",
    notifyConsent: "أوافق على أن يتواصل معي هذا المنتج بشأن المخزون الجديد.",
    notifySubmit: "أبلغني",
    notifyDone: "تم! سيخبرك المنتج.",
    priceLabel: "السعر",
    availabilityLabel: "التوفر",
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

export async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || (opts.body ? "POST" : "GET"),
    headers: opts.body ? { "Content-Type": "application/json" } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && location.pathname.startsWith("/dashboard")) {
    location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    throw new Error("Login required");
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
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
