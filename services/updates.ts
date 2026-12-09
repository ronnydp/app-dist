import { supabase } from '@/lib/supabase';
import * as Updates from 'expo-updates';

export type UpdateCheckResult = {
  hasUpdate: boolean;
  currentVersion: string | null;
  availableVersion: string | null;
  releaseNotes?: string;
  error?: string;
};

export async function checkForUpdates(): Promise<UpdateCheckResult> {
  try {
    if (!Updates.isEnabled || !Updates.channel) {
      return {
        hasUpdate: false,
        currentVersion: null,
        availableVersion: null,
        error: 'Sistema de actualizaciones OTA no disponible',
      };
    }

    const channel = Updates.channel;
    const { data, error: queryError } = await supabase
      .from('app_versions')
      .select('version, release_notes')
      .eq('channel', channel)
      .eq('is_active', true)
      .maybeSingle();

    if (queryError) {
      throw queryError;
    }

    if (!data) {
      return {
        hasUpdate: false,
        currentVersion: null,
        availableVersion: null,
      };
    }

    return {
      hasUpdate: true,
      currentVersion: null,
      availableVersion: data.version,
      releaseNotes: data.release_notes,
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Error desconocido';
    return {
      hasUpdate: false,
      currentVersion: null,
      availableVersion: null,
      error: errorMessage,
    };
  }
}

export async function downloadUpdate(): Promise<{ success: boolean; error?: string }> {
  try {
    if (!Updates.isEnabled) {
      return { success: false, error: 'Sistema de actualizaciones no disponible' };
    }

    const result = await Updates.fetchUpdateAsync();

    if (result.isRollBackToEmbedded) {
      return { success: false, error: 'La actualización fue revertida a versión embebida' };
    }

    if (!result.isNew) {
      return { success: false, error: 'La actualización ya no está disponible' };
    }

    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Error al descargar actualización';
    return { success: false, error: errorMessage };
  }
}

export async function reloadAppWithUpdate(): Promise<{ success: boolean; error?: string }> {
  try {
    await Updates.reloadAsync();
    return { success: true };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Error al reiniciar la aplicación';
    return { success: false, error: errorMessage };
  }
}
