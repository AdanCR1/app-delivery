import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

export const LOCATION_TASK_NAME = 'SOLARI_BACKGROUND_LOCATION_TASK';
let foregroundSubscription: Location.LocationSubscription | null = null;

async function sendLocationPing(latitude: number, longitude: number) {
  const token = await SecureStore.getItemAsync('driver_jwt');
  const deliveryId = await SecureStore.getItemAsync('active_delivery_id');
  const ms4Url = await SecureStore.getItemAsync('ms4_base_url');

  if (!token || !deliveryId || !ms4Url) return;

  try {
    await fetch(`${ms4Url.replace(/\/$/, '')}/api/deliveries/${deliveryId}/location`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        lat: latitude,
        lng: longitude,
      }),
    });
  } catch (err: any) {
    console.warn('[GPS ping failed]:', err.message);
  }
}

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }: any) => {
  if (error) {
    console.error('[Background Location Error]:', error.message);
    return;
  }
  if (data?.locations && data.locations.length > 0) {
    const loc = data.locations[0];
    await sendLocationPing(loc.coords.latitude, loc.coords.longitude);
  }
});

export async function startBackgroundLocationTracking(deliveryId: string, token: string, ms4Url: string) {
  const { status: foreground } = await Location.requestForegroundPermissionsAsync();
  if (foreground !== 'granted') {
    throw new Error('Activa el permiso de ubicación en tu teléfono para iniciar la ruta');
  }

  await SecureStore.setItemAsync('active_delivery_id', deliveryId);
  await SecureStore.setItemAsync('driver_jwt', token);
  await SecureStore.setItemAsync('ms4_base_url', ms4Url);

  // Enviar primera coordenada inmediata al pulsar Comenzar Viaje
  try {
    const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    await sendLocationPing(current.coords.latitude, current.coords.longitude);
  } catch {
    // Continuar con el suscripción continua si el primer fix tarda
  }

  // Suscripción en primer plano (garantiza envío cada 8s incluso si Android bloquea background task)
  if (!foregroundSubscription) {
    foregroundSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 8000,
        distanceInterval: 5,
      },
      (loc) => {
        void sendLocationPing(loc.coords.latitude, loc.coords.longitude);
      }
    );
  }

  // Intentar registrar tarea en segundo plano como refuerzo sin bloquear si el SO la restringe
  try {
    const { status: background } = await Location.requestBackgroundPermissionsAsync();
    if (background === 'granted') {
      const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
      if (!isRegistered) {
        await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
          accuracy: Location.Accuracy.High,
          timeInterval: 8000,
          distanceInterval: 5,
          showsBackgroundLocationIndicator: true,
          foregroundService: {
            notificationTitle: 'Ruta de Entrega Activa',
            notificationBody: 'Transmitiendo posición GPS al cliente cada 8 segundos',
            notificationColor: '#D84E12',
          },
        });
      }
    }
  } catch {
    // En Expo Go o dispositivos restringidos opera con foregroundSubscription
  }
}

export async function stopBackgroundLocationTracking() {
  if (foregroundSubscription) {
    foregroundSubscription.remove();
    foregroundSubscription = null;
  }
  try {
    const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
    if (isRegistered) {
      await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
    }
  } catch {
    // ignorar si no estaba registrada
  }
  await SecureStore.deleteItemAsync('active_delivery_id');
}