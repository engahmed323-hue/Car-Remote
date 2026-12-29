// Unified BLE transport for the Marasi ESP32 Alarm & Central Lock unit.
// Uses native Android/iOS BLE via @capacitor-community/bluetooth-le inside the APK,
// and falls back seamlessly to Web Bluetooth API in desktop Chrome/Edge.
// All commands are signed with HMAC-SHA256 + rolling nonce (zero plaintext secrets).

import { Capacitor } from "@capacitor/core";
import { BleClient } from "@capacitor-community/bluetooth-le";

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

export function isBleSupportedOnDevice(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  return typeof navigator !== "undefined" && "bluetooth" in navigator && Boolean((navigator as NavigatorWithBle).bluetooth);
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
  return Array.from(sigBytes.slice(0, 16))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export class Esp32AlarmBleSession {
  // Web Bluetooth refs
  private device: BleDeviceLike | null = null;
  private rxChar: BleCharLike | null = null;
  private txChar: BleCharLike | null = null;

  // Native Capacitor BLE refs
  private nativeDeviceId: string | null = null;
  private nativeDeviceName: string | null = null;
  private usingNative = false;

  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private currentNonce = "";

  public get isConnected(): boolean {
    if (this.usingNative) return Boolean(this.nativeDeviceId);
    return Boolean(this.device?.gatt?.connected && this.rxChar);
  }

  public get deviceName(): string {
    if (this.usingNative) return this.nativeDeviceName || "Marasi-ESP32-Alarm";
    return this.device?.name || "Marasi-ESP32-Alarm";
  }

  public get hasNonce(): boolean {
    return this.currentNonce.length > 0;
  }

  private handleIncomingRaw(
    raw: string,
    onNotify: (payload: Esp32NotificationPayload, raw: string) => void,
  ): void {
    try {
      const parsed = JSON.parse(raw) as Esp32NotificationPayload;
      if (typeof parsed.nonce === "string" && parsed.nonce.length > 0) {
        this.currentNonce = parsed.nonce;
      }
      onNotify(parsed, raw);
    } catch {
      onNotify({}, raw);
    }
  }

  async connect(options: {
    onNotify: (payload: Esp32NotificationPayload, raw: string) => void;
    onDisconnect: () => void;
  }): Promise<string> {
    if (Capacitor.isNativePlatform()) {
      this.usingNative = true;
      await BleClient.initialize();
      const device = await BleClient.requestDevice({
        services: [ESP32_ALARM_SERVICE_UUID],
        optionalServices: [ESP32_ALARM_SERVICE_UUID],
      });

      this.nativeDeviceId = device.deviceId;
      this.nativeDeviceName = device.name || "Marasi-ESP32-Alarm";

      await BleClient.connect(device.deviceId, () => {
        this.nativeDeviceId = null;
        this.currentNonce = "";
        options.onDisconnect();
      });

      await BleClient.startNotifications(
        device.deviceId,
        ESP32_ALARM_SERVICE_UUID,
        ESP32_ALARM_TX_CHAR_UUID,
        (value: DataView) => {
          const raw = this.decoder.decode(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)).trim();
          this.handleIncomingRaw(raw, options.onNotify);
        },
      );

      await this.sendRawCommand("NONCE");
      return this.deviceName;
    }

    // Web Bluetooth fallback (Chrome / Edge)
    this.usingNative = false;
    const bt = (navigator as NavigatorWithBle).bluetooth;
    if (!bt) {
      throw new Error("البلوتوث غير مدعوم في هذا المتصفح — ثبّت تطبيق APK على أندرويد أو استخدم Chrome.");
    }

    const device = await bt.requestDevice({
      filters: [{ services: [ESP32_ALARM_SERVICE_UUID] }, { namePrefix: "Marasi" }, { namePrefix: "Masar" }],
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
      throw new Error("تعذر الاتصال بـ ESP32.");
    }

    const service = await server.getPrimaryService(ESP32_ALARM_SERVICE_UUID);
    this.rxChar = await service.getCharacteristic(ESP32_ALARM_RX_CHAR_UUID);
    this.txChar = await service.getCharacteristic(ESP32_ALARM_TX_CHAR_UUID);

    await this.txChar.startNotifications();
    this.txChar.addEventListener("characteristicvaluechanged", (ev: Event) => {
      const target = ev.target as unknown as BleCharLike;
      if (!target.value) return;
      const raw = this.decoder.decode(target.value).trim();
      this.handleIncomingRaw(raw, options.onNotify);
    });

    await this.sendRawCommand("NONCE");
    return this.deviceName;
  }

  async sendRawCommand(command: string): Promise<void> {
    const bytes = this.encoder.encode(command.trim());

    if (this.usingNative) {
      if (!this.nativeDeviceId) throw new Error("وحدة ESP32 غير متصلة.");
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      await BleClient.write(
        this.nativeDeviceId,
        ESP32_ALARM_SERVICE_UUID,
        ESP32_ALARM_RX_CHAR_UUID,
        view,
      );
      return;
    }

    if (!this.rxChar || !this.isConnected) {
      throw new Error("وحدة ESP32 غير متصلة.");
    }
    await this.rxChar.writeValue(bytes);
  }

  async sendSignedCommand(secretKeyHex: string, commandPayload: string): Promise<void> {
    if (!this.isConnected) {
      throw new Error("وحدة ESP32 غير متصلة.");
    }
    if (!this.currentNonce) {
      await this.sendRawCommand("NONCE");
      throw new Error("جاري تحديث شفرة الأمان — أعد الضغط.");
    }
    const activeNonce = this.currentNonce;
    this.currentNonce = "";
    const signature = await signEsp32Command(secretKeyHex, commandPayload, activeNonce);
    await this.sendRawCommand(`${commandPayload}|${signature}`);
  }

  disconnect(): void {
    if (this.usingNative && this.nativeDeviceId) {
      const id = this.nativeDeviceId;
      this.nativeDeviceId = null;
      this.currentNonce = "";
      BleClient.disconnect(id).catch(() => {});
      return;
    }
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
