import assert from 'node:assert/strict';
import test from 'node:test';
import { raiseNoticeDialog } from '../office-tracker/web/darkBusBubble.js';

test('a pop up notice moves onto the document element', () => {
  const root = {
    children: [],
    appendChild(node) {
      if (node.parentNode?.children) {
        node.parentNode.children = node.parentNode.children.filter((child) => child !== node);
      }
      node.parentNode = root;
      root.children.push(node);
    },
  };
  const parent = { children: [] };
  const dialog = { parentNode: parent, ownerDocument: { documentElement: root } };
  parent.children.push(dialog);
  raiseNoticeDialog(dialog);
  assert.equal(dialog.parentNode, root);
  raiseNoticeDialog(dialog);
  assert.equal(root.children.length, 1);
});
