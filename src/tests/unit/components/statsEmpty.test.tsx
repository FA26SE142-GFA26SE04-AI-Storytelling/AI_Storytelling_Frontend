import { Children, isValidElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import StatsEmpty from '@/app/components/stats/StatsEmpty';

it('offers the all-time action when a handler is provided', () => {
  const onShowAll = vi.fn();
  const button = Children.toArray(StatsEmpty({ onShowAll }).props.children).find(
    (child) => isValidElement(child) && child.type === 'button',
  );
  expect(isValidElement<{ children: string; onClick: () => void }>(button)).toBe(true);
  if (!isValidElement<{ children: string; onClick: () => void }>(button)) throw new Error('Thiếu nút xem toàn thời gian');
  expect(button.props.children).toBe('Xem toàn thời gian');
  button.props.onClick();
  expect(onShowAll).toHaveBeenCalledOnce();
});

it('shows the empty message without an action when no handler is provided', () => {
  const html = renderToStaticMarkup(<StatsEmpty />);
  expect(html).toContain('Chưa có dữ liệu trong kỳ này');
  expect(html).not.toContain('Xem toàn thời gian');
});
