// The tooltip of every widget, for bar.html and bar-macos.html.
import React, { useState, useEffect, useLayoutEffect, useRef } from 'https://esm.sh/react@18.3.1';
import { createPortal } from 'https://esm.sh/react-dom@18.3.1';
import * as zebar from 'https://esm.sh/zebar@3.3.1';

const h = React.createElement;

export const IS_MACOS = navigator.userAgent.includes('Mac');

// Passing over a chip shouldn't open its tooltip
const OPEN_MS = 250;
// Time to move the pointer from the chip to the tooltip
const CLOSE_MS = 150;
const GAP = 6;

// The bar's window is only as high as the bar, so it has to grow to show the
// tooltip. It also has to be above other windows, which may cover that area.
// The changes run one after another, so a quick leave can't overtake an enter.
let windowChange = Promise.resolve();
let isGrown = false;
let shrinkTimer = null;
// Measured once, on the first hover, when the window can't have grown yet
let barHeight = null;

function getBarHeight() {
  if (barHeight === null) {
    barHeight = window.innerHeight;
    document.getElementById('root').style.height = `${barHeight}px`;
  }
  return barHeight;
}

function changeWindow(change) {
  windowChange = windowChange
    .then(change)
    .catch(err => console.error('Changing the size of the bar failed', err));
  return windowChange;
}

async function setWindowHeight(height) {
  const { tauriWindow } = zebar.currentWidget();
  const size = await tauriWindow.innerSize();
  // Avoids having to know the scale of the monitor
  const scale = size.width / window.innerWidth;
  await tauriWindow.setSize({
    type: 'Physical',
    width: size.width,
    height: Math.round(height * scale),
  });
}

function growWindow(height) {
  clearTimeout(shrinkTimer);
  return changeWindow(async () => {
    if (!isGrown) {
      isGrown = true;
      await zebar.currentWidget().setZOrder('top_most');
    }
    await setWindowHeight(height);
  });
}

// Waits a little, because moving to the next chip opens another tooltip
function shrinkWindow() {
  clearTimeout(shrinkTimer);
  shrinkTimer = setTimeout(
    () =>
      changeWindow(async () => {
        if (!isGrown) return;
        isGrown = false;
        await setWindowHeight(barHeight);
        // The same as `zOrder` in zpack.json
        await zebar.currentWidget().setZOrder(IS_MACOS ? 'bottom_most' : 'normal');
      }),
    CLOSE_MS,
  );
}

// Closes the open tooltip, of which there is at most one
let closeOpen = null;

function Popup({ anchor, wide, onEnter, onLeave, children }) {
  const ref = useRef(null);

  // The content can change while it's open, so this runs on every render
  useLayoutEffect(() => {
    const { width } = ref.current.getBoundingClientRect();
    const { left: start, width: anchorWidth } = anchor.getBoundingClientRect();
    const centered = start + anchorWidth / 2 - width / 2;
    const left = Math.max(GAP, Math.min(centered, window.innerWidth - width - GAP));
    const top = getBarHeight();
    ref.current.style.left = `${left}px`;
    ref.current.style.top = `${top + GAP}px`;
    const height = top + ref.current.offsetHeight + 2 * GAP;
    if (height !== ref.current.grownTo) {
      ref.current.grownTo = height;
      growWindow(height);
    }
  });

  // A layout effect, so that it runs before the next tooltip grows the window
  useLayoutEffect(() => shrinkWindow, []);

  return createPortal(
    h(
      'div',
      {
        ref,
        role: 'tooltip',
        className: `tooltip${wide ? ' wide' : ''}`,
        style: { maxHeight: Math.round(window.screen.availHeight * 0.6) },
        onMouseEnter: onEnter,
        onMouseLeave: onLeave,
      },
      children,
    ),
    document.body,
  );
}

/**
 * Shows `content` while the pointer is over the child, a single element.
 * `content` can be a function, which gets a function that closes the tooltip.
 * A click closes it, unless `stay` is set because the click changes what the
 * tooltip shows.
 */
export function Tooltip({ content, wide, stay, children }) {
  const [anchor, setAnchor] = useState(null);
  // Opening or closing, whichever is due
  const timer = useRef(null);
  const close = useRef(() => {
    clearTimeout(timer.current);
    if (closeOpen === close) closeOpen = null;
    setAnchor(null);
  }).current;

  // The child can go away without a mouseleave
  useEffect(() => close, []);

  const open = element => {
    if (closeOpen !== close) closeOpen?.();
    closeOpen = close;
    setAnchor(element);
  };
  const closeSoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(close, CLOSE_MS);
  };

  const child = React.Children.only(children);
  return h(
    React.Fragment,
    null,
    React.cloneElement(child, {
      onMouseEnter: e => {
        const element = e.currentTarget;
        clearTimeout(timer.current);
        timer.current = setTimeout(() => open(element), closeOpen ? 0 : OPEN_MS);
      },
      onMouseLeave: closeSoon,
      onClick: e => {
        if (!stay) close();
        child.props.onClick?.(e);
      },
    }),
    anchor &&
      h(
        Popup,
        { anchor, wide, onEnter: () => clearTimeout(timer.current), onLeave: closeSoon },
        typeof content === 'function' ? content(close) : content,
      ),
  );
}

/** A title, `[label, value]` rows without the empty ones, and what clicks do. */
export function Info({ title, rows = [], hints = [] }) {
  const shown = rows.filter(([, value]) => value || value === 0);
  return h(
    React.Fragment,
    null,
    title && h('h2', null, title),
    shown.length > 0 &&
      h(
        'dl',
        null,
        shown.map(([label, value]) =>
          h(React.Fragment, { key: label }, h('dt', null, label), h('dd', null, value)),
        ),
      ),
    hints.length > 0 &&
      h(
        'dl',
        { className: 'hints' },
        hints.map(([action, result]) =>
          h(React.Fragment, { key: action }, h('dt', null, action), h('dd', null, result)),
        ),
      ),
  );
}
