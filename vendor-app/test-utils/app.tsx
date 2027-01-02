import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Dialog } from '../src/components/Dialog';
import App from '../App';

export type Tree = ReactTestRenderer.ReactTestRenderer;
const { act } = ReactTestRenderer;
const settle = () => act(async () => { jest.advanceTimersByTime(1000); });

const call = async (tree: Tree, label: string, handler: string, ...args: unknown[]) => {
  const hits = tree.root.findAll(
    n => n.props.accessibilityLabel === label && typeof n.props[handler] === 'function' && !n.props.disabled,
  );
  if (!hits.length) {
    throw new Error(`Nothing called "${label}" with ${handler}`);
  }
  await act(async () => { hits[hits.length - 1].props[handler](...args); });
  await settle();
};
export const press = (tree: Tree, label: string) => call(tree, label, 'onPress');
export const type = (tree: Tree, label: string, value: string) => call(tree, label, 'onChangeText', value);
export const flip = (tree: Tree, label: string, value: boolean) => call(tree, label, 'onValueChange', value);
export const has = (tree: Tree, text: string) => JSON.stringify(tree.toJSON()).includes(text);
export const openTab = async (tree: Tree, name: string) => {
  const hits = tree.root.findAll(
    n => typeof n.props.onPress === 'function' && n.findAll(x => x.props.children === name).length > 0,
  );
  await act(async () => { hits[hits.length - 1].props.onPress({ preventDefault() {} }); });
  await settle();
};
export const openApp = async () => {
  let tree!: Tree;
  await act(async () => { tree = ReactTestRenderer.create(<App />); });
  await settle();
  return tree;
};
export const closeApp = (tree: Tree) => act(async () => { tree.unmount(); });

export const lastAlert = () => (Dialog.alert as jest.Mock).mock.lastCall!;
/** Presses a button of the last alert. */
export const answer = async (text: string) => {
  await act(async () => { await lastAlert()[2].find((b: { text: string }) => b.text === text).onPress(); });
  await settle();
};
export const addPhoto = async (tree: Tree, label: string) => {
  await press(tree, label);
  await answer('Gallery');
};

export const logIn = async (tree: Tree) => {
  await type(tree, 'Mobile number', '9000000000');
  await press(tree, 'Send OTP');
  await type(tree, 'OTP', '1234');
  await press(tree, 'Verify');
};
/** Long enough for the app to look for news. */
export const wait = () => act(async () => { await jest.advanceTimersByTimeAsync(16_000); });
