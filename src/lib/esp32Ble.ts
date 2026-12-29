// Real Web Bluetooth BLE transport for the Masar ESP32 Alarm & Central Lock unit.
// Uses Web Crypto API HMAC-SHA256 challenge-response (rolling nonce) so neither the
// secret key nor static PIN is ever transmitted in plaintext over Bluetooth.

export const ESP32_ALARM_SERVICE_UUID = "4fafc201-1fb5-459e-8fcc-c5c9c331914b";
export const ESP32_ALARM_RX_CHAR_UUID = "beb5483e-36e1-4688-b7f5-ea07361b26a8"; // Write signed commands
export const ESP32_ALARM_TX_CHAR_UUID = "1c95d5e3-d8f7-413a-bf3d-7a2e5d7be87e"; // Notify JSON status + nonce

interface BleDeviceLike {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<BleServerLike>;
    disconnect: () => void;
  };
  addEventListener: (event: string, listener: () => void) => void;
}

interface BleServerLike {
  getPrimaryService: (uuid: string) => Promise<BleServiceLike>;
}

interface BleServiceLike {
  getCharacteristic: (uuid: string) => Promise<BleCharLike>;
}

interface BleCharLike {
  value?: DataView;
  startNotifications: () => Promise<BleCharLike>;
  addEventListener: (event: string, listener: (e: Event) => void) => void;
  writeValue: (data: BufferSource) => Promise<void>;
}

interface NavigatorWithBle extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      filters?: Array<{ services?: string[]; namePrefix?: string }>;
      optionalServices?: string[];
    }) => Promise<BleDeviceLike>;
  };
}

export interface Esp32NotificationPayload {
  locked?: boolean;
  armed?: boolean;
  alarm?: boolean;
  reason?: string;
  siren?: boolean;
  hazard?: boolean;
  doorOpen?: boolean;
  shock?: boolean;
  windowsUp?: boolean;
  windowsRolling?: boolean;
  batt?: number;
  authError?: boolean;
  lockedOutSec?: number;
  nonce?: string;
}

export function generateMasterSecretHex(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateBlePasskey(): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
  } else {
    arr[0] = Math.floor(Math.random() * 900000) + 100000;
  }
  return String(100000 + (arr[0] % 900000));
}

export async function signEsp32Command(
  secretKeyHex: string,
  commandPayload: string,
  nonce: string,
): Promise<string> {
  const enc = new TextEncoder();
  const keyData = enc.encode(secretKeyHex.trim().toLowerCase());
  const message = enc.encode(`${commandPayload}:${nonce}`);

  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    keyData,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sigBuffer = await crypto.subtle.sign("HMAC", cryptoKey, message);
  const sigBytes = new Uint8Array(sigBuffer);
  // First 16 bytes (32 hex chars) fits comfortably in a single BLE write frame
  return Array.from(sigBytes.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export class Esp32AlarmBleSession {
  private device: BleDeviceLike | null = null;
  private rxChar: BleCharLike | null = null;
  private txChar: BleCharLike | null = null;
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private currentNonce = "";

  public get isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.rxChar);
  }

  public get deviceName(): string {
    return this.device?.name || "Masar-ESP32-Alarm";
  }

  public get hasNonce(): boolean {
    return this.currentNonce.length > 0;
  }

  async connect(options: {
    onNotify: (payload: Esp32NotificationPayload, raw: string) => void;
    onDisconnect: () => void;
  }): Promise<string> {
    const bt = (navigator as NavigatorWithBle).bluetooth;
    if (!bt) {
      throw new Error(
        "المتصفح الحالي لا يدعم Web Bluetooth. استخدم Google Chrome أو Edge على الكمبيوتر أو أندرويد للربط المباشر مع ESP32.",
      );
    }

    const device = await bt.requestDevice({
      filters: [{ services: [ESP32_ALARM_SERVICE_UUID] }, { namePrefix: "Masar" }],
      optionalServices: [ESP32_ALARM_SERVICE_UUID],
    });

    this.device = device;
    device.addEventListener("gattserverdisconnected", () => {
      this.rxChar = null;
      this.txChar = null;
      this.currentNonce = "";
      options.onDisconnect();
    });

    const server = await device.gatt?.connect();
    if (!server) {
      throw new Error("تعذر إنشاء اتصال GATT مع شريحة ESP32.");
    }

    const service = await server.getPrimaryService(ESP32_ALARM_SERVICE_UUID);
    this.rxChar = await service.getCharacteristic(ESP32_ALARM_RX_CHAR_UUID);
    this.txChar = await service.getCharacteristic(ESP32_ALARM_TX_CHAR_UUID);

    await this.txChar.startNotifications();
    this.txChar.addEventListener("characteristicvaluechanged", (ev: Event) => {
      const target = ev.target as unknown as BleCharLike;
      if (!target.value) return;
      const raw = this.decoder.decode(target.value).trim();
      try {
        const parsed = JSON.parse(raw) as Esp32NotificationPayload;
        if (typeof parsed.nonce === "string" && parsed.nonce.length > 0) {
          this.currentNonce = parsed.nonce;
        }
        options.onNotify(parsed, raw);
      } catch {
        options.onNotify({}, raw);
      }
    });

    // Request initial status + fresh rolling nonce
    await this.sendRawCommand("NONCE");
    return this.deviceName;
  }

  async sendRawCommand(command: string): Promise<void> {
    if (!this.rxChar || !this.isConnected) {
      throw new Error("وحدة ESP32 غير متصلة عبر البلوتوث حالياً.");
    }
    const bytes = this.encoder.encode(command.trim());
    await this.rxChar.writeValue(bytes);
  }

  async sendSignedCommand(secretKeyHex: string, commandPayload: string): Promise<void> {
    if (!this.rxChar || !this.isConnected) {
      throw new Error("وحدة ESP32 غير متصلة عبر البلوتوث حالياً.");
    }
    if (!this.currentNonce) {
      await this.sendRawCommand("NONCE");
      throw new Error("جاري تحديث شفرة الأمان من الشريحة — اضغط الأمر مرة أخرى بعد لحظة.");
    }
    const activeNonce = this.currentNonce;
    this.currentNonce = ""; // Consume immediately on client side too
    const signature = await signEsp32Command(secretKeyHex, commandPayload, activeNonce);
    await this.sendRawCommand(`${commandPayload}|${signature}`);
  }

  disconnect(): void {
    try {
      this.device?.gatt?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.rxChar = null;
    this.txChar = null;
    this.currentNonce = "";
  }
}
