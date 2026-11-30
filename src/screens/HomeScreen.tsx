import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
  Linking,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors } from '../theme/colors';
import { useAuth } from '../context/AuthContext';
import { fetchWithAuth, MS4_LOGISTICS_URL } from '../api/client';
import {
  startBackgroundLocationTracking,
  stopBackgroundLocationTracking,
} from '../services/backgroundLocation';

export default function HomeScreen() {
  const { token, driverUser, logout } = useAuth();

  const [pairingCode, setPairingCode] = useState('');
  const [activeDelivery, setActiveDelivery] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState(true);
  const [inTransit, setInTransit] = useState(false);

  // Al iniciar o volver a abrir la app, recuperar entrega activa desde MS4
  useEffect(() => {
    let cancelled = false;

    async function restoreActiveDelivery() {
      if (!token) {
        setRestoring(false);
        return;
      }
      try {
        const listRes = await fetchWithAuth('/api/drivers/deliveries', token);
        const list = Array.isArray(listRes?.data) ? listRes.data : [];
        const current = list.find((d: any) => d.status === 'ASSIGNED' || d.status === 'IN_TRANSIT');

        if (!cancelled && current) {
          const detailRes = await fetchWithAuth(`/api/deliveries/${current.id}`, token).catch(() => null);
          const fullDelivery = detailRes?.data || current;
          setActiveDelivery(fullDelivery);

          if (fullDelivery.status === 'IN_TRANSIT') {
            setInTransit(true);
            await startBackgroundLocationTracking(fullDelivery.id, token, MS4_LOGISTICS_URL).catch(() => {});
          }
        }
      } catch (err: any) {
        if (!cancelled && /no autorizado|token|jwt|expir/i.test(err?.message || '')) {
          await stopBackgroundLocationTracking();
          logout();
        }
      } finally {
        if (!cancelled) setRestoring(false);
      }
    }

    void restoreActiveDelivery();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleClaimDelivery = async () => {
    const cleanCode = pairingCode.trim().toUpperCase();
    if (cleanCode.length !== 6) {
      Alert.alert('Código Incompleto', 'El código de asignación debe tener 6 caracteres');
      return;
    }

    setLoading(true);
    try {
      const res = await fetchWithAuth('/api/deliveries/claim-by-code', token!, {
        method: 'POST',
        body: JSON.stringify({ code: cleanCode }),
      });

      if (res.success && res.data) {
        const detailRes = await fetchWithAuth(`/api/deliveries/${res.data.id}`, token!).catch(() => null);
        setActiveDelivery({ ...res.data, ...(detailRes?.data || {}) });
        Alert.alert('Pedido Asignado', 'Has aceptado la entrega correctamente.');
      }
    } catch (err: any) {
      if (/no autorizado|token|jwt|expir/i.test(err?.message || '')) {
        Alert.alert('Sesión expirada', 'Vuelve a iniciar sesión para continuar.');
        logout();
        return;
      }
      Alert.alert('Error', err.message || 'Código no válido o asignado a otro conductor');
    } finally {
      setLoading(false);
    }
  };

  const handleStartTrip = async () => {
    setLoading(true);
    try {
      await fetchWithAuth(`/api/deliveries/${activeDelivery.id}/status`, token!, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'IN_TRANSIT' }),
      });

      await startBackgroundLocationTracking(activeDelivery.id, token!, MS4_LOGISTICS_URL);
      setInTransit(true);
      Alert.alert('En Ruta', 'Transmisión GPS activa cada 4 segundos.');
    } catch (err: any) {
      Alert.alert('Error de GPS o Logística', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenGoogleMaps = () => {
    const lat = activeDelivery?.dropoff_lat || activeDelivery?.address_lat || -19.0431;
    const lng = activeDelivery?.dropoff_lng || activeDelivery?.address_lng || -65.2592;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;
    Linking.openURL(url).catch(() => Alert.alert('Error', 'No se pudo abrir Google Maps'));
  };

  const handleContactCustomer = () => {
    const phone = activeDelivery?.customer_phone || activeDelivery?.driver_phone;
    if (phone) {
      Linking.openURL(`https://wa.me/591${phone}`);
    } else {
      Alert.alert('Contacto', 'Número del cliente no disponible');
    }
  };

  const handleCompleteDelivery = () => {
    Alert.alert('Confirmar Entrega', '¿Confirmas que entregaste el paquete al cliente?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Sí, Entregado',
        onPress: async () => {
          setLoading(true);
          try {
            await stopBackgroundLocationTracking();
            await fetchWithAuth(`/api/deliveries/${activeDelivery.id}/status`, token!, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'DELIVERED' }),
            });

            Alert.alert('Entrega Finalizada', 'Pedido completado. Se inició el plazo de custodia temporal.');
            setActiveDelivery(null);
            setPairingCode('');
            setInTransit(false);
          } catch (err: any) {
            Alert.alert('Error al completar', err.message);
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.topBar}>
        <View>
          <Text style={styles.driverRole}>Repartidor Activo</Text>
          <Text style={styles.driverName}>{driverUser?.full_name || 'Unidad de Entrega'}</Text>
        </View>
        <TouchableOpacity
          style={styles.logoutBtn}
          onPress={async () => {
            await stopBackgroundLocationTracking();
            logout();
          }}
        >
          <MaterialCommunityIcons name="logout" size={20} color={Colors.danger} />
        </TouchableOpacity>
      </View>

      <View style={[styles.statusBanner, inTransit ? styles.statusActive : styles.statusIdle]}>
        <MaterialCommunityIcons
          name={inTransit ? 'satellite-uplink' : 'satellite-variant'}
          size={20}
          color={inTransit ? Colors.activeGps : Colors.textSecondary}
        />
        <Text style={[styles.statusText, { color: inTransit ? Colors.activeGps : Colors.textSecondary }]}>
          {inTransit ? 'GPS Activo (Transmisión cada 4s)' : 'GPS en Espera'}
        </Text>
      </View>

      {restoring ? (
        <View style={styles.card}>
          <ActivityIndicator color={Colors.gradientEnd} size="large" />
          <Text style={[styles.cardDescription, { marginTop: 12 }]}>Verificando entregas activas...</Text>
        </View>
      ) : !activeDelivery ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Aceptar Nueva Entrega</Text>
          <Text style={styles.cardDescription}>
            Introduce el código de 6 caracteres proporcionado por el comercio:
          </Text>

          <TextInput
            style={styles.singleCodeInput}
            placeholder="Ej: K8X2M9"
            placeholderTextColor="#AAA"
            maxLength={6}
            value={pairingCode}
            onChangeText={(txt) => setPairingCode(txt.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <TouchableOpacity
            style={styles.claimBtn}
            onPress={handleClaimDelivery}
            disabled={loading}
            activeOpacity={0.85}
          >
            <LinearGradient colors={[Colors.gradientStart, Colors.gradientEnd]} style={styles.btnGradient}>
              {loading ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <>
                  <MaterialCommunityIcons name="shield-check" size={22} color="#FFF" />
                  <Text style={styles.btnText}>Aceptar y Cargar Pedido</Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.activeCard}>
          <View style={styles.cardHeader}>
            <Text style={styles.activeBadge}>{inTransit ? 'EN CAMINO' : 'PEDIDO ASIGNADO'}</Text>
            <Text style={styles.deliveryIdText}>#{activeDelivery.id?.slice(0, 8)}</Text>
          </View>

          <Text style={styles.customerName}>{activeDelivery.customer_name || 'Cliente MarketCloud'}</Text>
          <Text style={styles.addressText}>
            {activeDelivery.address_line || 'Destino fijado en mapa'}
          </Text>

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.navButton} onPress={handleOpenGoogleMaps}>
              <MaterialCommunityIcons name="google-maps" size={20} color="#FFF" />
              <Text style={styles.navButtonText}>Google Maps</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.contactButton} onPress={handleContactCustomer}>
              <MaterialCommunityIcons name="whatsapp" size={20} color="#FFF" />
              <Text style={styles.contactButtonText}>WhatsApp</Text>
            </TouchableOpacity>
          </View>

          {!inTransit ? (
            <TouchableOpacity
              style={styles.transitBtn}
              onPress={handleStartTrip}
              disabled={loading}
              activeOpacity={0.85}
            >
              <LinearGradient colors={['#1F7A35', '#2E9C49']} style={styles.btnGradient}>
                {loading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="navigation-variant" size={22} color="#FFF" />
                    <Text style={styles.btnText}>Comenzar Viaje (Activar GPS)</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.deliveredBtn}
              onPress={handleCompleteDelivery}
              disabled={loading}
              activeOpacity={0.85}
            >
              <LinearGradient colors={['#D84E12', '#F28A35']} style={styles.btnGradient}>
                {loading ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <>
                    <MaterialCommunityIcons name="check-circle-outline" size={22} color="#FFF" />
                    <Text style={styles.btnText}>Pedido Entregado</Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, paddingHorizontal: 20 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 45, marginBottom: 12 },
  driverRole: { fontSize: 12, color: Colors.textSecondary, fontWeight: '500' },
  driverName: { fontSize: 18, color: Colors.textPrimary, fontWeight: '700' },
  logoutBtn: { backgroundColor: '#FEE2E2', padding: 10, borderRadius: 12 },
  statusBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 12, marginBottom: 16 },
  statusActive: { backgroundColor: '#E8F5E9', borderWidth: 1, borderColor: '#C8E6C9' },
  statusIdle: { backgroundColor: Colors.surfaceLight },
  statusText: { fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: Colors.card, borderRadius: 20, padding: 22, borderWidth: 1, borderColor: Colors.border, alignItems: 'center' },
  cardTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  cardDescription: { fontSize: 13, color: Colors.textSecondary, marginVertical: 8, textAlign: 'center' },
  singleCodeInput: { backgroundColor: '#FFF', borderWidth: 2, borderColor: Colors.gradientEnd, borderRadius: 14, width: '100%', height: 60, fontSize: 24, fontWeight: '800', textAlign: 'center', letterSpacing: 6, color: Colors.textPrimary, marginVertical: 14 },
  claimBtn: { width: '100%', borderRadius: 14, overflow: 'hidden' },
  btnGradient: { paddingVertical: 15, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  btnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  activeCard: { backgroundColor: Colors.card, borderRadius: 20, padding: 20, borderWidth: 1, borderColor: Colors.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  activeBadge: { backgroundColor: '#FEF3C7', color: '#92400E', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, fontSize: 11, fontWeight: '800' },
  deliveryIdText: { fontSize: 12, color: Colors.textSecondary, fontWeight: '600' },
  customerName: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary },
  addressText: { fontSize: 14, color: Colors.textSecondary, marginTop: 4, marginBottom: 16 },
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  navButton: { flex: 1, backgroundColor: '#2563EB', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 12 },
  navButtonText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  contactButton: { flex: 1, backgroundColor: '#16A34A', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 12 },
  contactButtonText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  transitBtn: { borderRadius: 14, overflow: 'hidden' },
  deliveredBtn: { borderRadius: 14, overflow: 'hidden' },
});