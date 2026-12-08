import { BrandColors } from '@/constants/theme';
import { supabase } from '@/lib/supabase';
import { AvailableRelease, findAvailableRelease, getOtaVersion, matchesRelease } from '@/lib/utils/otaVersion';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

// Serializa comprobaciones incluso si la sesión cambia mientras hay una petición en curso.
let previousCheck: Promise<void> = Promise.resolve();

export default function UpdateNotice() {
  const [release, setRelease] = useState<AvailableRelease | null>(null);
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<'available' | 'downloading' | 'ready' | 'reloading' | 'changed'>('available');
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const { downloadProgress, downloadedUpdate, isUpdatePending } = Updates.useUpdates();
  const installedVersion = getOtaVersion(Constants.expoConfig?.extra);

  useEffect(() => {
    let active = true;
    if (__DEV__ || !Updates.isEnabled || !Updates.channel) return;
    if (Updates.checkAutomatically !== Updates.UpdatesCheckAutomaticallyValue.NEVER) {
      console.error('Las actualizaciones automáticas están activadas. Se necesita una compilación con checkAutomatically: NEVER.');
      return;
    }

    const channel = Updates.channel;
    const check = async () => {
      if (!active) return;
      try {
        const available = await findAvailableRelease(async () => {
          const { data, error: queryError } = await supabase
            .from('app_versions')
            .select('version, release_notes')
            .eq('channel', channel)
            .eq('is_active', true)
            .maybeSingle();
          if (queryError) throw queryError;
          return active ? data : null;
        }, Updates.checkForUpdateAsync);
        if (active && available) {
          setRelease(available);
          setVisible(true);
        }
      } catch (checkError) {
        console.error('No se pudo comprobar la actualización OTA:', checkError);
      }
    };

    previousCheck = previousCheck.then(check, check);
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (release && status === 'available' && isUpdatePending &&
        downloadedUpdate?.type === Updates.UpdateInfoType.NEW &&
        matchesRelease(downloadedUpdate.manifest, release.version, release.updateId)) {
      setStatus('ready');
    }
  }, [downloadedUpdate, isUpdatePending, release, status]);

  const download = async () => {
    if (!release || busy.current) return;
    busy.current = true;
    setError(null);
    setStatus('downloading');
    try {
      const result = await Updates.fetchUpdateAsync();
      if (result.isRollBackToEmbedded) {
        console.error('Expo devolvió una reversión durante la descarga de la actualización.');
        setStatus('changed');
        setError('La publicación cambió a una reversión. Podría aplicarse al reiniciar la aplicación.');
      } else if (!result.isNew) {
        setStatus('available');
        setError('La actualización ya no está disponible. Inténtalo más tarde.');
      } else if (!matchesRelease(result.manifest, release.version, release.updateId)) {
        console.error('La actualización cambió entre la comprobación y la descarga.');
        setStatus('changed');
        setError('La versión publicada cambió durante la descarga. Podría aplicarse al reiniciar la aplicación.');
      } else {
        setStatus('ready');
      }
    } catch (downloadError) {
      console.error('No se pudo descargar la actualización OTA:', downloadError);
      setStatus('available');
      setError('No se pudo descargar la actualización. Comprueba tu conexión e inténtalo de nuevo.');
    } finally {
      busy.current = false;
    }
  };

  const reload = async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus('reloading');
    setError(null);
    try {
      await Updates.reloadAsync();
    } catch (reloadError) {
      console.error('No se pudo aplicar la actualización OTA:', reloadError);
      busy.current = false;
      setStatus('ready');
      setError('No se pudo reiniciar la aplicación. Inténtalo de nuevo.');
    }
  };

  if (!release) return null;
  const isBusy = status === 'downloading' || status === 'reloading';
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => {
      if (!isBusy) setVisible(false);
    }}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <ScrollView>
            <Text style={styles.brand}>MIKARI</Text>
            <Text style={styles.detail}>Versión instalada: {installedVersion ?? 'No identificada'}</Text>
            <Text style={styles.title}>Actualización disponible</Text>
            <Text style={styles.detail}>Nueva versión: {release.version}</Text>
            <Text style={styles.notes}>{release.release_notes}</Text>
            {status === 'ready' && (
              <Text style={styles.detail}>
                Actualización descargada. Si cierras la aplicación, podría aplicarse al siguiente arranque en frío.
              </Text>
            )}
            {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            {isBusy && (
              <View style={styles.progress}>
                <ActivityIndicator color={BrandColors.primary} />
                <Text style={styles.detail}>
                  {status === 'reloading' ? 'Reiniciando...' :
                    typeof downloadProgress === 'number'
                      ? `Descargando... ${Math.round(downloadProgress * 100)}%`
                      : 'Descargando actualización...'}
                </Text>
              </View>
            )}
          </ScrollView>
          <View style={styles.actions}>
            <Pressable disabled={isBusy} onPress={() => setVisible(false)} style={styles.secondary}>
              <Text style={styles.secondaryText}>Ahora no</Text>
            </Pressable>
            {status !== 'changed' && (
              <Pressable
                disabled={isBusy}
                onPress={status === 'ready' ? reload : download}
                style={[styles.primary, isBusy && styles.disabled]}
              >
                <Text style={styles.primaryText}>
                  {status === 'ready' || status === 'reloading' ? 'Actualizar ahora' : 'Descargar actualización'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center' },
  card: { width: '90%', maxWidth: 400, maxHeight: '80%', backgroundColor: '#fff', borderRadius: 12, padding: 20 },
  brand: { color: BrandColors.primary, fontSize: 16, fontWeight: '700', marginBottom: 8 },
  title: { color: BrandColors.dark, fontSize: 20, fontWeight: '700', marginVertical: 12 },
  detail: { color: '#444', fontSize: 14, marginBottom: 8 },
  notes: { color: '#444', fontSize: 14, marginBottom: 16 },
  error: { color: '#b91c1c', fontSize: 14, marginBottom: 8 },
  progress: { flexDirection: 'row', alignItems: 'center', gap: 8, marginVertical: 8 },
  actions: { gap: 8, marginTop: 12 },
  primary: { backgroundColor: BrandColors.primary, borderRadius: 8, padding: 12, alignItems: 'center' },
  secondary: { backgroundColor: '#f1f1f1', borderRadius: 8, padding: 12, alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600' },
  secondaryText: { color: '#333', fontWeight: '500' },
  disabled: { opacity: 0.6 },
});
