import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, Keyboard, Platform, StyleSheet, View } from 'react-native';
import { renderRouter, screen } from 'expo-router/testing-library';
import TabLayout from '@/app/(tabs)/_layout';
import { colors } from '@/constants/theme';
import { BrandSignature } from '../BrandMark';
let mockAppearance: 'light' | 'dark' = 'light';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'reader' } }) }));
jest.mock('@/contexts/CaptureContext', () => ({ useCaptures: () => ({ captures: [], save: jest.fn() }) }));
jest.mock('@/lib/mobile-api', () => ({ MobileAPI: { collections: jest.fn(async () => []), counts: jest.fn(async () => null) } }));
jest.mock('@/contexts/PreferencesContext', () => ({ usePreferences: () => ({ appearance: mockAppearance }) }));
beforeEach(() => { jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true); });
afterEach(() => jest.restoreAllMocks());

it.each(['light', 'dark'] as const)('%s floating navigation keeps visible focus and drawer labels cap at 1.3x', mode => {
  mockAppearance = mode;
  renderRouter({ '(tabs)/_layout': TabLayout, '(tabs)/index': () => null, '(tabs)/capture': () => null, '(tabs)/library': () => null, '(tabs)/profile': () => null, '(tabs)/explore': () => null }, { initialUrl: '/library' });
  const trigger = screen.getByRole('button', { name: 'Open navigation' });
  expect(StyleSheet.flatten(trigger.props.style).width).toBeGreaterThanOrEqual(44);
  expect(StyleSheet.flatten(trigger.props.style).height).toBeGreaterThanOrEqual(44);
  fireEvent(trigger, 'focus');
  expect(screen.UNSAFE_getAllByType(View).some(node => {
    const style = StyleSheet.flatten(node.props.style);
    return style?.outlineColor === colors[mode].focus && style?.outlineWidth === 2;
  })).toBe(true);
  fireEvent.press(trigger);
  for (const name of ['Home', 'Save a link', 'All saves']) {
    expect(screen.getByText(name).props.maxFontSizeMultiplier).toBe(1.3);
    const target = screen.getByRole('button', { name });
    fireEvent(target, 'focus');
    expect(StyleSheet.flatten(target.props.style).outlineColor).toBe(colors[mode].focus);
    expect(StyleSheet.flatten(target.props.style).outlineWidth).toBe(2);
  }
});

it.each(['light', 'dark'] as const)('%s signature has no plate behind it, and its name is never cut', mode => {
  mockAppearance = mode;
  const view = render(<BrandSignature />);
  const brand = StyleSheet.flatten(view.UNSAFE_getByType(BrandSignature).findAllByType(View)[0].props.style);
  expect(brand.backgroundColor).toBeUndefined();
  const name = view.getByText('Cosmic Dolphin');
  expect(StyleSheet.flatten(name.props.style).color).toBe(colors[mode].fg);
  expect(name.props.maxFontSizeMultiplier).toBe(1.3);
});

it('leaves the screen while an Android keyboard is up, so it never covers the field being typed in', () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const listeners = jest.spyOn(Keyboard, 'addListener');
  renderRouter({ '(tabs)/_layout': TabLayout, '(tabs)/index': () => null, '(tabs)/capture': () => null, '(tabs)/library': () => null, '(tabs)/profile': () => null, '(tabs)/explore': () => null }, { initialUrl: '/library' });
  const say = (name: string) => listeners.mock.calls.filter(([event]) => event === name).forEach(([, listener]) => act(() => listener({} as never)));
  say('keyboardDidShow');
  expect(screen.queryByRole('button', { name: 'Open navigation' })).toBeNull();
  say('keyboardDidHide');
  expect(screen.getByRole('button', { name: 'Open navigation' })).toBeTruthy();
});
