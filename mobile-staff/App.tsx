import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Linking,
  Modal,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Location from "expo-location";
import { CameraView, useCameraPermissions } from "expo-camera";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import BuildingSilhouette from "./src/components/BuildingSilhouette";
import { supabase } from "./src/lib/supabase";
import {
  base64ToUint8Array,
  calculateHaversineMeters,
  getStableDeviceId,
} from "./src/lib/security";
import {
  enqueueOfflineItem,
  readOfflineQueue,
  writeOfflineQueue,
} from "./src/lib/offlineQueue";

type AuthStep = "splash" | "role" | "pin";
type MainTab = "absen" | "riwayat";

interface StaffUser {
  id: string;
  store_id: string;
  full_name: string;
  job_title: string | null;
  phone_number: string;
  bound_device_id: string | null;
}

interface Store {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  geofence_radius_m: number;
  theme_preset?: string;
}

const THEME_BG_MAP: Record<string, { bg: string; accent: string }> = {
  "emerald-slate": { bg: "#070B14", accent: "#34D399" },
  "ocean-blue": { bg: "#060D1F", accent: "#3B82F6" },
  "warm-amber": { bg: "#140D06", accent: "#F59E0B" },
  "royal-violet": { bg: "#10091D", accent: "#A855F7" },
  "clean-light": { bg: "#0F172A", accent: "#10B981" },
};

interface AttendanceLog {
  id: string;
  attendance_date: string;
  clock_in_at: string;
  clock_out_at?: string | null;
  worked_minutes?: number;
  overtime_minutes?: number;
  distance_meters: number;
  status: "hadir" | "terlambat";
}

function MapPinIcon({ color = "#070B14", size = 34 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z"
        stroke={color}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function App() {
  const [step, setStep] = useState<AuthStep>("splash");
  const [tab, setTab] = useState<MainTab>("absen");
  const [defaultStore, setDefaultStore] = useState<Store | null>(null);

  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);

  const [user, setUser] = useState<StaffUser | null>(null);
  const [store, setStore] = useState<Store | null>(null);
  const [history, setHistory] = useState<AttendanceLog[]>([]);
  const [todayLog, setTodayLog] = useState<AttendanceLog | null>(null);
  const [pendingCount, setPendingCount] = useState(0);

  const [now, setNow] = useState(new Date());
  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    mocked: boolean;
  } | null>(null);
  const [distanceM, setDistanceM] = useState<number | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveType, setLeaveType] = useState<"izin" | "sakit">("izin");
  const [leaveReason, setLeaveReason] = useState("");

  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

  const splashBar = useRef(new Animated.Value(0.25)).current;
  const radarPulse = useRef(new Animated.Value(0)).current;

  // Splash Screen timer + load store info
  useEffect(() => {
    Animated.timing(splashBar, {
      toValue: 1,
      duration: 1500,
      useNativeDriver: false,
    }).start();

    (async () => {
      const { data } = await supabase
        .from("stores")
        .select("*")
        .eq("is_active", true)
        .limit(1);
      if (data?.[0]) setDefaultStore(data[0] as Store);
    })();

    const t = setTimeout(() => {
      setStep((prev) => (prev === "splash" ? "role" : prev));
    }, 1800);
    return () => clearTimeout(t);
  }, [splashBar]);

  // Live clock + radar pulse animation
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(radarPulse, { toValue: 1, duration: 1400, useNativeDriver: true }),
        Animated.timing(radarPulse, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => {
      clearInterval(timer);
      loop.stop();
    };
  }, [radarPulse]);

  const notifyOwner = (storeId: string, message: string) => {
    fetch("https://tokohadir.vercel.app/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId, message }),
    }).catch(() => {});
  };

  const loadHistory = useCallback(async (userId: string) => {
    const { data } = await supabase
      .from("attendance_logs")
      .select(
        "id, attendance_date, clock_in_at, clock_out_at, worked_minutes, overtime_minutes, distance_meters, status"
      )
      .eq("user_id", userId)
      .order("attendance_date", { ascending: false })
      .limit(30);
    if (data) {
      const list = data as AttendanceLog[];
      setHistory(list);
      const todayStr = new Date().toISOString().slice(0, 10);
      setTodayLog(list.find((l) => l.attendance_date === todayStr) ?? null);
    }
  }, []);

  const syncOfflineQueue = useCallback(async () => {
    const queue = await readOfflineQueue();
    setPendingCount(queue.length);
    if (queue.length === 0) return;

    const remaining = [];
    let synced = 0;
    for (const item of queue) {
      try {
        if (item.type === "clock_in" && item.base64) {
          const bytes = base64ToUint8Array(item.base64);
          const filePath = `${item.storeId}/${item.userId}/${Date.now()}.jpg`;
          const { error: upErr } = await supabase.storage
            .from("selfies")
            .upload(filePath, bytes, { contentType: "image/jpeg" });
          if (upErr) throw upErr;
          const { data: pub } = supabase.storage.from("selfies").getPublicUrl(filePath);
          const { data: rpcRes, error: rpcErr } = await supabase.rpc("submit_clock_in", {
            p_user_id: item.userId,
            p_lat: item.lat,
            p_lng: item.lng,
            p_accuracy: item.accuracy,
            p_selfie_url: pub.publicUrl,
            p_device_id: item.deviceId,
            p_device_info: { platform: "android-apk-offline", queuedAt: item.createdAt },
          });
          if (rpcErr) throw rpcErr;
          if (rpcRes?.ok) {
            synced++;
            notifyOwner(
              item.storeId,
              `📸 <b>Absen Masuk Offline Tersinkron (${item.storeName})</b>\nNama: ${item.fullName}\nStatus: ${rpcRes.status}`
            );
          }
        } else if (item.type === "clock_out") {
          const { data: rpcRes, error: rpcErr } = await supabase.rpc("submit_clock_out", {
            p_user_id: item.userId,
            p_lat: item.lat,
            p_lng: item.lng,
            p_accuracy: item.accuracy,
            p_device_id: item.deviceId,
          });
          if (rpcErr) throw rpcErr;
          if (rpcRes?.ok) synced++;
        }
      } catch {
        remaining.push(item);
      }
    }

    await writeOfflineQueue(remaining);
    setPendingCount(remaining.length);
    if (synced > 0 && user) {
      loadHistory(user.id);
    }
  }, [loadHistory, user]);

  useEffect(() => {
    if (!user) return;
    syncOfflineQueue();
    const t = setInterval(syncOfflineQueue, 30000);
    return () => clearInterval(t);
  }, [user, syncOfflineQueue]);

  // Watch GPS when logged in
  useEffect(() => {
    if (!user || !store) return;
    let subscription: Location.LocationSubscription | null = null;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Izin Lokasi Diperlukan", "Aktifkan izin GPS untuk absen.");
        return;
      }
      subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 3500, distanceInterval: 2 },
        (loc) => {
          const lat = loc.coords.latitude;
          const lng = loc.coords.longitude;
          const accuracy = Math.round(loc.coords.accuracy ?? 999);
          const mocked = Boolean(loc.mocked);
          setCoords({ lat, lng, accuracy, mocked });
          setDistanceM(
            calculateHaversineMeters(
              Number(store.latitude),
              Number(store.longitude),
              lat,
              lng
            )
          );
        }
      );
    })();

    return () => {
      subscription?.remove();
    };
  }, [user, store]);

  const handlePinKey = (digit: string) => {
    if (pin.length < 6) {
      const next = pin + digit;
      setPin(next);
    }
  };

  const handleLogin = async () => {
    if (!phone.trim() || pin.trim().length !== 6) {
      Alert.alert("Input Tidak Valid", "Masukkan Nomor HP dan PIN 6 digit.");
      return;
    }
    setLoading(true);
    try {
      const { data: usersData, error: uErr } = await supabase
        .from("users")
        .select("*")
        .eq("role", "staff")
        .eq("phone_number", phone.trim())
        .eq("is_active", true)
        .limit(1);

      if (uErr) throw uErr;
      const found = usersData?.[0];
      if (!found || (found.pin_hash && found.pin_hash !== pin.trim())) {
        throw new Error("Nomor HP atau PIN 6-digit tidak sesuai.");
      }

      const { data: storeData, error: sErr } = await supabase
        .from("stores")
        .select("*")
        .eq("id", found.store_id)
        .single();

      if (sErr || !storeData) throw new Error("Data toko tidak ditemukan.");
      setUser(found as StaffUser);
      setStore(storeData as Store);
      loadHistory(found.id);
    } catch (err) {
      Alert.alert("Gagal Masuk", err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  const openSelfieCamera = async () => {
    if (coords?.mocked) {
      Alert.alert(
        "Fake GPS Terdeteksi",
        "Nonaktifkan aplikasi lokasi palsu (Mock Location) untuk absen."
      );
      return;
    }
    if (!cameraPermission?.granted) {
      const perm = await requestCameraPermission();
      if (!perm.granted) {
        Alert.alert("Izin Kamera Ditolak", "Kamera depan wajib diizinkan.");
        return;
      }
    }
    setCameraOpen(true);
  };

  const takeSelfieAndClockIn = async () => {
    if (!cameraRef.current || !coords || !user || !store) return;
    if (coords.mocked) {
      Alert.alert("Diblokir", "Lokasi palsu (Fake GPS) terdeteksi.");
      return;
    }
    setLoading(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.65,
        base64: true,
      });
      if (!photo?.base64) {
        throw new Error("Gagal mengambil data foto selfie.");
      }

      const bytes = base64ToUint8Array(photo.base64);
      const filePath = `${store.id}/${user.id}/${Date.now()}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from("selfies")
        .upload(filePath, bytes, {
          contentType: "image/jpeg",
          upsert: false,
        });
      if (uploadErr) throw uploadErr;

      const { data: pub } = supabase.storage.from("selfies").getPublicUrl(filePath);
      const deviceId = await getStableDeviceId();

      const { data: rpcRes, error: rpcErr } = await supabase.rpc("submit_clock_in", {
        p_user_id: user.id,
        p_lat: coords.lat,
        p_lng: coords.lng,
        p_accuracy: coords.accuracy,
        p_selfie_url: pub.publicUrl,
        p_device_id: deviceId,
        p_device_info: { platform: "android-apk", mocked: coords.mocked },
      });
      if (rpcErr) throw rpcErr;
      if (!rpcRes?.ok) {
        throw new Error(rpcRes?.error || "Absensi ditolak server.");
      }

      setCameraOpen(false);
      loadHistory(user.id);
      notifyOwner(
        store.id,
        `📸 <b>Absen Masuk (${store.name})</b>\nNama: ${user.full_name}\nStatus: <b>${rpcRes.status}</b>\nJarak: ${rpcRes.distance_meters}m`
      );
      Alert.alert(
        "Absen Berhasil",
        `Kehadiran tercatat (${rpcRes.distance_meters}m • ${rpcRes.status}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error";
      if (msg.toLowerCase().includes("network") || msg.toLowerCase().includes("fetch")) {
        const photoFallback = await cameraRef.current
          ?.takePictureAsync({ quality: 0.55, base64: true })
          .catch(() => null);
        if (photoFallback?.base64) {
          const count = await enqueueOfflineItem({
            id: `${Date.now()}`,
            type: "clock_in",
            userId: user.id,
            storeId: store.id,
            storeName: store.name,
            fullName: user.full_name,
            lat: coords.lat,
            lng: coords.lng,
            accuracy: coords.accuracy,
            deviceId: await getStableDeviceId(),
            base64: photoFallback.base64,
            createdAt: new Date().toISOString(),
          });
          setPendingCount(count);
          setCameraOpen(false);
          Alert.alert(
            "Tersimpan Offline",
            "Koneksi internet terputus. Absen disimpan di HP dan akan dikirim otomatis saat sinyal kembali."
          );
          return;
        }
      }
      Alert.alert("Gagal Absen", msg);
    } finally {
      setLoading(false);
    }
  };

  const handleClockOut = async () => {
    if (!coords || !user || !store) return;
    if (coords.mocked) {
      Alert.alert("Diblokir", "Lokasi palsu (Fake GPS) terdeteksi.");
      return;
    }
    setLoading(true);
    try {
      const deviceId = await getStableDeviceId();
      const { data: rpcRes, error: rpcErr } = await supabase.rpc("submit_clock_out", {
        p_user_id: user.id,
        p_lat: coords.lat,
        p_lng: coords.lng,
        p_accuracy: coords.accuracy,
        p_device_id: deviceId,
      });
      if (rpcErr) throw rpcErr;
      if (!rpcRes?.ok) throw new Error(rpcRes?.error || "Absen pulang ditolak.");

      const jam = Math.floor((rpcRes.worked_minutes ?? 0) / 60);
      const mnt = (rpcRes.worked_minutes ?? 0) % 60;
      loadHistory(user.id);
      notifyOwner(
        store.id,
        `🏠 <b>Absen Pulang (${store.name})</b>\nNama: ${user.full_name}\nTotal Kerja: ${jam}j ${mnt}m\nLembur: ${rpcRes.overtime_minutes ?? 0}m`
      );
      Alert.alert(
        "Absen Pulang Berhasil",
        `Total kerja: ${jam}j ${mnt}m (Lembur: ${rpcRes.overtime_minutes ?? 0} menit).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error";
      if (msg.toLowerCase().includes("network") || msg.toLowerCase().includes("fetch")) {
        const count = await enqueueOfflineItem({
          id: `${Date.now()}`,
          type: "clock_out",
          userId: user.id,
          storeId: store.id,
          storeName: store.name,
          fullName: user.full_name,
          lat: coords.lat,
          lng: coords.lng,
          accuracy: coords.accuracy,
          deviceId: await getStableDeviceId(),
          createdAt: new Date().toISOString(),
        });
        setPendingCount(count);
        Alert.alert(
          "Tersimpan Offline",
          "Absen pulang disimpan di HP dan akan dikirim otomatis saat sinyal kembali."
        );
      } else {
        Alert.alert("Gagal Absen Pulang", msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const submitLeave = async () => {
    if (!user || !store || !leaveReason.trim()) {
      Alert.alert("Alasan Wajib Diisi", "Tuliskan alasan izin atau sakit.");
      return;
    }
    setLoading(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const { error } = await supabase.from("leave_requests").insert({
        store_id: store.id,
        user_id: user.id,
        leave_type: leaveType,
        start_date: today,
        end_date: today,
        reason: leaveReason.trim(),
      });
      if (error) throw error;
      notifyOwner(
        store.id,
        `📝 <b>Pengajuan ${leaveType.toUpperCase()} (${store.name})</b>\nNama: ${user.full_name}\nAlasan: ${leaveReason.trim()}`
      );
      setLeaveReason("");
      setLeaveOpen(false);
      Alert.alert("Terkirim", "Pengajuan izin/sakit berhasil dikirim ke pemilik toko.");
    } catch (err) {
      Alert.alert("Gagal", err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  // =========================================================================
  // 1. SPLASH SCREEN
  // =========================================================================
  if (!user && step === "splash") {
    const barWidth = splashBar.interpolate({
      inputRange: [0, 1],
      outputRange: ["20%", "100%"],
    });
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle="light-content" backgroundColor="#070B14" />
        <BuildingSilhouette opacity={0.85} />
        <View style={styles.splashContainer}>
          <View style={styles.spacerTop} />
          <View style={styles.brandCenter}>
            <View style={styles.logoGlow} />
            <LinearGradient
              colors={["#34D399", "#14B8A6", "#22D3EE"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoBox}
            >
              <MapPinIcon color="#070B14" size={38} />
            </LinearGradient>
            <Text style={styles.brandTitle}>TokoHadir</Text>
            <Text style={styles.brandSub}>
              {defaultStore?.name || "Toko Maju Jaya"} • Presensi Geofencing
            </Text>
          </View>

          <View style={styles.splashStatusCard}>
            <View style={styles.rowCenter}>
              <ActivityIndicator size="small" color="#22D3EE" />
              <Text style={styles.splashStatusText}>
                Memeriksa sesi & izin lokasi GPS...
              </Text>
            </View>
            <View style={styles.progressTrack}>
              <Animated.View style={[styles.progressFill, { width: barWidth }]} />
            </View>
            <TouchableOpacity onPress={() => setStep("role")}>
              <Text style={styles.skipLink}>Ketuk untuk lanjut sekarang</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // =========================================================================
  // 2. ROLE SELECTION SCREEN
  // =========================================================================
  if (!user && step === "role") {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle="light-content" backgroundColor="#070B14" />
        <BuildingSilhouette opacity={0.55} />
        <View style={styles.roleContainer}>
          <View style={styles.brandHeaderSmall}>
            <LinearGradient
              colors={["#34D399", "#22D3EE"]}
              style={styles.logoBoxSmall}
            >
              <MapPinIcon color="#070B14" size={22} />
            </LinearGradient>
            <View>
              <Text style={styles.welcomeTitle}>Selamat Datang</Text>
              <Text style={styles.welcomeSub}>
                {defaultStore?.name || "Toko Maju Jaya"} • Radius Aktif{" "}
                {defaultStore?.geofence_radius_m ?? 30}m
              </Text>
            </View>
          </View>

          <View style={styles.roleCards}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => setStep("pin")}
              style={styles.glassCard}
            >
              <View style={styles.roleCardRow}>
                <LinearGradient
                  colors={["#34D399", "#14B8A6"]}
                  style={styles.roleIconBox}
                >
                  <Text style={styles.roleIconEmoji}>📱</Text>
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roleCardTitle}>Masuk sebagai Karyawan</Text>
                  <Text style={styles.roleCardDesc}>
                    Absen GPS, foto selfie langsung & pengajuan izin
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => Linking.openURL("https://tokohadir.vercel.app/")}
              style={styles.glassCard}
            >
              <View style={styles.roleCardRow}>
                <LinearGradient
                  colors={["#FBBF24", "#F97316"]}
                  style={styles.roleIconBox}
                >
                  <Text style={styles.roleIconEmoji}>🏪</Text>
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.roleCardTitle}>Masuk sebagai Pemilik Toko</Text>
                  <Text style={styles.roleCardDesc}>
                    Buka Dashboard Pemilik Live di tokohadir.vercel.app
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          </View>

          <Text style={styles.footerNote}>
            Dilindungi Validasi Geofencing & Device Binding
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // =========================================================================
  // 3. LOGIN PIN KARYAWAN (KEYPAD 6-DIGIT)
  // =========================================================================
  if (!user || !store) {
    return (
      <SafeAreaView style={styles.screen}>
        <StatusBar barStyle="light-content" backgroundColor="#070B14" />
        <View style={styles.pinContainer}>
          <View style={styles.rowBetween}>
            <TouchableOpacity onPress={() => setStep("role")}>
              <Text style={styles.backText}>← Kembali</Text>
            </TouchableOpacity>
            <Text style={styles.deviceBadge}>🔒 Device Binding Aktif</Text>
          </View>

          <View style={{ alignItems: "center", gap: 6 }}>
            <Text style={styles.pinTitle}>Login Karyawan</Text>
            <Text style={styles.pinSub}>
              Masukkan Nomor HP dan PIN 6-Digit Anda
            </Text>
          </View>

          <TextInput
            style={styles.input}
            placeholder="Nomor HP (cth: 08123456789)"
            placeholderTextColor="#64748B"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />

          {/* 6 PIN Dots */}
          <View style={styles.pinDotsRow}>
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <View
                key={idx}
                style={[
                  styles.pinDotBox,
                  pin.length > idx && styles.pinDotBoxFilled,
                ]}
              >
                <Text style={styles.pinDotText}>
                  {pin.length > idx ? "●" : ""}
                </Text>
              </View>
            ))}
          </View>

          {/* Numeric Keypad */}
          <View style={styles.keypad}>
            {["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "⌫"].map(
              (key) => (
                <TouchableOpacity
                  key={key}
                  style={styles.keyBtn}
                  onPress={() => {
                    if (key === "C") setPin("");
                    else if (key === "⌫") setPin((p) => p.slice(0, -1));
                    else handlePinKey(key);
                  }}
                >
                  <Text style={styles.keyText}>{key}</Text>
                </TouchableOpacity>
              )
            )}
          </View>

          <TouchableOpacity
            disabled={loading}
            activeOpacity={0.85}
            onPress={handleLogin}
          >
            <LinearGradient
              colors={["#34D399", "#14B8A6", "#22D3EE"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.heroBtn}
            >
              {loading ? (
                <ActivityIndicator color="#070B14" />
              ) : (
                <Text style={styles.heroBtnText}>Masuk Sekarang</Text>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // =========================================================================
  // 4. KAMERA SELFIE LANGSUNG (OVAL GUIDE)
  // =========================================================================
  if (cameraOpen) {
    return (
      <SafeAreaView style={styles.screen}>
        <View style={styles.cameraWrap}>
          <CameraView ref={cameraRef} style={styles.camera} facing="front" />
          <View style={styles.cameraOverlay} pointerEvents="none">
            <Text style={styles.cameraHint}>Posisikan wajah di dalam oval</Text>
            <View style={styles.faceOval} />
            <Text style={styles.cameraLocBadge}>
              📍 {distanceM ?? 0}m dari {store.name}
            </Text>
          </View>
        </View>
        <View style={styles.cameraControls}>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => setCameraOpen(false)}
          >
            <Text style={styles.secondaryBtnText}>Batal</Text>
          </TouchableOpacity>
          <TouchableOpacity
            disabled={loading}
            onPress={takeSelfieAndClockIn}
            style={{ flex: 2 }}
          >
            <LinearGradient
              colors={["#34D399", "#22D3EE"]}
              style={styles.heroBtn}
            >
              <Text style={styles.heroBtnText}>
                {loading ? "Mengirim..." : "Ambil Foto & Kirim Absen"}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // =========================================================================
  // 5. LAYAR UTAMA KARYAWAN (TAB ABSEN & TAB RIWAYAT)
  // =========================================================================
  const inRadius =
    distanceM !== null &&
    distanceM <= store.geofence_radius_m &&
    !coords?.mocked;

  const pulseScale = radarPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.55],
  });
  const pulseOpacity = radarPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.6, 0],
  });

  const themeColors =
    THEME_BG_MAP[store.theme_preset ?? "emerald-slate"] ??
    THEME_BG_MAP["emerald-slate"];

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: themeColors.bg }]}>
      <StatusBar barStyle="light-content" backgroundColor={themeColors.bg} />
      <ScrollView contentContainerStyle={styles.mainScroll}>
        {/* Header */}
        <View style={styles.rowBetween}>
          <View>
            <Text style={[styles.storeTag, { color: themeColors.accent }]}>
              {store.name}
            </Text>
            <Text style={styles.greeting}>Halo, {user.full_name}</Text>
            <Text style={styles.jobSub}>
              {user.job_title || "Karyawan"} • Shift 08:00 - 17:00
            </Text>
          </View>
          <TouchableOpacity
            style={styles.logoutPill}
            onPress={() => {
              setUser(null);
              setStore(null);
              setPin("");
              setStep("role");
            }}
          >
            <Text style={styles.logoutText}>Keluar</Text>
          </TouchableOpacity>
        </View>

        {tab === "absen" ? (
          <>
            {/* Kartu Jam Digital Realtime */}
            <View style={styles.clockCard}>
              <Text style={styles.clockLabel}>WAKTU SERVER REALTIME</Text>
              <Text style={styles.clockValue}>
                {now.toLocaleTimeString("id-ID", { hour12: false })}
              </Text>
              <Text style={styles.clockDate}>
                {now.toLocaleDateString("id-ID", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </Text>
            </View>

            {/* Kartu Radar Geofencing */}
            <View
              style={[
                styles.radarCard,
                inRadius ? styles.radarValid : styles.radarWarn,
              ]}
            >
              <View style={styles.radarIconWrap}>
                <Animated.View
                  style={[
                    styles.radarRing,
                    {
                      borderColor: inRadius ? "#34D399" : "#FBBF24",
                      transform: [{ scale: pulseScale }],
                      opacity: pulseOpacity,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.radarDot,
                    { backgroundColor: inRadius ? "#34D399" : "#FBBF24" },
                  ]}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.radarTitle}>
                  {coords?.mocked
                    ? "Fake GPS / Mock Location Terdeteksi!"
                    : inRadius
                    ? `Lokasi Terverifikasi — Dalam Area Toko (${distanceM}m)`
                    : `Di Luar Jangkauan (${distanceM ?? "-"}m / batas ${store.geofence_radius_m}m)`}
                </Text>
                <Text style={styles.radarSub}>
                  {coords
                    ? `Akurasi GPS ±${coords.accuracy}m • Radius Toko ${store.geofence_radius_m}m`
                    : "Mengambil sinyal GPS perangkat..."}
                </Text>
              </View>
            </View>

            {pendingCount > 0 && (
              <TouchableOpacity
                onPress={syncOfflineQueue}
                style={[styles.radarCard, styles.radarWarn]}
              >
                <Text style={styles.radarTitle}>
                  ⏳ {pendingCount} absensi offline menunggu sinyal — Ketuk untuk sinkronkan
                </Text>
              </TouchableOpacity>
            )}

            {/* Hero CTA Absen Masuk / Pulang */}
            {!todayLog ? (
              <TouchableOpacity
                disabled={!inRadius || loading}
                activeOpacity={0.85}
                onPress={openSelfieCamera}
                style={{ opacity: inRadius ? 1 : 0.45 }}
              >
                <LinearGradient
                  colors={["#34D399", "#14B8A6", "#22D3EE"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.heroBtn}
                >
                  <Text style={styles.heroBtnText}>
                    📸 Absen Masuk — Ketuk & Selfie
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : !todayLog.clock_out_at ? (
              <TouchableOpacity
                disabled={!inRadius || loading}
                activeOpacity={0.85}
                onPress={handleClockOut}
                style={{ opacity: inRadius ? 1 : 0.45 }}
              >
                <LinearGradient
                  colors={["#FBBF24", "#F97316"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.heroBtn}
                >
                  <Text style={styles.heroBtnText}>
                    🏠 Absen Pulang (Clock-Out)
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : (
              <View style={[styles.radarCard, styles.radarValid]}>
                <Text style={styles.radarTitle}>
                  ✓ Absensi Hari Ini Selesai (
                  {Math.floor((todayLog.worked_minutes ?? 0) / 60)}j{" "}
                  {(todayLog.worked_minutes ?? 0) % 60}m kerja)
                </Text>
              </View>
            )}

            {/* Tombol Sekunder Izin / Sakit */}
            <TouchableOpacity
              style={styles.secondaryBtn}
              onPress={() => setLeaveOpen(true)}
            >
              <Text style={styles.secondaryBtnText}>
                📝 Ajukan Izin / Sakit
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          /* TAB RIWAYAT */
          <View style={{ gap: 12 }}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCard}>
                <Text style={styles.summaryVal}>
                  {history.filter((h) => h.status === "hadir").length}
                </Text>
                <Text style={styles.summaryLbl}>Hadir</Text>
              </View>
              <View style={styles.summaryCard}>
                <Text style={[styles.summaryVal, { color: "#FBBF24" }]}>
                  {history.filter((h) => h.status === "terlambat").length}
                </Text>
                <Text style={styles.summaryLbl}>Terlambat</Text>
              </View>
            </View>

            {history.length === 0 ? (
              <View style={styles.glassCard}>
                <Text style={styles.roleCardDesc}>
                  Belum ada riwayat absensi tercatat.
                </Text>
              </View>
            ) : (
              history.map((item) => (
                <View key={item.id} style={styles.historyItem}>
                  <View>
                    <Text style={styles.historyDate}>{item.attendance_date}</Text>
                    <Text style={styles.historySub}>
                      Masuk{" "}
                      {new Date(item.clock_in_at).toLocaleTimeString("id-ID", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}{" "}
                      • Jarak {item.distance_meters}m
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      item.status === "hadir"
                        ? styles.badgeOk
                        : styles.badgeWarn,
                    ]}
                  >
                    <Text style={styles.statusBadgeText}>{item.status}</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* Bottom Tab Bar */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "absen" && styles.tabBtnActive]}
          onPress={() => setTab("absen")}
        >
          <Text style={[styles.tabText, tab === "absen" && styles.tabTextActive]}>
            📍 Absen
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tabBtn, tab === "riwayat" && styles.tabBtnActive]}
          onPress={() => {
            setTab("riwayat");
            loadHistory(user.id);
          }}
        >
          <Text style={[styles.tabText, tab === "riwayat" && styles.tabTextActive]}>
            📋 Riwayat
          </Text>
        </TouchableOpacity>
      </View>

      {/* Modal Pengajuan Izin / Sakit */}
      <Modal visible={leaveOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.pinTitle}>Ajukan Izin / Sakit</Text>
              <TouchableOpacity onPress={() => setLeaveOpen(false)}>
                <Text style={styles.backText}>Tutup</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.rowGap}>
              {(["izin", "sakit"] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => setLeaveType(t)}
                  style={[
                    styles.typeChip,
                    leaveType === t && styles.typeChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      leaveType === t && { color: "#FBBF24" },
                    ]}
                  >
                    {t.toUpperCase()}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              multiline
              numberOfLines={3}
              style={[styles.input, { minHeight: 90, textAlignVertical: "top" }]}
              placeholder="Tuliskan alasan izin atau sakit..."
              placeholderTextColor="#64748B"
              value={leaveReason}
              onChangeText={setLeaveReason}
            />
            <TouchableOpacity disabled={loading} onPress={submitLeave}>
              <LinearGradient
                colors={["#FBBF24", "#F97316"]}
                style={styles.heroBtn}
              >
                <Text style={styles.heroBtnText}>
                  {loading ? "Mengirim..." : "Kirim Pengajuan"}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#070B14" },
  splashContainer: {
    flex: 1,
    padding: 24,
    justifyContent: "space-between",
    alignItems: "center",
  },
  spacerTop: { height: 24 },
  brandCenter: { alignItems: "center", gap: 10 },
  logoGlow: {
    position: "absolute",
    top: -14,
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: "rgba(16, 185, 129, 0.25)",
  },
  logoBox: {
    width: 82,
    height: 82,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.3)",
  },
  brandTitle: {
    color: "#34D399",
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  brandSub: { color: "#CBD5E1", fontSize: 13, fontWeight: "500" },
  splashStatusCard: {
    width: "100%",
    backgroundColor: "rgba(15, 23, 42, 0.86)",
    borderRadius: 20,
    padding: 16,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.18)",
    alignItems: "center",
    gap: 10,
  },
  rowCenter: { flexDirection: "row", alignItems: "center", gap: 8 },
  splashStatusText: { color: "#6EE7B7", fontSize: 12, fontWeight: "600" },
  progressTrack: {
    width: 180,
    height: 6,
    backgroundColor: "#1E293B",
    borderRadius: 3,
    overflow: "hidden",
  },
  progressFill: { height: "100%", backgroundColor: "#34D399", borderRadius: 3 },
  skipLink: { color: "#94A3B8", fontSize: 11, textDecorationLine: "underline" },

  roleContainer: {
    flex: 1,
    padding: 24,
    justifyContent: "space-between",
  },
  brandHeaderSmall: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 12,
  },
  logoBoxSmall: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  welcomeTitle: { color: "#F8FAFC", fontSize: 22, fontWeight: "800" },
  welcomeSub: { color: "#94A3B8", fontSize: 12 },
  roleCards: { gap: 14 },
  glassCard: {
    backgroundColor: "rgba(30, 41, 59, 0.78)",
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.18)",
  },
  roleCardRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  roleIconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  roleIconEmoji: { fontSize: 22 },
  roleCardTitle: { color: "#F8FAFC", fontSize: 16, fontWeight: "700" },
  roleCardDesc: { color: "#94A3B8", fontSize: 12, marginTop: 2 },
  footerNote: {
    textAlign: "center",
    color: "#64748B",
    fontSize: 11,
  },

  pinContainer: { flex: 1, padding: 24, justifyContent: "space-between" },
  rowBetween: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  backText: { color: "#34D399", fontWeight: "600", fontSize: 13 },
  deviceBadge: {
    color: "#22D3EE",
    fontSize: 11,
    fontWeight: "600",
    backgroundColor: "rgba(34,211,238,0.12)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 99,
  },
  pinTitle: { color: "#F8FAFC", fontSize: 20, fontWeight: "800" },
  pinSub: { color: "#94A3B8", fontSize: 12 },
  input: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#334155",
    fontSize: 14,
  },
  pinDotsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
  },
  pinDotBox: {
    width: 42,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#0F172A",
    borderWidth: 1,
    borderColor: "#334155",
    alignItems: "center",
    justifyContent: "center",
  },
  pinDotBoxFilled: { borderColor: "#34D399", backgroundColor: "rgba(52,211,153,0.12)" },
  pinDotText: { color: "#34D399", fontSize: 18, fontWeight: "800" },
  keypad: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  keyBtn: {
    width: "30%",
    height: 54,
    borderRadius: 14,
    backgroundColor: "#152036",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#1E293B",
  },
  keyText: { color: "#F8FAFC", fontSize: 20, fontWeight: "700" },

  mainScroll: { padding: 20, gap: 16, paddingBottom: 90 },
  storeTag: {
    color: "#34D399",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  greeting: { color: "#F8FAFC", fontSize: 22, fontWeight: "800" },
  jobSub: { color: "#94A3B8", fontSize: 12 },
  logoutPill: {
    backgroundColor: "#152036",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  logoutText: { color: "#CBD5E1", fontSize: 12, fontWeight: "600" },

  clockCard: {
    backgroundColor: "rgba(30,41,59,0.75)",
    borderRadius: 22,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.18)",
  },
  clockLabel: { color: "#22D3EE", fontSize: 11, fontWeight: "700" },
  clockValue: {
    color: "#F8FAFC",
    fontSize: 40,
    fontWeight: "800",
    marginVertical: 4,
  },
  clockDate: { color: "#94A3B8", fontSize: 12 },

  radarCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
  },
  radarValid: {
    backgroundColor: "rgba(16,185,129,0.12)",
    borderColor: "rgba(52,211,153,0.45)",
  },
  radarWarn: {
    backgroundColor: "rgba(245,158,11,0.12)",
    borderColor: "rgba(251,191,36,0.4)",
  },
  radarIconWrap: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  radarRing: {
    position: "absolute",
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
  },
  radarDot: { width: 12, height: 12, borderRadius: 6 },
  radarTitle: { color: "#F8FAFC", fontSize: 13, fontWeight: "700" },
  radarSub: { color: "#94A3B8", fontSize: 11, marginTop: 2 },

  heroBtn: {
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
    alignItems: "center",
  },
  heroBtnText: { color: "#070B14", fontWeight: "800", fontSize: 15 },
  secondaryBtn: {
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    backgroundColor: "rgba(30,41,59,0.7)",
    borderWidth: 1,
    borderColor: "#334155",
  },
  secondaryBtnText: { color: "#E2E8F0", fontWeight: "600", fontSize: 14 },

  summaryRow: { flexDirection: "row", gap: 12 },
  summaryCard: {
    flex: 1,
    backgroundColor: "rgba(30,41,59,0.75)",
    borderRadius: 16,
    padding: 14,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.16)",
  },
  summaryVal: { color: "#34D399", fontSize: 26, fontWeight: "800" },
  summaryLbl: { color: "#94A3B8", fontSize: 12 },
  historyItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#152036",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#1E293B",
  },
  historyDate: { color: "#F8FAFC", fontWeight: "700", fontSize: 13 },
  historySub: { color: "#94A3B8", fontSize: 11, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 99 },
  badgeOk: { backgroundColor: "rgba(52,211,153,0.18)" },
  badgeWarn: { backgroundColor: "rgba(251,191,36,0.18)" },
  statusBadgeText: {
    color: "#F8FAFC",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "capitalize",
  },

  tabBar: {
    flexDirection: "row",
    backgroundColor: "#0B1222",
    borderTopWidth: 1,
    borderTopColor: "#1E293B",
    padding: 10,
    gap: 10,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: "center",
  },
  tabBtnActive: { backgroundColor: "rgba(52,211,153,0.16)" },
  tabText: { color: "#94A3B8", fontWeight: "600", fontSize: 13 },
  tabTextActive: { color: "#34D399", fontWeight: "700" },

  cameraWrap: { flex: 1, margin: 16, borderRadius: 24, overflow: "hidden" },
  camera: { flex: 1 },
  cameraOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 24,
  },
  cameraHint: {
    color: "#F8FAFC",
    backgroundColor: "rgba(7,11,20,0.65)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
    fontSize: 12,
    fontWeight: "600",
  },
  faceOval: {
    width: 210,
    height: 270,
    borderRadius: 135,
    borderWidth: 2.5,
    borderColor: "#34D399",
    borderStyle: "dashed",
  },
  cameraLocBadge: {
    color: "#34D399",
    backgroundColor: "rgba(7,11,20,0.75)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
    fontSize: 12,
    fontWeight: "700",
  },
  cameraControls: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 20,
    alignItems: "center",
  },

  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(7,11,20,0.88)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#152036",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 14,
  },
  rowGap: { flexDirection: "row", gap: 10 },
  typeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#334155",
    alignItems: "center",
  },
  typeChipActive: {
    backgroundColor: "rgba(251,191,36,0.16)",
    borderColor: "#FBBF24",
  },
  typeChipText: { color: "#94A3B8", fontWeight: "700", fontSize: 12 },
});
