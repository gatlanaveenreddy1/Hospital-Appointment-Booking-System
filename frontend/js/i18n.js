(function initMahaCareI18n() {
  const STORAGE_KEY = 'mahacare_lang';

  // Comprehensive list of world and Indian regional languages
  const LANGUAGES = [
    { code: 'en', label: 'English' },
    { code: 'hi', label: 'हिन्दी (Hindi)' },
    { code: 'te', label: 'తెలుగు (Telugu)' },
    { code: 'ta', label: 'தமிழ் (Tamil)' },
    { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
    { code: 'ml', label: 'മലയാളം (Malayalam)' },
    { code: 'mr', label: 'मराठी (Marathi)' },
    { code: 'gu', label: 'ગુજરાતી (Gujarati)' },
    { code: 'bn', label: 'বাংলা (Bengali)' },
    { code: 'pa', label: 'ਪੰਜਾਬੀ (Punjabi)' },
    { code: 'or', label: 'ଓଡ଼ିଆ (Odia)' },
    { code: 'as', label: 'অসমীয়া (Assamese)' },
    { code: 'ur', label: 'اردو (Urdu)' },
    { code: 'sa', label: 'संस्कृतम् (Sanskrit)' },
    { code: 'ne', label: 'नेपाली (Nepali)' },
    { code: 'si', label: 'සිංහල (Sinhala)' },
    { code: 'sd', label: 'سنڌي (Sindhi)' },
    { code: 'kok', label: 'कोंकणी (Konkani)' },
    { code: 'mai', label: 'मैथिली (Maithili)' },
    { code: 'doi', label: 'डोगरी (Dogri)' },
    { code: 'mni-Mtei', label: 'মৈতৈলোন্ (Manipuri)' },
    { code: 'ar', label: 'العربية (Arabic)' },
    { code: 'es', label: 'Español (Spanish)' },
    { code: 'fr', label: 'Français (French)' },
    { code: 'de', label: 'Deutsch (German)' },
    { code: 'it', label: 'Italiano (Italian)' },
    { code: 'pt', label: 'Português (Portuguese)' },
    { code: 'ru', label: 'Русский (Russian)' },
    { code: 'zh-CN', label: '中文 简体 (Chinese Simplified)' },
    { code: 'zh-TW', label: '中文 繁體 (Chinese Traditional)' },
    { code: 'ja', label: '日本語 (Japanese)' },
    { code: 'ko', label: '한국어 (Korean)' },
    { code: 'th', label: 'ไทย (Thai)' },
    { code: 'vi', label: 'Tiếng Việt (Vietnamese)' },
    { code: 'id', label: 'Bahasa Indonesia' },
    { code: 'ms', label: 'Bahasa Melayu (Malay)' },
    { code: 'tl', label: 'Filipino (Tagalog)' },
    { code: 'tr', label: 'Türkçe (Turkish)' },
    { code: 'fa', label: 'فارسی (Persian)' },
    { code: 'nl', label: 'Nederlands (Dutch)' },
    { code: 'pl', label: 'Polski (Polish)' },
    { code: 'sv', label: 'Svenska (Swedish)' },
    { code: 'no', label: 'Norsk (Norwegian)' },
    { code: 'da', label: 'Dansk (Danish)' },
    { code: 'fi', label: 'Suomi (Finnish)' },
    { code: 'el', label: 'Ελληνικά (Greek)' },
    { code: 'he', label: 'עברית (Hebrew)' },
    { code: 'cs', label: 'Čeština (Czech)' },
    { code: 'hu', label: 'Magyar (Hungarian)' },
    { code: 'ro', label: 'Română (Romanian)' },
    { code: 'uk', label: 'Українська (Ukrainian)' },
    { code: 'bg', label: 'Български (Bulgarian)' },
    { code: 'hr', label: 'Hrvatski (Croatian)' },
    { code: 'sr', label: 'Српски (Serbian)' },
    { code: 'sk', label: 'Slovenčina (Slovak)' },
    { code: 'sl', label: 'Slovenščina (Slovenian)' },
    { code: 'lt', label: 'Lietuvių (Lithuanian)' },
    { code: 'lv', label: 'Latviešu (Latvian)' },
    { code: 'et', label: 'Eesti (Estonian)' },
    { code: 'ca', label: 'Català (Catalan)' },
    { code: 'eu', label: 'Euskara (Basque)' },
    { code: 'gl', label: 'Galego (Galician)' },
    { code: 'ga', label: 'Gaeilge (Irish)' },
    { code: 'cy', label: 'Cymraeg (Welsh)' },
    { code: 'is', label: 'Íslenska (Icelandic)' },
    { code: 'mt', label: 'Malti (Maltese)' },
    { code: 'sq', label: 'Shqip (Albanian)' },
    { code: 'mk', label: 'Македонски (Macedonian)' },
    { code: 'bs', label: 'Bosanski (Bosnian)' },
    { code: 'be', label: 'Беларуская (Belarusian)' },
    { code: 'ka', label: 'ქართული (Georgian)' },
    { code: 'hy', label: 'Հայերեն (Armenian)' },
    { code: 'az', label: 'Azərbaycan (Azerbaijani)' },
    { code: 'kk', label: 'Қазақ (Kazakh)' },
    { code: 'uz', label: 'Oʻzbek (Uzbek)' },
    { code: 'ky', label: 'Кыргызча (Kyrgyz)' },
    { code: 'tg', label: 'Тоҷикӣ (Tajik)' },
    { code: 'tk', label: 'Türkmen (Turkmen)' },
    { code: 'mn', label: 'Монгол (Mongolian)' },
    { code: 'ps', label: 'پښتو (Pashto)' },
    { code: 'ku', label: 'Kurdî (Kurdish)' },
    { code: 'my', label: 'မြန်မာ (Burmese)' },
    { code: 'km', label: 'ខ្មែរ (Khmer)' },
    { code: 'lo', label: 'ລາວ (Lao)' },
    { code: 'sw', label: 'Kiswahili (Swahili)' },
    { code: 'am', label: 'አማርኛ (Amharic)' },
    { code: 'ha', label: 'Hausa' },
    { code: 'yo', label: 'Yorùbá' },
    { code: 'ig', label: 'Igbo' },
    { code: 'zu', label: 'isiZulu (Zulu)' },
    { code: 'xh', label: 'isiXhosa (Xhosa)' },
    { code: 'af', label: 'Afrikaans' },
    { code: 'so', label: 'Soomaali (Somali)' },
    { code: 'om', label: 'Oromoo (Oromo)' },
    { code: 'rw', label: 'Kinyarwanda' },
    { code: 'mg', label: 'Malagasy' },
    { code: 'sn', label: 'chiShona (Shona)' },
    { code: 'ht', label: 'Kreyòl Ayisyen (Haitian Creole)' },
    { code: 'eo', label: 'Esperanto' },
    { code: 'la', label: 'Latina (Latin)' },
    { code: 'haw', label: 'ʻŌlelo Hawaiʻi (Hawaiian)' },
    { code: 'sm', label: 'Gagana Samoa (Samoan)' },
    { code: 'mi', label: 'Te Reo Māori (Maori)' }
  ];

  // Offline fallback dictionary for instant translation of key UI labels
  const OFFLINE_DICT = {
    hi: {
      'Dashboard': 'डैशबोर्ड',
      'View Doctors': 'डॉक्टर देखें',
      'Book Appointment': 'अपॉइंटमेंट बुक करें',
      'Appointment History': 'अपॉइंटमेंट इतिहास',
      'Patient Profile': 'रोगी प्रोफ़ाइल',
      'Logout': 'लॉगआउट',
      'Patient Sign In': 'रोगी लॉगिन',
      'Patient Registration': 'रोगी पंजीकरण',
      'Admin Sign In': 'एडमिन लॉगिन',
      'Doctor Sign In': 'डॉक्टर लॉगिन',
      'Confirm Appointment': 'अपॉइंटमेंट कन्फर्म करें',
      'Cancel': 'रद्द करें',
      'Approve': 'स्वीकृत करें'
    },
    te: {
      'Dashboard': 'డాష్‌బోర్డ్',
      'View Doctors': 'వైద్యులను చూడండి',
      'Book Appointment': 'అపాయింట్‌మెంట్ బుక్ చేయండి',
      'Appointment History': 'అపాయింట్‌మెంట్ చరిత్ర',
      'Patient Profile': 'రోగి ప్రొఫైల్',
      'Logout': 'లాగౌట్',
      'Patient Sign In': 'రోగి లాగిన్',
      'Patient Registration': 'రోగి నమోదు',
      'Admin Sign In': 'అడ్మిన్ లాగిన్',
      'Doctor Sign In': 'వైద్యుని లాగిన్',
      'Confirm Appointment': 'అపాయింట్‌మెంట్ నిర్ధారించండి',
      'Cancel': 'రద్దు చేయండి',
      'Approve': 'ఆమోదించండి'
    },
    ta: {
      'Dashboard': 'டாஷ்போர்டு',
      'View Doctors': 'மருத்துவர்களைக் காண்க',
      'Book Appointment': 'சந்திப்பை முன்பதிவு செய்க',
      'Appointment History': 'சந்திப்பு வரலாறு',
      'Patient Profile': 'நோயாளி சுயவிவரம்',
      'Logout': 'வெளியேறு',
      'Patient Sign In': 'நோயாளி உள்நுழைவு',
      'Confirm Appointment': 'சந்திப்பை உறுதிப்படுத்துக',
      'Cancel': 'ரத்து செய்',
      'Approve': 'அனுமதி'
    },
    es: {
      'Dashboard': 'Panel',
      'View Doctors': 'Ver Médicos',
      'Book Appointment': 'Reservar Cita',
      'Appointment History': 'Historial de Citas',
      'Patient Profile': 'Perfil del Paciente',
      'Logout': 'Cerrar Sesión',
      'Patient Sign In': 'Acceso Paciente',
      'Confirm Appointment': 'Confirmar Cita',
      'Cancel': 'Cancelar',
      'Approve': 'Aprobar'
    },
    fr: {
      'Dashboard': 'Tableau de bord',
      'View Doctors': 'Voir les Médecins',
      'Book Appointment': 'Prendre Rendez-vous',
      'Appointment History': 'Historique des Rendez-vous',
      'Patient Profile': 'Profil du Patient',
      'Logout': 'Déconnexion',
      'Patient Sign In': 'Connexion Patient',
      'Confirm Appointment': 'Confirmer le Rendez-vous',
      'Cancel': 'Annuler',
      'Approve': 'Approuver'
    }
  };

  function getSavedLanguage() {
    try {
      return localStorage.getItem(STORAGE_KEY) || 'en';
    } catch (_err) {
      return 'en';
    }
  }

  function setGoogleTranslateCookie(langCode) {
    const val = langCode === 'en' ? '/en/en' : `/en/${langCode}`;
    document.cookie = `googtrans=${val}; path=/`;
    if (window.location.hostname && window.location.hostname !== 'localhost') {
      document.cookie = `googtrans=${val}; path=/; domain=${window.location.hostname}`;
    }
  }

  function applyOfflineDictionary(langCode) {
    const dict = OFFLINE_DICT[langCode];
    if (!dict) return;

    const selectors = '.nav-links a, .nav-links button, .page-title, .auth-form-panel h2, button[type="submit"], .cancel-booking-btn, .quick-appt-btn';
    document.querySelectorAll(selectors).forEach((el) => {
      if (!el.dataset.originalText) {
        el.dataset.originalText = el.textContent.trim();
      }
      const orig = el.dataset.originalText;
      if (langCode === 'en') {
        el.textContent = orig;
      } else if (dict[orig]) {
        el.textContent = dict[orig];
      }
    });
  }

  function triggerGoogleTranslate(langCode) {
    const gtCombo = document.querySelector('.goog-te-combo');
    if (gtCombo) {
      gtCombo.value = langCode;
      gtCombo.dispatchEvent(new Event('change'));
      return true;
    }
    return false;
  }

  function applyLanguage(langCode, shouldReloadIfNeeded = false) {
    try {
      localStorage.setItem(STORAGE_KEY, langCode);
    } catch (_err) {
      // Ignore storage error
    }

    setGoogleTranslateCookie(langCode);
    document.documentElement.lang = langCode;
    document.documentElement.dir = ['ar', 'ur', 'fa', 'he', 'ps', 'sd'].includes(langCode) ? 'rtl' : 'ltr';

    const triggered = triggerGoogleTranslate(langCode);
    if (!triggered) {
      applyOfflineDictionary(langCode);
      if (shouldReloadIfNeeded && langCode === 'en') {
        window.location.reload();
      }
    }
  }

  function injectGoogleTranslateWidget() {
    if (document.getElementById('google_translate_element')) return;

    const holder = document.createElement('div');
    holder.id = 'google_translate_element';
    holder.className = 'notranslate';
    holder.style.display = 'none';
    document.body.appendChild(holder);

    window.googleTranslateElementInit = function googleTranslateElementInit() {
      if (!window.google || !window.google.translate) return;
      new window.google.translate.TranslateElement(
        {
          pageLanguage: 'en',
          autoDisplay: false
        },
        'google_translate_element'
      );

      const saved = getSavedLanguage();
      if (saved && saved !== 'en') {
        setTimeout(() => triggerGoogleTranslate(saved), 350);
      }
    };

    const script = document.createElement('script');
    script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
    script.async = true;
    script.onerror = () => {
      const saved = getSavedLanguage();
      if (saved && saved !== 'en') {
        applyOfflineDictionary(saved);
      }
    };
    document.body.appendChild(script);
  }

  function buildLanguageSelectorElement(currentLang) {
    const wrapper = document.createElement('div');
    wrapper.className = 'lang-switcher notranslate';

    const label = document.createElement('span');
    label.className = 'lang-icon';
    label.setAttribute('aria-hidden', 'true');
    label.innerHTML =
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>';

    const select = document.createElement('select');
    select.id = 'languageSelector';
    select.className = 'lang-select';
    select.setAttribute('aria-label', 'Change Language');

    LANGUAGES.forEach((lang) => {
      const opt = document.createElement('option');
      opt.value = lang.code;
      opt.textContent = lang.label;
      if (lang.code === currentLang) opt.selected = true;
      select.appendChild(opt);
    });

    select.addEventListener('change', (e) => {
      const chosen = e.target.value;
      applyLanguage(chosen, true);
    });

    wrapper.appendChild(label);
    wrapper.appendChild(select);
    return wrapper;
  }

  function mountLanguageSwitcher() {
    const currentLang = getSavedLanguage();
    setGoogleTranslateCookie(currentLang);
    if (currentLang && currentLang !== 'en') {
      document.documentElement.lang = currentLang;
      document.documentElement.dir = ['ar', 'ur', 'fa', 'he', 'ps', 'sd'].includes(currentLang) ? 'rtl' : 'ltr';
    }

    const selectorEl = buildLanguageSelectorElement(currentLang);
    const navInner = document.querySelector('.navbar-inner');
    if (navInner) {
      const navToggle = navInner.querySelector('.nav-toggle');
      if (navToggle) {
        navInner.insertBefore(selectorEl, navToggle);
      } else {
        navInner.appendChild(selectorEl);
      }
    } else {
      const authPanel = document.querySelector('.auth-form-panel');
      if (authPanel) {
        const topRow = document.createElement('div');
        topRow.className = 'auth-lang-bar';
        topRow.appendChild(selectorEl);
        authPanel.insertBefore(topRow, authPanel.firstChild);
      } else {
        document.body.insertBefore(selectorEl, document.body.firstChild);
      }
    }

    injectGoogleTranslateWidget();
  }

  document.addEventListener('DOMContentLoaded', mountLanguageSwitcher);

  window.MahaCareI18n = {
    LANGUAGES,
    getSavedLanguage,
    applyLanguage
  };
})();
