import * as FileSystem from "expo-file-system";

const QUEUE_FILE = `${FileSystem.documentDirectory}tokohadir_offline_queue.json`;

export interface OfflineAttendanceItem {
  id: string;
  type: "clock_in" | "clock_out";
  userId: string;
  storeId: string;
  storeName: string;
  fullName: string;
  lat: number;
  lng: number;
  accuracy: number;
  deviceId: string;
  base64?: string;
  createdAt: string;
}

export async function readOfflineQueue(): Promise<OfflineAttendanceItem[]> {
  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    if (!info.exists) return [];
    const raw = await FileSystem.readAsStringAsync(QUEUE_FILE);
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function writeOfflineQueue(items: OfflineAttendanceItem[]): Promise<void> {
  await FileSystem.writeAsStringAsync(QUEUE_FILE, JSON.stringify(items));
}

export async function enqueueOfflineItem(item: OfflineAttendanceItem): Promise<number> {
  const current = await readOfflineQueue();
  current.push(item);
  await writeOfflineQueue(current);
  return current.length;
}
