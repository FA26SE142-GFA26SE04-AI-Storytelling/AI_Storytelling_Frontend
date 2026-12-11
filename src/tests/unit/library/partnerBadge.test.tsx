import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import PartnerBadge from '@/app/components/PartnerBadge';

it('renders the partner badge with its label and tooltip', () => {
  const html = renderToStaticMarkup(<PartnerBadge />);

  expect(html).toContain('class="partner-badge"');
  expect(html).toContain('title="Nhà sáng tạo đối tác"');
  expect(html).toContain('Đối tác');
});
