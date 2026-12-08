export type UpdateManifest = {
  id?: string;
  extra?: {
    expoClient?: {
      extra?: Record<string, unknown>;
    };
  };
};

export type PublishedRelease = {
  version: string;
  release_notes: string;
};

export type AvailableRelease = PublishedRelease & { updateId: string };

export function getOtaVersion(extra: Record<string, unknown> | undefined): string | null {
  const version = extra?.otaVersion;
  return typeof version === 'string' && version.trim() ? version.trim() : null;
}

export function matchesRelease(
  manifest: UpdateManifest,
  version: string,
  expectedUpdateId?: string,
): boolean {
  return typeof manifest.id === 'string' && manifest.id.length > 0 &&
    (!expectedUpdateId || manifest.id === expectedUpdateId) &&
    getOtaVersion(manifest.extra?.expoClient?.extra) === version;
}

export async function findAvailableRelease(
  getPublishedRelease: () => Promise<PublishedRelease | null>,
  checkUpdate: () => Promise<{ isAvailable: boolean; manifest?: UpdateManifest }>,
): Promise<AvailableRelease | null> {
  const release = await getPublishedRelease();
  if (!release) return null;
  if (typeof release.version !== 'string' || !release.version.trim() ||
      typeof release.release_notes !== 'string' || !release.release_notes.trim()) {
    throw new Error('La versión publicada no contiene una versión y novedades válidas.');
  }
  const result = await checkUpdate();
  if (!result.isAvailable) return null;
  if (!result.manifest || !matchesRelease(result.manifest, release.version) || !result.manifest.id) {
    throw new Error('La actualización de Expo no coincide con la versión activa de Supabase.');
  }
  return { ...release, updateId: result.manifest.id };
}
