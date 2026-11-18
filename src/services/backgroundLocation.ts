import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as SecureStore from 'expo-secure-store';

export const LOCATION_TASK_NAME = 'SOLARI_BACKGROUND_LOCATION_TASK';

// Tarea ejecutada en el hilo secundario del SO (Android/iOS)
TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }: any) => {
  if (error) {
    console.error('[Background Location Error]:', error.message);
    return;
  }

  if (data?.locations && data.locations.length > 0) {
    const loc = data.locations[0];
    const { latitude, longitude } = loc.coords;

    const token = await SecureStore.getItemAsync('driver_jwt');
    const deliveryId = await SecureStore.getItemAsync('active_delivery_id');
    const ms4Url = await SecureStore.getItemAsync('ms4_base_url');

    if (!token || !deliveryId || !ms4Url) return;

    try {
      await fetch(`${ms4Url.replace(/\/$/, '')}/api/deliveries/${deliveryId}/location`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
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
});

// Arrancar rastreo periódico cada 8 segundos
export async function startBackgroundLocationTracking(deliveryId: string, token: string, ms4Url: string) {
  const { status: foreground } = await Location.requestForegroundPermissionsAsync();
  if (foreground !== 'granted') throw new Error('Se requiere permiso de GPS en primer plano');

  const { status: background } = await Location.requestBackgroundPermissionsAsync();
  if (background !== 'granted') throw new Error('Se requiere permiso de GPS en segundo plano permanente');

  await SecureStore.setItemAsync('active_delivery_id', deliveryId);
  await SecureStore.setItemAsync('driver_jwt', token);
  await SecureStore.setItemAsync('ms4_base_url', ms4Url);

  const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
  if (!isRegistered) {
    await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
      accuracy: Location.Accuracy.High,
      timeInterval: 8000, // 8 segundos exactos
      distanceInterval: 5, // o cada 5 metros recorridos
      showsBackgroundLocationIndicator: true,
      foregroundService: {
        notificationTitle: 'Ruta de Entrega Activa',
        notificationBody: 'Transmitiendo posición GPS al cliente cada 8 segundos',
        notificationColor: '#D84E12',
      },
    });
  }
}

// Detener el rastreo GPS inmediatamente
export async function stopBackgroundLocationTracking() {
  const isRegistered = await TaskManager.isTaskRegisteredAsync(LOCATION_TASK_NAME);
  if (isRegistered) {
    await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
  }
  await SecureStore.deleteItemAsync('active_delivery_id');
}