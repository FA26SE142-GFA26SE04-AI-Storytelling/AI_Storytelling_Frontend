/**
 * Smoke test các luồng chính của giao diện hiện tại (thay bộ backend-api-integration cũ đã lỗi thời).
 * Chạy trên trình duyệt thật (Edge) với Frontend đang chạy; mọi API đều giả lập ngay trong file này, không cần Backend.
 *
 *   FRONTEND_SMOKE_URL=http://localhost:3000 node tests/smoke/core-flows.mjs
 *   SMOKE_CASES=KidHome,ParentHandover node tests/smoke/core-flows.mjs   (chỉ chạy vài trường hợp)
 *
 *   SMOKE_SCREENS=before node tests/smoke/core-flows.mjs   (chỉ mở thẳng và chụp từng màn của bốn vai trò vào out/screens/before/)
 *
 * Mỗi trường hợp hỏng được ghi lại (kèm nút / chữ đang chờ) rồi chạy tiếp; ảnh chụp nằm ở out/core-flows-smoke/.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.FRONTEND_SMOKE_URL || 'http://localhost:3107';
const output = new URL('../../out/core-flows-smoke/', import.meta.url);
await mkdir(output, { recursive: true });

const now = '2026-11-09T00:00:00Z';
/** Ảnh SVG một màu nhúng sẵn (không tải từ mạng). */
const pictureUrl = (color) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><rect width="160" height="90" fill="${color}"/></svg>`)}`;
/** File WAV im lặng dài vài giây (8 kHz, 8 bit) để thử giọng đọc mà không cần âm thanh thật. */
const silentWav = (seconds) => {
  const rate = 8000, n = rate * seconds, b = Buffer.alloc(44 + n);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); b.fill(128, 44);
  return `data:audio/wav;base64,${b.toString('base64')}`;
};
const sceneText = 'Thỏ ra vườn. Thỏ thấy cà rốt. Thỏ chia cho bạn.';
/** Mốc thời gian từng chữ, mỗi chữ cách nhau 0,25 giây. */
const timingsOf = (text) => JSON.stringify(text.split(' ').map((word, i) => ({ word: word.replace(/[.,]$/, ''), start: i * 0.25, end: (i + 1) * 0.25 })));
/** Hai đoạn âm thanh: đoạn 1 (vị trí 0–29) có chữ "Thỏ" thứ hai ở vị trí 13 lúc 0,75 giây (tranh 2); đoạn 2 bắt đầu ở vị trí 30 (tranh 3). */
const part1 = 'Thỏ ra vườn. Thỏ thấy cà rốt.', part2 = 'Thỏ chia cho bạn.';
const paged = (items) => ({ items, pageIndex: 1, pageSize: 20, totalCount: items.length, totalPages: 1, hasNextPage: false, hasPreviousPage: false });
const sen = { id: 10, ownerUserId: 1, nickname: 'Bé Sen', ageBand: 'Age_6_8', language: 'vi', avatarId: 'frog', status: 'Active', createdAt: now };
const lan = { id: 11, ownerUserId: 1, nickname: 'Bé Lan', ageBand: 'Age_9_10', language: 'vi', avatarId: 'frog', status: 'Active', createdAt: now };
const story = { id: 7, title: 'Ếch con khám phá', content: 'Ếch con đọc truyện.', ageBand: '6-8', status: 'Ready', isPublished: true, source: 'Ai', genre: 'Khám phá', createdAt: now, authorUserId: 1, language: 'vi', description: 'Một câu chuyện mẫu', moralLesson: null, coverImageUrl: null };
const waiting = { ...story, id: 8, title: 'Truyện chờ duyệt', status: 'ContentReview', isPublished: false };
const draft = { storyId: 7, authorUserId: 1, title: story.title, description: '', language: 'vi', ageBand: '6-8', genre: 'Khám phá', experienceMode: 'reading', audienceRevision: 1, revisionToken: 'r1', selectedVersionId: 12, lastVersionNo: 1, createdAt: now, updatedAt: null, source: 'Manual', status: 'Draft' };

const roadmapSkill = { code: 'identify_details', name: 'Nhận biết chi tiết', scoringMode: 'Accuracy', interactionTypes: [] };
const roadmapDomain = { code: 'comprehension', name: 'Hiểu truyện', skills: [roadmapSkill] };
/** Chi tiết bộ lộ trình mẫu giả, dựng từ những gì Moderator đã gửi lên. */
const roadmapDetail = (state) => ({ id: 40, name: state.rtCreated?.name ?? '', description: state.rtCreated?.description ?? null, ageBand: '6-8', categories: [{ id: 1, code: 'nature', displayName: 'Thiên nhiên' }],
  readingLevelMin: state.rtCreated?.readingLevelMin ?? 1, readingLevelMax: state.rtCreated?.readingLevelMax ?? 3, defaultDaysPerStory: state.rtCreated?.defaultDaysPerStory ?? 3,
  targetAge: state.rtCreated?.targetAge ?? 6, domain: roadmapDomain, skills: [roadmapSkill], outcomeGoal: state.rtCreated?.outcomeGoal ?? null,
  status: state.rtSubmitted ? 'PendingReview' : 'Draft', createdByUserId: 1, createdByName: null, isMine: true, submittedAt: null, publishedAt: null, clonedFromId: null,
  stories: (state.rtItems ?? []).map((i, k) => ({ storyId: i.storyId, position: k + 1, days: i.days, phase: i.phase ?? null, focusInteractionType: i.focusInteractionType ?? null, title: i.storyId === 7 ? story.title : 'Truyện thứ hai', ageBand: '6-8', readingLevel: 2, isEligible: true })),
  checks: [{ code: 'has_stories', passed: !!state.rtItems?.length, message: 'Có ít nhất 2 truyện', relatedRoadmapId: null }],
  canSubmit: (state.rtItems?.length ?? 0) >= 2, lastReview: null, needsUpdate: false, retiredStoryIds: [] });

/** Điều ước bố mẹ đã chọn "Tạo truyện mới": truyện 50 đang được tạo. */

/** Cảnh 2 không có tranh riêng (chỉ illustrationUrl), cảnh 3 có ảnh hỏng để thử ảnh mặc định. */
const extraScenes = [2, 3].map((n) => ({ sceneId: n, sceneIndex: n - 1, text: `Cảnh ${n}.`, illustrationUrl: n === 2 ? pictureUrl('#9c6') : 'http://broken.invalid/x.png', illustrations: [], interaction: null, attemptedInSession: false,
  segments: [{ segmentOrder: 1, startOffset: 0, endOffset: 7, text: `Cảnh ${n}.`, audioUrl: silentWav(1), wordTimingsJson: timingsOf(`Cảnh ${n}.`) }] }));
/** Hai câu bé hỏi: một câu về tranh 1 (chữ + ghi âm), một câu về cả cảnh 2 có ảnh hỏng. */
const questions = [
  { questionId: 1, beatOrder: 1, pictureText: 'Thỏ ra vườn.', questionText: 'Sao thỏ lại ra vườn?', questionAudioUrl: silentWav(1), askedAt: now, answeredAt: null, sceneId: 1, sceneIndex: 0, sceneText, illustrationUrl: pictureUrl('#7cc') },
  { questionId: 2, beatOrder: null, pictureText: null, questionText: null, questionAudioUrl: null, askedAt: now, answeredAt: null, sceneId: 2, sceneIndex: 1, sceneText: 'Thỏ về nhà.', illustrationUrl: 'http://broken.invalid/x.png' },
];
const creatorApps = [
  { id: 1, applicantUserId: 21, applicantUsername: 'sangtac', applicantFullName: 'Lê Sáng Tác', applicantEmail: 'sangtac@example.invalid', applicantStatus: 'AwaitingApproval', introduction: 'Tôi viết truyện thiếu nhi về thiên nhiên và tình bạn đã 5 năm.', portfolioUrl: 'https://example.invalid/portfolio', status: 'Pending', createdAt: now, reviewedAt: null, reviewedByName: null, rejectionReason: null },
  { id: 2, applicantUserId: 22, applicantUsername: 'chuaxacthuc', applicantFullName: 'Trần Chưa Xác Thực', applicantEmail: 'chua@example.invalid', applicantStatus: 'Registered', introduction: 'Tôi là giáo viên tiểu học, thích kể chuyện cho học sinh.', portfolioUrl: null, status: 'Pending', createdAt: now, reviewedAt: null, reviewedByName: null, rejectionReason: null },
];
const creatorAccounts = [
  { id: 21, username: 'nguyencreator', fullName: 'Nguyễn Creator', email: 'nc@example.invalid', status: 'Active', publishedStoryCount: 4, createdAt: now, lastLoginAt: now },
  { id: 23, username: 'tamkhoa', fullName: 'Phạm Tạm Khoá', email: 'tk@example.invalid', status: 'Suspended', publishedStoryCount: 0, createdAt: now, lastLoginAt: null },
];

/** Chụp ở 3 độ rộng và báo nếu nội dung trong vùng `scope` tràn ra ngoài màn hình. */
async function shots(page, name, scope = 'body') {
  for (const width of [1440, 768, 375]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.waitForTimeout(300);
    if (scope !== 'body') await page.locator(scope).first().scrollIntoViewIfNeeded();
    // Bỏ qua lớp trang trí (aria-hidden, ví dụ lá sen nền) và phần nằm trong khung cuộn ngang vừa màn hình (bảng .st-scroll):
    // chỉ nội dung thật lòi ra ngoài màn hình mới tính là tràn.
    const culprits = await page.evaluate((scope) => {
      const W = window.innerWidth + 1;
      const contained = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible' && p.getBoundingClientRect().right <= W) return true; return false; };
      return [...document.querySelectorAll(`${scope} *`)].filter((el) => !el.closest('[aria-hidden="true"]') && el.getBoundingClientRect().right > W && !contained(el))
        .slice(0, 6).map((el) => `${el.tagName.toLowerCase()}.${String(el.getAttribute('class') ?? '').split(' ')[0]}`);
    }, scope);
    assert(!culprits.length, `${name} @${width}px có nội dung tràn ngang: ${culprits.join(', ')}`);
    await page.screenshot({ path: new URL(`${name}-${width}.png`, output).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

/** API giả cho mọi trường hợp. Trả `undefined` thì rơi xuống 404 "chức năng không nằm trong smoke test". */
/** Trạng thái giờ đọc backend trả cho app của bé (signal, /me). */
const timeStatus = (state, patch = {}) => ({ state, endReason: null, endsAt: null, graceEndsAt: null, breakUntil: null, breakActivity: null, nextAllowedAt: null, bedtimeAt: null, screenMinutesUsed: null, screenMinutesLimit: null, message: null, ...patch });
const qrSecret = 'fixture-secret-'.repeat(3);
const inFuture = (ms) => new Date(Date.now() + ms).toISOString();

/** Cấu hình thời gian & thói quen backend trả khi bé chưa lưu lần nào: gợi ý theo tuổi 6–8. */
const suggestedSchedule = { childProfileId: 10, enabled: false, bedtimeWeekday: '20:30', bedtimeWeekend: '20:30', breakEnabled: true, breakAfterMinutes: 20, breakDurationMinutes: 5,
  breakRemindEyes: true, breakRemindWater: true, breakRemindMove: true, screenLimitEnabled: true, screenLimitWeekdayMinutes: 45, screenLimitWeekendMinutes: 90,
  habitEnabled: false, readingReminderWeekday: '19:00', readingReminderWeekend: '09:00', weeklyGoalDays: 3, habit: null, isSuggested: true,
  windows: [{ dayType: 'Weekday', slot: 1, startTime: '18:00', endTime: '20:00' }, { dayType: 'Weekend', slot: 1, startTime: '08:00', endTime: '11:00' }, { dayType: 'Weekend', slot: 2, startTime: '15:00', endTime: '20:00' }] };

function api({ path, method, body, url, state }) {
  switch (true) {
    case path === '/Auth/me': return state.user;
    case path === '/Auth/me/access' && state.creatorAdminAccess:
      return ['creator.application.review', 'creator.account.manage'].map((code) => ({ code, state: 'Allowed', reason: null }));
    case path === '/Auth/sessions': return state.manySessions ? Array.from({ length: 12 }, (_, i) => ({ id: i + 1, issuedAt: now, expiresAt: '2026-11-16T00:00:00Z' })).filter((s) => s.id !== state.revoked) : [];
    case path.startsWith('/Auth/sessions/') && method === 'DELETE': state.revoked = Number(path.split('/').pop()); return null;
    case path === '/Notification/unread-count': return 0;
    case path === '/Notification/paged': return paged([]);
    case path === '/ChildProfile/mine': return [...(state.kids ?? [sen, lan]), ...(state.activated ? [{ ...sen, id: 12, nickname: state.createdKid.nickname }] : [])];
    case path === '/LearningProfile/target-skills': return { age: Number(url.searchParams.get('age')), domains: [roadmapDomain] };
    case path === '/ChildProfile' && method === 'POST': state.createdKid = body; return { ...sen, id: 12, nickname: body.nickname, status: 'Draft' };
    case path === '/ChildProfile/12/activate': state.activated = true; return { ...sen, id: 12, status: 'Active' };
    case path === '/ReadingSchedule/10' && method === 'GET': return state.readingSchedule ?? suggestedSchedule;
    case path === '/ReadingSchedule/10' && method === 'PUT': {
      const slots = { Weekday: 0, Weekend: 0 };
      state.readingSchedule = { ...body, childProfileId: 10, isSuggested: false, habit: { streakDays: 2, daysReadThisWeek: 1, goalMetThisWeek: false },
        windows: body.windows.map((w) => ({ ...w, slot: ++slots[w.dayType] })) };
      return state.readingSchedule;
    }
    case path === '/SafetyPolicy/10' && state.aiSafetyPolicy && method === 'PUT':
      if (body.resetChildStorytellingPreferences) state.aiSafetyPolicy = { ...state.aiSafetyPolicy, childStorytellingPlaybackRate: null, childStorytellingConversationMuted: false };
      state.aiSafetyPolicy = { ...state.aiSafetyPolicy, ...body,
        effectiveAiIntentUnderstandingEnabled: body.voiceAnswersEnabled && (body.aiIntentUnderstandingEnabled ?? state.aiSafetyPolicy.effectiveAiIntentUnderstandingEnabled),
        aiIntentConsentAt: body.aiIntentUnderstandingEnabled ? now : null };
      return state.aiSafetyPolicy;
    case path === '/SafetyPolicy/10' && !!state.aiSafetyPolicy: return state.aiSafetyPolicy;
    case path.startsWith('/SafetyPolicy/') && method === 'PUT': state.safetyPut = body; return { childProfileId: 12, ...body };
    case path.startsWith('/SafetyPolicy/'): return { childProfileId: 10, maxStoryLength: 2000, parentalGateEnabled: false, categories: [] };
    case path.startsWith('/LearningProfile/'): return { childProfileId: 10, readingLevel: 2, readingMode: 'ReadFirst', topics: state.libraryDiscovery && path === '/LearningProfile/10' ? [{ topic: 'Kham pha', relation: 'FavoriteTopic' }] : [] };
    case path === '/ai-story-input/children/10/context': return { childProfileId: 10, childNickname: 'Bé Sen', ageBand: 'Age_6_8', readingLevel: 2, defaultVocabularyLevel: 'level_2',
      availableVocabularyLevels: ['level_1', 'level_2', 'level_3'], defaultLanguage: 'vi', availableLanguages: ['vi'], availableOutputModes: ['learning', 'reading_media_only'], maximumLength: 1200,
      recommendedTargetLength: 600, requiredApprovalMode: 'AlwaysManual', parentalGateEnabled: true, safetyScoreThreshold: null, readabilityScoreThreshold: null, comprehensionGoal: null,
      comprehensionThresholdPercent: null, comprehensionWindowSize: 5, interests: [], allowedCategoryCodes: [], restrictedCategoryCodes: [], blockedCategoryCodes: [],
      characterModes: ['specified', 'ai_suggested'], settingModes: ['specified', 'ai_suggested'] };
    case path === '/ContentCategory': return [{ id: 1, code: 'nature', displayName: 'Thiên nhiên', isActive: true }];
    case path === '/Story': return paged([story, waiting]);
    case path === '/Story/summary': return { groups: [story, waiting].map(({ status, isPublished, source }) => ({ status, isPublished, source, count: 1 })) };
    // Truyện cộng đồng (của Creator) mã 9: GET /Story/9 không tìm thấy, ảnh bìa chỉ có ở danh sách cộng đồng.
    case path === '/Story/community': {
      const communityStory = { ...story, id: 9, title: 'Truyện thứ hai', source: 'Creator', coverImageUrl: pictureUrl('#e96') };
      if (!state.libraryDiscovery) return paged([communityStory]);
      return paged([
        { ...communityStory, genre: 'Tình bạn', ageBand: 'Age_9_10', viewCount: 8, favoriteCount: 4,
          authorUserId: 9, authorName: 'Hoa Sen Nhỏ', content: 'sen '.repeat(660).trim() },
        { ...communityStory, id: 19, title: 'Khu vườn nhỏ', genre: 'Thiên nhiên', ageBand: '4-5', viewCount: 1, favoriteCount: 0 },
        { ...communityStory, id: 20, title: 'Chuyến đi xa', genre: 'Phiêu lưu', ageBand: '6-8', viewCount: 1, favoriteCount: 0 },
      ]);
    }
    // Kệ "Đề xuất cho bé": backend đã lọc sẵn theo sở thích và độ tuổi của bé.
    case path === '/Story/community/recommended': return { childProfileId: Number(url.searchParams.get('childProfileId')), interests: ['Khám phá'], hasInterests: true,
      stories: paged(state.libraryDiscovery ? [{ ...story, viewCount: 0, favoriteCount: 0 }] : []) };
    case path === '/Story/7': return story;
    case path === '/parent/stories': return paged([]);
    // Học tập của bé
    case /^\/ChildRoadmap\/\d+\/enrollments$/.test(path): return [];
    case /^\/ChildRoadmap\/\d+\/skills$/.test(path): return { childProfileId: Number(path.split('/')[2]), age: 6, windowDays: 30, skills: [], message: null };
    case /^\/ChildRoadmap\/\d+\/recommendations$/.test(path): return { childProfileId: Number(path.split('/')[2]), age: 6, mode: 'none', message: null, weakSkills: [], roadmaps: [] };
    case path === '/ChildRoadmap/10' && method === 'GET': return { childProfileId: 10, openItems: [{ id: 55, storyId: 7, title: 'Ếch con trong lộ trình', position: 0, status: 'Open', source: 'Manual', skipReason: null, note: 'Đọc cùng mẹ', expectedDays: 7, expectedCompletionAt: null, openedAt: now, completedAt: null, addedByUserId: 1, isStoryAvailable: true }], currentStage: 0, waiting: [], history: [], completedCount: 2, totalCount: 3 };
    case path.startsWith('/ChildRoadmap/') && method === 'GET': return { childProfileId: 11, openItems: [], currentStage: null, waiting: [], history: [], completedCount: 0, totalCount: 0 };
    case path === '/ChildRoadmap/stories': state.added = body; return { results: [{ childProfileId: 10, outcome: 'Added', itemId: 90, warnings: [], skipCode: null, message: null }] };
    case path === '/RoadmapLibrary': return paged([{ id: 2, name: 'Bộ khám phá', description: 'Bộ truyện mẫu', ageBand: '6-8', categories: [{ id: 1, code: 'nature', displayName: 'Thiên nhiên' }], readingLevelMin: 1, readingLevelMax: 3, defaultDaysPerStory: 3, storyCount: 1, needsUpdate: false, publishedAt: now }]);
    case path === '/RoadmapLibrary/2': return { id: 2, name: 'Bộ khám phá', description: 'Bộ truyện mẫu', ageBand: '6-8', categories: [{ id: 1, code: 'nature', displayName: 'Thiên nhiên' }], readingLevelMin: 1, readingLevelMax: 3, defaultDaysPerStory: 3, storyCount: 1, needsUpdate: false, publishedAt: now, stories: [{ storyId: 7, position: 1, days: 3, title: story.title, ageBand: '6-8', readingLevel: 2, isAvailable: true }] };
    case path === '/RoadmapLibrary/2/preview' || path === '/RoadmapLibrary/2/copy':
      if (path.endsWith('copy')) state.copied = body;
      return { roadmapId: 2, roadmapName: 'Bộ khám phá', children: [{ childProfileId: 10, outcome: path.endsWith('preview') ? 'Copy' : 'Copied', skipCode: null, message: null, steps: [{ storyId: 7, title: story.title, position: 1, days: 3, action: 'Copy', skipCode: null, message: null }], warnings: ['reading_level_outside_range'] }] };
    // Ba lần đọc truyện 7 và một lần truyện 8: danh sách phải gộp thành 2 thẻ.
    case path === '/ParentReadingFeedback/10' && state.grouped: return paged([3, 2, 1].map((n) => ({ sessionId: 100 + n, storyId: 7, title: 'Sóc Bông và Thỏ Trắng', completedAt: now, startedAt: now, feeling: 'Like', feelingLabel: 'Thích', quizTotalQuestions: 5, quizBestPercent: 54, timeSpentSeconds: 60 * n, pagesCompleted: 3, totalPages: 4, readCount: 3, readOrdinal: n, status: 'Completed', expEarned: 0 }))
      .concat([{ sessionId: 200, storyId: 8, title: 'Rùa và thỏ', completedAt: now, startedAt: now, feeling: null, feelingLabel: null, quizTotalQuestions: 0, quizBestPercent: null, timeSpentSeconds: 180, pagesCompleted: 2, totalPages: 3, readCount: 1, readOrdinal: 1, status: 'Completed', expEarned: 10 }]).filter((run) => !url.searchParams.has('storyId') || run.storyId === Number(url.searchParams.get('storyId'))));
    case path === '/ParentReadingFeedback/10': return paged([{ sessionId: 1, storyId: 7, title: 'Truyện đã đọc xong', completedAt: now, feeling: 'VeryLike', feelingLabel: 'Rất thích', quizTotalQuestions: 5, quizBestPercent: 90, conversationAnswers: [{ question: 'Bé thấy thế nào?', kind: 'Emotion', answerText: 'Vui lắm', sceneIndex: 0, answeredAt: now }],
      retell: { summaryId: 3, createdAt: now, hasRecording: false, flagCount: state.withQuestions ? 2 : 0, unansweredCount: state.withQuestions ? 2 : 0 }, quizRunCount: 1, quizLatestPercent: 80,
      ...(state.withReflection ? { emotions: [{ code: 'Happy', label: 'Vui' }, { code: 'Touched', label: 'Cảm động' }], reflection: state.noteRemoved ? { favoriteSceneId: 1, favoriteSceneIndex: 0, hasNoteText: false, hasNoteRecording: false } : { favoriteSceneId: 1, favoriteSceneIndex: 0, hasNoteText: true, hasNoteRecording: true },
        readAloudRecordingCount: 2, readAloudPractice: { attempts: 2, totalWords: 5, latestGoodWords: 4, latestGoodPercent: 80, bestGoodPercent: 100 } } : {}) }]);
    case path === '/ParentReadingFeedback/10/overview': return { from: null, to: null, completedSessions: state.grouped ? 4 : 1, distinctStoriesCompleted: state.grouped ? 2 : 1, unfinishedStories: 0,
      totalTimeSpentSeconds: state.grouped ? 540 : 300, quizStoriesTaken: 1, averageQuizBestPercent: state.grouped ? 54 : 90,
      feelingCounts: { VeryLike: state.grouped ? 0 : 1, Like: state.grouped ? 3 : 0, Neutral: 0, Dislike: 0, None: state.grouped ? 1 : 0 },
      emotionCounts: { Happy: state.withReflection ? 1 : 0, Funny: 0, Surprised: 0, Excited: 0, Touched: state.withReflection ? 1 : 0, Sad: 0, Scared: 0 },
      expEarned: 10, wordsCollected: 0, readAloudGoodPercent: state.withReflection ? 80 : null, retellCount: state.grouped ? 0 : 1 };
    // Nghe bé đọc và cảm nhận sau khi đọc (phiên 1).
    case path === '/ParentReadingFeedback/10/sessions/1/read-aloud': return { sessionId: 1, recordings: [
      { recordingId: 5, kind: 'Segment', segmentId: 41, interactionId: null, sceneIndex: 0, segmentOrder: 1, text: part1, goodCount: 5, retryCount: 1, skippedCount: 0, totalCount: 6, goodPercent: 83, audioUrl: silentWav(1), recordedAt: now },
      { recordingId: 6, kind: 'Practice', segmentId: null, interactionId: 9, sceneIndex: null, segmentOrder: null, text: part2, goodCount: 4, retryCount: 0, skippedCount: 0, totalCount: 4, goodPercent: 100, audioUrl: silentWav(1), recordedAt: now }].filter((r) => r.recordingId !== state.removedRec) };
    case path === '/ParentReadingFeedback/10/sessions/1/read-aloud/5': state.removedRec = 5; return null;
    case path === '/ParentReadingFeedback/10/sessions/1/reflection' && method === 'GET': return { sessionId: 1, emotions: [{ code: 'Happy', label: 'Vui' }, { code: 'Touched', label: 'Cảm động' }], favoriteScene: { sceneId: 1, sceneIndex: 0, sceneText, illustrationUrl: pictureUrl('#7cc') },
      noteText: state.noteRemoved ? null : 'Con thích lúc thỏ chia cà rốt', noteAudioUrl: state.noteRemoved ? null : silentWav(1), noteSentAt: state.noteRemoved ? null : now };
    case path === '/ParentReadingFeedback/10/sessions/1/reflection/note': state.noteRemoved = true; return null;
    case path === '/ParentStorySummary/10': return paged(state.summaryDeleted ? [] : [{ summaryId: 3, sessionId: 1, storyId: 7, title: 'Truyện bé kể lại', createdAt: now, recordingUrl: null, recordingSentAt: null, flagsSentAt: now, unansweredCount: state.withQuestions ? 2 : 0, flags: state.withQuestions ? questions : [] }]);
    case /^\/ParentStorySummary\/10\/3\/questions\/\d+\/answered$/.test(path): state.answered = body; return { questionId: Number(path.split('/')[5]), answeredAt: body.answered ? now : null };
    case path === '/ParentStorySummary/10/3' && method === 'DELETE': state.summaryDeleted = true; return null;
    // Cho bé đọc truyện này (Luồng 1c)
    case path === '/ChildAccessCredential/12/easylogin' && method === 'POST':
      if (state.qrFails) return { __httpStatus: 500, message: 'Fixture: lỗi tạo mã.' };
      state.qrMade = (state.qrMade ?? 0) + 1; return { secret: qrSecret, createdAt: now };
    case path === '/ChildAccessCredential/12': return { childProfileId: 12, hasEasyLogin: !!state.qrMade, easyLoginCreatedAt: state.qrMade ? now : null, secret: state.qrMade ? qrSecret : null };
    case path === '/ChildAccessCredential/story-handover': return { storyId: Number(url.searchParams.get('storyId')), suggestedChildProfileId: 10, children: [{ childProfileId: 10, nickname: 'Bé Sen', canRead: true, skipCode: null, message: null }, { childProfileId: 11, nickname: 'Bé Lan', canRead: false, skipCode: 'wrong_age', message: 'Truyện không hợp nhóm tuổi của bé.' }] };
    case path === '/ChildAccessCredential/10/handover-story': state.handover = body; return { childProfileId: 10, avatarId: 'frog', accessToken: 'child-fixture', expiresInSeconds: 3600, storyId: body.storyId };
    // Phía bé
    case path === '/ChildAccessCredential/easylogin/login': return { childProfileId: 10, avatarId: 'frog', accessToken: 'child-fixture', expiresInSeconds: 3600 };
    case path === '/ChildAccessCredential/me': return { childProfileId: 10, nickname: 'Bé Sen', ageBand: 'Age_6_8', avatarId: 'frog', language: 'vi', readingTime: state.readingTime ?? null, habit: state.habit ?? null };
    case path === '/MyRoadmap': return { openStories: [{ stage: 2, storyId: 7, title: 'Ếch con hôm nay', coverImageUrl: null, note: 'Mẹ chọn cho con', expectedBy: null, isLocked: false }], upcoming: [{ order: 2, storyId: 9, title: 'Truyện tiếp theo', coverImageUrl: null, isLocked: true }], done: [{ stage: 1, storyId: 6, title: 'Truyện đã đọc', coverImageUrl: null, completedAt: now }], completedCount: 1, totalCount: 3, isFinished: false };
    case path === '/child/manual-stories': return state.manualLibrary ?? [];
    case /^\/child\/manual-stories\/\d+\/package$/.test(path): return state.manualPackage;
    case path === '/child/reading/stories': {
      // manyShelf: kệ dài hơn màn hình để thử kéo ngang bằng chuột.
      const items = state.manyShelf
        ? Array.from({ length: 14 }, (_, i) => ({ storyId: 100 + i, title: `Truyện kệ ${i + 1}`, coverImageUrl: null, description: null, source: 'library' }))
        : [{ storyId: 7, title: story.title, coverImageUrl: null, description: null, source: 'roadmap' }];
      return { isLocked: false, unlockStoryId: null, message: null, items, totalCount: items.length, pageIndex: 1, pageSize: 20 };
    }
    case path === '/child/notebook': return [];
    case path === '/child/reading/sessions' && method === 'POST':
      if (state.textOnlyManual && body?.storyId === 51) {
        return { __httpStatus: 409, message: 'Truyện này chỉ có chữ, bé đọc ở trang truyện gia đình nhé.', errors: ['FAMILY_STORY_TEXT_ONLY'] };
      }
      state.reading = body;
      return { sessionId: 31, storyId: body.storyId ?? state.manualLibrary?.find(row => row.confirmationId === body.familyConfirmationId)?.storyId ?? story.id, resumed: false, lastPage: 1, lastReadingMode: 'ListenFirst', isBookmarked: false, isFavorited: false };
    // Cảnh đầu có 3 tranh (mỗi tranh một đoạn chữ); ảnh là SVG nhúng để không cần tải từ ngoài.
    case path === '/child/reading/sessions/31/vocabulary/5': return { vocabularyId: 5, term: 'vườn', definition: 'Khoảng đất trồng rau, hoa hoặc cây quanh nhà.', isCollected: !!state.collected };
    case path === '/child/notebook/sessions/31/words' && method === 'POST': state.collected = body; return { vocabularyId: body.vocabularyId, term: 'vườn', definition: 'Khoảng đất trồng rau, hoa hoặc cây quanh nhà.' };
    case path === '/child/reading/sessions/31/content' && state.withStorytelling: {
      const storytellingText = 'Cáo Nhỏ và Sóc Đuôi Xù đi tìm bác Cú Mèo bên bờ suối. Chiếc đèn đom đóm bỗng tắt sáng trong khu rừng tối.';
      return {
        sessionId: 31, storyId: state.reading?.storyId ?? state.manualLibrary?.find(row => row.confirmationId === state.reading?.familyConfirmationId)?.storyId ?? 7, title: state.storytellingTitle ?? story.title, lesson: null, listenOnly: false, storytellingConversationEnabled: true,
        storytellingPackageRevision: 3,
        ...(state.storytellingContent ?? {}),
        vocabulary: [{ id: 5, term: 'đom đóm' }],
        scenes: state.storytellingScenes ?? [{
          sceneId: 1, sceneIndex: 0, text: storytellingText, illustrationUrl: pictureUrl('#7cc'),
          interaction: null, attemptedInSession: false,
          storytellingCue: state.storytellingContent?.storytellingBedtimeMode || state.noCue ? null : {
            cueId: 'scene-0-cue', segmentId: 1, trigger: 'AFTER_PROGRESS', progressRatio: 0.55,
            promptText: 'Em muốn nghe tiếp không?', promptAudioUrl: silentWav(0.3), timeoutMs: 7000,
          },
          segments: [{ segmentId: 1, segmentOrder: 0, text: storytellingText, audioUrl: silentWav(8), wordTimingsJson: null }],
        }],
      };
    }
    case path === '/child/reading/sessions/31/storytelling/preferences' && method === 'PATCH':
      state.preferenceCalls = [...(state.preferenceCalls ?? []), body];
      return { playbackRate: body.playbackRate ?? null, conversationMuted: body.conversationMuted ?? false };
    case path === '/child/reading/sessions/31/storytelling/wake-check' && method === 'POST':
      state.wakeChecks = (state.wakeChecks ?? 0) + 1;
      return state.wakeReplies?.[state.wakeChecks - 1] ?? { addressed: false, hasQuestion: false, promptText: null, promptAudioUrl: null };
    case path === '/child/reading/sessions/31/storytelling/interact-voice' && method === 'POST':
      state.voiceTurns = (state.voiceTurns ?? 0) + 1;
      if (state.voiceReplies?.length) return { turnId: 'voice-turn', resolvedIntent: 'FIXED_REPLY', responseAudioUrl: null, playbackRate: null, isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 1, playbackTimeMs: 0 }, ...state.voiceReplies.shift() };
      if (state.voiceReply) return { turnId: 'voice-turn', resolvedIntent: 'FIXED_REPLY', responseAudioUrl: null, playbackRate: null, isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 1, playbackTimeMs: 0 }, ...state.voiceReply };
      if (state.replayPages) return { turnId: 'voice-turn', resolvedIntent: 'REPEAT', action: 'REPLAY_SEGMENT', responseText: 'Mình cùng nghe lại đoạn 3 và đoạn 2 nhé.', responseAudioUrl: null, playbackRate: null, replayPages: state.replayPages, isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 1, playbackTimeMs: 0 } };
      return { turnId: 'voice-turn', resolvedIntent: 'REPEAT', action: 'REPLAY_SEGMENT', responseText: 'Mình cùng nghe lại đoạn này nhé.', responseAudioUrl: null, playbackRate: null, isFallback: false, duplicate: false, resume: { sceneId: 1, segmentId: 1, playbackTimeMs: 0 } };
    case path === '/child/reading/sessions/31/storytelling/retell' && method === 'POST':
      state.retells = (state.retells ?? 0) + 1;
      return state.retells === 1
        ? { level: 'STARTED', text: 'Em bắt đầu kể tốt rồi! Còn đoạn này nữa nhé. Đèn đom đóm bỗng tắt. Em kể tiếp cho mình nghe nhé.', audioUrl: silentWav(0.3), replyKey: null, toldSceneIds: [1], sceneCount: 2 }
        : { level: 'GREAT', text: 'Em kể hay quá! Em nhớ cả câu chuyện luôn. Em thử kể cho ba mẹ nghe nữa nhé.', audioUrl: silentWav(0.3), replyKey: null, toldSceneIds: [1, 2], sceneCount: 2 };
    case path === '/child/reading/sessions/31/summary/recording': state.voiceSent = true; return { summaryId: 3, message: 'Đã gửi cho bố mẹ' };
    case path === '/child/reading/sessions/31/storytelling/interact' && method === 'POST': {
      state.storytellingCalls = [...(state.storytellingCalls ?? []), body];
      const baseResume = { sceneId: body.sceneId, segmentId: body.segmentId, playbackTimeMs: body.playbackTimeMs ?? 0 };
      if (body.intent === 'AFRAID') {
        return { turnId: body.turnId, resolvedIntent: 'AFRAID', action: 'PLAY_APPROVED_RESPONSE', responseText: 'Đừng lo nhé, có người kể ở bên em rồi. Mình nghe tiếp thật êm ái nha.', responseAudioUrl: state.storytellingResponseAudioUrl ?? null, playbackRate: null, isFallback: false, duplicate: false, resume: baseResume };
      }
      if (body.intent === 'SLOW_DOWN') {
        return { turnId: body.turnId, resolvedIntent: 'SLOW_DOWN', action: 'SET_PLAYBACK_RATE', responseText: 'Mình sẽ kể chậm lại một chút để em nghe rõ hơn nhé.', responseAudioUrl: null, playbackRate: 0.85, isFallback: false, duplicate: false, resume: baseResume };
      }
      if (body.intent === 'REPEAT') {
        return { turnId: body.turnId, resolvedIntent: 'REPEAT', action: 'REPLAY_SEGMENT', responseText: 'Mình cùng nghe lại đoạn này nhé.', responseAudioUrl: null, playbackRate: null, isFallback: false, duplicate: false, resume: { ...baseResume, playbackTimeMs: 0 } };
      }
      return { turnId: body.turnId, resolvedIntent: 'RECAP', action: 'PLAY_APPROVED_RESPONSE', responseText: 'Trong đoạn em vừa nghe: Chiếc đèn đom đóm bỗng tắt sáng trong khu rừng tối.', responseAudioUrl: null, playbackRate: null, isFallback: false, duplicate: false, resume: baseResume };
    }
    case path === '/child/reading/sessions/31/content' && state.withCheckpoint: {
      const scenes = ['Thỏ ra vườn.', 'Thỏ chia cà rốt cho bạn.'].map((text, sceneIndex) => ({
        sceneId: sceneIndex + 1, sceneIndex, text, illustrationUrl: pictureUrl('#7cc'), attemptedInSession: false,
        interaction: sceneIndex === 0 ? { id: 4, type: 'Checkpoint', prompt: 'Thỏ đi đâu?', audioUrls: {}, options: [] } : null,
        segments: [{ segmentId: sceneIndex + 1, segmentOrder: 0, text, audioUrl: silentWav(sceneIndex === 0 ? 1 : 4), wordTimingsJson: null }],
      }));
      return { sessionId: 31, storyId: 7, title: story.title, lesson: null, listenOnly: state.listenOnly, vocabulary: [], scenes };
    }
    case path === '/child/reading/sessions/31/content': return { sessionId: 31, storyId: 7, title: story.title, lesson: null, listenOnly: false, vocabulary: state.vocab ?? [],
      readAloudPractice: state.withPractice ? { interactionId: 9, text: part2, audioUrl: silentWav(1), praiseFeedback: null, praiseAudioUrl: null } : null,
      scenes: [{ sceneId: 1, sceneIndex: 0, text: 'Thỏ ra vườn. Thỏ thấy cà rốt. Thỏ chia cho bạn.', illustrationUrl: pictureUrl('#7cc'), interaction: null, attemptedInSession: false,
        illustrations: [{ beatOrder: 1, startOffset: 0, endOffset: 12, url: pictureUrl('#7cc') }, { beatOrder: 2, startOffset: 13, endOffset: 29, url: pictureUrl('#fc7') }, { beatOrder: 3, startOffset: 30, endOffset: 48, url: pictureUrl('#c7f') }],
        segments: [{ segmentOrder: 1, startOffset: 0, endOffset: 29, text: part1, audioUrl: silentWav(2), wordTimingsJson: timingsOf(part1) },
          { segmentOrder: 2, startOffset: 30, endOffset: 48, text: part2, audioUrl: silentWav(1), wordTimingsJson: timingsOf(part2) }] }, ...(state.multiScene ? extraScenes : [])]
        // Nhiều cảnh: bỏ giọng kể để lật trang không bị giọng đọc kéo tranh về.
        .map((s) => (state.multiScene ? { ...s, segments: s.segments.map((g) => ({ ...g, audioUrl: null })) } : s)) };
    case path === '/child/reading/sessions/31/progress': return { sessionId: 31, page: body.page, readingMode: body.readingMode, timeSpentSeconds: 0 };
    case path === '/child/reading/sessions/31/complete': return { sessionId: 31, storyId: 7, isRetake: false, roadmapStepCompleted: false, expGained: 10, newBadges: [] };
    case path === '/child/reading/sessions/31/summary/questions': state.asked = (state.asked ?? 0) + 1; return { summaryId: 3, questionId: state.asked, message: 'Đã gửi cho bố mẹ' };
    // Cảm nhận sau khi đọc: lưu lại những gì bé gửi để kiểm tra.
    case path === '/child/reading/sessions/31/feeling': state.feeling = body; return { sessionId: 31, feeling: body.feeling, label: 'Thích' };
    case path === '/child/reading/sessions/31/reflection': return { sessionId: 31, emotions: [], favoriteSceneId: null, noteText: null, hasNoteRecording: false, canRecord: true, message: null };
    case path === '/child/reading/sessions/31/reflection/emotions': state.emotions = body; return { sessionId: 31, emotions: body.emotions.map((code) => ({ code, label: code })), favoriteSceneId: null, noteText: null, hasNoteRecording: false, canRecord: true, message: null };
    case path === '/child/reading/sessions/31/reflection/favorite-scene': state.favorite = body; return { sessionId: 31, emotions: [], favoriteSceneId: body.sceneId, noteText: null, hasNoteRecording: false, canRecord: true, message: null };
    case path === '/child/reading/sessions/31/reflection/note': state.noteSent = true; return { sessionId: 31, emotions: [], favoriteSceneId: 2, noteText: 'x', hasNoteRecording: false, canRecord: true, message: 'Đã gửi cho bố mẹ' };
    case path === '/child/quiz/sessions/31' && !!state.noQuiz: return { sessionId: 31, totalQuestions: 0, bestPercent: null, questions: [] };
    case path === '/child/reading/sessions/31/signal': return { shouldExit: false, returnTo: null, message: null, sessionStatus: 'Active', readingTime: state.signalTime ?? null };
    case path === '/child/reading/sessions/31/events': return null;
    // Moderator: lộ trình mẫu
    case path === '/RoadmapTemplate' && method === 'GET': return paged(state.rtCreated ? [{ id: 40, name: state.rtCreated.name, ageBand: '6-8', categories: [], storyCount: state.rtItems?.length ?? 0, status: state.rtSubmitted ? 'PendingReview' : 'Draft', createdByUserId: 1, createdByName: null, isMine: true, submittedAt: null, publishedAt: null, openCloneId: null, needsUpdate: false, retiredStoryCount: 0 }] : []);
    case path === '/RoadmapTemplate/skills': return { age: Number(url.searchParams.get('age')), domains: [roadmapDomain] };
    case path === '/RoadmapTemplate/candidates': return paged([{ storyId: 7, title: story.title, ageBand: '6-8', readingLevel: 2, labels: [], publishedAt: now }, { storyId: 9, title: 'Truyện thứ hai', ageBand: '6-8', readingLevel: 3, labels: [], publishedAt: now }]);
    case path === '/RoadmapTemplate' && method === 'POST': state.rtCreated = body; return roadmapDetail(state);
    case path === '/RoadmapTemplate/40/items': state.rtItems = body.items; return roadmapDetail(state);
    case path === '/RoadmapTemplate/40/submit': state.rtSubmitted = true; return { roadmapId: 40, status: 'PendingReview' };
    case path === '/RoadmapTemplate/40': return roadmapDetail(state);
    // Creator tự đăng ký: đơn bị từ chối, nộp lại thì thành chờ duyệt.
    case path === '/Auth/register-creator': state.registered = body; return null;
    case path === '/creator-applications/me': return state.resubmitted ? { ...creatorApps[0], ...state.resubmitted, id: 3 } : { ...creatorApps[0], status: 'Rejected', reviewedAt: now, rejectionReason: 'Giới thiệu còn quá chung, hãy nêu rõ truyện đã viết.' };
    case path === '/creator-applications/me/resubmit': state.resubmitted = body; return { ...creatorApps[0], ...body, id: 3 };
    // Admin: đơn đăng ký và tài khoản Content Creator (đơn 2 của người chưa xác thực email nên chưa duyệt được)
    case path === '/admin/creator-applications': return paged(url.searchParams.get('status') === 'Pending' ? creatorApps.filter((a) => a.id !== state.approvedApp) : []);
    case path === '/admin/creator-applications/1/approve': state.approvedApp = 1; return { ...creatorApps[0], status: 'Approved' };
    case path === '/admin/creators': return paged(creatorAccounts.map((c) => (c.id === state.deactivated?.id ? { ...c, status: 'Suspended' } : c)));
    case path === '/admin/creators/21/deactivate': state.deactivated = { id: 21, ...body }; return { creator: { ...creatorAccounts[0], status: 'Suspended' }, withdrawnSubmissions: 1, closedSubmissions: 0 };
    // Creator
    case path === '/creator/stories': return paged([draft]);
    case path === '/creator/stories/7': return draft;
    case path === '/creator/stories/7/content/versions/12': return { versionId: 12, storyId: 7, versionNo: 1, title: story.title, content: story.content, sourceDeclaration: 'Tự sáng tác', rightsDeclaration: 'Có quyền dùng', origin: 'Write', createdAt: now };
    case path === '/creator/stories/7/content/versions': return [];
    case path === '/creator/stories/7/publication': return { storyId: 7, versionId: 12, isPublished: false, reviewStatus: 'None', openItemId: null, openItemType: null, openItemStatus: null };
    default: return undefined;
  }
}

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge' });
const results = [];

async function smoke(label, role, run, initial = {}) {
  if (process.env.SMOKE_CASES && !process.env.SMOKE_CASES.split(',').includes(label)) return;
  if (process.env.SMOKE_SCREENS && !initial.screens) return;
  // Trường hợp cần micro giả (hands-free) chạy trên một trình duyệt riêng có cờ media giả.
  const ownBrowser = initial.launchArgs
    ? await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', args: initial.launchArgs })
    : null;
  const context = await (ownBrowser ?? browser).newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', ...(initial.launchArgs ? { permissions: ['microphone'] } : {}) });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const state = { user: { id: 1, username: 'fixture', email: 'fixture@example.invalid', fullName: 'Người dùng kiểm thử', role, status: 'Active' }, ...initial };
  const requests = []; const errors = [];
  const jwt = `e30.${Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, sub: '1', role })).toString('base64url')}.fixture`;
  await page.addInitScript(({ user, jwt }) => { localStorage.setItem('taletale_user_profile', JSON.stringify(user)); localStorage.setItem('taletale_access_token', jwt); localStorage.setItem('taletale_refresh_token', 'fixture-refresh'); }, { user: state.user, jwt });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.route('**/*', (r) => (new URL(r.request().url()).origin === new URL(base).origin ? r.continue() : r.abort()));
  await page.route((u) => u.pathname.startsWith('/api/v1/') || /^\/(health|healthz|hubs\/notifications\/negotiate)$/.test(u.pathname), async (route) => {
    const req = route.request(); const url = new URL(req.url()); const path = url.pathname.replace('/api/v1', ''); const method = req.method();
    if (method === 'OPTIONS') return route.fulfill({ status: 204 });
    let body = null; try { body = req.postDataJSON(); } catch { /* form-data */ }
    requests.push({ path, method, body, raw: body ? null : req.postData() });
    const data = api({ path, method, body, url, state });
    if (data === undefined && process.env.SMOKE_DEBUG) console.log('  404 fixture:', method, path);
    if (data === undefined) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ success: false, message: 'Fixture: chức năng không nằm trong smoke test.', data: null }) });
    if (data && typeof data === 'object' && '__httpStatus' in data) return route.fulfill({ status: data.__httpStatus, contentType: 'application/json', body: JSON.stringify({ success: false, message: data.message, data: null, errors: data.errors ?? null }) });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, message: 'OK', data }) });
  });
  try {
    console.log('Smoke', label);
    await run({ page, state, requests });
    assert.deepEqual(errors, [], `Lỗi JavaScript trên trang: ${errors.join('; ')}`);
    results.push({ case: label, status: 'passed' });
  } catch (e) {
    const lines = String(e?.message ?? e).split(/\r?\n/);
    const waitingFor = lines.find((l) => l.includes('waiting for'));
    const first = lines[0] + (waitingFor ? ` | ${waitingFor.replace(/\x1b\[[0-9;]*m/g, '').trim()}` : '');
    console.log('FAILED', label, '-', first);
    results.push({ case: label, status: 'failed', error: first });
    process.exitCode = 1;
  } finally {
    await page.screenshot({ path: new URL(`${label}.png`, output).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true }).catch(() => {});
    await context.close();
    await ownBrowser?.close();
  }
}

const parent = (hash = '') => `${base}/${hash}`;
/** Kết quả đọc: mở trang chi tiết truyện từ ô truyện, bấm lần đọc mới nhất và trả về vùng chi tiết lần đọc. */
async function openRun(page, title) {
  const tile = page.locator('.lr-story', { hasText: title });
  await tile.getByRole('button', { name: /lần đọc$/ }).click();
  await page.locator('.lr-run').first().click();
  const detail = page.locator('section.lr-card').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  await detail.waitFor();
  return detail;
}
/**
 * Mở thẳng từng màn bằng URL (trình duyệt mới, chưa có cache) rồi chụp ở 1366 và 390 px, để so giao diện trước và sau một thay đổi.
 * screens.json ghi thêm URL cuối, API chưa có dữ liệu giả và tổng KB JS (đã nén) mỗi màn tải.
 */
async function tourScreens(name) {
  const folder = new URL(`../../out/screens/${name}/`, import.meta.url);
  await mkdir(folder, { recursive: true });
  const read = (file) => readFile(new URL(`../../app/${file}`, import.meta.url), 'utf8');
  const idsIn = (text) => [...text.matchAll(/id: "([^"]+)"/g)].map((m) => m[1]);
  const staff = await read('features/staff/StaffApp.tsx');
  const rolePages = (role) => { const start = staff.indexOf(`  ${role}: [`, staff.indexOf('const PAGES')); return idsIn(staff.slice(start, staff.indexOf('\n  ],', start))); };
  const shell = await read('components/shell/nav.ts');
  const jobs = [
    ...idsIn(shell.slice(shell.indexOf('const WORKSPACES'), shell.indexOf('\n];', shell.indexOf('const WORKSPACES')))).map((id) => ['User', id, `/app/${id}`]),
    ...['Administrator', 'Moderator'].flatMap((role) => [...rolePages(role), 'account', 'account-activity'].map((id) => [role, id, `/staff/${id}`])),
    ...[...rolePages('ContentCreator'), 'account', 'account-plan', 'account-activity'].map((id) => ['ContentCreator', id, `/staff/${id}`]),
  ];
  const report = [];
  const next = async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const [role, id, path] = job;
      await smoke(`Screen-${role}-${id}`, role, async ({ page }) => {
        const missing = new Set();
        page.on('response', (res) => { if (res.status() === 404) missing.add(new URL(res.url()).pathname); });
        await page.setViewportSize({ width: 1366, height: 900 });
        await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded' });
        await page.locator('.stage').first().waitFor();
        await page.waitForLoadState('networkidle').catch(() => {});
        await page.waitForFunction(() => !document.querySelector('.stage .splash'));
        await page.waitForTimeout(400);
        const jsKb = await page.evaluate(() => Math.round(performance.getEntriesByType('resource').filter((e) => /\.js(\?|$)/.test(e.name)).reduce((sum, e) => sum + e.encodedBodySize, 0) / 1000));
        for (const width of [1366, 390]) {
          await page.setViewportSize({ width, height: 900 });
          await page.waitForTimeout(300);
          await page.screenshot({ path: new URL(`${role}-${id}-${width}.png`, folder).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true, animations: 'disabled' });
        }
        report.push({ role, id, url: new URL(page.url()).pathname, jsKb, missing: [...missing] });
      }, { screens: true });
    }
  };
  await Promise.all(Array.from({ length: 5 }, next));
  await writeFile(new URL('screens.json', folder), JSON.stringify(report.sort((a, b) => `${a.role}${a.id}`.localeCompare(`${b.role}${b.id}`)), null, 2));
}
const nav = (page, name) => page.getByRole('button', { name, exact: true }).first().click();

try {
  if (process.env.SMOKE_SCREENS) await tourScreens(process.env.SMOKE_SCREENS);

  await smoke('HeaderLayout', 'Parent', async ({ page }) => {
    await page.goto(parent('#library'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Thư viện truyện', exact: true }).waitFor();
    // Header không được đè lên khung nội dung (lỗi trùng tên lớp Tailwind "top-3" từng đẩy header xuống 12px).
    const header = await page.locator('header.top').boundingBox();
    const stage = await page.locator('main.stage').boundingBox();
    assert(header && stage && stage.y - (header.y + header.height) >= 6, `Header cách khung nội dung quá ít: header ${JSON.stringify(header)}, stage ${JSON.stringify(stage)}`);
    // Thanh điều hướng nằm giữa trang (lệch tối đa 40px).
    const bar = await page.locator('nav.topnav').boundingBox();
    assert(bar && Math.abs(bar.x + bar.width / 2 - 720) <= 40, `Thanh điều hướng lệch tâm: ${JSON.stringify(bar)}`);
  });

  await smoke('ParentLibrary', 'Parent', async ({ page, state }) => {
    state.libraryDiscovery = true;
    await page.goto(parent('#library'), { waitUntil: 'domcontentloaded' });
    const sidebar = page.getByRole('complementary', { name: 'Bộ lọc thư viện' });
    const drawer = page.getByRole('button', { name: /^Mở bộ lọc/ });
    const closeDrawer = () => sidebar.getByRole('button', { name: 'Thu gọn bộ lọc' }).click();
    const clearFilters = async () => {
      await drawer.click();
      await sidebar.getByRole('button', { name: 'Xóa tất cả' }).click();
      await closeDrawer();
    };
    const featured = page.getByRole('region', { name: 'Truyện nổi bật' });
    await featured.getByRole('heading', { name: 'Truyện thứ hai' }).waitFor();
    const opener = featured.getByRole('button', { name: 'Xem truyện' });
    await opener.click();
    await page.getByRole('button', { name: 'Xem trước', exact: true }).waitFor();
    await page.keyboard.press('Escape');
    assert(await opener.evaluate(el => el === document.activeElement), 'Phải trả tiêu điểm về nút mở truyện nổi bật');
    const genres = page.getByRole('region', { name: 'Theo thể loại' });
    await genres.getByRole('button', { name: /Tình bạn/ }).click();
    const results = page.getByRole('region', { name: 'Kết quả tìm kiếm' });
    await results.getByRole('button', { name: /Truyện thứ hai/ }).waitFor();
    assert.equal(await results.getByRole('button', { name: /Ếch con khám phá/ }).count(), 0);
    await clearFilters();
    await drawer.click();
    await sidebar.getByRole('button', { name: /5 – dưới 10 phút/ }).click();
    await closeDrawer();
    await results.getByRole('button', { name: /Truyện thứ hai/ }).waitFor();
    assert.equal(await results.locator('.lib-card').count(), 1);
    await clearFilters();
    await page.getByRole('region', { name: 'Tác giả nổi bật' }).getByRole('button', { name: /Hoa Sen Nhỏ/ }).click();
    await results.getByRole('button', { name: /Truyện thứ hai/ }).waitFor();
    assert.equal(await results.locator('.lib-card').count(), 1);
    await clearFilters();
    await drawer.click();
    await sidebar.getByRole('group', { name: 'Độ tuổi' }).getByRole('button', { name: /6[–-]8 tuổi/ }).click();
    await closeDrawer();
    await results.getByRole('button', { name: /Ếch con khám phá/ }).waitFor();
    await page.getByRole('button', { name: 'Bỏ Độ tuổi: 6–8 tuổi' }).waitFor();
    await clearFilters();
    const recommendations = page.getByRole('region', { name: 'Đề xuất cho bé' });
    await recommendations.getByRole('button', { name: /Ếch con khám phá/ }).waitFor();
    assert.equal(await recommendations.getByRole('button', { name: /Khu vườn nhỏ/ }).count(), 0);
    const cards = page.getByRole('region', { name: 'Mới thêm gần đây' }).locator('.lib-card-compact');
    const desktopCard = await cards.first().boundingBox();
    assert(desktopCard && desktopCard.width > 230, 'Thẻ ngang phải tận dụng chiều rộng hàng truyện trên máy tính');
    await shots(page, 'ParentLibraryLayout', '.lib-community-layout');
    await page.setViewportSize({ width: 375, height: 850 });
    assert.equal(await sidebar.isVisible(), false);
    await page.getByRole('button', { name: 'Bộ lọc', exact: true }).click();
    const mobileFilters = page.getByRole('dialog', { name: 'Lọc truyện' });
    await mobileFilters.getByRole('button', { name: /5 – dưới 10 phút/ }).click();
    await mobileFilters.getByRole('button', { name: /Hoa Sen Nhỏ/ }).waitFor();
    await mobileFilters.getByRole('button', { name: 'Xoá bộ lọc' }).click();
    await page.keyboard.press('Escape');
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.getByRole('button', { name: 'Chuyển sang giao diện tối' }).click();
    await page.locator('html[data-theme="dark"]').waitFor();
    await shots(page, 'ParentLibraryDark', '.lib-community-layout');
    await page.locator('button.bk').filter({ hasText: story.title }).first().click();
    for (const name of ['Cho bé đọc ngay', 'Thêm vào lộ trình', 'Xem trước']) await page.getByRole('button', { name, exact: true }).waitFor();
  });

  await smoke('ParentLibraryHero', 'Parent', async ({ page }) => {
    // Banner rộng hết bề ngang: tối đa 5 truyện có bìa, nhiều yêu thích trước; ô tìm kiếm + chip nằm trên banner.
    await page.goto(parent('#library'), { waitUntil: 'domcontentloaded' });
    const hero = page.getByRole('region', { name: 'Truyện nổi bật' });
    await hero.getByRole('heading', { name: 'Truyện thứ hai' }).waitFor();
    const thumbs = hero.getByRole('group', { name: 'Chọn truyện nổi bật' }).getByRole('button', { name: /^Truyện \d/ });
    assert.equal(await thumbs.count(), 3, 'Chỉ các truyện có ảnh bìa mới lên banner');
    // Tự sang truyện kế sau 5 giây (kể cả khi máy bật giảm chuyển động).
    await hero.getByRole('heading', { name: 'Khu vườn nhỏ' }).waitFor({ timeout: 8000 });
    await page.getByRole('region', { name: 'Tác giả nổi bật' }).getByRole('button', { name: /Hoa Sen Nhỏ/ }).waitFor();
    const search = page.locator('.lib-search-inp');
    // Lớp ảnh được đo lại khi các hàng phía trên ổn định chiều cao: chờ tới khi nó phủ lên ô tìm kiếm.
    await page.waitForFunction(() => {
      const bg = document.querySelector('.lib-hero-bg')?.getBoundingClientRect();
      const box = document.querySelector('.lib-search-inp')?.getBoundingClientRect();
      return !!bg && !!box && bg.top <= box.top && bg.bottom > box.bottom;
    }, null, { timeout: 5000 }).catch(() => { throw new Error('Ô tìm kiếm phải nằm trên ảnh banner'); });
    await shots(page, 'ParentLibraryHero', '.lib-community-main');
    await page.setViewportSize({ width: 1440, height: 1000 });
    // Tạm dừng thì đứng yên ở truyện đang chọn.
    await hero.getByRole('button', { name: 'Tạm dừng tự chuyển truyện' }).click();
    await thumbs.nth(1).click();
    await hero.getByRole('heading', { name: 'Khu vườn nhỏ' }).waitFor();
    await page.waitForTimeout(6000);
    assert.equal(await hero.getByRole('heading', { name: 'Khu vườn nhỏ' }).count(), 1, 'Đã tạm dừng thì không tự chuyển');
    await hero.getByRole('button', { name: 'Tiếp tục tự chuyển truyện' }).waitFor();
    await page.getByRole('button', { name: 'Chuyển sang giao diện tối' }).click();
    await page.locator('html[data-theme="dark"]').waitFor();
    await page.waitForTimeout(400);
    await page.screenshot({ path: new URL('ParentLibraryHero-dark.png', output).pathname.replace(/^\/(\w:)/, '$1') });
    // Gõ tìm kiếm: banner ẩn nhưng ô tìm kiếm giữ nguyên tiêu điểm và chữ đã gõ.
    await search.click();
    await search.pressSequentially('Khu');
    await hero.waitFor({ state: 'detached' });
    assert.equal(await search.inputValue(), 'Khu');
    assert(await search.evaluate((el) => el === document.activeElement), 'Ô tìm kiếm không được mất tiêu điểm khi banner ẩn');
  }, { libraryDiscovery: true });

  await smoke('CreatorLibraryHero', 'ContentCreator', async ({ page }) => {
    // Thư viện của Creator dùng chung LibraryStoriesView: cũng có banner rộng hết bề ngang.
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('region', { name: 'Truyện nổi bật' }).getByRole('heading', { name: 'Truyện thứ hai' }).waitFor();
    await shots(page, 'CreatorLibraryHero', '.lib-community-main');
  }, { libraryDiscovery: true });

  await smoke('ParentHandover', 'Parent', async ({ page, state, requests }) => {
    await page.goto(parent('#library'), { waitUntil: 'domcontentloaded' });
    await page.locator('button.bk').filter({ hasText: story.title }).first().click();
    await page.getByRole('button', { name: 'Cho bé đọc ngay', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: `Cho bé đọc “${story.title}”` });
    await dialog.getByText('Truyện không hợp nhóm tuổi của bé.', { exact: true }).waitFor();
    assert(await dialog.getByRole('button', { name: /Bé Lan/ }).isDisabled(), 'Bé không đọc được truyện phải bị khoá');
    await dialog.getByRole('button', { name: /Bé Sen/ }).click();
    await page.waitForFunction(() => document.querySelector('.kid') !== null);
    await page.waitForTimeout(1500);
    assert.equal(state.handover?.storyId, 7, 'Phải giao máy kèm đúng truyện');
    assert(requests.some((r) => r.path === '/child/reading/sessions' && r.body?.storyId === 7), 'Trang của bé phải mở thẳng truyện đã chọn');
  });

  await smoke('ParentNoKidGate', 'Parent', async ({ page }) => {
    // Chưa có hồ sơ bé: bấm nút chỉ báo toast, không mở form chọn bé.
    await page.goto(parent('#library'), { waitUntil: 'domcontentloaded' });
    await page.locator('button.bk').filter({ hasText: story.title }).first().click();
    for (const name of ['Thêm vào lộ trình', 'Cho bé đọc ngay']) {
      await page.getByRole('button', { name, exact: true }).click();
      await page.getByText('Bạn chưa có hồ sơ bé. Hãy thêm hồ sơ bé trước nhé.').last().waitFor();
    }
    assert.equal(await page.getByRole('dialog', { name: /Thêm vào lộ trình|Cho bé đọc/ }).count(), 0, 'Không được mở form khi chưa có bé');
    await shots(page, 'ParentNoKidGate');
  }, { kids: [] });

  await smoke('LearningOverview', 'Parent', async ({ page }) => {
    await page.goto(parent('#roadmap'), { waitUntil: 'domcontentloaded' });
    await page.getByText('Ếch con trong lộ trình', { exact: true }).first().waitFor();
    // API chỉ trả chi tiết truyện đang đọc nhưng vẫn cung cấp hai truyện đã hoàn thành trong tổng số ba.
    await page.locator('.lr-tile').filter({ hasText: 'Lộ trình' }).getByText('2/3', { exact: true }).waitFor();
    const progress = page.getByRole('progressbar', { name: 'Tiến độ lộ trình' });
    assert.equal(await progress.getAttribute('aria-valuenow'), '2');
    assert.equal(await progress.getAttribute('aria-valuemax'), '3');
    await page.getByRole('tab', { name: /Điều ước/ }).getByText('1', { exact: true }).waitFor();
  });

  await smoke('LearningTemplate', 'Parent', async ({ page, state }) => {
    await page.goto(parent('#roadmap'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Lộ trình', exact: true }).click();
    await page.getByRole('button', { name: 'Bộ khám phá, 1 truyện', exact: true }).click();
    await page.getByRole('button', { name: 'Thêm cho bé', exact: true }).click();
    await page.getByText('Truyện sẽ được thêm', { exact: true }).waitFor();
    await page.getByText('Mức đọc của bé nằm ngoài khoảng mức đọc của lộ trình này.', { exact: true }).first().waitFor();
    await page.getByRole('button', { name: 'Thêm 1 truyện', exact: true }).click();
    await page.getByRole('button', { name: 'Xong', exact: true }).waitFor();
    assert.deepEqual(state.copied, { childProfileIds: [10], position: 'End', daysPerStory: 3 });
  });

  await smoke('LearningAddFromLibrary', 'Parent', async ({ page, state }) => {
    await page.goto(parent('#roadmap'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Lộ trình', exact: true }).click();
    await page.getByRole('button', { name: 'Thêm truyện', exact: true }).click();
    await page.getByText('Đang chọn truyện cho Bé Sen', { exact: true }).waitFor();
    await page.locator('button.bk').filter({ hasText: story.title }).first().click();
    await page.getByRole('button', { name: 'Thêm vào lộ trình', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Thêm vào lộ trình cho Bé Sen' });
    await dialog.getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.getByRole('tab', { name: 'Lộ trình', exact: true, selected: true }).waitFor();
    assert.deepEqual(state.added?.childProfileIds, [10]);
    assert.equal(state.added?.storyId, 7);
  });

  await smoke('LearningResults', 'Parent', async ({ page, state }) => {
    await page.goto(parent('#roadmap'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Kết quả đọc', exact: true }).click();
    // Lưới truyện: mỗi truyện một ô có bìa; sổ xuống các lần đọc, bấm một lần thì mở trang chi tiết.
    await page.locator('.lr-story').getByText('⭐ Câu đố 90%', { exact: true }).waitFor();
    await shots(page, 'LearningResults-grid', '.lr-grid');
    const dlg = await openRun(page, 'Truyện đã đọc xong');
    await dlg.getByText('“Vui lắm”', { exact: true }).waitFor();
    await dlg.getByText('Gần nhất 80%', { exact: true }).waitFor();
    await shots(page, 'LearningResults-detail', 'section.lr-card');
    // Phần kể lại nằm trong trang chi tiết: xoá được, xoá xong thì phần đó biến mất.
    await dlg.getByRole('button', { name: 'Xoá phần kể lại về Truyện bé kể lại', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await dlg.getByRole('button', { name: 'Xoá phần kể lại về Truyện bé kể lại', exact: true }).waitFor({ state: 'detached' });
    assert(state.summaryDeleted, 'Phải gọi API xoá phần kể lại');
    assert.equal(await page.getByText('Chưa có phần kể lại nào', { exact: true }).count(), 0, 'Không còn khung kể lại riêng');
  });

  await smoke('LearningQuestions', 'Parent', async ({ page, state }) => {
    state.withQuestions = true;
    await page.goto(parent('#roadmap'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Kết quả đọc', exact: true }).click();
    await page.locator('.lr-story').first().waitFor();
    await shots(page, 'ParentHeader', 'header.top');
    const dlg = await openRun(page, 'Truyện đã đọc xong');
    await dlg.getByText('2 chưa trả lời', { exact: true }).first().waitFor();
    await dlg.getByText('“Sao thỏ lại ra vườn?”', { exact: true }).waitFor();
    await shots(page, 'LearningQuestions', '.lr-flags');
    await dlg.getByRole('button', { name: 'Đánh dấu đã trả lời' }).first().click();
    await dlg.getByText('1 chưa trả lời', { exact: true }).first().waitFor();
    assert.deepEqual(state.answered, { answered: true });
    await dlg.getByRole('button', { name: 'Bỏ đánh dấu đã trả lời' }).click();
    await dlg.getByText('2 chưa trả lời', { exact: true }).first().waitFor();
    assert.deepEqual(state.answered, { answered: false });
  });

  await smoke('LearningReflection', 'Parent', async ({ page, state }) => {
    state.withReflection = true;
    await page.goto(parent('#roadmap'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Kết quả đọc', exact: true }).click();
    await page.locator('.lr-story').getByText('Cảm động').waitFor();
    // Trang chi tiết lần đọc gồm cả nghe bé đọc và cảm nhận.
    const refl = await openRun(page, 'Truyện đã đọc xong');
    // Nghe bé đọc: 2 bản ghi (trang 1 và luyện đọc), xoá bản của trang 1.
    await refl.locator('li.is-practice').waitFor();
    await shots(page, 'LearningReflection-recordings', '.lr-recs');
    await refl.getByRole('button', { name: 'Xoá bản ghi Trang 1' }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await refl.getByRole('button', { name: 'Xoá bản ghi Trang 1' }).waitFor({ state: 'detached' });
    assert.equal(state.removedRec, 5);
    // Cảm nhận: xoá lời bé gửi, cảm xúc và cảnh vẫn còn.
    await refl.getByText('Con thích lúc thỏ chia cà rốt', { exact: false }).waitFor();
    await shots(page, 'LearningReflection-detail', 'section.lr-card');
    await refl.getByRole('button', { name: 'Xoá lời bé gửi' }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await refl.getByText('Con thích lúc thỏ chia cà rốt', { exact: false }).waitFor({ state: 'detached' });
    assert(state.noteRemoved, 'Phải gọi API xoá lời bé');
    await refl.getByText('Cảm động').first().waitFor();
  });

  await smoke('LearningGrouped', 'Parent', async ({ page, state }) => {
    state.grouped = true;
    await page.goto(parent('#roadmap'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('tab', { name: 'Kết quả đọc', exact: true }).click();
    await page.getByText('4 lần đọc', { exact: true }).waitFor();
    assert.equal(await page.locator('.lr-story').count(), 2, 'Ba lần đọc cùng truyện gộp thành một ô');
    const tile = page.locator('.lr-story', { hasText: 'Sóc Bông và Thỏ Trắng' });
    await shots(page, 'LearningGrouped', '.lr-grid');
    await tile.getByRole('button', { name: '3 lần đọc' }).click();
    // Bấm ô truyện mở trang chi tiết truyện với đủ 3 lần đọc; quay lại thì về lưới.
    await page.locator('.lr-run').first().waitFor();
    assert.equal(await page.locator('.lr-run').count(), 3, 'Trang chi tiết truyện có đủ 3 lần đọc');
    await page.getByRole('button', { name: 'Kết quả đọc', exact: true }).click();
    await page.locator('.lr-grid').waitFor();
  });

  await smoke('KidLobbyThemeFrog', 'Parent', async ({ page }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Chạm vào bạn ếch' }).click();
    await page.getByRole('button', { name: 'Chuyển sang giao diện tối' }).click();
    await page.waitForFunction(() => document.documentElement.getAttribute('data-theme') === 'dark' || document.documentElement.classList.contains('dark'));
    await page.getByRole('button', { name: 'Chuyển sang giao diện sáng' }).waitFor();
    await shots(page, 'KidLobbyDark', '.kid-hud');
  });

  await smoke('AccountSessionsPaged', 'Parent', async ({ page, state }) => {
    state.manySessions = true;
    await page.goto(parent('#account'), { waitUntil: 'domcontentloaded' });
    const card = page.locator('.acc-card', { has: page.getByRole('heading', { name: 'Phiên đăng nhập' }) });
    await card.getByText('12', { exact: true }).waitFor();
    assert.equal(await card.locator('.session-row').count(), 5, 'Mỗi trang 5 phiên');
    await card.scrollIntoViewIfNeeded();
    await shots(page, 'AccountSessions', '.acc-card');
    for (let i = 0; i < 2; i++) await card.locator('.pager').getByRole('button', { name: 'Trang sau' }).click();
    await card.getByText('3/3', { exact: true }).waitFor();
    assert.equal(await card.locator('.session-row').count(), 2, 'Trang cuối còn 2 phiên');
    await card.locator('.session-row').first().getByRole('button', { name: 'Đăng xuất' }).click();
    await card.getByText('11', { exact: true }).waitFor();
    assert.equal(await card.locator('.session-row').count(), 1);
  });

  await smoke('CreatedShelves', 'Parent', async ({ page }) => {
    await page.goto(parent('#created'), { waitUntil: 'domcontentloaded' });
    const titles = page.locator('.shelf-h h3');
    await titles.first().waitFor();
    const order = await titles.allTextContents();
    assert.deepEqual(order.map((t) => t.trim()), ['Đã xong', 'Chờ bạn duyệt'], `Thứ tự kệ: ${order.join(', ')}`);
    await page.locator('.shelf.accent').getByText('Truyện chờ duyệt', { exact: true }).first().waitFor();
  });

  await smoke('CreatorPaste', 'ContentCreator', async ({ page }) => {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await nav(page, 'Truyện của tôi');
    const storyCard = page.getByRole('button', { name: `Xem chi tiết truyện ${story.title}`, exact: true });
    await storyCard.waitFor();
    const detailToggle = page.locator('.aside-toggle');
    if (await detailToggle.getAttribute('aria-expanded') === 'false') await detailToggle.click();
    await storyCard.click();
    await page.getByRole('button', { name: 'Mở để soạn tiếp', exact: true }).click();
    // Bản đã lưu mở ở bước kiểm tra sau khi phiên bản được tải.
    await page.getByRole('region', { name: 'Kiểm tra và chốt nội dung', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Quay lại', exact: true }).click();
    await page.getByRole('button', { name: 'Nhập từ tệp', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Dán văn bản', exact: true }).click();
    await page.getByRole('dialog', { name: 'Nhập nội dung' }).getByPlaceholder('Dán nội dung truyện').waitFor();
  });

  await smoke('KidHome', 'Parent', async ({ page, state }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    const stage = page.getByRole('region', { name: 'Sân khấu của bé' });
    await stage.getByText('Bé Sen', { exact: true }).waitFor();
    await stage.getByText('Đọc ngay', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Đọc truyện hôm nay: Ếch con hôm nay', exact: true }).waitFor();
    await stage.getByRole('button', { name: 'Kho truyện', exact: true }).waitFor();
    for (const tab of ['Hành trình', 'Sổ tay', 'Điều ước']) await page.getByRole('button', { name: tab, exact: true }).waitFor();
    await stage.getByRole('button', { name: 'Kho truyện', exact: true }).click();
    await page.getByRole('button', { name: 'Sảnh', exact: true }).click();
    await stage.waitFor();
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('article', { name: 'Sân khấu kể chuyện' }).waitFor();
    assert.equal(state.reading?.storyId, 7, 'Bấm "Đọc ngay" phải mở truyện hôm nay');
  });

  await smoke('KidScenePictures', 'Parent', async ({ page }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    const navigation = page.getByRole('navigation', { name: 'Tiến độ truyện' });
    await navigation.getByText(/^Trang 1\//).waitFor();
    const layers = page.locator('.kid-pic-layer');
    assert.equal(await layers.count(), 3, 'Cả 3 tranh được tải sẵn');
    const isOn = async (i) => (await layers.nth(i).getAttribute('class')).split(' ').includes('on');
    assert(await isOn(0), 'Mới vào cảnh thì hiện tranh đầu');
    const fullPage = page.getByRole('button', { name: 'Cả trang', exact: true });
    if (await fullPage.isVisible()) await fullPage.click();
    const caption = page.locator('.kid-story-caption p');
    assert.equal((await caption.textContent()).trim(), 'Thỏ ra vườn.', 'Trang đầu hiện đúng lời kể của tranh 1');
    await navigation.getByRole('button', { name: 'Trang sau' }).click();
    await navigation.getByText(/^Trang 2\//).waitFor();
    assert(await isOn(1), 'Bấm Trang sau thì hiện tranh 2');
    assert(!(await isOn(0)), 'Tranh trước mờ đi');
    assert.equal((await caption.textContent()).trim(), 'Thỏ thấy cà rốt.', 'Trang sau hiện đúng lời kể của tranh 2');
    assert.equal(await layers.nth(1).getAttribute('aria-hidden'), 'false');
  });

  // Nút xem cả trang luôn nói việc sẽ xảy ra khi bấm: đang phóng to thì là "Thu nhỏ".
  await smoke('KidFullPageToggle', 'Parent', async ({ page }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    const enter = page.getByRole('button', { name: 'Cả trang', exact: true });
    const exit = page.getByRole('button', { name: 'Thu nhỏ', exact: true });
    const fullPage = page.locator('.kid-theater.is-caption');
    await enter.waitFor();
    assert.equal(await exit.count(), 0, 'Trang đọc thường không có nút Thu nhỏ');

    await enter.click();
    await fullPage.waitFor();
    assert.equal(await enter.count(), 0, 'Đang xem cả trang thì không còn nút Cả trang');
    await exit.click();
    await enter.waitFor();
    assert.equal(await fullPage.count(), 0, 'Bấm Thu nhỏ thì về trang đọc thường');
    assert.equal(await page.evaluate(() => localStorage.getItem('kid-caption-mode')), 'off');

    await enter.click();
    await exit.waitFor();
    await page.keyboard.press('Escape');
    await enter.waitFor();
    assert.equal(await exit.count(), 0, 'Nhấn Esc thì nút trở lại Cả trang');
  });

  for (const listenOnly of [true, false]) {
    const label = listenOnly ? 'KidListenOnlyNarration' : 'KidNarrationLearningCheckpoint';
    await smoke(label, 'Parent', async ({ page, requests }) => {
      await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
      await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();

      const checkpoint = page.getByRole('dialog', { name: 'Cùng chơi nhé' });
      if (!listenOnly) {
        await checkpoint.getByRole('heading', { name: 'Thỏ đi đâu?' }).waitFor();
        await checkpoint.getByRole('button', { name: 'Để sau' }).click();
      }

      await page.locator('.kid-story-caption').getByText('Thỏ chia cà rốt cho bạn.', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'Tạm dừng', exact: true }).waitFor();
      assert.equal(await checkpoint.count(), 0);
      assert.equal(await page.locator('.kid-narrator-corner audio').evaluate(audio => audio.paused), false);
      assert.equal(requests.some(request => /\/listening.*attempt/.test(request.path)), false);
      // Máy chủ không bật hội thoại: không có nút hỏi, không tự mời, không gọi API hội thoại.
      assert.equal(await page.getByRole('button', { name: 'Hỏi người kể', exact: true }).count(), 0);
      assert.equal(await page.getByRole('region', { name: 'Trò chuyện cùng người kể' }).count(), 0);
      assert.equal(requests.some(request => /\/storytelling\//.test(request.path)), false);
    }, { withCheckpoint: true, listenOnly });
  }

  // EP-07: màn đọc dùng tốc độ bé đã chọn và lưu lại khi bé đổi tốc độ hoặc tắt hội thoại.
  await smoke('KidStorytellingPreferences', 'Parent', async ({ page, state }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    const audio = page.locator('.kid-narrator-corner audio');
    await page.waitForFunction(() => Math.abs((document.querySelector('.kid-narrator-corner audio')?.playbackRate ?? 0) - 1.1) < 0.01);

    const bar = page.getByRole('region', { name: 'Trò chuyện cùng người kể' });
    await bar.getByRole('button', { name: 'Hơi sợ một chút', exact: true }).click();
    await page.getByRole('button', { name: 'Hỏi người kể', exact: true }).click();
    await bar.getByRole('button', { name: 'Kể chậm lại', exact: true }).click();
    await page.getByText('Tốc độ 0.85x', { exact: true }).waitFor();
    assert.ok(Math.abs(await audio.evaluate((a) => a.playbackRate) - 0.85) < 0.01);
    assert.deepEqual(state.preferenceCalls?.at(-1), { playbackRate: 0.85 });
  }, { withStorytelling: true, storytellingContent: { storytellingPlaybackRate: 1.1, storytellingConversationMuted: false } });

  // EP-07: trước giờ ngủ ẩn "Chỉ nghe" (luôn coi như bật), không có lời mời, bé vẫn tự hỏi được; tốc độ theo máy chủ.
  await smoke('KidStorytellingBedtime', 'Parent', async ({ page, state }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    await page.getByRole('button', { name: 'Hỏi người kể', exact: true }).waitFor();
    await page.waitForFunction(() => Math.abs((document.querySelector('.kid-narrator-corner audio')?.playbackRate ?? 0) - 0.9) < 0.01);
    assert.equal(await page.getByRole('button', { name: 'Chỉ nghe', exact: true }).count(), 0);
    await page.waitForTimeout(5000);
    assert.equal(await page.getByRole('region', { name: 'Trò chuyện cùng người kể' }).count(), 0, 'Không có lời mời chủ động');
    assert.equal(state.storytellingCalls, undefined);
    await page.getByRole('button', { name: 'Hỏi người kể', exact: true }).click();
    const bar = page.getByRole('region', { name: 'Trò chuyện cùng người kể' });
    await bar.getByRole('button', { name: 'Kể lại đoạn này', exact: true }).click();
    await page.getByRole('button', { name: 'Tạm dừng', exact: true }).waitFor();
    assert.equal(state.storytellingCalls.at(-1).initiator, 'CHILD');
  }, { withStorytelling: true, storytellingContent: { storytellingBedtimeMode: true, storytellingPlaybackRate: 0.9 } });

  // Hands-free (thử nghiệm, ST-TC-35): micro giả phát 1,5 giây im lặng rồi tiếng giống giọng nói; app hỏi
  // wake-check xem có gọi "Tale ơi" không, có thì mới dừng truyện và gửi đoạn đó qua interact-voice như lượt bé tự hỏi.
  const handsFreeWav = new URL('hands-free-speech.wav', output).pathname.replace(/^\/(\w:)/, '$1');
  {
    const rate = 16000, seconds = 6, n = rate * seconds, b = Buffer.alloc(44 + n * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      const voiced = t >= 1.5 ? (0.55 + 0.45 * Math.sin(2 * Math.PI * 4 * t)) : 0;
      const wave = Math.sin(2 * Math.PI * 180 * t) + 0.5 * Math.sin(2 * Math.PI * 360 * t) + 0.3 * Math.sin(2 * Math.PI * 720 * t);
      b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, 0.4 * voiced * wave)) * 32767), 44 + i * 2);
    }
    await writeFile(handsFreeWav, b);
  }
  const quietWav = new URL('hands-free-quiet.wav', output).pathname.replace(/^\/(\w:)/, '$1');
  {
    const rate = 16000, n = rate * 6, b = Buffer.alloc(44 + n * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    // Tiếng phòng rất nhỏ: không được làm dừng truyện.
    for (let i = 0; i < n; i++) b.writeInt16LE(Math.round((Math.random() - 0.5) * 0.004 * 32767), 44 + i * 2);
    await writeFile(quietWav, b);
  }
  /** Biểu tượng Tale đang ở trạng thái nào. */
  const taleIs = (page, state) => page.locator(`.kid-tale[data-state="${state}"]`).waitFor({ timeout: 25000 });
  await smoke('KidStorytellingHandsFreeQuiet', 'Parent', async ({ page, state }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    // Bố mẹ đã bật Rảnh tay thì vào truyện là micro tự nghe, bé không phải bấm nút.
    const tale = page.getByRole('button', { name: 'Micro của Tale', exact: true });
    await tale.waitFor();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    await taleIs(page, 'ready');
    await page.waitForTimeout(4000);
    assert.equal(state.voiceTurns, undefined, 'Im lặng thì không tự dừng truyện');
    // Chạm vào Tale giữa lúc trò chuyện: thôi trò chuyện, truyện kể tiếp, Tale ngủ; kể cả khi Tale đã ngủ từ trước.
    for (let i = 0; i < 2; i++) {
      await page.getByRole('button', { name: 'Hỏi người kể', exact: true }).click();
      await taleIs(page, 'hearing');
      await tale.click();
      // Bé đã tắt thì cả lần đọc đó không tự bật lại.
      await taleIs(page, 'off');
      assert.equal(await page.getByRole('region', { name: 'Trò chuyện cùng người kể' }).count(), 0, 'Tắt Tale thì đóng khung trò chuyện');
    }
    // Lần đọc trước bé đã tắt hội thoại: nút đó không còn nên Tale vẫn nghe được và lựa chọn cũ được xoá.
    assert.deepEqual(state.preferenceCalls?.at(-1), { conversationMuted: false });
    await page.waitForTimeout(1000);
    assert.equal(await tale.getAttribute('aria-pressed'), 'false');
  }, { withStorytelling: true, storytellingContent: { storytellingVoiceInputMode: 'HandsFree', storytellingConversationMuted: true },
    launchArgs: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${quietWav}`] });

  // Ghi lại các câu người kể thực sự phát xong, để chắc bé nghe được tiếng đáp chứ không chỉ thấy chữ.
  const recordClips = (page) => page.addInitScript(() => {
    window.__clips = [];
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const path = new URL(this.src, location.href).pathname;
      if (path.startsWith('/audio/')) this.addEventListener('ended', () => window.__clips.push(path), { once: true });
      return play.call(this);
    };
  });
  await smoke('KidStorytellingHandsFree', 'Parent', async ({ page, state, requests }) => {
    await recordClips(page);
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    // Chưa bấm gì trong màn đọc (kể cả nút loa): bé gọi "Tale ơi" là hỏi được luôn.
    await page.waitForResponse((r) => r.url().includes('/storytelling/interact-voice'), { timeout: 25000 });
    assert.equal(state.voiceTurns, 1);
    const voice = requests.find((r) => r.path === '/child/reading/sessions/31/storytelling/interact-voice');
    assert.match(voice.raw ?? '', /name="Initiator"\s+CHILD/, 'Lượt rảnh tay là lượt bé tự hỏi');
    assert.equal(requests.filter((r) => /\/storytelling\/interact$/.test(r.path)).length, 0, 'Không đi qua nút bấm');
    await page.waitForFunction(() => window.__clips.length > 0, null, { timeout: 8000 });
    assert.deepEqual(await page.evaluate(() => window.__clips), ['/audio/tale-heard.wav'], 'Người kể đáp "nghe rồi" bằng giọng nói');
    await page.getByRole('button', { name: 'Micro của Tale', exact: true }).click();
    await taleIs(page, 'off');
  }, { withStorytelling: true, noCue: true, wakeReplies: [{ addressed: true, hasQuestion: true, promptText: null, promptAudioUrl: null }], storytellingContent: { storytellingVoiceInputMode: 'HandsFree' },
    launchArgs: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${handsFreeWav}`] });

  const handsFreeOptions = { withStorytelling: true, noCue: true, storytellingContent: { storytellingVoiceInputMode: 'HandsFree' },
    launchArgs: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${handsFreeWav}`] };
  const startHandsFree = async (page) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
  };
  // Nói chuyện khác (không gọi "Tale ơi"): truyện không dừng, không mở lượt hỏi.
  await smoke('KidStorytellingHandsFreeOtherSpeech', 'Parent', async ({ page, state }) => {
    await startHandsFree(page);
    await page.getByText('Nghe thấy tiếng nói…', { exact: true }).waitFor({ timeout: 25000 });
    await page.waitForResponse((r) => r.url().includes('/storytelling/wake-check'), { timeout: 25000 });
    await page.waitForTimeout(1500);
    assert.equal(state.voiceTurns, undefined, 'Không gọi tên thì không gửi câu hỏi');
    assert.equal(await page.getByRole('region', { name: 'Trò chuyện cùng người kể' }).count(), 0, 'Không gọi tên thì truyện không dừng');
  }, handsFreeOptions);
  // Nghe giống tiếng gọi mà không chắc: Tale đáp là đang nghe rồi chờ bé, không bắt gọi lại.
  await smoke('KidStorytellingHandsFreeUnsure', 'Parent', async ({ page, requests }) => {
    await recordClips(page);
    await startHandsFree(page);
    await page.getByText('Tale nghe đây, em hỏi đi!', { exact: true }).waitFor({ timeout: 25000 });
    await page.waitForResponse((r) => r.url().includes('/storytelling/interact-voice'), { timeout: 20000 });
    assert.deepEqual((await page.evaluate(() => window.__clips)).slice(0, 1), ['/audio/tale-listening.wav']);
    assert.match(requests.find((r) => r.path.endsWith('/interact-voice')).raw ?? '', /name="CalledByName"\s+true/);
  }, { ...handsFreeOptions, wakeReplies: [{ addressed: false, hasQuestion: false, unsure: true, promptText: null, promptAudioUrl: null }] });
  // Mất mạng lúc hỏi tên: truyện không dừng, biểu tượng báo lỗi chứ không ghi là đang nghe.
  await smoke('KidStorytellingHandsFreeOffline', 'Parent', async ({ page, state }) => {
    await page.route('**/storytelling/wake-check', (r) => r.abort());
    await startHandsFree(page);
    await taleIs(page, 'trouble');
    await page.getByText('Tale chưa nối được mạng, em gọi lại sau một chút nhé', { exact: true }).waitFor();
    assert.equal(state.voiceTurns, undefined);
  }, handsFreeOptions);
  // Mất mạng đúng lúc gửi câu hỏi: Tale nói rõ rồi kể tiếp.
  await smoke('KidStorytellingQuestionOffline', 'Parent', async ({ page }) => {
    await recordClips(page);
    await page.route('**/storytelling/interact-voice', (r) => r.abort());
    await startHandsFree(page);
    await page.getByText('Tale chưa nối được mạng, mình nghe truyện tiếp nhé!').first().waitFor({ timeout: 25000 });
    await page.waitForFunction(() => window.__clips.includes('/audio/tale-offline.wav'), null, { timeout: 10000 });
  }, { ...handsFreeOptions, wakeReplies: [{ addressed: true, hasQuestion: true, promptText: null, promptAudioUrl: null }] });
  // Đang Chỉ nghe: Tale vẫn hiện, ngủ và nói vì sao.
  await smoke('KidStorytellingTaleListenOnly', 'Parent', async ({ page, state }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await taleIs(page, 'resting');
    await page.getByText('Em đang bật Chỉ nghe nên Tale nghỉ. Tắt Chỉ nghe để gọi Tale nhé', { exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Micro của Tale', exact: true }).isDisabled(), true);
    assert.equal(state.wakeChecks, undefined);
  }, { ...handsFreeOptions, storytellingContent: { storytellingVoiceInputMode: 'HandsFree', listenOnly: true } });
  // Chỉ gọi "Tale ơi": mở lượt hỏi, nghe câu kế tiếp mà không cần bấm nút.
  await smoke('KidStorytellingHandsFreeNameOnly', 'Parent', async ({ page, state, requests }) => {
    await recordClips(page);
    await startHandsFree(page);
    await page.getByText('Tale nghe đây, em hỏi đi!', { exact: true }).waitFor({ timeout: 25000 });
    await page.waitForResponse((r) => r.url().includes('/storytelling/interact-voice'), { timeout: 20000 });
    assert.equal(state.voiceTurns, 1);
    const voice = requests.find((r) => r.path === '/child/reading/sessions/31/storytelling/interact-voice');
    assert.match(voice.raw ?? '', /name="CalledByName"\s+true/);
    assert.deepEqual(await page.evaluate(() => window.__clips), ['/audio/tale-listening.wav'], 'Đã báo "nghe đây" thì không báo thêm');
  }, { ...handsFreeOptions, wakeReplies: [{ addressed: true, hasQuestion: false, promptText: null, promptAudioUrl: null }] });

  // "Tale ơi … (ngừng một nhịp) … nghe lại đoạn 1": tiếng gọi và yêu cầu thành hai đoạn ghi, yêu cầu không được mất.
  const pausedWav = new URL('hands-free-paused.wav', output).pathname.replace(/^\/(\w:)/, '$1');
  {
    const rate = 16000, n = rate * 16, b = Buffer.alloc(44 + n * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) {
      const t = i / rate, voiced = (t >= 6 && t < 6.7) || (t >= 7.8 && t < 10.3);
      b.writeInt16LE(voiced ? Math.round(0.3 * (Math.sin(2 * Math.PI * 180 * t) + 0.5 * Math.sin(2 * Math.PI * 360 * t)) * 32767) : 0, 44 + i * 2);
    }
    await writeFile(pausedWav, b);
  }
  for (const [label, wait, hasQuestion, seconds] of [
    ['KidStorytellingPauseStillSpeaking', 1500, false, 3.2], // tên được xác nhận khi bé đang nói dở
    ['KidStorytellingPauseAlreadySaid', 4500, false, 3.2], // bé nói xong rồi tên mới được xác nhận
    ['KidStorytellingPauseJoined', 4500, true, 5], // đoạn đầu có cả đầu câu hỏi: gửi ghép cả hai
  ]) {
    await smoke(label, 'Parent', async ({ page, state }) => {
      await recordClips(page);
      await page.route('**/storytelling/wake-check', async (r) => { await new Promise((done) => setTimeout(done, wait)); await r.fallback(); });
      await startHandsFree(page);
      const sent = await page.waitForRequest((r) => r.url().includes('/storytelling/interact-voice'), { timeout: 30000 });
      const length = (sent.postDataBuffer()?.length ?? 0) / 24000;
      assert.ok(length >= seconds && length < seconds + 2.5, `Gửi đúng phần bé nói sau khi ngừng (${length.toFixed(1)} giây)`);
      await page.waitForFunction(() => window.__clips.length > 0, null, { timeout: 8000 });
      assert.deepEqual((await page.evaluate(() => window.__clips)).slice(0, 1), ['/audio/tale-heard.wav'], 'Không chen "Tale nghe đây" vào lời bé');
      assert.deepEqual([state.wakeChecks, state.voiceTurns], [1, 1]);
    }, { ...handsFreeOptions, wakeReplies: [{ addressed: true, hasQuestion, promptText: null, promptAudioUrl: null }],
      launchArgs: [...handsFreeOptions.launchArgs.slice(0, 2), `--use-file-for-fake-audio-capture=${pausedWav}`] });
  }

  // Gọi "Tale ơi" lần nữa khi người kể đang chờ: được đáp lại và vẫn nghe tiếp, truyện chưa kể.
  await smoke('KidStorytellingHandsFreeCallAgain', 'Parent', async ({ page, state, requests }) => {
    await recordClips(page);
    await startHandsFree(page);
    const turns = () => requests.filter((r) => r.path === '/child/reading/sessions/31/storytelling/interact-voice');
    for (let i = 0; i < 80 && turns().length < 2; i++) await page.waitForTimeout(500);
    assert.equal(state.voiceTurns, 2, 'Nghe lại mà không phải gọi từ đầu');
    assert.equal(state.wakeChecks, 1);
    const ids = turns().map((r) => /name="TurnId"\s+(\S+)/.exec(r.raw ?? '')?.[1]);
    assert.notEqual(ids[0], ids[1], 'Mỗi lần nghe là một lượt riêng');
    assert.deepEqual((await page.evaluate(() => window.__clips)).slice(0, 2), ['/audio/tale-listening.wav', '/audio/tale-listening.wav']);
  }, { ...handsFreeOptions, voiceReplies: [{ action: 'PLAY_APPROVED_RESPONSE', responseText: 'Tale nghe đây, em hỏi đi!', replyKey: 'listening', listenAgain: true }],
    wakeReplies: [{ addressed: true, hasQuestion: false, promptText: null, promptAudioUrl: null }] });

  // "Tale ơi, con muốn đi vệ sinh": người kể đáp bằng giọng đã thu, nói hết câu rồi truyện đứng yên chờ bé.
  await smoke('KidStorytellingFixedReply', 'Parent', async ({ page, requests }) => {
    await recordClips(page);
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByText('Em nhờ ba mẹ giúp nhé, mình đợi em.').waitFor({ timeout: 25000 });
    await page.waitForFunction(() => window.__clips.includes('/audio/tale/need-help.wav'), null, { timeout: 10000 });
    assert.deepEqual(await page.evaluate(() => window.__clips), ['/audio/tale-heard.wav', '/audio/tale/need-help.wav']);
    const voice = requests.find((r) => r.path === '/child/reading/sessions/31/storytelling/interact-voice');
    assert.match(voice.raw ?? '', /name="CurrentPage"\s+1/);
    await page.waitForTimeout(1500);
    assert.equal(await page.evaluate(() => document.querySelector('audio')?.paused ?? true), true, 'Truyện dừng chờ bé');
  }, { ...handsFreeOptions, voiceReply: { action: 'PAUSE', responseText: 'Em nhờ ba mẹ giúp nhé, mình đợi em.', replyKey: 'need-help' }, wakeReplies: [{ addressed: true, hasQuestion: true, promptText: null, promptAudioUrl: null }] });

  // "Kể chậm lại và cho em biết vì sao Thỏ khóc": hiện câu nghe được, nói xong câu trả lời rồi mới đổi tốc độ và kể tiếp.
  await smoke('KidStorytellingAnswerThenCommand', 'Parent', async ({ page }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByText('Tale nghe em hỏi: “vì sao thỏ khóc”').first().waitFor({ timeout: 25000 });
    await page.getByText('Vì Thỏ mất củ cà rốt.').first().waitFor();
    await page.getByText('Tốc độ 0.85x').waitFor({ timeout: 20000 });
  }, { ...handsFreeOptions, voiceReply: { resolvedIntent: 'EXPLAIN', action: 'SET_PLAYBACK_RATE', playbackRate: 0.85, responseText: 'Vì Thỏ mất củ cà rốt.', responseAudioUrl: silentWav(1), heardText: 'vì sao thỏ khóc' },
    wakeReplies: [{ addressed: true, hasQuestion: true, promptText: null, promptAudioUrl: null }] });

  // "Tale ơi, nghe lại đoạn 3 đoạn 2": mở đúng trang, kể theo thứ tự bé xin. Cảnh đầu có hai tranh nên trang 2 nằm giữa cảnh đó.
  const replayText = 'Thỏ con ra vườn hái cà rốt. Bạn Sóc chạy tới chào Thỏ con.';
  const replayMiddle = replayText.indexOf('Bạn Sóc');
  const replayScenes = [
    { sceneId: 1, sceneIndex: 0, text: replayText, illustrationUrl: pictureUrl('#7cc'), interaction: null, attemptedInSession: false, storytellingCue: null,
      illustrations: [{ url: pictureUrl('#7cc'), beatOrder: 0, startOffset: 0, endOffset: replayMiddle }, { url: pictureUrl('#cc7'), beatOrder: 1, startOffset: replayMiddle, endOffset: replayText.length }],
      segments: [{ segmentId: 1, segmentOrder: 0, text: replayText, audioUrl: silentWav(4), wordTimingsJson: null }] },
    { sceneId: 2, sceneIndex: 1, text: 'Cả hai cùng ăn cà rốt.', illustrationUrl: pictureUrl('#c7c'), interaction: null, attemptedInSession: false, storytellingCue: null,
      segments: [{ segmentId: 2, segmentOrder: 0, text: 'Cả hai cùng ăn cà rốt.', audioUrl: silentWav(2), wordTimingsJson: null }] },
  ];
  await smoke('KidStorytellingReplayPages', 'Parent', async ({ page, requests }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByText('Trang 1/3', { exact: true }).waitFor();
    await page.getByText('Trang 3/3', { exact: true }).waitFor({ timeout: 25000 });
    await page.getByText('Mình cùng nghe lại đoạn 3 và đoạn 2 nhé.').waitFor();
    const voice = requests.find((r) => r.path === '/child/reading/sessions/31/storytelling/interact-voice');
    assert.deepEqual([...(voice.raw ?? '').matchAll(/name="PagesPerScene"\s+(\d+)/g)].map((m) => m[1]), ['2', '1']);
    await page.waitForFunction(() => document.querySelector('audio') && !document.querySelector('audio').paused);
    await page.getByText('Trang 2/3', { exact: true }).waitFor({ timeout: 10000 });
    // Trang 2 bắt đầu ở giữa đoạn kể, không kể lại từ đầu cảnh.
    await page.waitForFunction(() => { const a = document.querySelector('audio'); return a && !a.paused && a.currentTime > 1.2; }, null, { timeout: 800 });
    // Hết các đoạn bé xin thì truyện kể tiếp bình thường.
    await page.getByText('Trang 3/3', { exact: true }).waitFor({ timeout: 10000 });
  }, { ...handsFreeOptions, replayPages: [3, 2], wakeReplies: [{ addressed: true, hasQuestion: true, promptText: null, promptAudioUrl: null }],
    storytellingScenes: replayScenes });

  await smoke('KidStorytellingConversation', 'Parent', async ({ page, state, requests }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();

    const bar = page.getByRole('region', { name: 'Trò chuyện cùng người kể' });
    await bar.getByRole('button', { name: 'Hơi sợ một chút', exact: true }).click();

    await page.getByRole('status').getByText('Đừng lo nhé, có người kể ở bên em rồi. Mình nghe tiếp thật êm ái nha.', { exact: true }).waitFor();
    assert.equal(state.storytellingCalls?.length, 1);
    assert.equal(state.storytellingCalls[0].initiator, 'STORYTELLER');
    assert.equal(state.storytellingCalls[0].intent, 'AFRAID');
    assert.equal(state.storytellingCalls[0].cueId, 'scene-0-cue');
    assert.equal(state.storytellingCalls[0].packageRevision, 3);

    const askBtn = page.getByRole('button', { name: 'Hỏi người kể', exact: true });
    await askBtn.click();
    await bar.waitFor();
    await bar.getByRole('button', { name: 'Kể chậm lại', exact: true }).click();
    await page.getByText('Tốc độ 0.85x', { exact: true }).waitFor();
    const slowedRate = await page.locator('.kid-narrator-corner audio').evaluate(audio => audio.playbackRate);
    assert.ok(Math.abs(slowedRate - 0.85) < 0.01, `Expected playbackRate ~0.85, got ${slowedRate}`);

    await askBtn.click();
    await bar.waitFor();
    await bar.getByRole('button', { name: 'Kể lại đoạn này', exact: true }).click();
    await page.getByRole('button', { name: 'Tạm dừng', exact: true }).waitFor();
    assert.equal(state.storytellingCalls.at(-1).initiator, 'CHILD');
    assert.equal(state.storytellingCalls.at(-1).intent, 'REPEAT');
    assert.equal(requests.some(request => /\/listening.*attempt/.test(request.path)), false);
    await shots(page, 'KidStorytellingConversation', '.kid-theater');
  }, { withStorytelling: true });

  await smoke('KidStorytellingResponseAudioError', 'Parent', async ({ page }) => {
    await page.route('**/fixture-storytelling-response.wav', route => route.fulfill({ status: 404 }));
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    const bar = page.getByRole('region', { name: 'Trò chuyện cùng người kể' });
    await bar.getByRole('button', { name: 'Hơi sợ một chút', exact: true }).click();
    const response = page.getByRole('status').filter({ hasText: 'Chưa phát được tiếng trả lời.' });
    await response.getByText(/Đừng lo nhé/).waitFor();
    await page.getByRole('button', { name: 'Tạm dừng', exact: true }).waitFor();
  }, { withStorytelling: true, storytellingResponseAudioUrl: '/fixture-storytelling-response.wav' });

  await smoke('KidFamilyPackageStorytelling', 'Parent', async ({ page, state }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('region', { name: 'Sân khấu của bé' }).getByRole('button', { name: 'Kho truyện', exact: true }).click();
    await page.getByRole('button', { name: 'Đọc truyện Truyện gia đình #50', exact: true }).click();
    await page.getByRole('article', { name: 'Sân khấu kể chuyện' }).waitFor();
    assert.equal(state.reading?.familyConfirmationId, 701, 'Truyện gói gia đình phải mở phiên bằng familyConfirmationId');
    assert.equal(state.reading?.storyId, undefined);
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    const bar = page.getByRole('region', { name: 'Trò chuyện cùng người kể' });
    await bar.getByRole('button', { name: 'Hơi sợ một chút', exact: true }).click();
    await page.getByRole('status').getByText('Đừng lo nhé, có người kể ở bên em rồi. Mình nghe tiếp thật êm ái nha.', { exact: true }).waitFor();
  }, {
    withStorytelling: true,
    manualLibrary: [{ confirmationId: 701, storyId: 50, storyVersionId: 500, childProfileId: 10, preparationId: 600, confirmedAt: now, parentStoryPackageId: 600 }],
  });

  await smoke('KidSingleChildManualStorytelling', 'Parent', async ({ page, state, requests }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('region', { name: 'Sân khấu của bé' }).getByRole('button', { name: 'Kho truyện', exact: true }).click();
    await page.getByRole('button', { name: 'Đọc truyện Truyện gia đình #51', exact: true }).click();
    await page.getByText('Đây là đoạn truyện gia đình chỉ có chữ.', { exact: true }).waitFor();
    assert.equal(requests.some(r => r.path === '/child/reading/sessions' && r.body?.storyId === 51), true);
    assert.equal(state.reading, undefined, 'Truyện chỉ có chữ chuyển sang bài đọc tĩnh, không tạo phiên đọc');
    assert.equal(await page.locator('.notice.err').count(), 0, 'Chuyển về bài đọc tĩnh không được hiện lỗi');

    await page.getByRole('button', { name: 'Về danh sách đọc', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.getByRole('button', { name: 'Đọc truyện Truyện gia đình #52', exact: true }).click();
    await page.getByRole('article', { name: 'Sân khấu kể chuyện' }).waitFor();
    assert.equal(state.reading?.storyId, 52, 'Truyện một bé có cảnh mở màn đọc qua storyId');
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    const bar = page.getByRole('region', { name: 'Trò chuyện cùng người kể' });
    await bar.getByRole('button', { name: 'Hơi sợ một chút', exact: true }).click();
    await page.getByRole('status').getByText('Đừng lo nhé, có người kể ở bên em rồi. Mình nghe tiếp thật êm ái nha.', { exact: true }).waitFor();
  }, {
    withStorytelling: true,
    textOnlyManual: true,
    manualLibrary: [
      { confirmationId: 702, storyId: 51, storyVersionId: 501, childProfileId: 10, preparationId: 601, confirmedAt: now, parentStoryPackageId: null },
      { confirmationId: 703, storyId: 52, storyVersionId: 502, childProfileId: 10, preparationId: 602, confirmedAt: now, parentStoryPackageId: null },
    ],
    manualPackage: {
      preparationId: 601, storyId: 51, storyVersionId: 501, childProfileId: 10, audienceRevision: 1,
      contextFingerprint: 'ctx', title: 'Truyện chỉ có chữ của mẹ', language: 'vi', experienceMode: 'reading',
      segments: [{ order: 1, text: 'Đây là đoạn truyện gia đình chỉ có chữ.' }], isReady: true, missingRequirements: [], media: null,
    },
  });

  await smoke('KidLegacyFamilyPackageRedirect', 'Parent', async ({ page, state, requests }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc truyện gia đình #51', exact: true }).click();
    await page.getByRole('article', { name: 'Sân khấu kể chuyện' }).waitFor();
    const starts = requests.filter(r => r.path === '/child/reading/sessions' && r.method === 'POST');
    assert.equal(starts.length, 2);
    assert.equal(starts[0].body.storyId, 51);
    assert.deepEqual(state.reading, { familyConfirmationId: 702 });
  }, {
    withStorytelling: true,
    textOnlyManual: true,
    manualLibrary: [{ confirmationId: 702, storyId: 51, storyVersionId: 501, childProfileId: 10, preparationId: 601, confirmedAt: now }],
    manualPackage: { storyVersionId: 501, childProfileId: 10, isReady: true, parentStoryPackageId: 601 },
  });

  await smoke('KidVocabInline', 'Parent', async ({ page, state }) => {
    // Từ mới gạch chân ngay trong chữ truyện (không còn nút "Từ mới"); rê chuột hiện nghĩa và nút Lưu.
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    const word = page.locator('.kid-story-caption .kid-vocab', { hasText: 'vườn' });
    await word.waitFor();
    assert.equal(await page.getByRole('button', { name: 'Từ mới', exact: true }).count(), 0, 'Đã bỏ nút Từ mới');
    await shots(page, 'KidVocabInline', '.kid-story-caption');
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 1000 });
      await word.scrollIntoViewIfNeeded();
      await word.hover();
      await page.getByRole('tooltip').getByText('Khoảng đất trồng rau, hoa hoặc cây quanh nhà.').waitFor();
      await page.screenshot({ path: new URL(`KidVocabInline-pop-${width}.png`, output).pathname.replace(/^\/(\w:)/, '$1') });
      await page.mouse.move(5, 5);
    }
    const pop = page.getByRole('tooltip');
    await word.hover();
    await pop.getByRole('button', { name: 'Lưu', exact: true }).click();
    await pop.getByRole('button', { name: 'Đã lưu', exact: true }).waitFor();
    assert.deepEqual(state.collected, { vocabularyId: 5 });
    await page.mouse.move(5, 5);
    await pop.waitFor({ state: 'detached' });
  }, { vocab: [{ id: 5, term: 'vườn' }] });

  await smoke('KidVocabKeepsNarrating', 'Parent', async ({ page }) => {
    // Rê chuột vào từ mới (gọi API tra nghĩa) không được làm giọng kể dừng.
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    const word = page.locator('.kid-story-caption .kid-vocab', { hasText: 'vườn' });
    await word.waitFor();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    await page.getByRole('button', { name: 'Tạm dừng', exact: true }).waitFor();
    await word.hover();
    await page.getByRole('tooltip').getByText('Khoảng đất trồng rau, hoa hoặc cây quanh nhà.').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await page.locator('.kid-narrator-corner audio').evaluate((a) => a.paused), false, 'Giọng kể vẫn phát khi tra nghĩa từ');
    await page.getByRole('button', { name: 'Đọc cả đoạn', exact: true }).waitFor();
  }, { vocab: [{ id: 5, term: 'vườn' }] });

  await smoke('KidShelfDrag', 'Parent', async ({ page }) => {
    // Kệ truyện ẩn thanh cuộn: chuột kéo ngang được, thả chuột sau khi kéo không mở nhầm truyện.
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Kho truyện', exact: true }).click();
    const row = page.locator('.kid-shelf-row').first();
    await row.getByText('Truyện kệ 1', { exact: true }).first().waitFor();
    const box = await row.boundingBox();
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width - 60, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 260, y, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    assert(await row.evaluate((el) => el.scrollLeft) > 100, 'Kéo chuột phải cuộn được kệ truyện');
    assert.equal(await page.locator('.kid-theater').count(), 0, 'Thả chuột sau khi kéo không mở truyện');
    await shots(page, 'KidShelfDrag', '.kid-shelf');
  }, { manyShelf: true });

  await smoke('StudioGenreRequired', 'Parent', async ({ page }) => {
    // Đã bỏ "Để AI chọn": thể loại bắt buộc, nằm trong nhóm câu hỏi chính.
    await page.goto(parent('#studio'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('dialog', { name: 'Tạo truyện cho bé nào?' }).getByRole('button', { name: /Bé Sen/ }).click();
    const trigger = page.locator('#brief-genre');
    await trigger.waitFor();
    assert.equal(await page.getByText('Để AI chọn', { exact: true }).count(), 0, 'Không còn "Để AI chọn" trên form');
    await trigger.click();
    await page.getByRole('listbox', { name: 'Chọn thể loại hoặc chủ đề' }).waitFor();
    assert.equal(await page.getByText('Để AI chọn', { exact: true }).count(), 0, 'Không còn "Để AI chọn" trong ô chọn');
    await shots(page, 'StudioGenreRequired', '.genre-picker');
    await page.keyboard.press('Escape');
    await page.locator('#brief-topic').fill('Ếch con đi hội Trung thu');
    assert(await page.locator('button.brief-go').isEnabled(), 'Có sẵn thể loại mặc định thì gửi được');
    // Chủ đề ngoài danh sách: gõ rồi bấm Enter là dùng, không gửi form.
    await trigger.click();
    await page.getByLabel('Tìm hoặc tự nhập chủ đề').fill('Khủng long');
    await page.getByRole('button', { name: 'Dùng chủ đề “Khủng long”' }).waitFor();
    await shots(page, 'StudioCustomGenre', '.genre-picker');
    await page.keyboard.press('Enter');
    assert.equal((await trigger.innerText()).trim(), 'Khủng long', 'Chủ đề tự nhập được đưa vào ô');
    assert(await page.locator('button.brief-go').isEnabled(), 'Chủ đề tự nhập gửi được');
  });

  await smoke('CreateChildConsentPopup', 'Parent', async ({ page, state }) => {
    // Đồng ý của phụ huynh hỏi bằng popup khi bấm "Tạo hồ sơ" ở bước cuối, không còn nằm trên form bước An toàn.
    await page.goto(parent('#children'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Thêm bé', exact: true }).click();
    await page.getByPlaceholder('Ví dụ: Bé Na').fill('Bé Thử');
    await page.getByRole('radio', { name: '7 tuổi', exact: true }).click();
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
    await page.getByRole('heading', { name: /Chủ đề/ }).waitFor();
    assert.equal(await page.getByText('Tôi đã đọc và đồng ý', { exact: false }).count(), 0, 'Bước An toàn không còn ô đồng ý');
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
    await page.getByRole('button', { name: 'Bỏ qua, cài sau', exact: true }).click();
    await page.getByRole('button', { name: 'Tạo hồ sơ', exact: true }).click();
    const dlg = page.getByRole('dialog', { name: 'Đồng ý của phụ huynh' });
    await dlg.waitFor();
    const activate = dlg.getByRole('button', { name: 'Tạo và kích hoạt', exact: true });
    assert(await activate.isDisabled(), 'Chưa tick đồng ý thì chưa kích hoạt được');
    await shots(page, 'CreateChildConsentPopup', '.dlg');
    await dlg.getByRole('button', { name: 'Đóng', exact: true }).click();
    await dlg.waitFor({ state: 'detached' });
    assert.equal(state.createdKid, undefined, 'Đóng popup thì chưa tạo hồ sơ');
    await page.getByRole('button', { name: 'Tạo hồ sơ', exact: true }).click();
    await dlg.getByRole('checkbox').check();
    await activate.click();
    // Tạo xong mở thẳng mã QR của bé, không phải tự vào hồ sơ để tạo.
    await page.getByRole('img', { name: 'Mã QR đăng nhập của Bé Thử', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Cho bé đọc trên máy này', exact: true }).waitFor();
    assert.equal(state.qrMade, 1, 'Chỉ tạo một mã QR');
    await shots(page, 'CreateChildQr', '.children-main');
    assert.equal(state.createdKid?.nickname, 'Bé Thử');
    assert.equal(state.safetyPut?.consentRecorded, true, 'Đồng ý thì lưu cài đặt an toàn kèm đồng ý');
    assert.equal(state.activated, true, 'Đồng ý thì kích hoạt hồ sơ');
  });

  await smoke('KidPicturesFollowNarration', 'Parent', async ({ page }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    const layers = page.locator('.kid-pic-layer');
    await layers.first().waitFor();
    await page.getByRole('button', { name: 'Nghe truyện', exact: true }).click();
    const caption = page.locator('.kid-story-caption p');
    const highlightedWord = caption.locator('.kid-reading-word');
    // Khi giọng kể lật trang, chữ được tô sáng thuộc đoạn của tranh đang hiện.
    await page.locator('.kid-pic-layer.on').and(layers.nth(1)).waitFor({ timeout: 5000 });
    await highlightedWord.filter({ hasText: /^(Thỏ|thấy|cà|rốt)$/ }).waitFor({ timeout: 5000 });
    assert.equal((await caption.textContent()).trim(), 'Thỏ thấy cà rốt.');
    await page.locator('.kid-pic-layer.on').and(layers.nth(2)).waitFor({ timeout: 6000 });
    await highlightedWord.filter({ hasText: /^(Thỏ|chia|cho|bạn)$/ }).waitFor({ timeout: 5000 });
    assert.equal((await caption.textContent()).trim(), part2);
  });

  await smoke('KidAfterNoQuiz', 'Parent', async ({ page }) => {
    // Truyện không có câu đố: popup sau khi đọc chỉ còn 4 trang, không có trang "Câu đố về truyện".
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    const finish = page.getByRole('button', { name: 'Bé đã đọc xong', exact: true });
    for (let i = 0; i < 10 && !(await finish.isVisible()); i++) {
      await page.getByRole('button', { name: 'Trang sau', exact: true }).click(); await page.waitForTimeout(600);
    }
    await finish.click();
    const popup = page.getByRole('dialog', { name: 'Bé đã đọc xong' });
    await popup.getByRole('list', { name: 'Bước 1 trên 4' }).waitFor();
    for (let i = 0; i < 3; i++) await popup.getByRole('button', { name: 'Phần sau', exact: true }).click();
    await popup.getByRole('list', { name: 'Bước 4 trên 4' }).waitFor();
    assert(await popup.getByRole('button', { name: 'Phần sau', exact: true }).isDisabled(), 'Trang tranh thích nhất là trang cuối');
    assert.equal(await popup.getByRole('button', { name: /Làm câu đố/ }).count(), 0, 'Không có nút làm câu đố');
    await shots(page, 'KidAfterNoQuiz', '.kid-finish-dialog');
  }, { noQuiz: true });

  await smoke('KidSummaryQuestions', 'Parent', async ({ page, state, requests }) => {
    state.multiScene = true;
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    // Màn "Câu chuyện đã khép lại" là popup (không tính trang): số trang chỉ gồm tranh.
    await page.getByText('Trang 1/5').waitFor();
    assert.equal(await page.getByRole('switch').count(), 0, 'Không còn công tắc Tự đọc / Nghe đọc');
    await shots(page, 'KidReader-top', 'body');
    const finish = page.getByRole('button', { name: 'Bé đã đọc xong', exact: true });
    for (let i = 0; i < 10 && !(await finish.isVisible()); i++) {
      await page.getByRole('button', { name: 'Trang sau', exact: true }).click(); await page.waitForTimeout(600);
      if (process.env.SMOKE_DEBUG) console.log('  ', await page.locator('.kid-scene-count').textContent());
    }
    await finish.click();
    const popup = page.getByRole('dialog', { name: 'Bé đã đọc xong' });
    // 5 trang, mỗi trang một việc: truyện không có hội thoại thì trang 1 là kể lại cho bố mẹ.
    await popup.getByRole('heading', { name: 'Bé kể lại cho bố mẹ nghe nhé' }).waitFor();
    assert.equal(await popup.getByText('Câu chuyện đã khép lại!').count(), 0, 'Popup không còn tiêu đề và ếch phía trên');
    await popup.getByRole('list', { name: 'Bước 1 trên 5' }).waitFor();
    await shots(page, 'KidFinish-popup', 'body');
    // › sang trang 2: chỗ còn thắc mắc.
    await popup.getByRole('button', { name: 'Phần sau', exact: true }).click();
    await popup.getByRole('list', { name: 'Bước 2 trên 5' }).waitFor();
    assert.equal(state.voiceSent, undefined, 'Bỏ qua thì không gửi gì');
    const grid = page.getByRole('group', { name: 'Chọn tranh bé muốn hỏi bố mẹ' });
    const tiles = grid.getByRole('button');
    await tiles.first().waitFor();
    assert.equal(await tiles.count(), 5, 'Cảnh 1 có 3 tranh, cảnh 2 và 3 mỗi cảnh một ô');
    assert.deepEqual(await tiles.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))), ['Tranh 1', 'Tranh 2', 'Tranh 3', 'Tranh 4', 'Tranh 5'], 'Ô ghi Tranh N liên tục như lúc lật trang');
    await grid.scrollIntoViewIfNeeded();
    await shots(page, 'KidSummaryQuestions-grid', '.kid-finish-dialog');
    // Hỏi về tranh 2 của cảnh 1, có gõ chữ.
    await tiles.nth(1).click();
    await page.getByRole('textbox', { name: 'Câu hỏi của bé' }).fill('Sao thỏ lại ra vườn?');
    await shots(page, 'KidSummaryQuestions-panel', '.kid-finish-dialog');
    await page.locator('.kid-ask-panel').getByRole('button', { name: 'Gửi bố mẹ' }).click();
    await page.getByText('(1/5)').waitFor();
    // Hỏi về cả cảnh 2 (không có tranh riêng), không gõ chữ.
    await tiles.nth(3).click();
    await page.locator('.kid-ask-panel').getByRole('button', { name: 'Gửi bố mẹ' }).click();
    await page.getByText('(2/5)').waitFor();
    const sent = requests.filter((r) => r.path === '/child/reading/sessions/31/summary/questions').map((r) => r.raw ?? '');
    assert.equal(sent.length, 2);
    assert(/name="SceneId"\r?\n\r?\n1\r?\n/.test(sent[0]) && /name="BeatOrder"\r?\n\r?\n2\r?\n/.test(sent[0]) && sent[0].includes('Sao thỏ lại ra vườn?'), 'Câu 1 gửi đúng cảnh, tranh và chữ');
    assert(/name="SceneId"\r?\n\r?\n2\r?\n/.test(sent[1]) && !sent[1].includes('BeatOrder'), 'Câu 2 hỏi cả cảnh, không gửi BeatOrder');
    assert(await tiles.nth(1).isDisabled(), 'Tranh đã hỏi bị khoá');
    await shots(page, 'KidSummaryQuestions-sent', '.kid-finish-dialog');
  });

  await smoke('KidTaleAfterStory', 'Parent', async ({ page, state, requests }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('button', { name: 'Bé đã đọc xong', exact: true }).click({ timeout: 25000 });
    const popup = page.getByRole('dialog', { name: 'Bé đã đọc xong' });
    await popup.getByRole('heading', { name: 'Bé kể lại cho Tale nghe nhé' }).waitFor();
    await popup.getByRole('list', { name: 'Bước 1 trên 5' }).waitFor();
    // Kể lần đầu được một phần: Tale khen, gợi ý đoạn còn thiếu, mời kể tiếp.
    await popup.getByRole('button', { name: 'Bấm để kể' }).click();
    await page.waitForTimeout(1500);
    await popup.getByRole('button', { name: /^Kể xong/ }).click();
    await popup.getByText('Em bắt đầu kể tốt rồi!').waitFor();
    await popup.getByRole('img', { name: '1 trên 3 sao' }).waitFor();
    await shots(page, 'KidTaleAfterStory-started', '.kid-finish-dialog');
    // Kể tiếp: gửi kèm cảnh đã kể, đủ truyện thì ba sao.
    await popup.getByRole('button', { name: 'Kể tiếp' }).click();
    await page.waitForTimeout(1500);
    await popup.getByRole('button', { name: /^Kể xong/ }).click();
    await popup.getByRole('img', { name: '3 trên 3 sao' }).waitFor();
    const retells = requests.filter((r) => r.path.endsWith('/storytelling/retell')).map((r) => r.raw ?? '');
    assert(!retells[0].includes('ToldSceneIds') && /name="ToldSceneIds"\r?\n\r?\n1\r?\n/.test(retells[1]), 'Lần hai gửi kèm cảnh đã kể');
    await shots(page, 'KidTaleAfterStory-great', '.kid-finish-dialog');
    await popup.getByRole('button', { name: 'Gửi bố mẹ nghe' }).click();
    await popup.getByText('Đã gửi cho bố mẹ').waitFor();
    assert(state.voiceSent);
    // Truyện đã hết vẫn hỏi Tale được; muốn hỏi bố mẹ thì mở lưới tranh.
    await popup.getByRole('button', { name: 'Phần sau', exact: true }).click();
    await popup.getByRole('button', { name: 'Bấm để hỏi' }).click();
    await page.waitForTimeout(1500);
    await popup.getByRole('button', { name: /^Hỏi xong/ }).click();
    await popup.getByText('Đèn tắt vì đom đóm đã mệt.').waitFor();
    assert.equal(await popup.getByRole('group', { name: 'Chọn tranh bé muốn hỏi bố mẹ' }).count(), 0);
    await popup.getByRole('button', { name: 'Hỏi bố mẹ' }).click();
    await popup.getByRole('group', { name: 'Chọn tranh bé muốn hỏi bố mẹ' }).waitFor();
    await shots(page, 'KidTaleAfterStory-ask', '.kid-finish-dialog');
  }, { withStorytelling: true, noCue: true, voiceReply: { action: 'PLAY_APPROVED_RESPONSE', responseText: 'Đèn tắt vì đom đóm đã mệt.' },
    launchArgs: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });

  await smoke('KidTaleReplayAfterStory', 'Parent', async ({ page, requests }) => {
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
    await page.getByRole('button', { name: 'Trang sau', exact: true }).click();
    await page.getByRole('button', { name: 'Bé đã đọc xong', exact: true }).click({ timeout: 25000 });
    const popup = page.getByRole('dialog', { name: 'Bé đã đọc xong' });
    await popup.getByRole('button', { name: 'Phần sau', exact: true }).click();
    const before = requests.filter((r) => r.path === '/child/reading/sessions').length;
    await popup.getByRole('button', { name: 'Bấm để hỏi' }).click();
    await page.waitForTimeout(1200);
    await popup.getByRole('button', { name: /^Hỏi xong/ }).click();
    // Kể lại đúng hai đoạn bé xin, ngay trong màn này, không mở lần đọc mới.
    await popup.getByRole('group', { name: 'Đang kể lại đoạn 3' }).waitFor();
    await page.waitForFunction(() => { const a = document.querySelector('.kid-tale-replay audio'); return a && !a.paused; });
    await shots(page, 'KidTaleReplayAfterStory', '.kid-finish-dialog');
    await popup.getByRole('group', { name: 'Đang kể lại đoạn 2' }).waitFor({ timeout: 10000 });
    await page.waitForFunction(() => { const a = document.querySelector('.kid-tale-replay audio'); return a && !a.paused && a.currentTime > 1.2; });
    await popup.locator('.kid-tale-replay').waitFor({ state: 'detached', timeout: 10000 });
    await popup.getByRole('button', { name: 'Hỏi tiếp' }).waitFor();
    assert.equal(requests.filter((r) => r.path === '/child/reading/sessions').length, before);
  }, { withStorytelling: true, noCue: true, voiceReply: { resolvedIntent: 'REPEAT', action: 'REPLAY_SEGMENT', responseText: 'Mình cùng nghe lại đoạn 3 và đoạn 2 nhé.', replayPages: [3, 2] },
    launchArgs: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'],
    storytellingScenes: replayScenes });

  await smoke('CreatorRegister', 'ContentCreator', async ({ page, state }) => {
    await page.addInitScript(() => { localStorage.removeItem('taletale_user_profile'); localStorage.removeItem('taletale_access_token'); localStorage.removeItem('taletale_refresh_token'); });
    await page.goto(`${base}/?auth=creator`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Đăng ký làm nhà sáng tạo nội dung' }).waitFor();
    await page.getByLabel('Họ và tên').fill('Lê Sáng Tác');
    await page.getByLabel('Tên đăng nhập').fill('sangtac');
    await page.getByLabel('Email', { exact: true }).fill('sangtac@example.invalid');
    await page.getByLabel(/Giới thiệu bản thân/).fill('Tôi viết truyện thiếu nhi về thiên nhiên và tình bạn đã 5 năm.');
    await page.getByLabel('Mật khẩu', { exact: true }).fill('Matkhau123');
    await page.getByLabel('Nhập lại mật khẩu').fill('Matkhau123');
    await page.getByRole('checkbox').check();
    await shots(page, 'CreatorRegister', '.login-card');
    await page.getByRole('button', { name: 'Nộp đơn' }).click();
    await page.getByLabel('Mã xác thực trong email').waitFor();
    assert.equal(state.registered?.username, 'sangtac');
    assert.equal(state.registered?.introduction, 'Tôi viết truyện thiếu nhi về thiên nhiên và tình bạn đã 5 năm.');
  });

  await smoke('CreatorApplicant', 'ContentCreator', async ({ page, state, requests }) => {
    state.user.status = 'AwaitingApproval';
    await page.addInitScript(() => { const u = JSON.parse(localStorage.getItem('taletale_user_profile')); localStorage.setItem('taletale_user_profile', JSON.stringify({ ...u, status: 'AwaitingApproval' })); });
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Đơn chưa được duyệt' }).waitFor();
    await page.getByText('Giới thiệu còn quá chung, hãy nêu rõ truyện đã viết.').waitFor();
    await shots(page, 'CreatorApplicant-rejected', '.login-card');
    await page.getByRole('button', { name: 'Nộp lại đơn' }).click();
    const dialog = page.getByRole('dialog', { name: 'Nộp lại đơn' });
    await dialog.getByRole('textbox').first().fill('Tôi đã viết 12 truyện tranh thiếu nhi về rừng xanh, đăng trên báo Nhi Đồng.');
    await dialog.getByRole('button', { name: 'Gửi' }).click();
    await page.getByRole('heading', { name: 'Đơn của bạn đang chờ duyệt' }).waitFor();
    assert.match(state.resubmitted?.introduction ?? '', /12 truyện/);
    await shots(page, 'CreatorApplicant-pending', '.login-card');
    assert.deepEqual(requests.filter((r) => r.path.startsWith('/creator/')).map((r) => r.path), [], 'Người chờ duyệt không được gọi API Creator');
  });

  await smoke('AdminCreators', 'Administrator', async ({ page, state }) => {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    const users = page.getByRole('group', { name: 'Người dùng', exact: true });
    const toggle = users.getByRole('button', { name: 'Người dùng', exact: true });
    await toggle.waitFor();
    if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
    await users.getByRole('button', { name: /^Nhà sáng tạo nội dung(?:\s|$)/ }).click();
    await page.getByLabel('2 đơn chờ duyệt').waitFor();
    await page.getByText('Lê Sáng Tác', { exact: true }).waitFor();
    await shots(page, 'AdminCreators-apps', 'table');
    // Đơn của người chưa xác thực email: không có nút Duyệt.
    await page.getByRole('button', { name: 'Xem đơn của Trần Chưa Xác Thực' }).click();
    await page.getByText('Nhà sáng tạo chưa xác thực email nên chưa duyệt được đơn.').waitFor();
    assert.equal(await page.getByRole('dialog').getByRole('button', { name: 'Duyệt', exact: true }).count(), 0);
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng' }).click();
    await page.getByRole('button', { name: 'Xem đơn của Lê Sáng Tác' }).click();
    await shots(page, 'AdminCreators-dialog', '.st-dlg');
    await page.getByRole('dialog').getByRole('button', { name: 'Duyệt', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.getByLabel('1 đơn chờ duyệt').waitFor();
    assert.equal(state.approvedApp, 1, 'Phải gọi API duyệt đơn 1');
    await page.getByRole('tab', { name: 'Tài khoản', exact: true }).click();
    await page.getByText('Nguyễn Creator', { exact: true }).waitFor();
    await shots(page, 'AdminCreators-accounts', 'table');
    await page.getByRole('row', { name: /Nguyễn Creator/ }).getByRole('button', { name: 'Vô hiệu hoá' }).click();
    await page.getByRole('dialog').getByRole('textbox').fill('Đăng nội dung sai quy định');
    await page.getByRole('dialog').getByRole('button', { name: 'Vô hiệu hoá' }).click();
    const confirm = page.getByRole('button', { name: 'Xác nhận', exact: true });
    if (await confirm.isVisible().catch(() => false)) await confirm.click();
    await page.getByRole('row', { name: /Nguyễn Creator/ }).getByRole('button', { name: 'Kích hoạt lại' }).waitFor();
    assert.deepEqual(state.deactivated, { id: 21, reason: 'Đăng nội dung sai quy định' });
  }, { creatorAdminAccess: true });

  await smoke('KidPracticeReflection', 'Parent', async ({ page, state, requests }) => {
    state.multiScene = true; state.withPractice = true;
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    // Trang luyện đọc to là trang cuối: "Bé đã đọc xong" chỉ hiện ở đó, không hiện ở trang cuối truyện.
    const practice = page.getByRole('heading', { name: 'Luyện đọc to' });
    const finish = page.getByRole('button', { name: 'Bé đã đọc xong', exact: true });
    for (let i = 0; i < 10 && !(await practice.isVisible()); i++) {
      assert(!(await finish.isVisible()), 'Chưa tới trang luyện thì chưa hiện "Bé đã đọc xong"');
      await page.getByRole('button', { name: 'Trang sau', exact: true }).click(); await page.waitForTimeout(600);
    }
    await page.getByText('Trang 6/6').waitFor();
    await page.getByRole('button', { name: 'Nghe mẫu' }).waitFor();
    await page.getByRole('button', { name: 'Đọc to' }).waitFor();
    await shots(page, 'KidPractice', '.kid-practice');
    assert(!requests.some((r) => r.path.endsWith('/progress') && r.body?.page > 3), 'Không lưu vị trí đọc với trang luyện');
    await finish.click();
    // Popup 5 trang: kể lại → thắc mắc → mức thích → tranh thích nhất → câu đố.
    const card = page.getByRole('dialog', { name: 'Bé đã đọc xong' });
    await card.getByRole('list', { name: 'Bước 1 trên 5' }).waitFor();
    for (let i = 0; i < 2; i++) await card.getByRole('button', { name: 'Phần sau', exact: true }).click();
    await card.getByRole('heading', { name: 'Bé thấy truyện này thế nào?' }).waitFor();
    assert.equal(state.feeling, undefined, 'Lật trang thì không gửi gì');
    // Chạm một lần là lưu và tự sang trang sau.
    await card.getByRole('button', { name: 'Thích', exact: true }).click();
    await card.getByRole('heading', { name: 'Tranh bé thích nhất' }).waitFor();
    assert.deepEqual(state.feeling, { feeling: 'Like' });
    await shots(page, 'KidReflection-favorite', '.kid-finish-dialog');
    await card.getByRole('group', { name: 'Chọn tranh bé thích nhất' }).getByRole('button', { name: 'Tranh 4' }).click();
    await card.getByRole('button', { name: 'Làm câu đố về truyện' }).waitFor();
    assert.deepEqual(state.favorite, { sceneId: 2 });
    assert(!requests.some((r) => /reflection\/(emotions|note)$/.test(r.path)), 'Không còn hỏi cảm xúc và lời nhắn');
    await shots(page, 'KidReflection-done', '.kid-finish-dialog');
  });

  await smoke('ModeratorRoadmap', 'Moderator', async ({ page, state }) => {
    await page.goto(base, { waitUntil: 'domcontentloaded' });
    await nav(page, 'Lộ trình mẫu');
    await page.getByRole('button', { name: 'Tạo lộ trình mới', exact: true }).first().click();
    // Bước 1: thông tin chung. Thiếu tên / chủ đề thì nút Lưu nháp bị khoá và nói rõ thiếu gì.
    await page.getByText('Còn thiếu: tên lộ trình, chủ đề, lĩnh vực kỹ năng, kỹ năng mục tiêu', { exact: true }).waitFor();
    assert(await page.getByRole('button', { name: 'Lưu nháp', exact: true }).isDisabled());
    await page.getByPlaceholder('Ví dụ: Khám phá thiên nhiên cho bé 6–8 tuổi').fill('Khám phá rừng xanh');
    await page.getByRole('button', { name: 'Chủ đề', exact: true }).click();
    await page.getByRole('option', { name: 'Thiên nhiên' }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('combobox', { name: 'Tuổi mục tiêu' }).selectOption('6');
    await page.getByRole('combobox', { name: 'Lĩnh vực kỹ năng' }).selectOption(roadmapDomain.code);
    await page.getByRole('checkbox', { name: roadmapSkill.name }).check();
    // Số ngày theo Backend là 1–30: chọn mức ngoài các nút bằng ô "Khác", rồi quay lại nút 5 ngày.
    await page.getByRole('combobox', { name: 'Số ngày khác' }).selectOption({ label: '10 ngày' });
    assert.equal(await page.getByRole('radio', { checked: true }).count(), 1, 'Chỉ còn nút độ tuổi được chọn khi dùng ô Khác');
    await page.getByRole('radio', { name: '5 ngày', exact: true }).click();
    // Bước 2: chọn 2 truyện trong popup rồi đổi thứ tự.
    await page.getByRole('button', { name: 'Thêm truyện', exact: true }).click();
    const picker = page.getByRole('dialog', { name: 'Chọn truyện (6–8 tuổi)' });
    // Ô tìm trong popup phải gọn (từng bị phình cao vì mượn CSS .lsearch của Thư viện).
    const searchBox = await picker.locator('.rt-search').boundingBox();
    assert(searchBox && searchBox.height < 70, `Ô tìm kiếm cao bất thường: ${searchBox?.height}px`);
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
    await picker.getByRole('button', { name: /Ếch con khám phá/ }).waitFor();
    await page.screenshot({ path: new URL('ModeratorRoadmap-picker.png', output).pathname.replace(/^\/(\w:)/, '$1') });
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));
    await picker.getByRole('button', { name: /Ếch con khám phá/ }).click();
    await picker.getByRole('button', { name: /Truyện thứ hai/ }).click();
    await picker.getByText('Đã chọn 2 truyện', { exact: true }).waitFor();
    // Ảnh bìa của truyện cộng đồng lấy từ /Story/community khi GET /Story/{id} không có.
    const communityCover = picker.locator('.rt-pick-item', { hasText: 'Truyện thứ hai' }).locator('.rt-pick-cover');
    await page.waitForFunction((el) => el && getComputedStyle(el).backgroundImage.includes('svg'), await communityCover.elementHandle(), { timeout: 5000 });
    await picker.getByRole('button', { name: 'Xong', exact: true }).click();
    await page.getByRole('button', { name: 'Lên', exact: true }).nth(1).click();
    await page.getByRole('combobox', { name: 'Số ngày đọc truyện 1' }).selectOption({ label: '20 ngày' });
    await page.screenshot({ path: new URL('ModeratorRoadmap-edit.png', output).pathname.replace(/^\/(\w:)/, '$1'), fullPage: true });
    await page.getByRole('button', { name: 'Lưu nháp', exact: true }).click();
    await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).waitFor();
    assert.deepEqual(state.rtCreated, { name: 'Khám phá rừng xanh', description: null, ageBand: '6-8', categoryIds: [1], readingLevelMin: 1, readingLevelMax: 3, defaultDaysPerStory: 5, targetAge: 6, domain: roadmapDomain.code, skillCodes: [roadmapSkill.code], outcomeGoal: null });
    assert.deepEqual(state.rtItems, [{ storyId: 9, days: 20 }, { storyId: 7, days: null }], 'Lưu đúng thứ tự và số ngày riêng (tới 30 ngày)');
    // Bước 3: lưu xong thì nút Lưu nháp ẩn, gửi duyệt được.
    assert.equal(await page.getByRole('button', { name: 'Lưu nháp', exact: true }).count(), 0);
    await page.getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
    // Gửi xong thì chuyển sang nhóm "Chờ duyệt" và mở lại đúng bộ vừa gửi.
    await page.locator('.rt-head').getByText('Đang chờ duyệt', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Quay lại danh sách', exact: true }).click();
    await page.getByRole('tab', { name: 'Chờ duyệt', selected: true }).waitFor();
    assert(state.rtSubmitted, 'Phải gọi API gửi duyệt');
  });

  // Giờ ngủ / hết giờ: màn chặn phủ lên sảnh của bé, có đếm ngược và nút về với bố mẹ.
  await smoke('KidTimeBlocked', 'Parent', async ({ page, state }) => {
    state.readingTime = timeStatus('Bedtime', { nextAllowedAt: inFuture(2 * 3600_000 + 5 * 60_000) });
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    const dialog = page.getByRole('alertdialog', { name: 'Đến giờ đi ngủ rồi' });
    await dialog.waitFor();
    await dialog.getByText('Chúc bé ngủ ngon! Mai mình đọc tiếp nhé.', { exact: true }).waitFor();
    assert.match(await dialog.getByRole('timer').innerText(), /2 giờ/, 'Phải đếm ngược tới lúc được đọc lại');
    await dialog.getByRole('button', { name: 'Về với bố mẹ', exact: true }).waitFor();
    await shots(page, 'KidTimeBlocked', '.kid-rest');
  });

  // Nghỉ mắt giữa lúc đang đọc: màn nghỉ phủ lên truyện, hết giờ nghỉ thì tự hỏi lại signal và mở lại truyện.
  await smoke('KidBreakInReader', 'Parent', async ({ page, state }) => {
    state.signalTime = timeStatus('Break', { breakUntil: inFuture(6000), breakActivity: 'Water' });
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Đọc ngay', exact: true }).click();
    const dialog = page.getByRole('alertdialog', { name: 'Nghỉ một chút nhé' });
    await dialog.waitFor();
    await dialog.getByText('Bé uống một ngụm nước nhé!', { exact: true }).waitFor();
    // Đang nghỉ trong truyện vẫn có lối về với bố mẹ.
    await dialog.getByRole('button', { name: 'Về với bố mẹ', exact: true }).waitFor();
    await shots(page, 'KidBreakInReader', '.kid-rest');
    state.signalTime = timeStatus('Allowed');
    await dialog.waitFor({ state: 'detached', timeout: 20000 });
  });

  // Thói quen đọc: thẻ chuỗi ngày / tiến độ tuần, lời nhắc đến giờ (tự hẹn giờ trong app) và dải cảnh báo sắp hết giờ.
  await smoke('KidHabit', 'Parent', async ({ page, state }) => {
    state.readingTime = timeStatus('EndingSoon', { endReason: 'Window', endsAt: inFuture(4 * 60_000) });
    state.habit = { enabled: true, streakDays: 2, daysReadThisWeek: 1, weeklyGoalDays: 3, goalMetThisWeek: false,
      reminders: [{ at: inFuture(2000), message: 'Đến giờ đọc truyện rồi, bé vào đọc nhé!' }], quietPeriods: [] };
    await page.goto(`${base}/?kid=fixture`, { waitUntil: 'domcontentloaded' });
    const habit = page.getByRole('region', { name: 'Thói quen đọc của bé' });
    await habit.getByText('2 ngày', { exact: true }).waitFor();
    await habit.getByText('1 / 3 ngày', { exact: true }).waitFor();
    await page.getByText(/Sắp hết giờ đọc rồi, còn khoảng \d+ phút nhé!/).waitFor();
    await page.getByText('Đến giờ đọc truyện rồi, bé vào đọc nhé!', { exact: true }).waitFor();
    await shots(page, 'KidHabit', '.kid-habit');
    await page.getByRole('button', { name: 'Đóng lời nhắc', exact: true }).click();
    assert.equal(await page.getByText('Đến giờ đọc truyện rồi, bé vào đọc nhé!', { exact: true }).count(), 0, 'Đóng rồi thì lời nhắc biến mất');
  });

  // EP-07: phụ huynh đặt hội thoại, cách bé nói (kể cả Rảnh tay có xác nhận), trước giờ ngủ và đặt lại lựa chọn của bé.
  await smoke('ParentStorytellingSettings', 'Parent', async ({ page, requests }) => {
    await page.goto(parent('#children'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'An toàn', exact: true }).click();
    const put = () => requests.filter((r) => r.path === '/SafetyPolicy/10' && r.method === 'PUT');
    const section = page.locator('#s-story');
    await section.scrollIntoViewIfNeeded();
    await section.getByText('Bé đang chọn: tốc độ kể 0,85x, đang tắt hội thoại.').waitFor();

    await section.getByRole('switch', { name: 'Chế độ trước giờ ngủ' }).click();
    await page.getByRole('status').filter({ hasText: 'Đã lưu' }).waitFor();
    assert.equal(put().at(-1)?.body.storytellingBedtimeMode, true);
    assert.equal(put().at(-1)?.body.storytellingConversationEnabled, true);
    assert.equal(put().at(-1)?.body.resetChildStorytellingPreferences, undefined);

    const mode = section.getByRole('combobox', { name: 'Bé nói với người kể bằng cách nào' });
    const saves = put().length;
    await mode.selectOption('HandsFree');
    await page.getByRole('button', { name: 'Huỷ', exact: true }).or(page.getByRole('button', { name: 'Hủy', exact: true })).click();
    assert.equal(await mode.inputValue(), 'WindowAndPushToTalk', 'Huỷ xác nhận thì giữ cách cũ');
    await page.waitForTimeout(900);
    assert.equal(put().length, saves);
    await mode.selectOption('HandsFree');
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.waitForResponse((r) => r.url().includes('/SafetyPolicy/10') && r.request().method() === 'PUT');
    assert.equal(put().at(-1)?.body.storytellingVoiceInputMode, 'HandsFree');

    await section.getByRole('button', { name: 'Đặt lại', exact: true }).click();
    await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await page.waitForResponse((r) => r.url().includes('/SafetyPolicy/10') && r.request().method() === 'PUT');
    assert.equal(put().at(-1)?.body.resetChildStorytellingPreferences, true);
    assert.equal(await section.getByText(/Bé đang chọn/).count(), 0, 'Đặt lại xong không còn lựa chọn của bé');
    await shots(page, 'ParentStorytellingSettings', '#s-story');
  }, { aiSafetyPolicy: {
    id: 1, childProfileId: 10, maxStoryLength: 2000, requiredApprovalMode: 'AlwaysManual',
    parentalGateEnabled: true, consentRecorded: true, consentRecordedAt: now, consentOutdated: false,
    voiceAnswersEnabled: true, effectiveVoiceAnswersEnabled: true, voiceConsentAt: now,
    aiIntentUnderstandingEnabled: false, effectiveAiIntentUnderstandingEnabled: false, categories: [],
    storytellingConversationEnabled: true, storytellingVoiceInputMode: 'WindowAndPushToTalk', storytellingBedtimeMode: false,
    childStorytellingPlaybackRate: 0.85, childStorytellingConversationMuted: true,
  } });

  await smoke('ParentStorytellingAiConsent', 'Parent', async ({ page, requests }) => {
    await page.goto(parent('#children'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'An toàn', exact: true }).click();
    const label = 'Cho phép AI giúp hiểu câu hỏi của bé';
    const toggle = page.getByRole('switch', { name: label });
    const dialog = page.getByRole('dialog', { name: label });
    const put = () => requests.filter((r) => r.path === '/SafetyPolicy/10' && r.method === 'PUT');
    await page.locator('#s-feature').scrollIntoViewIfNeeded();
    await toggle.waitFor();
    assert.equal(await toggle.isEnabled(), true, 'AI phải cho phép chủ hồ sơ bật sau khi đã đồng ý giọng nói');
    await toggle.click();
    await dialog.getByText(/Google Vertex AI/).waitFor();
    await dialog.getByText(/2 lượt/).waitFor();
    await dialog.getByRole('button', { name: 'Hủy' }).click();
    assert.equal(await toggle.getAttribute('aria-checked'), 'false');
    assert.equal(put().length, 0);

    await toggle.click();
    await dialog.getByRole('button', { name: 'Đồng ý và bật' }).click();
    await page.getByRole('status').filter({ hasText: 'Đã lưu' }).waitFor();
    assert.equal(put().at(-1)?.body.aiIntentUnderstandingEnabled, true);
    assert.equal(put().at(-1)?.body.aiIntentConsentAccepted, true);
    assert.equal(await toggle.getAttribute('aria-checked'), 'true');

    const disabled = page.waitForResponse((response) =>
      response.url().includes('/SafetyPolicy/10') && response.request().method() === 'PUT');
    await toggle.click();
    await disabled;
    assert.equal(put().at(-1)?.body.aiIntentUnderstandingEnabled, false);
    assert.equal(put().at(-1)?.body.aiIntentConsentAccepted, false);
  }, { aiSafetyPolicy: {
    id: 1, childProfileId: 10, maxStoryLength: 2000, requiredApprovalMode: 'AlwaysManual',
    parentalGateEnabled: true, consentRecorded: true, consentRecordedAt: now, consentOutdated: false,
    voiceAnswersEnabled: true, effectiveVoiceAnswersEnabled: true, voiceConsentAt: now,
    aiIntentUnderstandingEnabled: false, effectiveAiIntentUnderstandingEnabled: false, categories: [],
  } });

  // Tab "Thời gian & thói quen" của hồ sơ bé: hiện gợi ý theo tuổi khi chưa lưu, sửa rồi PUT đủ mọi trường, hiện tiến độ sau khi lưu.
  await smoke('ParentTimeHabits', 'Parent', async ({ page, state, requests }) => {
    await page.goto(parent('#children'), { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Thời gian & thói quen', exact: true }).click();
    await page.getByText('Gợi ý theo độ tuổi của Bé Sen', { exact: false }).waitFor();
    assert.equal(await page.locator('.th-win-row').count(), 3, 'Gợi ý có 3 khung giờ: 1 ngày thường, 2 cuối tuần');
    await page.getByRole('switch', { name: 'Bật thói quen đọc', exact: true }).click();
    await page.getByRole('radio', { name: '4 ngày', exact: true }).click();
    await page.getByRole('button', { name: 'Lưu thời gian & thói quen', exact: true }).click();
    await page.getByRole('button', { name: 'Đã lưu', exact: true }).waitFor();
    const put = requests.find((r) => r.path === '/ReadingSchedule/10' && r.method === 'PUT');
    assert(put, 'Phải gọi PUT /ReadingSchedule/10');
    assert.equal(put.body.habitEnabled, true);
    assert.equal(put.body.weeklyGoalDays, 4);
    assert.equal(put.body.readingReminderWeekday, '19:00', 'PUT phải gửi đủ giờ nhắc đã điền sẵn');
    assert.equal(put.body.windows.length, 3);
    assert.equal(state.readingSchedule.habit.daysReadThisWeek, 1);
    await page.getByText('Chuỗi ngày đọc', { exact: true }).waitFor();
    await page.getByText('1 / 4 ngày', { exact: true }).waitFor();
    await page.getByText('Còn 3 ngày', { exact: true }).waitFor();
    assert.equal(await page.getByText('Gợi ý theo độ tuổi', { exact: false }).count(), 0, 'Đã lưu thì hết banner gợi ý');
    await shots(page, 'ParentTimeHabits', '.time-habits');
  });

  await writeFile(new URL('results.json', output), JSON.stringify(results, null, 2));
  const failed = results.filter((r) => r.status === 'failed').length;
  console.log(`\n${results.length - failed}/${results.length} trường hợp qua.`);
} finally {
  await browser.close();
}
