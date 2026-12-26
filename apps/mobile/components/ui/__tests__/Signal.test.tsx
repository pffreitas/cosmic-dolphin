import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { AccessibilityInfo, Modal, StyleSheet, View } from 'react-native';
import { Button, Chip, Segments, PageHeading, Notice, Sheet, layout } from '../Signal';
import { BrandSignature } from '@/components/BrandMark';
import { renderRouter, screen } from 'expo-router/testing-library';
import TabLayout from '@/app/(tabs)/_layout';
import { TopBarAction } from '@/components/TopBar';
import { colors, webColors } from '@/constants/theme';
let mockAppearance: 'light' | 'dark' = 'light';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'reader' } }) }));
jest.mock('@/contexts/CaptureContext', () => ({ useCaptures: () => ({ captures: [], save: jest.fn() }) }));
jest.mock('@/lib/mobile-api', () => ({ MobileAPI: { collections: jest.fn(async () => []), counts: jest.fn(async () => null) } }));
jest.mock('@/contexts/PreferencesContext', () => ({ usePreferences: () => ({ appearance: mockAppearance }) }));
beforeEach(() => { jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true); });
afterEach(() => jest.restoreAllMocks());

it.each(['light', 'dark'] as const)('%s Later choice exposes trailing time and wraps within a growing touch target', mode => {
  mockAppearance = mode;
  const press = jest.fn();
  const view = render(<Button title="This weekend" detail="Saturday, 9 am" onPress={press} />);
  const button = view.getByRole('button', { name: 'This weekend, Saturday, 9 am' });
  expect(view.getByText('Saturday, 9 am')).toBeTruthy();
  fireEvent.press(button);
  expect(press).toHaveBeenCalledTimes(1);
  const style = StyleSheet.flatten(button.props.style);
  expect(style.minHeight).toBeGreaterThanOrEqual(44);
  expect(style.height).toBeUndefined();
  expect(style.flexWrap).toBe('wrap');
  for (const label of ['This weekend', 'Saturday, 9 am']) {
    const text = view.getByText(label);
    expect(text.props.maxFontSizeMultiplier).toBe(1.3);
    expect(text.props.numberOfLines).toBeUndefined();
    expect(StyleSheet.flatten(text.props.style).flexShrink).toBe(1);
  }
});

it.each(['light', 'dark'] as const)('%s keyboard focus is visible without changing control geometry', mode => {
  mockAppearance = mode;
  const view = render(<Button title="Later" primary onPress={() => {}} />);
  const button = view.getByRole('button', { name: 'Later' });
  fireEvent(button, 'focus');
  const focused = StyleSheet.flatten(button.props.style);
  expect(focused.outlineColor).toBe(colors[mode].focus);
  expect(focused.outlineWidth).toBe(2);
  expect(focused.outlineOffset).toBe(2);
  fireEvent(button, 'blur');
  expect(StyleSheet.flatten(button.props.style).outlineWidth).toBe(0);
});

it.each(['light', 'dark'] as const)('%s caps control labels while content and rows can grow and wrap', mode => {
  mockAppearance = mode;
  const view = render(<>
    <PageHeading title="A long content heading" subtitle="Uncapped content" />
    <Chip label="Unread saves" selected={false} onPress={() => {}} />
    <Segments options={[{ label: 'For you', value: 'for_you' }, { label: 'Following', value: 'following' }]} value="for_you" onChange={() => {}} />
    <Notice message="A long status that grows with your text" action="Retry" onAction={() => {}} />
  </>);
  for (const label of ['Unread saves', 'For you', 'Following']) {
    expect(view.getByText(label).props.maxFontSizeMultiplier).toBe(1.3);
    expect(view.getByText(label).props.numberOfLines).toBeUndefined();
  }
  for (const content of ['A long content heading', 'Uncapped content', 'A long status that grows with your text']) expect(view.getByText(content).props.maxFontSizeMultiplier).toBeUndefined();
  expect(layout.row.flexWrap).toBe('wrap');
  expect(layout.between.flexWrap).toBe('wrap');
});

it.each(['light', 'dark'] as const)('%s filter, scope and icon controls expose visible focus and touch targets', mode => {
  mockAppearance = mode;
  const view = render(<>
    <Chip label="Unread" selected={false} onPress={() => {}} />
    <Segments options={[{ label: 'For you', value: 'for_you' }]} value="for_you" onChange={() => {}} />
    <TopBarAction label="Your profile" icon="person-outline" onPress={() => {}} />
  </>);
  for (const control of [view.getByRole('button', { name: 'Unread' }), view.getByRole('tab', { name: 'For you' }), view.getByRole('button', { name: 'Your profile' })]) {
    fireEvent(control, 'focus');
    expect(StyleSheet.flatten(control.props.style).outlineColor).toBe(colors[mode].focus);
    expect(StyleSheet.flatten(control.props.style).outlineWidth).toBe(2);
    fireEvent(control, 'blur');
    expect(StyleSheet.flatten(control.props.style).outlineWidth).toBe(0);
  }
});

it.each(['light', 'dark'] as const)('%s floating navigation keeps visible focus and drawer labels cap at 1.3x', mode => {
  mockAppearance = mode;
  renderRouter({ '(tabs)/_layout': TabLayout, '(tabs)/index': () => null, '(tabs)/capture': () => null, '(tabs)/library': () => null, '(tabs)/profile': () => null, '(tabs)/explore': () => null }, { initialUrl: '/library' });
  const trigger = screen.getByRole('button', { name: 'Open navigation' });
  expect(StyleSheet.flatten(trigger.props.style).width).toBeGreaterThanOrEqual(44);
  expect(StyleSheet.flatten(trigger.props.style).height).toBeGreaterThanOrEqual(44);
  fireEvent(trigger, 'focus');
  expect(screen.UNSAFE_getAllByType(View).some(node => {
    const style = StyleSheet.flatten(node.props.style);
    return style?.outlineColor === webColors[mode].focus && style?.outlineWidth === 2;
  })).toBe(true);
  fireEvent.press(trigger);
  for (const name of ['Home', 'Save a link', 'All saves']) {
    expect(screen.getByText(name).props.maxFontSizeMultiplier).toBe(1.3);
    const target = screen.getByRole('button', { name });
    fireEvent(target, 'focus');
    expect(StyleSheet.flatten(target.props.style).outlineColor).toBe(webColors[mode].focus);
    expect(StyleSheet.flatten(target.props.style).outlineWidth).toBe(2);
  }
});

it('keeps a newly opened sheet still before the reduced-motion preference resolves', () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
  const view = render(<Sheet title="Later" visible onClose={() => {}}><Button title="Tonight" onPress={() => {}} /></Sheet>);
  expect(view.UNSAFE_getByType(Modal).props.animationType).toBe('none');
});

it.each(['light', 'dark'] as const)('%s BrandSignature and Chip stay on the theme', mode => {
  mockAppearance = mode;
  const c = colors[mode];
  const view = render(<><BrandSignature /><Chip label="Default chip" selected onPress={() => {}} /></>);
  const brand = StyleSheet.flatten(view.UNSAFE_getByType(BrandSignature).findAllByType(View)[0].props.style);
  expect(brand.borderRadius).toBeUndefined();
  expect(brand.backgroundColor).toBeUndefined();
  expect(StyleSheet.flatten(view.getByText('Cosmic Dolphin').props.style).color).toBe(c.fg);
  expect(StyleSheet.flatten(view.getByRole('button', { name: 'Default chip' }).props.style).backgroundColor).toBe(c.accentFill);
  expect(StyleSheet.flatten(view.getByText('Default chip').props.style).color).toBe(c.accentFg);
});
