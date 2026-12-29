// Real Web Bluetooth BLE OBD-II transport for ELM327 / Vgate iCar Pro / Veepeak adapters.
// Note: Standard browsers expose Web Bluetooth only on HTTPS/localhost and outside restricted iframes.

const KNOWN_OBD_SERVICES: string[] = [
  "0000fff0-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
];

const KNOWN_WRITE_CHARS: string[] = [
  "0000fff2-0000-1000-8000-00805f9b34fb",
  "0000ffe1-0000-1000-8000-00805f9b34fb",
  "00002af1-0000-1000-8000-00805f9b34fb",
  "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f",
];

const KNOWN_NOTIFY_CHARS: string[] = [
  "0000fff1-0000-1000-8000-00805f9b34fb",
  "0000ffe1-0000-1000-8000-00805f9b34fb",
  "00002af0-0000-1000-8000-00805f9b34fb",
  "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f",
];

interface BluetoothDeviceLike {
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<BluetoothRemoteGATTServerLike>;
    disconnect: () => void;
  };
  addEventListener: (event: string, listener: () => void) => void;
}

interface BluetoothRemoteGATTServerLike {
  getPrimaryService: (uuid: string) => Promise<BluetoothRemoteGATTServiceLike>;
}

interface BluetoothRemoteGATTServiceLike {
  getCharacteristic: (uuid: string) => Promise<BluetoothRemoteGATTCharacteristicLike>;
  getCharacteristics: () => Promise<BluetoothRemoteGATTCharacteristicLike[]>;
}

interface BluetoothRemoteGATTCharacteristicLike {
  uuid: string;
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
    notify?: boolean;
    indicate?: boolean;
  };
  value?: DataView;
  startNotifications: () => Promise<BluetoothRemoteGATTCharacteristicLike>;
  addEventListener: (event: string, listener: (e: Event) => void) => void;
  writeValue: (data: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (data: BufferSource) => Promise<void>;
}

interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice: (options: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<BluetoothDeviceLike>;
  };
}

export interface ObdParsedReading {
  rpm?: number;
  speedKmh?: number;
  coolantTempC?: number;
  fuelPercent?: number;
  throttlePercent?: number;
  batteryVolts?: number;
  dtcCodes?: string[];
  raw: string;
  meaningAr: string;
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== "undefined" && "bluetooth" in navigator && Boolean((navigator as NavigatorWithBluetooth).bluetooth);
}

export function parseObdResponse(command: string, raw: string): ObdParsedReading {
  const clean = raw.replace(/[\r\n>\s]/g, "").toUpperCase();
  const cmd = command.trim().toUpperCase();

  if (cmd === "ATRV") {
    const match = raw.match(/(\d+(?:\.\d+)?)\s*V/i);
    if (match) {
      const volts = parseFloat(match[1]);
      return { batteryVolts: volts, raw, meaningAr: `جهد البطارية: ${volts.toFixed(1)} فولت` };
    }
  }

  // Mode 01 PID 0C: RPM -> ((A*256)+B)/4
  const rpmMatch = clean.match(/410C([0-9A-F]{2})([0-9A-F]{2})/);
  if (rpmMatch) {
    const a = parseInt(rpmMatch[1], 16);
    const b = parseInt(rpmMatch[2], 16);
    const rpm = Math.round((a * 256 + b) / 4);
    return { rpm, raw, meaningAr: `سرعة دوران المحرك: ${rpm} RPM` };
  }

  // Mode 01 PID 0D: Speed -> A km/h
  const speedMatch = clean.match(/410D([0-9A-F]{2})/);
  if (speedMatch) {
    const speedKmh = parseInt(speedMatch[1], 16);
    return { speedKmh, raw, meaningAr: `السرعة: ${speedKmh} كم/س` };
  }

  // Mode 01 PID 05: Coolant Temp -> A - 40
  const coolantMatch = clean.match(/4105([0-9A-F]{2})/);
  if (coolantMatch) {
    const coolantTempC = parseInt(coolantMatch[1], 16) - 40;
    return { coolantTempC, raw, meaningAr: `حرارة سائل التبريد: ${coolantTempC}°م` };
  }

  // Mode 01 PID 2F: Fuel level -> (A * 100) / 255
  const fuelMatch = clean.match(/412F([0-9A-F]{2})/);
  if (fuelMatch) {
    const fuelPercent = Math.round((parseInt(fuelMatch[1], 16) * 100) / 255);
    return { fuelPercent, raw, meaningAr: `مستوى الوقود: ${fuelPercent}%` };
  }

  // Mode 01 PID 11: Throttle -> (A * 100) / 255
  const throttleMatch = clean.match(/4111([0-9A-F]{2})/);
  if (throttleMatch) {
    const throttlePercent = Math.round((parseInt(throttleMatch[1], 16) * 100) / 255);
    return { throttlePercent, raw, meaningAr: `فتحة الخانق: ${throttlePercent}%` };
  }

  // Mode 03: DTC codes
  if (clean.startsWith("43")) {
    const body = clean.slice(2);
    const dtcCodes: string[] = [];
    const prefixes = ["P", "C", "B", "U"];
    for (let i = 0; i + 4 <= body.length; i += 4) {
      const hex = body.slice(i, i + 4);
      if (hex === "0000") continue;
      const firstNibble = parseInt(hex[0], 16);
      const prefix = prefixes[(firstNibble >> 2) & 0x3] ?? "P";
      const secondDigit = (firstNibble & 0x3).toString(16).toUpperCase();
      dtcCodes.push(`${prefix}${secondDigit}${hex.slice(1)}`);
    }
    return {
      dtcCodes,
      raw,
      meaningAr: dtcCodes.length > 0 ? `أكواد الأعطال المكتشفة: ${dtcCodes.join("، ")}` : "لا توجد أعطال مسجلة (43 00)",
    };
  }

  if (cmd === "ATZ") {
    return { raw, meaningAr: `تمت إعادة ضبط وصلة OBD-II (${raw.trim() || "ELM327"})` };
  }
  if (clean.includes("OK")) {
    return { raw, meaningAr: "استجابة صحيحة من الوصلة (OK)" };
  }

  return { raw, meaningAr: `استجابة خام: ${raw.trim() || "بدون بيانات"}` };
}

export class ObdBluetoothSession {
  private device: BluetoothDeviceLike | null = null;
  private writeChar: BluetoothRemoteGATTCharacteristicLike | null = null;
  private notifyChar: BluetoothRemoteGATTCharacteristicLike | null = null;
  private rxBuffer = "";
  private encoder = new TextEncoder();
  private decoder = new TextDecoder();
  private pendingResolve: ((value: string) => void) | null = null;
  private onDisconnectCb?: () => void;

  public get connectedName(): string {
    return this.device?.name || "OBD-II BLE Adapter";
  }

  public get isConnected(): boolean {
    return Boolean(this.device?.gatt?.connected && this.writeChar);
  }

  async connect(onDisconnect?: () => void): Promise<string> {
    this.onDisconnectCb = onDisconnect;
    const bt = (navigator as NavigatorWithBluetooth).bluetooth;
    if (!bt) {
      throw new Error("المتصفح الحالي لا يدعم Web Bluetooth. استخدم Google Chrome أو Edge، أو استمر على وضع المحاكاة.");
    }

    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: KNOWN_OBD_SERVICES,
    });

    this.device = device;
    device.addEventListener("gattserverdisconnected", () => {
      this.writeChar = null;
      this.notifyChar = null;
      this.onDisconnectCb?.();
    });

    const server = await device.gatt?.connect();
    if (!server) {
      throw new Error("تعذر إنشاء اتصال GATT مع وصلة البلوتوث.");
    }

    let matchedService: BluetoothRemoteGATTServiceLike | null = null;
    for (const uuid of KNOWN_OBD_SERVICES) {
      try {
        matchedService = await server.getPrimaryService(uuid);
        break;
      } catch {
        // Try next known OBD-II BLE service UUID
      }
    }

    if (!matchedService) {
      throw new Error("لم يتم العثور على خدمة OBD-II BLE قياسية في هذا الجهاز. تأكد أن الوصلة BLE وليست Bluetooth Classic فقط.");
    }

    const chars = await matchedService.getCharacteristics();
    this.writeChar =
      chars.find((c) => KNOWN_WRITE_CHARS.includes(c.uuid.toLowerCase())) ||
      chars.find((c) => c.properties.write || c.properties.writeWithoutResponse) ||
      null;

    this.notifyChar =
      chars.find((c) => KNOWN_NOTIFY_CHARS.includes(c.uuid.toLowerCase()) && (c.properties.notify || c.properties.indicate)) ||
      chars.find((c) => c.properties.notify || c.properties.indicate) ||
      null;

    if (!this.writeChar || !this.notifyChar) {
      throw new Error("تم الاتصال بالجهاز لكن تعذر الوصول لقنوات القراءة والكتابة (TX/RX).");
    }

    await this.notifyChar.startNotifications();
    this.notifyChar.addEventListener("characteristicvaluechanged", (event: Event) => {
      const target = event.target as unknown as BluetoothRemoteGATTCharacteristicLike;
      if (!target.value) return;
      const chunk = this.decoder.decode(target.value);
      this.rxBuffer += chunk;
      if (this.rxBuffer.includes(">")) {
        const frame = this.rxBuffer.split(">")[0] ?? "";
        this.rxBuffer = "";
        const resolver = this.pendingResolve;
        this.pendingResolve = null;
        resolver?.(frame.trim());
      }
    });

    return this.connectedName;
  }

  async sendCommand(command: string, timeoutMs = 2400): Promise<string> {
    if (!this.writeChar || !this.isConnected) {
      throw new Error("وصلة البلوتوث غير متصلة حالياً.");
    }
    this.rxBuffer = "";
    const payload = this.encoder.encode(`${command.trim().toUpperCase()}\r`);

    const responsePromise = new Promise<string>((resolve) => {
      const timer = window.setTimeout(() => {
        if (this.pendingResolve === done) {
          this.pendingResolve = null;
          resolve(this.rxBuffer.trim() || "NO DATA");
        }
      }, timeoutMs);

      const done = (val: string) => {
        window.clearTimeout(timer);
        resolve(val);
      };
      this.pendingResolve = done;
    });

    if (this.writeChar.properties.writeWithoutResponse && this.writeChar.writeValueWithoutResponse) {
      await this.writeChar.writeValueWithoutResponse(payload);
    } else {
      await this.writeChar.writeValue(payload);
    }

    return responsePromise;
  }

  disconnect(): void {
    try {
      this.device?.gatt?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.writeChar = null;
    this.notifyChar = null;
  }
}

export function simulateObdCommand(
  command: string,
  state: {
    rpm: number;
    speedKmh: number;
    coolantTempC: number;
    fuelPercent: number;
    throttlePercent: number;
    batteryVolts: number;
    dtcCodes: string[];
  },
): string {
  const cmd = command.trim().toUpperCase();
  const hex2 = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).toUpperCase().padStart(2, "0");

  switch (cmd) {
    case "ATZ":
      return "ELM327 v2.2 (Masar Sim)";
    case "ATE0":
    case "ATL0":
    case "ATSP0":
      return "OK";
    case "ATRV":
      return `${state.batteryVolts.toFixed(1)}V`;
    case "010C": {
      const rawRpm = Math.round(state.rpm * 4);
      const a = (rawRpm >> 8) & 0xff;
      const b = rawRpm & 0xff;
      return `41 0C ${hex2(a)} ${hex2(b)}`;
    }
    case "010D":
      return `41 0D ${hex2(state.speedKmh)}`;
    case "0105":
      return `41 05 ${hex2(state.coolantTempC + 40)}`;
    case "012F":
      return `41 2F ${hex2((state.fuelPercent * 255) / 100)}`;
    case "0111":
      return `41 11 ${hex2((state.throttlePercent * 255) / 100)}`;
    case "03": {
      if (state.dtcCodes.length === 0) return "43 00 00";
      const prefixMap: Record<string, number> = { P: 0, C: 1, B: 2, U: 3 };
      const encoded = state.dtcCodes.map((code) => {
        const p = prefixMap[code[0]] ?? 0;
        const second = parseInt(code[1] || "0", 16) & 0x3;
        const firstHex = ((p << 2) | second).toString(16).toUpperCase();
        const rest = code.slice(2).padEnd(3, "0").slice(0, 3);
        return `${firstHex}${rest[0]} ${rest.slice(1)}`;
      });
      return `43 ${encoded.join(" ")}`;
    }
    default:
      return "OK";
  }
}
