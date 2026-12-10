import { supabase } from '@/lib/supabase';
import * as Updates from 'expo-updates';
import Constants from 'expo-constants';
import { getOtaVersion } from '@/lib/utils/otaVersion';

export type UpdateCheckResult = {
  hasUpdate: boolean;
  currentVersion: string | null;
  availableVersion: string | null;
  releaseNotes?: string;
  error?: string;
};

function parseVersion(version: string): number[] {
  return version
    .split('.')
    .map(part => {
      const num = parseInt(part, 10);
      return Number.isNaN(num) ? 0 : num;
    });
}

function compareVersions(current: string, available: string): number {
  const currentParts = parseVersion(current);
  const availableParts = parseVersion(available);
  const maxLength = Math.max(currentParts.length, availableParts.length);

  for (let i = 0; i < maxLength; i++) {
    const currentPart = currentParts[i] || 0;
    const availablePart = availableParts[i] || 0;

    if (availablePart > currentPart) return 1;
    if (availablePart < currentPart) return -1;
  }

  return 0;
}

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

    const otaVersion = getOtaVersion(Constants.expoConfig?.extra) || Constants.expoConfig?.version || '1.0.0';
    const availableVersion = data.version;

    const comparisonResult = compareVersions(otaVersion, availableVersion);
    const hasUpdate = comparisonResult > 0;

    return {
      hasUpdate,
      currentVersion: otaVersion,
      availableVersion,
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
