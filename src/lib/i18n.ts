export type Lang = "ar" | "en";

export interface Translations {
  brand: string;
  navRemote: string;
  navWiring: string;
  navCode: string;
  connect: string;
  connecting: string;
  disconnect: string;
  connected: string;
  simulation: string;
  lock: string;
  unlock: string;
  windows: string;
  windowsRolling: string;
  arm: string;
  armed: string;
  disarmed: string;
  siren: string;
  silence: string;
  flash: string;
  demo: string;
  stop: string;
  lockedState: string;
  unlockedState: string;
  alarmActive: string;
  winStatusTitle: string;
  winClosed: string;
  winOpen: string;
  winRolling: string;
  winFL: string;
  winFR: string;
  winRL: string;
  winRR: string;
  relaysTitle: string;
  settingsTitle: string;
  autoWinClose: string;
  on: string;
  off: string;
  winDuration: string;
  secUnit: string;
  shockSens: string;
  low: string;
  medium: string;
  high: string;
  securityTitle: string;
  secretKey: string;
  passkey: string;
  ownerLock: string;
  testTriggers: string;
  testWinDown: string;
  testDoor: string;
  testShock: string;
  resetSensors: string;
  activityLog: string;
  clear: string;
  emptyLog: string;
  pinMapTitle: string;
  partsTitle: string;
  copy: string;
  copied: string;
  downloadIno: string;
  doorOpenAlert: string;
  shockAlert: string;
  doorClosed: string;
  shockCalm: string;
  sensorDoor: string;
  sensorShock: string;
  evLabels: Record<string, string>;
}

const AR: Translations = {
  brand: "marasi",
  navRemote: "الريموت",
  navWiring: "التوصيل",
  navCode: "الكود",
  connect: "ربط ESP32",
  connecting: "جاري الربط...",
  disconnect: "قطع",
  connected: "متصل",
  simulation: "وضع التجربة",
  lock: "قفل",
  unlock: "فتح",
  windows: "الزجاج",
  windowsRolling: "جاري الرفع...",
  arm: "تسليح",
  armed: "مسلّح",
  disarmed: "غير مسلّح",
  siren: "السارينة",
  silence: "إسكات",
  flash: "فلاش",
  demo: "تجربة",
  stop: "إيقاف",
  lockedState: "مقفلة ومحمية",
  unlockedState: "مفتوحة",
  alarmActive: "إنذار نشط",
  winStatusTitle: "زجاج الأبواب",
  winClosed: "مغلق",
  winOpen: "مفتوح",
  winRolling: "جاري الرفع",
  winFL: "أمام يسار",
  winFR: "أمام يمين",
  winRL: "خلف يسار",
  winRR: "خلف يمين",
  relaysTitle: "مخارج ESP32",
  settingsTitle: "الإعدادات",
  autoWinClose: "رفع الزجاج تلقائياً عند القفل",
  on: "مفعّل",
  off: "موقوف",
  winDuration: "مدة الرفع",
  secUnit: "ث",
  shockSens: "حساسية الصدمات",
  low: "خفيفة",
  medium: "متوسطة",
  high: "عالية",
  securityTitle: "حماية هاتفي فقط",
  secretKey: "مفتاح التشفير",
  passkey: "رمز الإقران",
  ownerLock: "قفل على أول هاتف فقط",
  testTriggers: "اختبار الحساسات",
  testWinDown: "إنزال زجاج",
  testDoor: "فتح باب",
  testShock: "صدمة",
  resetSensors: "تصفير",
  activityLog: "السجل",
  clear: "مسح",
  emptyLog: "لا توجد أحداث",
  pinMapTitle: "أطراف ESP32",
  partsTitle: "القطع المطلوبة",
  copy: "نسخ",
  copied: "تم النسخ",
  downloadIno: "تحميل .ino",
  doorOpenAlert: "باب مفتوح",
  shockAlert: "اهتزاز مرصود",
  doorClosed: "مغلقة",
  shockCalm: "مستقر",
  sensorDoor: "الأبواب",
  sensorShock: "الاهتزاز",
  evLabels: {
    lock: "قفل",
    unlock: "فتح",
    arm: "تسليح",
    disarm: "إلغاء",
    alarm: "إنذار",
    door: "باب",
    shock: "صدمة",
    siren: "سارينة",
    window: "زجاج",
    system: "نظام",
  },
};

const EN: Translations = {
  brand: "marasi",
  navRemote: "Remote",
  navWiring: "Wiring",
  navCode: "Firmware",
  connect: "Connect ESP32",
  connecting: "Connecting...",
  disconnect: "Disconnect",
  connected: "Connected",
  simulation: "Demo Mode",
  lock: "Lock",
  unlock: "Unlock",
  windows: "Windows",
  windowsRolling: "Closing...",
  arm: "Arm",
  armed: "Armed",
  disarmed: "Disarmed",
  siren: "Siren",
  silence: "Silence",
  flash: "Flash",
  demo: "Demo",
  stop: "Stop",
  lockedState: "Locked & Armed",
  unlockedState: "Unlocked",
  alarmActive: "Alarm Active",
  winStatusTitle: "Power Windows",
  winClosed: "Closed",
  winOpen: "Open",
  winRolling: "Closing",
  winFL: "Front L",
  winFR: "Front R",
  winRL: "Rear L",
  winRR: "Rear R",
  relaysTitle: "ESP32 Relays",
  settingsTitle: "Settings",
  autoWinClose: "Auto-close windows on lock",
  on: "On",
  off: "Off",
  winDuration: "Close pulse",
  secUnit: "s",
  shockSens: "Shock sensitivity",
  low: "Low",
  medium: "Medium",
  high: "High",
  securityTitle: "Owner Phone Lock",
  secretKey: "Secret Key",
  passkey: "Passkey",
  ownerLock: "Lock to first paired phone",
  testTriggers: "Sensor test",
  testWinDown: "Open windows",
  testDoor: "Open door",
  testShock: "Shock",
  resetSensors: "Reset",
  activityLog: "Activity",
  clear: "Clear",
  emptyLog: "No events yet",
  pinMapTitle: "ESP32 Pinout",
  partsTitle: "Bill of Materials",
  copy: "Copy",
  copied: "Copied",
  downloadIno: "Download .ino",
  doorOpenAlert: "Door open",
  shockAlert: "Shock detected",
  doorClosed: "Closed",
  shockCalm: "Stable",
  sensorDoor: "Doors",
  sensorShock: "Shock",
  evLabels: {
    lock: "Lock",
    unlock: "Unlock",
    arm: "Arm",
    disarm: "Disarm",
    alarm: "Alarm",
    door: "Door",
    shock: "Shock",
    siren: "Siren",
    window: "Window",
    system: "System",
  },
};

export const I18N: Record<Lang, Translations> = { ar: AR, en: EN };
