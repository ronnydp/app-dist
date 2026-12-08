import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findAvailableRelease, getOtaVersion, matchesRelease } from '../lib/utils/otaVersion.ts';

const manifest = {
  id: 'update-1',
  extra: { expoClient: { extra: { otaVersion: '1.1.0' } } },
};

test('la versión instalada procede del manifiesto y no de la versión nativa', () => {
  assert.equal(getOtaVersion({ otaVersion: '1.0.0', version: '9.0.0' }), '1.0.0');
  assert.equal(getOtaVersion({ version: '9.0.0' }), null);
  assert.equal(getOtaVersion({ otaVersion: '  ' }), null);
});

test('solo anuncia el manifiesto que coincide con la versión publicada', () => {
  assert.equal(matchesRelease(manifest, '1.1.0'), true);
  assert.equal(matchesRelease(manifest, '1.2.0'), false);
  assert.equal(matchesRelease({ id: 'update-1' }, '1.1.0'), false);
  assert.equal(matchesRelease({ ...manifest, id: '' }, '1.1.0'), false);
});

test('una descarga reemplazada no se confunde con la comprobada', () => {
  assert.equal(matchesRelease(manifest, '1.1.0', 'update-1'), true);
  assert.equal(matchesRelease(manifest, '1.1.0', 'update-2'), false);
});

test('solo ofrece una actualización comprobada y coherente con la publicación', async () => {
  const published = { version: '1.1.0', release_notes: 'Mejoras' };
  assert.deepEqual(
    await findAvailableRelease(async () => published, async () => ({ isAvailable: true, manifest })),
    { ...published, updateId: 'update-1' },
  );
  assert.equal(await findAvailableRelease(async () => published, async () => ({ isAvailable: false })), null);
  await assert.rejects(
    findAvailableRelease(async () => published, async () => ({ isAvailable: true, manifest: { ...manifest, extra: {} } })),
    /no coincide/,
  );
});

test('sin publicación no consulta Expo; los errores no se convierten en éxito', async () => {
  let checks = 0;
  const check = async () => { checks += 1; return { isAvailable: false }; };
  assert.equal(await findAvailableRelease(async () => null, check), null);
  assert.equal(checks, 0);
  await assert.rejects(findAvailableRelease(async () => { throw new Error('sin conexión'); }, check), /sin conexión/);
  await assert.rejects(findAvailableRelease(
    async () => ({ version: '1.1.0', release_notes: 'Mejoras' }),
    async () => { throw new Error('Expo no responde'); },
  ), /Expo no responde/);
});
