/** 创建元素：on* 为事件监听，其余为属性；值为 false 或空则略去。 */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (value !== false && value != null) node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.filter((child) => child != null));
  return node;
}

const PATHS = {
  orbit: '<circle cx="12" cy="12" r="3.2"/><path d="M4.2 15.6c-1.6-2.6 1-6.6 5.6-8.9s9.4-2 10.6.7-1.5 6.5-6 8.7c-2.7 1.3-5.4 1.7-7.4 1.3M6.2 14.6l.8 2.8-2.9.5"/>',
  flight: '<path d="M20 4 9.5 14.5M20 4l-1.2 4.2L10.8 16M20 4l-4.2 1.2L8 13.2M6.2 11.8l6 6M8.6 15.4 4 20"/>',
  escort: '<path d="M13.5 6.5c2.8 0 5 .6 6.5 2-1.5 1.4-3.7 2-6.5 2-2.3 0-4.2-.6-5.5-2 1.3-1.4 3.2-2 5.5-2ZM4 8.5h1.5M9.5 13.5H4M12 17.5H6.5"/>',
  tour: '<path d="M5 5.5h14v13H5zM5 8.5h14M5 15.5h14M8 5.5v3M12 5.5v3M16 5.5v3M8 15.5v3M12 15.5v3M16 15.5v3"/>',
  markers: '<path d="M7 20V4.5h9.5L14 8l2.5 3.5H7"/>',
  sound: '<path d="M4.5 9.5v5h3l4 3.5V6l-4 3.5zM14.5 9.2c1.6 1.5 1.6 4.1 0 5.6M17 7c2.8 2.7 2.8 7.3 0 10"/>',
  mute: '<path d="M4.5 9.5v5h3l4 3.5V6l-4 3.5zM15 9.5l5 5M20 9.5l-5 5"/>',
  settings: '<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9"/><circle cx="15" cy="7.5" r="2"/><circle cx="9" cy="16.5" r="2"/>',
  fullscreen: '<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>',
  dawn: '<path d="M3.5 17.5h17M6.5 14.5a5.5 5.5 0 0 1 11 0M12 5.5V3.5M5 8 3.8 6.8M19 8l1.2-1.2M7.5 20.5h9"/>',
  noon: '<circle cx="12" cy="12" r="4.2"/><path d="M12 4.8V3M12 21v-1.8M4.8 12H3M21 12h-1.8M6.9 6.9 5.6 5.6M18.4 18.4l-1.3-1.3M6.9 17.1l-1.3 1.3M18.4 5.6l-1.3 1.3"/>',
  dusk: '<path d="M3.5 14.5h17M7 14.5a5 5 0 0 1 10 0M6 17.5h12M9 20.5h6"/>',
  night: '<path d="M18.5 14.6A7.5 7.5 0 1 1 10.2 4.5a6 6 0 0 0 8.3 10.1Z"/>',
};

export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = PATHS[name];
  return svg;
}
