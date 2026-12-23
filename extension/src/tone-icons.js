/*
 * One line icon per VoxMask tone, drawn on a 24px grid with a 1.7px stroke.
 * The Windows app's ui/tone-icons.js carries the same file: keep them in step.
 */
(function (root) {
  'use strict';
  const SVG = 'http://www.w3.org/2000/svg';
  const ICONS = {
    // Deeper and calm: a crescent moon
    shadow: [['path', { d: 'M19.5 14.6A8 8 0 1 1 9.4 4.5a6.3 6.3 0 0 0 10.1 10.1z' }]],
    // Natural, light disguise: drifting fog
    mist: [
      ['path', { d: 'M3 8.5c2.2-1.7 4-1.7 6 0s3.8 1.7 6 0 3.8-1.7 6 0' }],
      ['path', { d: 'M3 13.5c2.2-1.7 4-1.7 6 0s3.8 1.7 6 0 3.8-1.7 6 0' }],
      ['path', { d: 'M7 18.5h10' }],
    ],
    // Lighter and higher: the sun
    bright: [
      ['circle', { cx: 12, cy: 12, r: 3.8 }],
      ['path', { d: 'M12 2.5v2.3M12 19.2v2.3M2.5 12h2.3M19.2 12h2.3M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6' }],
    ],
    // Soft and androgynous: a feather
    velvet: [
      ['path', { d: 'M5 19C5 10.5 10.5 5 19 5c0 8.5-5.5 14-14 14z' }],
      ['path', { d: 'M5 19l8.5-8.5M9.5 14.5h3.8M13.5 10.5V7' }],
    ],
    // Very deep and big: a mountain
    giant: [
      ['path', { d: 'M2.5 20 9 8.5l3.6 6 2.6-3.7 6.3 9.2z' }],
      ['path', { d: 'M7.2 11.7 9 13l1.6-1.1' }],
    ],
    // Very high and small: sparkles
    pixie: [
      ['path', { d: 'M10.5 3.5 12 8.5l5 1.5-5 1.5-1.5 5-1.5-5-5-1.5 5-1.5z' }],
      ['path', { d: 'M18 14.5l.8 2.2 2.2.8-2.2.8L18 20.5l-.8-2.2-2.2-.8 2.2-.8z' }],
    ],
    // Metallic and synthetic: a robot head
    robot: [
      ['rect', { x: 4.5, y: 8, width: 15, height: 11.5, rx: 2 }],
      ['path', { d: 'M12 8V5M9 12.5v1.2M15 12.5v1.2M9 16.5h6M2.5 12.5v3M21.5 12.5v3' }],
      ['circle', { cx: 12, cy: 4, r: 1 }],
    ],
    // Walkie-talkie: a handheld radio
    radio: [
      ['rect', { x: 7, y: 8, width: 10, height: 13.5, rx: 1.5 }],
      ['path', { d: 'M14.5 8V2.5M10 12h4M10 15h4M10 18h1.5' }],
    ],
  };

  function toneIcon(id) {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    for (const [tag, attrs] of ICONS[id] || []) {
      const el = document.createElementNS(SVG, tag);
      for (const k of Object.keys(attrs)) el.setAttribute(k, String(attrs[k]));
      svg.appendChild(el);
    }
    const box = document.createElement('span');
    box.className = 'ti';
    box.appendChild(svg);
    return box;
  }

  root.__voxmaskToneIcon = toneIcon;
})(globalThis);
