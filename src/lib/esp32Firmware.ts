import {
  ESP32_ALARM_RX_CHAR_UUID,
  ESP32_ALARM_SERVICE_UUID,
  ESP32_ALARM_TX_CHAR_UUID,
} from "./esp32Ble";
import type { AlarmConfig } from "../types/vehicle";

export const ESP32_PIN_MAP = [
  {
    gpio: "GPIO 25",
    component: "ريلاي 1 — قفل الأبواب (LOCK)",
    componentEn: "Relay 1 — Door Lock",
    trigger: "نبضة 450ms (ACTIVE LOW)",
    triggerEn: "450ms pulse (ACTIVE LOW)",
  },
  {
    gpio: "GPIO 26",
    component: "ريلاي 2 — فتح الأبواب (UNLOCK)",
    componentEn: "Relay 2 — Door Unlock",
    trigger: "نبضة 450ms (ACTIVE LOW)",
    triggerEn: "450ms pulse (ACTIVE LOW)",
  },
  {
    gpio: "GPIO 27",
    component: "ريلاي 3 — السارينة / البوق (SIREN)",
    componentEn: "Relay 3 — Siren / Horn",
    trigger: "تشغيل مستمر عند الإنذار",
    triggerEn: "Latched during alarm",
  },
  {
    gpio: "GPIO 14",
    component: "ريلاي 4 — إشارات الانتظار (HAZARD)",
    componentEn: "Relay 4 — Hazard Lights",
    trigger: "وميض متقطع 450ms",
    triggerEn: "450ms toggle flash",
  },
  {
    gpio: "GPIO 13",
    component: "ريلاي 5 — وحدة رفع الزجاج (WINDOW UP)",
    componentEn: "Relay 5 — Window Closer Module",
    trigger: "نبضة تفعيل لوحدة الرفع التلقائي",
    triggerEn: "Trigger pulse for auto closer",
  },
  {
    gpio: "GPIO 32",
    component: "حساس الصدمات / الاهتزاز (SW-420)",
    componentEn: "Shock / Vibration Sensor (SW-420)",
    trigger: "مدخل رقمي (HIGH عند الاهتزاز)",
    triggerEn: "Digital input (HIGH on shock)",
  },
  {
    gpio: "GPIO 33",
    component: "حساس فتح الأبواب (Door Switch)",
    componentEn: "Door Switch Sensor",
    trigger: "INPUT_PULLUP (LOW عند الفتح)",
    triggerEn: "INPUT_PULLUP (LOW when open)",
  },
  {
    gpio: "GPIO 0",
    component: "زر BOOT المدمج (إعادة تعيين الهاتف المقترن)",
    componentEn: "Onboard BOOT Button (Reset Owner Phone)",
    trigger: "ضغط مطول 5 ثوانٍ لمسح قفل الهاتف",
    triggerEn: "Hold 5s to clear phone lock",
  },
  {
    gpio: "GPIO 2",
    component: "لمبة LED مدمجة (مؤشر التسليح)",
    componentEn: "Onboard LED (Armed Indicator)",
    trigger: "وميض هادئ عند التسليح",
    triggerEn: "Slow blink when armed",
  },
];

export const ESP32_PARTS_LIST = [
  {
    name: "ESP32 DevKit v1 (30-pin)",
    nameEn: "ESP32 DevKit v1 (30-pin)",
    qty: "1",
    note: "وحدة التحكم الرئيسية مع بلوتوث BLE مدمج وتشفير عتادي",
    noteEn: "Main controller with BLE & hardware crypto",
  },
  {
    name: "وحدة ريلاي 4 أو 5 قنوات (5V Optocoupler)",
    nameEn: "4/5-Channel Relay Module (5V Optocoupler)",
    qty: "1",
    note: "لعزل التيار العالي عن شريحة ESP32 بأمان",
    noteEn: "Isolates car wiring from ESP32 logic",
  },
  {
    name: "وحدة رفع زجاج أوتوماتيك (Window Closer Module)",
    nameEn: "Auto Power-Window Closer Module",
    qty: "1",
    note: "ترفع الـ 4 أبواب بالتتابع مع فصل تلقائي عند الإغلاق",
    noteEn: "Rolls up 4 windows sequentially with auto-cutoff",
  },
  {
    name: "منظم جهد Buck (LM2596 12V → 5V)",
    nameEn: "Buck Converter (LM2596 12V → 5V)",
    qty: "1",
    note: "تحويل جهد بطارية السيارة إلى 5V مستقر",
    noteEn: "Steps car 12V down to regulated 5V",
  },
  {
    name: "حامل فيوز + فيوز سيارة 3A",
    nameEn: "Inline Fuse Holder + 3A Car Fuse",
    qty: "1",
    note: "حماية الدائرة الكهربائية قبل منظم الجهد",
    noteEn: "Protects circuit before voltage regulator",
  },
  {
    name: "حساس اهتزاز SW-420 (أو MPU-6050)",
    nameEn: "SW-420 Vibration Sensor (or MPU-6050)",
    qty: "1",
    note: "كشف محاولات الكسر أو الرفع أو الصدمات",
    noteEn: "Detects impacts, break-ins, or towing",
  },
  {
    name: "علبة بلاستيكية ABS + أسلاك سيارة 18AWG",
    nameEn: "ABS Enclosure + 18AWG Automotive Wire",
    qty: "1",
    note: "تثبيت آمن بعيداً عن الحرارة والرطوبة",
    noteEn: "Safe mounting away from heat and moisture",
  },
];

export function generateEsp32ArduinoCode(config: AlarmConfig): string {
  const safeSecret = (config.secretKey || "a1b2c3d4e5f60718293a4b5c6d7e8f90")
    .trim()
    .toLowerCase()
    .replace(/[^0-9a-f]/g, "")
    .padEnd(32, "0")
    .slice(0, 32);

  const safePasskey = (config.blePasskey || "482915").replace(/[^0-9]/g, "").padEnd(6, "0").slice(0, 6);
  const shockThresholdMs = config.sensitivity === "high" ? 60 : config.sensitivity === "low" ? 320 : 160;

  return `/*
 * marasi — وحدة الإنذار والتحكم بالأقفال ورفع الزجاج عبر البلوتوث (ESP32 BLE)
 * نسخة محمية بـ 3 طبقات أمان لمنع أي هاتف غريب من فتح السيارة:
 *   1) توقيع مشفّر لكل أمر بـ HMAC-SHA256 + رقم عشوائي متغير (Rolling Nonce) لمنع نسخ/إعادة الإشارة.
 *   2) اقتران بلوتوث مشفّر (BLE MITM Bonding) برمز إقران 6 أرقام.
 *   3) قفل على هاتفك الأول فقط (Single-Phone MAC Lock) محفوظ داخل ذاكرة الشريحة (NVS).
 *      (إذا غيّرت هاتفك مستقبلاً: اضغط زر BOOT المدمج لمدة 5 ثوانٍ من داخل السيارة لفك القفل).
 *
 * جميع المكتبات المستخدمة مدمجة افتراضياً في ESP32 Arduino Core (لا تحتاج تثبيت مكتبات خارجية).
 */

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>
#include <BLESecurity.h>
#include <Preferences.h>
#include <mbedtls/md.h>
#include <esp_system.h>

// معرفات GATT مطابقة تماماً لتطبيق «marasi»
#define SERVICE_UUID        "${ESP32_ALARM_SERVICE_UUID}"
#define CHAR_RX_UUID        "${ESP32_ALARM_RX_CHAR_UUID}"
#define CHAR_TX_UUID        "${ESP32_ALARM_TX_CHAR_UUID}"

// مفاتيح الأمان الخاصة بهاتفك فقط (لا تشارك هذا الملف أبداً!)
const char* MASTER_SECRET = "${safeSecret}";
const uint32_t BLE_PASSKEY = ${safePasskey}UL;
const bool SINGLE_PHONE_LOCK = ${config.singlePhoneLock ? "true" : "false"};

// أطراف التوصيل (GPIO)
const int PIN_RELAY_LOCK   = 25;  // ريلاي القفل
const int PIN_RELAY_UNLOCK = 26;  // ريلاي الفتح
const int PIN_RELAY_SIREN  = 27;  // ريلاي السارينة
const int PIN_RELAY_HAZARD = 14;  // ريلاي الفلاشر / الانتظار
const int PIN_RELAY_WINDOW = 13;  // ريلاي تفعيل وحدة رفع الزجاج
const int PIN_SHOCK_SENSOR = 32;  // حساس الصدمات SW-420
const int PIN_DOOR_SWITCH  = 33;  // حساس الباب (موصول مع الأرضي عند الفتح)
const int PIN_RESET_BTN    = 0;   // زر BOOT المدمج لمسح الهاتف المقترن (ضغط 5 ثوانٍ)
const int PIN_STATUS_LED   = 2;   // لمبة ESP32 المدمجة

// معظم وحدات الريلاي المعزولة تعمل بـ ACTIVE LOW
const int RELAY_ON  = LOW;
const int RELAY_OFF = HIGH;

// الإعدادات القابلة للتعديل من التطبيق
unsigned long sirenDurationMs = ${config.sirenDurationSec * 1000}UL;
unsigned long shockDebounceMs = ${shockThresholdMs}UL;
bool autoRearmEnabled = ${config.autoRearm ? "true" : "false"};
bool autoWindowClose = ${config.autoWindowClose ? "true" : "false"};
unsigned long windowPulseMs = ${config.windowCloseSec * 1000}UL;

// حالة الأمان والاتصال
Preferences prefs;
String allowedPhoneMac = "";
String activeClientMac = "";
String currentNonce = "";
int failedAuthCount = 0;
unsigned long lockoutUntilMs = 0;
unsigned long resetHoldStart = 0;

// حالة النظام
bool isLocked = false;
bool isArmed = false;
bool alarmTriggered = false;
bool sirenOn = false;
bool hazardActive = false;
bool doorOpen = false;
bool shockDetected = false;
bool windowsUp = true;
bool windowsRolling = false;
String alarmReason = "";

// مؤقتات غير معطّلة (Non-blocking millis)
unsigned long lockPulseUntil = 0;
unsigned long unlockPulseUntil = 0;
unsigned long windowPulseUntil = 0;
unsigned long sirenUntil = 0;
unsigned long hazardUntil = 0;
unsigned long hazardToggleAt = 0;
bool hazardRelayState = false;
unsigned long shockHighSince = 0;
unsigned long lastNotifyMs = 0;
bool deviceConnected = false;

BLECharacteristic* txChar = nullptr;
BLEServer* bleServer = nullptr;

String generateNonce() {
  uint32_t r1 = esp_random();
  uint32_t r2 = esp_random();
  char buf[17];
  snprintf(buf, sizeof(buf), "%08x%08x", r1, r2);
  return String(buf);
}

String computeHmacHex16(const String& message) {
  unsigned char hmacResult[32];
  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 1);
  mbedtls_md_hmac_starts(&ctx, (const unsigned char*)MASTER_SECRET, strlen(MASTER_SECRET));
  mbedtls_md_hmac_update(&ctx, (const unsigned char*)message.c_str(), message.length());
  mbedtls_md_hmac_finish(&ctx, hmacResult);
  mbedtls_md_free(&ctx);

  char hexBuf[33];
  for (int i = 0; i < 16; i++) {
    snprintf(hexBuf + (i * 2), 3, "%02x", hmacResult[i]);
  }
  hexBuf[32] = '\\0';
  return String(hexBuf);
}

bool constantTimeEqual(const String& a, const String& b) {
  if (a.length() != b.length()) return false;
  uint8_t diff = 0;
  for (size_t i = 0; i < a.length(); i++) {
    diff |= (uint8_t)(a[i] ^ b[i]);
  }
  return diff == 0;
}

void notifyStatus(bool authError = false) {
  if (!txChar || !deviceConnected) return;
  if (currentNonce.length() == 0) {
    currentNonce = generateNonce();
  }
  unsigned long lockRemainSec = 0;
  if (lockoutUntilMs > millis()) {
    lockRemainSec = (lockoutUntilMs - millis()) / 1000UL;
  }

  String json = "{";
  json += "\\"locked\\":" + String(isLocked ? "true" : "false") + ",";
  json += "\\"armed\\":" + String(isArmed ? "true" : "false") + ",";
  json += "\\"alarm\\":" + String(alarmTriggered ? "true" : "false") + ",";
  json += "\\"siren\\":" + String(sirenOn ? "true" : "false") + ",";
  json += "\\"hazard\\":" + String(hazardActive ? "true" : "false") + ",";
  json += "\\"doorOpen\\":" + String(doorOpen ? "true" : "false") + ",";
  json += "\\"shock\\":" + String(shockDetected ? "true" : "false") + ",";
  json += "\\"windowsUp\\":" + String(windowsUp ? "true" : "false") + ",";
  json += "\\"windowsRolling\\":" + String(windowsRolling ? "true" : "false") + ",";
  json += "\\"reason\\":\\"" + alarmReason + "\\",";
  json += "\\"authError\\":" + String(authError ? "true" : "false") + ",";
  json += "\\"lockedOutSec\\":" + String(lockRemainSec) + ",";
  json += "\\"nonce\\":\\"" + currentNonce + "\\"";
  json += "}";
  txChar->setValue(json.c_str());
  txChar->notify();
}

void triggerHazardFlashes(unsigned long durationMs) {
  hazardActive = true;
  hazardUntil = millis() + durationMs;
  hazardToggleAt = millis();
  hazardRelayState = true;
  digitalWrite(PIN_RELAY_HAZARD, RELAY_ON);
}

void triggerWindowRollUp() {
  windowsRolling = true;
  digitalWrite(PIN_RELAY_WINDOW, RELAY_ON);
  windowPulseUntil = millis() + windowPulseMs;
  notifyStatus();
}

void startAlarm(String reason) {
  if (alarmTriggered && sirenOn) return;
  alarmTriggered = true;
  alarmReason = reason;
  sirenOn = true;
  sirenUntil = millis() + sirenDurationMs;
  digitalWrite(PIN_RELAY_SIREN, RELAY_ON);
  triggerHazardFlashes(sirenDurationMs);
  notifyStatus();
}

void stopAlarm() {
  alarmTriggered = false;
  alarmReason = "";
  sirenOn = false;
  hazardActive = false;
  digitalWrite(PIN_RELAY_SIREN, RELAY_OFF);
  digitalWrite(PIN_RELAY_HAZARD, RELAY_OFF);
  notifyStatus();
}

void handleCommand(String raw) {
  raw.trim();

  // طلب تحديث الحالة والحصول على Nonce عشوائي جديد
  if (raw == "NONCE" || raw == "STATUS") {
    currentNonce = generateNonce();
    notifyStatus();
    return;
  }

  // حظر مؤقت عند المحاولات الفاشلة المتكررة (Brute-Force Protection)
  if (millis() < lockoutUntilMs) {
    notifyStatus(true);
    return;
  }

  // صيغة الأمر المشفر: COMMAND_PAYLOAD|HMAC_HEX_32
  int sep = raw.lastIndexOf('|');
  if (sep < 0 || currentNonce.length() == 0) {
    failedAuthCount++;
    if (failedAuthCount >= 5) {
      lockoutUntilMs = millis() + 60000UL;
      failedAuthCount = 0;
    }
    currentNonce = generateNonce();
    notifyStatus(true);
    return;
  }

  String cmd = raw.substring(0, sep);
  String sig = raw.substring(sep + 1);
  sig.toLowerCase();

  String expectedSig = computeHmacHex16(cmd + ":" + currentNonce);
  // تغيير الـ Nonce فوراً بعد كل محاولة لمنع إعادة إرسال أي حزمة مسروقة (Anti-Replay)
  currentNonce = generateNonce();

  if (!constantTimeEqual(sig, expectedSig)) {
    failedAuthCount++;
    Serial.println("[SECURITY] Rejected unauthorized BLE signature!");
    if (failedAuthCount >= 5) {
      lockoutUntilMs = millis() + 60000UL;
      failedAuthCount = 0;
      startAlarm("محاولات اختراق بلوتوث متكررة");
    } else {
      notifyStatus(true);
    }
    return;
  }

  // نجاح التوثيق: صفّر عداد الأخطاء واحفظ عنوان هاتفك كالهاتف الوحيد المسموح له
  failedAuthCount = 0;
  if (SINGLE_PHONE_LOCK && allowedPhoneMac.length() == 0 && activeClientMac.length() > 0) {
    allowedPhoneMac = activeClientMac;
    prefs.putString("owner_mac", allowedPhoneMac);
    Serial.println("[SECURITY] Owner phone locked: " + allowedPhoneMac);
  }

  if (cmd == "LOCK") {
    isLocked = true;
    isArmed = true;
    stopAlarm();
    digitalWrite(PIN_RELAY_LOCK, RELAY_ON);
    lockPulseUntil = millis() + 450;
    triggerHazardFlashes(900);
    if (autoWindowClose) {
      triggerWindowRollUp();
    } else {
      notifyStatus();
    }
  } else if (cmd == "UNLOCK") {
    isLocked = false;
    isArmed = false;
    stopAlarm();
    digitalWrite(PIN_RELAY_UNLOCK, RELAY_ON);
    unlockPulseUntil = millis() + 450;
    triggerHazardFlashes(1400);
    notifyStatus();
  } else if (cmd == "WIN_UP") {
    triggerWindowRollUp();
  } else if (cmd == "ARM") {
    isArmed = true;
    alarmTriggered = false;
    alarmReason = "";
    notifyStatus();
  } else if (cmd == "DISARM") {
    isArmed = false;
    stopAlarm();
  } else if (cmd == "SIREN_ON") {
    startAlarm("تشغيل يدوي من التطبيق");
  } else if (cmd == "SIREN_OFF") {
    stopAlarm();
  } else if (cmd == "HAZARD") {
    triggerHazardFlashes(4000);
    notifyStatus();
  } else if (cmd.startsWith("CFG:")) {
    if (cmd.indexOf("high") >= 0) shockDebounceMs = 60;
    else if (cmd.indexOf("low") >= 0) shockDebounceMs = 320;
    else shockDebounceMs = 160;

    if (cmd.indexOf(":15:") >= 0) sirenDurationMs = 15000UL;
    else if (cmd.indexOf(":60:") >= 0) sirenDurationMs = 60000UL;
    else sirenDurationMs = 30000UL;

    int p1 = cmd.lastIndexOf(':');
    int winSecVal = cmd.substring(p1 + 1).toInt();
    if (winSecVal >= 1 && winSecVal <= 12) windowPulseMs = winSecVal * 1000UL;

    String prefix = cmd.substring(0, p1);
    int p2 = prefix.lastIndexOf(':');
    autoWindowClose = (prefix.substring(p2 + 1) == "1");

    String prefix2 = prefix.substring(0, p2);
    int p3 = prefix2.lastIndexOf(':');
    autoRearmEnabled = (prefix2.substring(p3 + 1) == "1");

    notifyStatus();
  }
}

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer* server, esp_ble_gatts_cb_param_t* param) override {
    char macStr[18];
    snprintf(macStr, sizeof(macStr), "%02X:%02X:%02X:%02X:%02X:%02X",
             param->connect.remote_bda[0], param->connect.remote_bda[1],
             param->connect.remote_bda[2], param->connect.remote_bda[3],
             param->connect.remote_bda[4], param->connect.remote_bda[5]);
    activeClientMac = String(macStr);

    // منع أي هاتف غريب إذا كان الهاتف المالك مسجلاً بالفعل
    if (SINGLE_PHONE_LOCK && allowedPhoneMac.length() > 0 && activeClientMac != allowedPhoneMac) {
      Serial.println("[SECURITY] Blocked unknown phone: " + activeClientMac);
      server->disconnect(param->connect.conn_id);
      return;
    }

    deviceConnected = true;
    currentNonce = generateNonce();
  }

  void onDisconnect(BLEServer* server) override {
    deviceConnected = false;
    activeClientMac = "";
    currentNonce = "";
    server->startAdvertising();
  }
};

class RxCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic* ch) override {
    String val = ch->getValue().c_str();
    if (val.length() > 0) handleCommand(val);
  }
};

void setup() {
  Serial.begin(115200);
  prefs.begin("marasi_sec", false);
  allowedPhoneMac = prefs.getString("owner_mac", "");

  pinMode(PIN_RELAY_LOCK, OUTPUT);
  pinMode(PIN_RELAY_UNLOCK, OUTPUT);
  pinMode(PIN_RELAY_SIREN, OUTPUT);
  pinMode(PIN_RELAY_HAZARD, OUTPUT);
  pinMode(PIN_RELAY_WINDOW, OUTPUT);
  pinMode(PIN_STATUS_LED, OUTPUT);
  pinMode(PIN_SHOCK_SENSOR, INPUT);
  pinMode(PIN_DOOR_SWITCH, INPUT_PULLUP);
  pinMode(PIN_RESET_BTN, INPUT_PULLUP);

  digitalWrite(PIN_RELAY_LOCK, RELAY_OFF);
  digitalWrite(PIN_RELAY_UNLOCK, RELAY_OFF);
  digitalWrite(PIN_RELAY_SIREN, RELAY_OFF);
  digitalWrite(PIN_RELAY_HAZARD, RELAY_OFF);
  digitalWrite(PIN_RELAY_WINDOW, RELAY_OFF);

  BLEDevice::init("Marasi-ESP32-Alarm");
  BLEDevice::setEncryptionLevel(ESP_BLE_SEC_ENCRYPT_MITM);

  // تفعيل تشفير البلوتوث مع رمز إقران 6 أرقام (Passkey Bonding)
  BLESecurity* security = new BLESecurity();
  security->setStaticPIN(BLE_PASSKEY);
  security->setAuthenticationMode(ESP_LE_AUTH_REQ_SC_MITM_BOND);
  security->setCapability(ESP_IO_CAP_OUT);
  security->setInitEncryptionKey(ESP_BLE_ENC_KEY_MASK | ESP_BLE_ID_KEY_MASK);

  bleServer = BLEDevice::createServer();
  bleServer->setCallbacks(new ServerCallbacks());

  BLEService* service = bleServer->createService(SERVICE_UUID);
  txChar = service->createCharacteristic(
    CHAR_TX_UUID,
    BLECharacteristic::PROPERTY_NOTIFY
  );
  txChar->setAccessPermissions(ESP_GATT_PERM_READ_ENC_MITM);
  txChar->addDescriptor(new BLE2902());

  BLECharacteristic* rxChar = service->createCharacteristic(
    CHAR_RX_UUID,
    BLECharacteristic::PROPERTY_WRITE
  );
  rxChar->setAccessPermissions(ESP_GATT_PERM_WRITE_ENC_MITM);
  rxChar->setCallbacks(new RxCallbacks());

  service->start();
  BLEAdvertising* advertising = BLEDevice::getAdvertising();
  advertising->addServiceUUID(SERVICE_UUID);
  advertising->setScanResponse(true);
  BLEDevice::startAdvertising();

  Serial.println("Marasi ESP32 Alarm (HMAC-SHA256 + Passkey Bonded) Ready.");
  if (allowedPhoneMac.length() > 0) {
    Serial.println("Locked to owner MAC: " + allowedPhoneMac);
  } else {
    Serial.println("Waiting for first authenticated owner phone...");
  }
}

void loop() {
  unsigned long now = millis();

  // ضغط مطول 5 ثوانٍ على زر BOOT لمسح الهاتف المقترن عند تغيير التليفون
  if (digitalRead(PIN_RESET_BTN) == LOW) {
    if (resetHoldStart == 0) resetHoldStart = now;
    if (now - resetHoldStart > 5000UL) {
      prefs.remove("owner_mac");
      allowedPhoneMac = "";
      Serial.println("[SECURITY] Owner phone lock cleared via physical BOOT button.");
      for (int i = 0; i < 6; i++) {
        digitalWrite(PIN_STATUS_LED, HIGH); delay(100);
        digitalWrite(PIN_STATUS_LED, LOW); delay(100);
      }
      resetHoldStart = 0;
    }
  } else {
    resetHoldStart = 0;
  }

  // إنهاء نبضة القفل / الفتح
  if (lockPulseUntil > 0 && now >= lockPulseUntil) {
    digitalWrite(PIN_RELAY_LOCK, RELAY_OFF);
    lockPulseUntil = 0;
  }
  if (unlockPulseUntil > 0 && now >= unlockPulseUntil) {
    digitalWrite(PIN_RELAY_UNLOCK, RELAY_OFF);
    unlockPulseUntil = 0;
  }

  // إنهاء تفعيل وحدة رفع الزجاج
  if (windowsRolling && now >= windowPulseUntil) {
    digitalWrite(PIN_RELAY_WINDOW, RELAY_OFF);
    windowsRolling = false;
    windowsUp = true;
    windowPulseUntil = 0;
    notifyStatus();
  }

  // إيقاف السارينة تلقائياً بعد انتهاء المدة
  if (sirenOn && now >= sirenUntil) {
    sirenOn = false;
    digitalWrite(PIN_RELAY_SIREN, RELAY_OFF);
    if (!autoRearmEnabled) alarmTriggered = false;
    notifyStatus();
  }

  // وميض إشارات الانتظار
  if (hazardActive) {
    if (now >= hazardUntil) {
      hazardActive = false;
      hazardRelayState = false;
      digitalWrite(PIN_RELAY_HAZARD, RELAY_OFF);
    } else if (now >= hazardToggleAt) {
      hazardToggleAt = now + 450;
      hazardRelayState = !hazardRelayState;
      digitalWrite(PIN_RELAY_HAZARD, hazardRelayState ? RELAY_ON : RELAY_OFF);
    }
  }

  // قراءة حساس الباب (LOW عند فتح الباب)
  bool currentDoorOpen = (digitalRead(PIN_DOOR_SWITCH) == LOW);
  if (currentDoorOpen != doorOpen) {
    doorOpen = currentDoorOpen;
    if (doorOpen && isArmed) {
      startAlarm("فتح باب أثناء تسليح الإنذار");
    } else {
      notifyStatus();
    }
  }

  // قراءة حساس الاهتزاز مع debounce
  bool rawShock = (digitalRead(PIN_SHOCK_SENSOR) == HIGH);
  if (rawShock) {
    if (shockHighSince == 0) shockHighSince = now;
    if (!shockDetected && (now - shockHighSince >= shockDebounceMs)) {
      shockDetected = true;
      if (isArmed) {
        startAlarm("استشعار صدمة أو اهتزاز قوي");
      } else {
        notifyStatus();
      }
    }
  } else {
    shockHighSince = 0;
    if (shockDetected) {
      shockDetected = false;
      notifyStatus();
    }
  }

  // مؤشر LED مدمج يوضح تسليح الإنذار
  digitalWrite(PIN_STATUS_LED, isArmed ? ((now / 700) % 2 == 0) : LOW);

  // إرسال نبضة تحديث كل 5 ثوانٍ عند الاتصال
  if (deviceConnected && now - lastNotifyMs > 5000) {
    lastNotifyMs = now;
    notifyStatus();
  }

  delay(20);
}
`;
}
