import { describe, expect, it, vi } from 'vitest';
import { stepRail, type RailStep } from '@/app/features/story-workflow/StepRail';

type Id = 'choose' | 'make' | 'media' | 'send';
const step = (id: Id, done: boolean, locked = false): RailStep<Id> => ({ id, label: id, note: '', done, locked });

describe('stepRail: mở bước từ cột "Các bước"', () => {
  it('chuyển hẳn sang bước phía trước chưa làm, không chỉ xem lại', () => {
    const setView = vi.fn();
    const goTo = vi.fn();
    stepRail([step('choose', true), step('make', false), step('media', false), step('send', false)], 'choose', null, setView, goTo).view('make');
    expect(goTo).toHaveBeenCalledWith('make');
    expect(setView).toHaveBeenCalledWith(null);
  });

  it('mở được bước chốt và giao từ bước tranh và giọng đọc', () => {
    const goTo = vi.fn();
    stepRail([step('choose', true), step('make', true), step('media', true), step('send', false)], 'media', null, vi.fn(), goTo).view('send');
    expect(goTo).toHaveBeenCalledWith('send');
  });

  it('bước đã xong vẫn chỉ xem lại', () => {
    const steps = [step('choose', true), step('make', true), step('media', false), step('send', false)];
    const setView = vi.fn();
    const goTo = vi.fn();
    stepRail(steps, 'media', null, setView, goTo).view('choose');
    expect(goTo).not.toHaveBeenCalled();
    expect(setView).toHaveBeenCalledWith('choose');
    expect(stepRail(steps, 'media', 'choose', setView, goTo).reviewing).toBe(true);
  });

  it('không nhảy qua bước bị khoá hoặc chưa tới', () => {
    const goTo = vi.fn();
    stepRail([step('choose', true), step('make', false, true), step('media', false), step('send', false)], 'choose', null, vi.fn(), goTo).view('make');
    stepRail([step('choose', true), step('make', false), step('media', false), step('send', false)], 'choose', null, vi.fn(), goTo).view('send');
    expect(goTo).not.toHaveBeenCalled();
  });

  it('không truyền goTo thì giữ cách cũ: chỉ xem', () => {
    const setView = vi.fn();
    stepRail([step('choose', true), step('make', false)], 'choose', null, setView).view('make');
    expect(setView).toHaveBeenCalledWith('make');
  });
});
