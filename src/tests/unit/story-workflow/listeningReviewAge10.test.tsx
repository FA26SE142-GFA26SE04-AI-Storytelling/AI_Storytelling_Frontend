import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ListeningItemDetails from '@/app/features/review/ListeningItemDetails';
import { type ListeningInteractionDto, type ListeningOptionDto } from '@/app/types/aiStory';

// ─── Helper dữ liệu giả (chỉ dùng trong test) ───────────────────────────────

const opt = (id: number, patch: Partial<ListeningOptionDto> = {}): ListeningOptionDto => ({
  id,
  sortOrder: id,
  text: `Thẻ ${id}`,
  feedback: null,
  isMatch: false,
  correctOrder: null,
  blockId: null,
  sourceQuote: null,
  imageDescription: null,
  role: 0, // None
  ...patch,
});

const item = (id: number, type: string, patch: Partial<ListeningInteractionDto> = {}): ListeningInteractionDto => ({
  id,
  type,
  anchorBlockId: 'b1',
  anchorOffset: 0,
  kind: null,
  prompt: null,
  sourceQuote: null,
  characterName: null,
  hiddenWord: null,
  hint: null,
  revealBlockId: null,
  explanation: null,
  matchFeedback: null,
  noMatchFeedback: null,
  waitFeedback: null,
  isStale: false,
  options: [],
  ...patch,
});

// ─── Test 1: LogicPuzzle ─────────────────────────────────────────────────────

describe('ListeningItemDetails – LogicPuzzle', () => {
  it('hiện Dữ kiện, đúng 1 thẻ Dùng để suy ra, và Cách suy ra khi có explanation', () => {
    const html = renderToStaticMarkup(
      <ListeningItemDetails
        item={item(1, 'LogicPuzzle', {
          prompt: 'Mèo có ăn được cá không?',
          explanation: 'Mèo sợ nước nên không tới chỗ có cá.',
          layout: { usedFacts: [1] },
          options: [
            opt(1, { text: 'Mèo sợ nước', role: 6, sortOrder: 1 }),
            opt(2, { text: 'Cá sống dưới nước', role: 6, sortOrder: 2 }),
            opt(3, { text: 'Không ăn được', role: 0, isMatch: true, sortOrder: 3 }),
          ],
        })}
      />
    );

    expect(html).toContain('Dữ kiện');
    expect(html.split('Dùng để suy ra')).toHaveLength(2); // xuất hiện đúng 1 lần
    expect(html).toContain('Cách suy ra');

    expect(html).not.toContain('{&quot;');
    expect(html).not.toContain('&quot;layout&quot;');
    expect(html).not.toContain('&quot;usedFacts&quot;');
  });
});

// ─── Test 2: CompareTable ────────────────────────────────────────────────────

describe('ListeningItemDetails – CompareTable', () => {
  it('hiện A/B, 3 nhóm so sánh, thẻ đúng nằm đúng nhóm', () => {
    const html = renderToStaticMarkup(
      <ListeningItemDetails
        item={item(2, 'CompareTable', {
          options: [
            opt(1, { text: 'Mèo', role: 4, sortOrder: 1 }),
            opt(2, { text: 'Chó', role: 4, sortOrder: 2 }),
            opt(3, { text: 'Có đuôi', role: 5, correctOrder: 1, sortOrder: 3 }),
            opt(4, { text: 'Có bốn chân', role: 5, correctOrder: 2, sortOrder: 4 }),
            opt(5, { text: 'Biết sủa', role: 5, correctOrder: 3, sortOrder: 5 }),
          ],
        })}
      />
    );

    // Kiểm tra A/B
    expect(html).toContain('A: Mèo');
    expect(html).toContain('B: Chó');

    // Kiểm tra 3 nhóm tồn tại
    expect(html).toContain('Chỉ có ở A');
    expect(html).toContain('Cả hai');
    expect(html).toContain('Chỉ có ở B');

    // Kiểm tra thẻ nằm đúng nhóm: tiêu đề nhóm xuất hiện trước thẻ của nó
    // "Chỉ có ở A" → "Có đuôi" (correctOrder=1)
    expect(html.indexOf('Chỉ có ở A')).toBeLessThan(html.indexOf('Có đuôi'));
    // "Cả hai" → "Có bốn chân" (correctOrder=2)
    expect(html.indexOf('Cả hai')).toBeLessThan(html.indexOf('Có bốn chân'));
    // "Chỉ có ở B" → "Biết sủa" (correctOrder=3)
    expect(html.indexOf('Chỉ có ở B')).toBeLessThan(html.indexOf('Biết sủa'));
    // Thẻ nhóm A xuất hiện trước nhóm B
    expect(html.indexOf('Có đuôi')).toBeLessThan(html.indexOf('Biết sủa'));

    expect(html).not.toContain('{&quot;');
    expect(html).not.toContain('&quot;layout&quot;');
  });
});

// ─── Test 3: ProblemPlan ─────────────────────────────────────────────────────

describe('ListeningItemDetails – ProblemPlan', () => {
  it('hiện Khả thi / Không khả thi, feedback, và Thứ tự chấp nhận', () => {
    const html = renderToStaticMarkup(
      <ListeningItemDetails
        item={item(3, 'ProblemPlan', {
          acceptedOrders: [[1]],
          options: [
            opt(1, { text: 'Trồng cây', role: 5, isMatch: true, feedback: 'Tốt cho môi trường', counterpoint: 'Mất thời gian', sortOrder: 1 }),
            opt(2, { text: 'Đốt rác', role: 5, isMatch: false, sortOrder: 2 }),
          ],
        })}
      />
    );

    expect(html).toContain('Khả thi');
    expect(html).toContain('Không khả thi');
    expect(html).toContain('Tốt cho môi trường');
    expect(html).toContain('Thứ tự chấp nhận');
    expect(html).toContain('Trồng cây');

    expect(html).not.toContain('{&quot;');
    expect(html).not.toContain('&quot;layout&quot;');
  });
});

// ─── Test 4: ConsequenceChain ────────────────────────────────────────────────

describe('ListeningItemDetails – ConsequenceChain', () => {
  it('hiện Mở đầu, chuỗi đúng thứ tự, Thẻ gây nhiễu chứa thẻ sai', () => {
    const html = renderToStaticMarkup(
      <ListeningItemDetails
        item={item(4, 'ConsequenceChain', {
          sourceQuote: 'Trời mưa to',
          options: [
            opt(1, { text: 'Đường ngập', role: 5, isMatch: true, correctOrder: 1, sortOrder: 1 }),
            opt(2, { text: 'Xe không chạy', role: 5, isMatch: true, correctOrder: 2, sortOrder: 2 }),
            opt(3, { text: 'Ăn kem', role: 5, isMatch: false, feedback: 'Không liên quan đến mưa', sortOrder: 3 }),
          ],
        })}
      />
    );

    // Mở đầu có
    expect(html).toContain('Mở đầu');

    // Thẻ gây nhiễu có
    expect(html).toContain('Thẻ gây nhiễu');

    // Ăn kem nằm sau tiêu đề "Thẻ gây nhiễu" trong HTML
    expect(html.indexOf('Thẻ gây nhiễu')).toBeLessThan(html.indexOf('Ăn kem'));

    // Đường ngập đứng trước Xe không chạy trong DOM
    expect(html.indexOf('Đường ngập')).toBeLessThan(html.indexOf('Xe không chạy'));

    expect(html).not.toContain('{&quot;');
    expect(html).not.toContain('&quot;layout&quot;');
  });
});

// ─── Test 5: ParallelTracks (layout đầy đủ) ──────────────────────────────────

describe('ListeningItemDetails – ParallelTracks (có layout)', () => {
  it('hiện tên nhân vật, ô trống đúng số lần, Điểm gặp nhau, và crossLinks', () => {
    const html = renderToStaticMarkup(
      <ListeningItemDetails
        item={item(5, 'ParallelTracks', {
          layout: {
            tracks: [
              {
                nodeIndex: 1,
                events: [
                  { position: 1, sourceQuote: 'An đi học' },
                  { position: 2, cardIndex: 1 },
                ],
              },
              {
                nodeIndex: 2,
                events: [
                  { position: 1, cardIndex: 2 },
                ],
              },
            ],
            meetingCardIndex: 2,
            crossExplanation: 'Hai bạn cùng ở chợ',
            crossLinks: [{ fromRow: 1, toRow: 2 }],
          },
          options: [
            opt(1, { text: 'Bé An', role: 4, sortOrder: 1 }),
            opt(2, { text: 'Bé Bình', role: 4, sortOrder: 2 }),
            opt(3, { text: 'Mưa đến', role: 5, correctOrder: 1, sortOrder: 3 }),
            opt(4, { text: 'Gặp nhau ở chợ', role: 5, correctOrder: 2, sortOrder: 4 }),
          ],
        })}
      />
    );

    expect(html).toContain('Bé An:');
    expect(html).toContain('Bé Bình:');
    expect(html.split('Bé tự điền')).toHaveLength(3); // xuất hiện đúng 2 lần
    expect(html).toContain('Điểm gặp nhau');
    expect(html).toContain('Hàng 1 → Hàng 2');

    expect(html).not.toContain('{&quot;');
    expect(html).not.toContain('&quot;layout&quot;');
  });
});

// ─── Test 6: ParallelTracks (layout null) ────────────────────────────────────

describe('ListeningItemDetails – ParallelTracks (layout null)', () => {
  it('không crash, hiện Thẻ sự kiện và text thẻ', () => {
    const html = renderToStaticMarkup(
      <ListeningItemDetails
        item={item(6, 'ParallelTracks', {
          layout: null,
          options: [
            opt(1, { text: 'Trời nắng', role: 5, sortOrder: 1 }),
            opt(2, { text: 'Bé đi chơi', role: 5, sortOrder: 2 }),
          ],
        })}
      />
    );

    expect(html).toContain('Thẻ sự kiện');
    expect(html).toContain('Trời nắng');
    expect(html).toContain('Bé đi chơi');

    expect(html).not.toContain('{&quot;');
    expect(html).not.toContain('&quot;layout&quot;');
  });
});

// ─── Test 7: Render lại lần 2 không lỗi ──────────────────────────────────────

describe('ListeningItemDetails – unmount rồi render lại', () => {
  it('không lỗi state khi render, unmount, rồi render lại cùng item', () => {
    const testItem = item(7, 'LogicPuzzle', {
      prompt: 'Câu hỏi kiểm tra',
      explanation: 'Giải thích kiểm tra',
      layout: { usedFacts: [1] },
      options: [
        opt(1, { text: 'Dữ kiện A', role: 6, sortOrder: 1 }),
        opt(2, { text: 'Đúng', role: 0, isMatch: true, sortOrder: 2 }),
      ],
    });

    // Render lần 1
    const html1 = renderToStaticMarkup(<ListeningItemDetails item={testItem} />);
    expect(html1).toContain('Dữ kiện');

    // Render lại lần 2 (tương đương unmount + re-mount)
    const html2 = renderToStaticMarkup(<ListeningItemDetails item={testItem} />);
    expect(html2).toContain('Dữ kiện');
    expect(html2).toContain('Cách suy ra');
    expect(html2).not.toContain('{&quot;');
  });
});
