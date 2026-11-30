import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

export const LOCATION_TASK_NAME = 'SOLARI_BACKGROUND_LOCATION_TASK';
let foregroundSubscription: Location.LocationSubscription | null = null;
let lastSentAt = 0;

async function sendLocationPing(latitude: number, longitude: number, force = false) {
  const now = Date.now();
  if (!force && now - lastSentAt < 3500) return;

  const token = await SecureStore.getItemAsync('driver_jwt');
  const deliveryId = await SecureStore.getItemAsync('active_delivery_id');
  const ms4Url = await SecureStore.getItemAsync('ms4_base_url');

  if (!token || !deliveryId || !ms4Url) return;
  lastSentAt = now;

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
    const loc = data.locations[data.locations.length - 1];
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

  try {
    const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
    await sendLocationPing(current.coords.latitude, current.coords.longitude, true);
  } catch {
    // Continuar con suscripción continua
  }

  if (!foregroundSubscription) {
    foregroundSubscription = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.Highest,
        timeInterval: 4000,
        distanceInterval: 0,
      },
      (loc) => {
        void sendLocationPing(loc.coords.latitude, loc.coords.longitude);
      }
    );
  }

  try {
    const { status: background } = await Location.requestBackgroundPermissionsAsync();
    if (background === 'granted') {
      const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
      if (isRegistered) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      }
      await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
        accuracy: Location.Accuracy.Highest,
        timeInterval: 4000,
        distanceInterval: 0,
        deferredUpdatesInterval: 0,
        deferredUpdatesDistance: 0,
        pausesUpdatesAutomatically: false,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Ruta de Entrega Activa',
          notificationBody: 'Transmitiendo ubicación en vivo cada 4s',
          notificationColor: '#D84E12',
        },
      });
    }
  } catch {
    // Fallback automático a foregroundSubscription
  }
}

export async function stopBackgroundLocationTracking() {
  lastSentAt = 0;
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
    // ignorar
  }
  await SecureStore.deleteItemAsync('active_delivery_id');
}