# Sucre Delivery

App Expo para repartidores de MarketCloud. El inicio de sesión usa MS1 y requiere una cuenta DRIVER. La sesión se guarda en Expo SecureStore.

## Desarrollo

```sh
npm ci
npm start
```

`npm run android`, `npm run ios` y `npm run web` abren Expo para la plataforma elegida. Para verificar GPS en segundo plano, usa una compilación de desarrollo en un teléfono con permisos de ubicación en primer y segundo plano.

## Servicios

Los orígenes de MS1 y MS4 están en `src/api/client.ts`. Para pruebas, usa orígenes accesibles desde el dispositivo y del mismo entorno.

- MS1 `POST /api/auth/login` autentica al repartidor.
- MS4 `POST /api/deliveries/claim-by-code` vincula una entrega con su código de seis caracteres.
- MS4 `GET /api/deliveries/:id` consulta la entrega vinculada.
- MS4 `PATCH /api/deliveries/:id/status` inicia el trayecto con `IN_TRANSIT` y registra la llegada con `DELIVERED`.
- MS4 `POST /api/deliveries/:id/location` recibe el GPS durante el trayecto.

`src/services/backgroundLocation.ts` gestiona permisos, envío de coordenadas y detención del seguimiento.

