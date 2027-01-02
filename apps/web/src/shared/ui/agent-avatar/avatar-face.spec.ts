import { EXPRESSION_BY_ID } from 'bloub-react';
import { describe, expect, it } from 'vitest';

import { WindowActivity } from '../../lib';

import {
  avatarFace,
  avatarFps,
  AvatarMood,
  AvatarMotion,
  isAvatarMoving,
  nextHoverFace,
  nextWorkingExpression,
} from './avatar-face';

describe('avatarFace', () => {
  const calm = {
    motion: AvatarMotion.Lively,
    mood: AvatarMood.Idle,
    resting: 'fier',
    workingExpression: null,
    hoverFace: null,
  };
  const hoverFace = { state: 'wink', expression: 'fier' } as const;

  it('keeps the chosen face at rest', () => {
    expect(avatarFace(calm)).toEqual({ state: 'idle', expression: 'fier' });
  });

  it('has a known face of its own for every other mood', () => {
    const faces = Object.values(AvatarMood)
      .filter((mood) => mood !== AvatarMood.Idle)
      .map((mood) => avatarFace({ ...calm, mood }).expression);
    expect(new Set(faces).size).toBe(faces.length);
    for (const face of faces) expect(EXPRESSION_BY_ID.has(face)).toBe(true);
  });

  it('changes under the pointer only at rest', () => {
    expect(avatarFace({ ...calm, hoverFace })).toEqual(hoverFace);
    expect(
      avatarFace({ ...calm, hoverFace, mood: AvatarMood.Failed }).expression,
    ).toBe('triste');
  });

  it('keeps the face that the owner is choosing under the pointer', () => {
    const motion = AvatarMotion.Always;
    expect(avatarFace({ ...calm, hoverFace, motion }).expression).toBe('fier');
    expect(avatarFace({ ...calm, hoverFace, motion }).state).toBe('idle');
  });

  it('goes through faces only while the agent works', () => {
    const changing = { ...calm, workingExpression: 'hilare' as const };
    expect(
      avatarFace({ ...changing, mood: AvatarMood.Working }).expression,
    ).toBe('hilare');
    expect(avatarFace(changing).expression).toBe('fier');
  });
});

it('never repeats a face', () => {
  let hover = nextHoverFace('curieux', null);
  let working = nextWorkingExpression(null);
  for (let step = 0; step < 100; step++) {
    const nextHover = nextHoverFace('curieux', hover);
    const nextWorking = nextWorkingExpression(working);
    expect(nextHover).not.toEqual(hover);
    expect(nextHover).not.toEqual({ state: 'idle', expression: 'curieux' });
    expect(nextWorking).not.toBe(working);
    hover = nextHover;
    working = nextWorking;
  }
});

describe('isAvatarMoving', () => {
  const working = {
    motion: AvatarMotion.Lively,
    mood: AvatarMood.Working,
    activity: WindowActivity.Focused,
    isOnScreen: true,
    isHovered: false,
  } as const;
  const idle = { ...working, mood: AvatarMood.Idle } as const;
  const always = { ...idle, motion: AvatarMotion.Always } as const;

  it('moves a working agent, and others only under the pointer', () => {
    expect(isAvatarMoving(working)).toBe(true);
    for (const mood of Object.values(AvatarMood)) {
      if (mood === AvatarMood.Working) continue;
      expect(isAvatarMoving({ ...idle, mood })).toBe(false);
      expect(isAvatarMoving({ ...idle, mood, isHovered: true })).toBe(true);
    }
  });

  it('stops out of sight, even under the pointer', () => {
    for (const unseen of [
      { isOnScreen: false },
      { activity: WindowActivity.Resting },
    ]) {
      for (const isHovered of [false, true])
        for (const avatar of [working, idle, always])
          expect(isAvatarMoving({ ...avatar, ...unseen, isHovered })).toBe(
            false,
          );
    }
  });

  it('moves for no reason only in the window in use', () => {
    const activity = WindowActivity.Hovered;
    expect(isAvatarMoving(always)).toBe(true);
    expect(isAvatarMoving({ ...always, activity })).toBe(false);
    expect(isAvatarMoving({ ...working, activity })).toBe(true);
  });

  it('never moves a still picture', () => {
    const motion = AvatarMotion.Still;
    expect(isAvatarMoving({ ...working, motion, isHovered: true })).toBe(false);
  });
});

it('draws fewer frames only of agents that work on their own', () => {
  const working = {
    motion: AvatarMotion.Lively,
    mood: AvatarMood.Working,
    isHovered: false,
  } as const;
  expect(avatarFps(working)).toBe(30);
  expect(avatarFps({ ...working, isHovered: true })).toBe(60);
  expect(avatarFps({ ...working, motion: AvatarMotion.Always })).toBe(60);
});
