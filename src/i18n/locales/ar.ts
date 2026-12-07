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
};
