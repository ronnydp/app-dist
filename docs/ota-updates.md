# Actualizaciones OTA

La comprobación se inicia una vez que hay sesión y se ha salido de las pantallas
de autenticación. Consulta la versión activa del canal nativo (`Updates.channel`)
y solo muestra el aviso si Expo ofrece una actualización compatible cuyo
`extra.otaVersion` coincide con esa versión. El número instalado proviene de
la configuración del manifiesto en ejecución, no de Supabase ni de
`runtimeVersion`. Si falta, se muestra como no identificado.

La descarga solo comienza al pulsar el botón; después se ofrece reiniciar con
`reloadAsync`. El usuario puede cerrar el aviso. Expo puede aplicar una descarga
pendiente al siguiente arranque en frío aunque no se pulse «Actualizar ahora»;
el aviso lo indica. Si la publicación cambia entre la comprobación y la descarga,
se informa al usuario y no se ofrece aplicar esa descarga desde el aviso; Expo
podría aplicarla igualmente al reiniciar. Coordinar las publicaciones para evitar
ese intervalo. Errores de consulta y comprobación se registran en consola sin
bloquear la aplicación; errores de descarga o reinicio se muestran en el aviso.
El aviso se vuelve a considerar al iniciar una nueva sesión o abrir la aplicación,
no al navegar entre pantallas.

## Preparación

1. En Supabase, inspeccionar las tablas y políticas existentes antes de crear
   nada. El proyecto no contiene un esquema equivalente, pero eso no confirma
   el estado de la base de datos remota. La consulta de inspección está en
   `app_versions_schema.sql`. Si no existe una estructura equivalente, ejecutar
   ese archivo en el editor SQL. Si existe, revisarla y adaptar la integración
   manualmente; el script se detiene si `public.app_versions` ya existe.
2. El script concede únicamente lectura de filas activas a `authenticated`;
   las publicaciones se gestionan desde el editor SQL por un administrador, no
   desde la aplicación. Mantiene una sola fila activa por canal. No modifica
   políticas de otras tablas.
3. Generar e instalar una **nueva compilación** del perfil `preview`:
   `eas build --platform android --profile preview`. `checkAutomatically:
   NEVER` es configuración nativa: un APK anterior no la adquiere mediante OTA.
   Una compilación existente que no la tenga puede descargar en el arranque.
   `android/` está ignorado y el directorio local inspeccionado tiene ajustes
   antiguos; si se usa para compilaciones nativas locales, regenerar o
   sincronizar sus ajustes de Expo antes de compilar y verificar que updates
   esté habilitado, el canal sea `preview` y la comprobación nativa sea `NEVER`.
   No usar Expo Go ni una compilación de desarrollo para esta prueba.

## Publicar una prueba

1. Instalar el APK nuevo e iniciar sesión. Mantener `expo.version` sin cambios:
   la política existente `runtimeVersion: appVersion` exige que la actualización
   tenga el mismo runtime que el APK. No introducir cambios nativos que requieran
   otra compilación.
2. Cambiar exclusivamente `expo.extra.otaVersion` a una versión descriptiva
   nueva, por ejemplo `1.1.0`, para cada publicación que deba anunciarse.
   Esta etiqueta viaja en el manifiesto OTA y es independiente de la versión
   nativa. No reutilizarla para publicaciones distintas.
3. Verificar el canal y su rama en EAS (`eas channel:view preview`) y publicar
   desde el proyecto correcto:

   ```sh
   eas update --channel preview --platform android --message "Prueba OTA 1.1.0"
   ```

4. Cuando la publicación esté disponible, registrar la misma etiqueta y sus
   novedades mediante una cuenta administrativa en el editor SQL. Desactivar
   la versión anterior y activar la nueva dentro de una transacción:

   ```sql
   BEGIN;
   UPDATE public.app_versions SET is_active = false
   WHERE channel = 'preview' AND is_active;
   INSERT INTO public.app_versions (version, release_notes, channel, is_active)
   VALUES ('1.1.0', 'Mejoras en clientes y pedidos.', 'preview', true);
   COMMIT;
   ```

5. Cerrar y abrir MIKARI e iniciar sesión. El aviso debe mostrar la versión
   instalada y `1.1.0`; descargar y aplicar manualmente. Tras reiniciar, la
   versión instalada debe ser `1.1.0` y no debe aparecer el aviso si Expo ya no
   ofrece una actualización. Probar también sin conexión y al posponer.

La fila activa se aplica a todo el canal, independientemente de plataforma y
runtime. Si se publican varias plataformas o runtimes en un canal, coordinar
la misma etiqueta y novedades para todas las actualizaciones servidas; si no
coinciden, el aviso se omite y se registra el error. Expo decide la compatibilidad
del runtime y el canal de la compilación. No se descargan APK desde Supabase.
