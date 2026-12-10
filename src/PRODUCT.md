# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

(Sibling Flutter app `AI_Storytelling_Mobile` ships the same kid and parent surfaces; kid-facing redesigns must land on both.)

## Users

- **Children 6–10** read and listen to stories in kid mode (web "Vào trang bé" or the mobile app), alone or beside a parent. Short attention, touch first, early readers: the frog narrator reads everything aloud.
- **Parents** set up child profiles, create family stories, review reading results and what the child did in each interaction.
- **Creators, Moderators, Staff** author, review and run the platform (not the audience of kid surfaces).

## Product Purpose

Taletale is a Vietnamese AI-assisted storytelling platform: stories are generated or written, safety-reviewed, then read to children with narration. While listening, the story pauses at scene ends for short interactions (27 types by age 6–10: checkpoint, true/false, who said it, picture search, event ordering, cause–effect, character trial, what-if, relationship map, read aloud…) that build comprehension, inference and creativity. Success: the child stays in the story and wants the next interaction; parents see what the child thought.

## Positioning

Interactions are woven into the child's own story and narrated by the frog companion, not a separate quiz bank; every interaction is born from the scene the child just heard.

## Operating Context

- Interaction data comes only from the backend API (`ReadingInteraction`, listening attempt/steps/practice/free-answer endpoints). Backend, API and database must not be changed by frontend work.
- Interactions open at the end of a scene and return to narration; the child may skip ("Để sau"), replay the scene, or close.
- Parent-only voice permission gates microphone steps.

## Capabilities and Constraints

- No mock, seed or local fallback data in the app; images use the safe default image when missing.
- Feedback never tells a child "sai": a not-yet answer gets a frog hint and another try.
- Respect reduced motion; all UI text in Vietnamese.
- Decided 2026-12-04 for the kid interaction redesign: game layer per interaction turn (each interaction feels like a small game level), no story-wide meta-game, no lives/hearts.

## Brand Commitments

- Name Taletale; lotus-pond world with the frog mascot (`Frog` moods idle/happy/think); some yellow/gold in every design.
- Fonts Baloo 2 (display), Nunito (UI), Andika (story text); colors only from design tokens.

## Product Principles

1. The child is a player inside the story, never a test-taker.
2. Every attempt is progress: hints and retries, never failure states.
3. The frog speaks first; text supports, it never carries the task alone.
4. Parents see the child's own words and choices, not scores.

## Accessibility & Inclusion

Pre- and early readers: every prompt is narrated, controls are large touch targets, motion respects `prefers-reduced-motion` / platform disable-animations.
