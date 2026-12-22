import { describe, expect, it } from 'vitest';
import { createScannerDetector, type ScannerEvent } from '../src/domain/scanner';

/** Types `text` with a fixed pause between keys and returns the last event. */
function type(text: string[], gapMs: number, detector = createScannerDetector()): ScannerEvent {
  let last: ScannerEvent = { kind: 'idle' };
  text.forEach((key, i) => {
    last = detector.push({ key, atMs: 1000 + i * gapMs });
  });
  return last;
}
const CODE = '7501055300018';

describe('Telling a scanner from a person', () => {
  it('recognizes scanners that finish with Enter or with Tab', () => {
    expect(type([...CODE, 'Enter'], 8)).toMatchObject({
      kind: 'scan',
      code: CODE,
      suffix: 'enter',
    });
    expect(type([...CODE, 'Tab'], 8)).toMatchObject({
      kind: 'scan',
      code: CODE,
      suffix: 'tab',
    });
  });

  it('recognizes slow Bluetooth scanners', () => {
    expect(type([...CODE, 'Enter'], 45)).toMatchObject({
      kind: 'scan',
      code: CODE,
    });
  });

  it('accepts a scanner without a final key only when it is long and fast', () => {
    const fast = createScannerDetector();
    type([...CODE], 10, fast);
    expect(fast.flush()).toMatchObject({
      kind: 'scan',
      code: CODE,
      suffix: 'none',
    });
    const short = createScannerDetector();
    type(['1', '2', '3', '4'], 10, short);
    expect(short.flush()).toEqual({ kind: 'idle' });
  });

  it('never takes a person typing for a scanner', () => {
    expect(type([...'1500', 'Enter'], 90)).toEqual({ kind: 'idle' });
    expect(type([...'camaron grande', 'Enter'], 70)).toEqual({ kind: 'idle' });
    // Three quick digits and Enter: a price typed on the number pad.
    expect(type([...'150', 'Enter'], 40)).toEqual({ kind: 'idle' });
  });

  it('ignores a key held down and keyboard shortcuts', () => {
    const held = createScannerDetector();
    for (let i = 0; i < 12; i += 1) held.push({ key: '5', atMs: i * 33, repeat: i > 0 });
    expect(held.push({ key: 'Enter', atMs: 420 })).toEqual({ kind: 'idle' });
    const shortcut = createScannerDetector();
    [...'1234'].forEach((key, i) => shortcut.push({ key, atMs: i * 5, modified: true }));
    expect(shortcut.push({ key: 'Enter', atMs: 25 })).toEqual({ kind: 'idle' });
  });

  it('keeps capital letters, whose Shift key arrives in between', () => {
    expect(type(['Shift', 'A', 'Shift', 'B', '1', '2', 'Enter'], 6)).toMatchObject({
      code: 'AB12',
    });
  });

  it('reads two scans in a row as two codes', () => {
    const detector = createScannerDetector();
    const codes: string[] = [];
    [...CODE, 'Enter', ...'7509998887776', 'Enter'].forEach((key, i) => {
      const event = detector.push({ key, atMs: i * 8 });
      if (event.kind === 'scan') codes.push(event.code);
    });
    expect(codes).toEqual([CODE, '7509998887776']);
  });
});
