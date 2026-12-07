import type { fr } from './fr';
type Deep<T> = { -readonly [K in keyof T]: T[K] extends string ? string : Deep<T[K]> };
export const ar: Deep<typeof fr> = {
  tabs: { home: 'الرئيسية', maintenance: 'الصيانة', trips: 'الرحلات', expenses: 'المصاريف', profile: 'الملف' },
  common: {
    cancel: 'إلغاء', save: 'حفظ', delete: 'حذف', edit: 'تعديل', retry: 'إعادة المحاولة',
    close: 'إغلاق', confirm: 'تأكيد', loading: 'جارٍ التحميل…', search: 'بحث', done: 'تم',
    km: 'كم', liters: 'ل', consumption: 'ل/100 كم',
  },
  tagline: 'دراجتك. رحلتك. تحكمك.',
  states: {
    errorTitle: 'حدث خطأ ما',
    errorBody: 'تعذّر تحميل البيانات. تحقق من الاتصال وحاول مرة أخرى.',
    offlineTitle: 'أنت غير متصل',
    offlineBody: 'تظل البيانات المحمّلة متاحة. التعديلات تتطلب اتصالاً.',
  },
  upcoming: {
    maintenance: { title: 'سجل الصيانة', body: 'تتبع تغيير الزيت والفرامل والإطارات والتذكيرات في مرحلة قادمة.' },
    trips: { title: 'رحلاتك', body: 'سجل الرحلات والوجهات وتتبع GPS الاختياري قادم قريباً.' },
    expenses: { title: 'مصاريفك', body: 'الرسوم الشهرية وتوزيع الفئات والسجل قادمة قريباً.' },
    home: { title: 'مرآبك فارغ', body: 'ستظهر لوحة دراجتك هنا بعد إضافة مركبة.' },
  },
  profile: {
    appearance: 'المظهر', theme: 'السمة', themeSystem: 'النظام', themeLight: 'فاتح', themeDark: 'داكن',
    language: 'اللغة', preferences: 'التفضيلات', haptics: 'الاهتزاز التفاعلي',
    hapticsHint: 'اهتزازات خفيفة عند التفاعل', about: 'حول', version: 'الإصدار',
    designSystem: 'نظام التصميم', designSystemHint: 'معاينة المكونات (تطوير)',
    rtlNotice: 'يُطبَّق تغيير اتجاه القراءة بعد إعادة تشغيل التطبيق.',
  },

  auth: {
    welcomeBack: 'مرحباً بعودتك', loginSubtitle: 'سجّل الدخول للعودة إلى مرآبك.',
    login: 'تسجيل الدخول', signup: 'إنشاء حساب', createTitle: 'أنشئ حسابك',
    createSubtitle: 'بضع ثوانٍ لتتحكم في دراجتك.',
    email: 'البريد الإلكتروني', password: 'كلمة المرور', confirm: 'تأكيد كلمة المرور', name: 'الاسم الكامل',
    forgot: 'نسيت كلمة المرور؟', noAccount: 'ليس لديك حساب؟', haveAccount: 'لديك حساب بالفعل؟',
    showPassword: 'إظهار كلمة المرور', hidePassword: 'إخفاء كلمة المرور',
    passwordHint: '8 أحرف على الأقل، مع حرف ورقم.',
    forgotTitle: 'نسيت كلمة المرور', forgotSubtitle: 'أدخل بريدك الإلكتروني وسنرسل لك رابط إعادة التعيين.',
    sendLink: 'إرسال الرابط', backToLogin: 'العودة لتسجيل الدخول',
    resetSent: 'تحقق من بريدك', resetSentBody: 'إذا كان هناك حساب لـ {{email}}، ستصلك رسالة بالتعليمات.',
    verifyTitle: 'تحقق من بريدك الإلكتروني',
    verifyBody: 'أرسلنا رابط تأكيد إلى {{email}}. افتحه على هذا الجهاز لتفعيل حسابك.',
    resend: 'إعادة إرسال الرسالة', resent: 'تمت إعادة الإرسال', verifiedContinue: 'لقد أكدت، تسجيل الدخول',
    notConfigured: 'لم يتم إعداد Supabase. أضف المفاتيح في ملف .env (انظر .env.example).',
    demoButton: 'استكشف في وضع العرض', demoHint: 'بيانات محلية تجريبية بدون خادم. متاح في نسخ التطوير فقط.',
    sessionExpired: 'انتهت صلاحية جلستك. سجّل الدخول مرة أخرى للمتابعة.',
    callbackTitle: 'جارٍ التحقق…', callbackFail: 'لم يعد هذا الرابط صالحاً. اطلب رابطاً جديداً.',
    errors: {
      emailRequired: 'أدخل بريدك الإلكتروني', emailInvalid: 'بريد إلكتروني غير صالح', passwordRequired: 'أدخل كلمة المرور',
      passwordShort: '8 أحرف على الأقل', passwordLetter: 'أضف حرفاً واحداً على الأقل', passwordDigit: 'أضف رقماً واحداً على الأقل',
      passwordMismatch: 'كلمتا المرور غير متطابقتين', nameShort: 'حرفان على الأقل', nameLong: '80 حرفاً كحد أقصى',
      invalid_credentials: 'البريد أو كلمة المرور غير صحيحة.', email_not_confirmed: 'أكّد بريدك الإلكتروني أولاً.',
      user_exists: 'يوجد حساب بهذا البريد بالفعل.', weak_password: 'كلمة المرور ضعيفة جداً.',
      rate_limited: 'محاولات كثيرة. حاول بعد بضع دقائق.', network: 'لا يوجد اتصال. تحقق من الشبكة.',
      not_configured: 'لم يتم إعداد Supabase (انظر .env.example).', unknown: 'حدث خطأ ما. حاول مرة أخرى.',
    },
  },
  account: {
    title: 'الحساب', name: 'الاسم', email: 'البريد الإلكتروني', editName: 'تعديل الاسم', nameSaved: 'تم تحديث الاسم',
    signOut: 'تسجيل الخروج', signOutTitle: 'تسجيل الخروج؟', signOutBody: 'ستحتاج إلى تسجيل الدخول مجدداً للوصول إلى مرآبك.',
    demoBadge: 'وضع العرض', demoNotice: 'أنت تستكشف ببيانات تجريبية. لا يتم حفظ أي شيء على خادم.',
  },
};
