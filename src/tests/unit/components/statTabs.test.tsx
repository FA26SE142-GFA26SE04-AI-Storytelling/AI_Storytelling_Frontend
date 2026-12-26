import { expect, it } from 'vitest';
import { tabScrollLeft } from '@/app/components/stats/StatTabs';

it.each([
  ['khuất bên phải', { scrollLeft: 0, clientWidth: 300 }, { offsetLeft: 500, offsetWidth: 100 }, 300],
  ['khuất bên trái', { scrollLeft: 400, clientWidth: 300 }, { offsetLeft: 100, offsetWidth: 100 }, 100],
  ['đang thấy đủ', { scrollLeft: 0, clientWidth: 300 }, { offsetLeft: 50, offsetWidth: 100 }, 0],
])('tab %s thì cuộn vừa đủ', (_, list, tab, expected) => {
  expect(tabScrollLeft(list, tab)).toBe(expected);
});
