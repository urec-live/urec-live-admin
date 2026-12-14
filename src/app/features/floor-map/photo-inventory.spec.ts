import { Context, Inventory, Pin, reconcile, upgradeSurvey, wire } from './photo-inventory';

describe('Local photo review', () => {
  const pin: Pin = {
    id: 'p',
    typeKey: 'survey',
    copy: 1,
    floorX: 50,
    floorY: 60,
    floorSize: 34,
    confirmed: true,
    assetTag: '',
    identity: 'Likely',
    position: 'Estimated',
    photos: ['P01'],
    notes: 'Private',
  };
  const type = {
    key: 'survey',
    name: 'Row',
    category: 'Strength',
    model: '',
    manufacturer: '',
    exercises: [],
  };
  const ctx: Context = {
    gymId: 1,
    revision: 'r',
    catalog: [{ ...type, key: 'db-1', equipmentId: 1 }],
    existing: [
      { ...pin, typeKey: 'db-1', floorX: 91, assetTag: 'MTX01' },
      { ...pin, typeKey: 'db-1', copy: 2 },
    ],
    occupied: [],
    movements: [],
  };
  const draft = (): Inventory => ({
    version: 1,
    width: 100,
    height: 200,
    floorNumber: 2,
    pins: [{ ...pin }],
    types: [{ ...type }],
    photos: { P01: 'private.jpg' },
    revision: '',
    removed: [],
  });
  it('retains published locations and other copies, requiring fresh confirmations', () => {
    const data = draft();
    reconcile(data, ctx);
    expect(data.pins.length).toBe(2);
    expect(data.pins[0].floorX).toBe(91);
    expect(data.pins[0].assetTag).toBe('MTX01');
    expect(data.pins.some((p) => p.confirmed)).toBeFalse();
    reconcile(data, ctx);
    expect(data.pins.length).toBe(2);
  });
  it('only sends publication fields', () => {
    const data = draft();
    reconcile(data, ctx);
    expect(wire(data).types[0].equipmentId).toBe(1);
    expect(JSON.stringify(wire(data))).not.toMatch(
      /Private|P01|private.jpg|photos|identity/,
    );
  });
});


it('repairs the initial overlapping estimate once and preserves confirmed pins', () => {
  const pin = {
    id: 'F2-B06',
    typeKey: 'F2-34',
    floorX: 1588,
    floorY: 36,
    floorSize: 34,
    position: 'Estimated',
    confirmed: true,
  };
  const data = {
    floorNumber: 2,
    width: 2480,
    height: 900,
    pins: [pin, { ...pin, id: 'other', floorX: 1582 }],
  } as Inventory;
  expect(upgradeSurvey(data)).toBeFalse();
  pin.confirmed = false;
  expect(upgradeSurvey(data)).toBeTrue();
  expect([pin.floorX, pin.floorY]).toEqual([1049, 54]);
  expect(upgradeSurvey(data)).toBeFalse();
});
