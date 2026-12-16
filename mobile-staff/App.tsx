import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import * as Location from "expo-location";
import { CameraView, useCameraPermissions } from "expo-camera";
import { supabase } from "./src/lib/supabase";
import { calculateHaversineMeters, getStableDeviceId } from "./src/lib/security";

interface StaffUser {
  id: string;
  store_id: string;
  full_name: string;
  job_title: string | null;
  phone_number: string;
}

interface Store {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  geofence_radius_m: number;
}

export default function App() {
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<StaffUser | null>(null);
  const [store, setStore] = useState<Store | null>(null);

  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    mocked: boolean;
  } | null>(null);
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView | null>(null);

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
        {
          accuracy: Location.Accuracy.High,
          timeInterval: 4000,
          distanceInterval: 2,
        },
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
        throw new Error("Nomor HP atau PIN tidak sesuai.");
      }

      const { data: storeData, error: sErr } = await supabase
        .from("stores")
        .select("*")
        .eq("id", found.store_id)
        .single();

      if (sErr || !storeData) throw new Error("Data toko tidak ditemukan.");
      setUser(found as StaffUser);
      setStore(storeData as Store);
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
        "Nonaktifkan aplikasi lokasi palsu (Mock Location) untuk melakukan absensi."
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
        quality: 0.7,
        base64: false,
      });
      if (!photo?.uri) throw new Error("Gagal mengambil foto.");

      const response = await fetch(photo.uri);
      const blob = await response.blob();
      const filePath = `${store.id}/${user.id}/${Date.now()}.jpg`;

      const { error: uploadErr } = await supabase.storage
        .from("selfies")
        .upload(filePath, blob, { contentType: "image/jpeg" });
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
      Alert.alert(
        "Absen Berhasil",
        `Tercatat pada jarak ${rpcRes.distance_meters}m (${rpcRes.status}).`
      );
    } catch (err) {
      Alert.alert("Gagal Absen", err instanceof Error ? err.message : "Error");
    } finally {
      setLoading(false);
    }
  };

  if (!user || !store) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.title}>TokoHadir Staff</Text>
          <Text style={styles.subtitle}>Login PIN Karyawan (Android APK)</Text>
          <TextInput
            style={styles.input}
            placeholder="Nomor HP (cth: 08123456789)"
            placeholderTextColor="#64748B"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={setPhone}
          />
          <TextInput
            style={styles.input}
            placeholder="PIN 6 Digit"
            placeholderTextColor="#64748B"
            secureTextEntry
            keyboardType="number-pad"
            maxLength={6}
            value={pin}
            onChangeText={setPin}
          />
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#070B14" />
            ) : (
              <Text style={styles.primaryBtnText}>Masuk</Text>
            )}
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (cameraOpen) {
    return (
      <SafeAreaView style={styles.container}>
        <CameraView ref={cameraRef} style={styles.camera} facing="front" />
        <View style={styles.cameraControls}>
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={() => setCameraOpen(false)}
          >
            <Text style={styles.secondaryBtnText}>Batal</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={takeSelfieAndClockIn}
            disabled={loading}
          >
            <Text style={styles.primaryBtnText}>
              {loading ? "Mengirim..." : "Ambil Foto & Absen"}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const inRadius =
    distanceM !== null &&
    distanceM <= store.geofence_radius_m &&
    !coords?.mocked;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.badge}>{store.name}</Text>
        <Text style={styles.title}>Halo, {user.full_name}</Text>
        <Text style={styles.subtitle}>{user.job_title || "Karyawan Toko"}</Text>

        <View
          style={[
            styles.statusBox,
            inRadius ? styles.statusValid : styles.statusWarn,
          ]}
        >
          <Text style={styles.statusText}>
            {coords?.mocked
              ? "PERINGATAN: Fake GPS / Mock Location Terdeteksi!"
              : inRadius
              ? `Dalam Area Toko (${distanceM}m)`
              : `Di Luar Jangkauan (${distanceM ?? "-"}m / batas ${store.geofence_radius_m}m)`}
          </Text>
        </View>

        <TouchableOpacity
          style={[styles.primaryBtn, !inRadius && styles.disabledBtn]}
          disabled={!inRadius}
          onPress={openSelfieCamera}
        >
          <Text style={styles.primaryBtnText}>Absen Masuk — Ketuk & Selfie</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => {
            setUser(null);
            setStore(null);
          }}
        >
          <Text style={styles.secondaryBtnText}>Keluar</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#070B14",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    backgroundColor: "#152036",
    borderRadius: 20,
    padding: 20,
    gap: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  badge: {
    color: "#34D399",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  title: { color: "#F8FAFC", fontSize: 22, fontWeight: "800" },
  subtitle: { color: "#94A3B8", fontSize: 13, marginBottom: 6 },
  input: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: "#334155",
  },
  statusBox: { borderRadius: 12, padding: 14, borderWidth: 1 },
  statusValid: {
    backgroundColor: "rgba(16,185,129,0.12)",
    borderColor: "#34D399",
  },
  statusWarn: {
    backgroundColor: "rgba(245,158,11,0.12)",
    borderColor: "#FBBF24",
  },
  statusText: { color: "#F8FAFC", fontSize: 13, fontWeight: "600" },
  primaryBtn: {
    backgroundColor: "#34D399",
    borderRadius: 14,
    padding: 15,
    alignItems: "center",
  },
  disabledBtn: { opacity: 0.4 },
  primaryBtnText: { color: "#070B14", fontWeight: "800", fontSize: 15 },
  secondaryBtn: {
    borderRadius: 14,
    padding: 13,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#334155",
  },
  secondaryBtnText: { color: "#CBD5E1", fontWeight: "600" },
  camera: { flex: 1, borderRadius: 20, overflow: "hidden" },
  cameraControls: { gap: 10, paddingTop: 12 },
});
