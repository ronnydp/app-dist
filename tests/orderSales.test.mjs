import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === './money') return nextResolve('./money.ts', context);
    return nextResolve(specifier, context);
  },
});

const { orderSaleAmount, parseOrderDiscount, isCountedOrder } = await import('../lib/utils/orderSales.ts');
const { limaDateKey, orderDateKey, orderWeekBounds, isInOrderWeek } = await import('../lib/utils/orderDates.ts');

test('contabiliza el total original o el total parcial y excluye rechazados', () => {
  assert.equal(orderSaleAmount({ status: 'pending', total: 150, discount: 0 }), 150);
  assert.equal(orderSaleAmount({ status: 'in_system', total: 150, discount: 0 }), 150);
  assert.equal(orderSaleAmount({ status: 'partial', total: 150, discount: 50 }), 100);
  assert.equal(orderSaleAmount({ status: 'partial', total: 150, discount: 150 }), 0);
  assert.equal(orderSaleAmount({ status: 'rejected', total: 150, discount: 0 }), 0);
  assert.equal(orderSaleAmount({ status: 'cancelled', total: 150, discount: 0 }), 0);
  assert.equal(isCountedOrder({ status: 'cancelled' }), false);
  assert.equal(isCountedOrder({ status: 'rejected' }), false);
  assert.equal(isCountedOrder({ status: 'partial' }), true);
  assert.equal(orderSaleAmount({ status: 'partial', total: 100.1, discount: 0.02 }), 100.08);
});

test('preserva el día histórico y asigna los nuevos instantes a Lima', () => {
  const date = '2026-12-09T01:30:00Z';
  assert.equal(orderDateKey({ date, legacy_date_only: true }), '2026-12-09');
  assert.equal(orderDateKey({ date, legacy_date_only: false }), '2026-12-08');
  assert.equal(limaDateKey(new Date('2026-12-09T05:00:00Z')), '2026-12-09');
});

test('limita la semana de Lima de lunes a sábado, incluso cerca de medianoche', () => {
  const bounds = orderWeekBounds(new Date('2026-12-07T04:30:00Z'));
  assert.equal(bounds.startStr, '2026-11-30');
  assert.equal(bounds.endStr, '2026-12-05');
  assert.equal(isInOrderWeek({ date: '2026-12-06T04:59:59Z', legacy_date_only: false }, bounds), true);
  assert.equal(isInOrderWeek({ date: '2026-12-06T05:00:00Z', legacy_date_only: false }, bounds), false);
  assert.equal(isInOrderWeek({ date: '2026-12-05T00:00:00Z', legacy_date_only: true }, bounds), true);
});

test('acepta descuentos entre cero y el total con hasta dos decimales', () => {
  for (const [input, expected] of [['0', 0], ['50,50', 50.5], ['150.00', 150]]) {
    assert.equal(parseOrderDiscount(input, 150), expected);
  }
  for (const input of ['', '-1', '150.01', '1.001', '1e2', 'NaN']) {
    assert.equal(parseOrderDiscount(input, 150), null);
  }
});
