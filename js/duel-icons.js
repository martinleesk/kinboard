/**
 * Kinboard Duel — Handcrafted Crisp SVG Icon Emblems (Zero Emojis).
 * Styled to match bold Hades graphic-novel black ink + metallic bronze/gold linework.
 */

export function svgIcon(name, className = "ico") {
  const paths = {
    sword: `<path d="M18.5 3.5L20.5 5.5L11.2 14.8L13.5 17.1L12.1 18.5L9.8 16.2L6.2 19.8L4.2 17.8L7.8 14.2L5.5 11.9L6.9 10.5L9.2 12.8L18.5 3.5Z" fill="currentColor" stroke="#0c0a0e" stroke-width="1.4" stroke-linejoin="round"/>`,
    heart: `<path d="M12 20.4L10.6 19.1C5.6 14.6 2.5 11.8 2.5 8.3C2.5 5.5 4.7 3.4 7.4 3.4C9 3.4 10.6 4.2 12 5.6C13.4 4.2 15 3.4 16.6 3.4C19.3 3.4 21.5 5.5 21.5 8.3C21.5 11.8 18.4 14.6 13.4 19.1L12 20.4Z" fill="currentColor" stroke="#0c0a0e" stroke-width="1.5" stroke-linejoin="round"/>`,
    shield: `<path d="M12 2.4L20 5.6V11.8C20 16.6 16.5 20.2 12 21.8C7.5 20.2 4 16.6 4 11.8V5.6L12 2.4Z" fill="currentColor" stroke="#0c0a0e" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 6.2V18.2M8.2 9.4H15.8" stroke="#0c0a0e" stroke-width="1.4" stroke-linecap="round"/>`,
    crystal: `<polygon points="12,2 19,8.5 16.2,21 7.8,21 5,8.5" fill="currentColor" stroke="#0c0a0e" stroke-width="1.5" stroke-linejoin="round"/><polyline points="5,8.5 12,11.5 19,8.5" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="1.2"/><line x1="12" y1="2" x2="12" y2="21" stroke="rgba(255,255,255,0.35)" stroke-width="1.1"/>`,
    skill: `<polygon points="13,2 4.5,13.2 11.2,13.2 10,22 19.5,10.2 12.8,10.2" fill="currentColor" stroke="#0c0a0e" stroke-width="1.4" stroke-linejoin="round"/>`,
    laurel: `<path d="M6 19C3.5 15.8 3.2 10.6 6.2 6.2M18 19C20.5 15.8 20.8 10.6 17.8 6.2M7.5 16.5L4 15M6.2 13L3.2 10.5M6.6 9.5L4.8 6.5M16.5 16.5L20 15M17.8 13L20.8 10.5M17.4 9.5L19.2 6.5M9 20H15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    deck: `<rect x="5" y="4" width="12" height="15" rx="1.5" fill="currentColor" stroke="#0c0a0e" stroke-width="1.4"/><path d="M9 2.5H19V16.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>`,
    soundOn: `<path d="M4 9.5H8L13 5V19L8 14.5H4V9.5Z" fill="currentColor"/><path d="M16.2 8.2C17.8 9.8 17.8 14.2 16.2 15.8M18.8 5.8C21.4 8.8 21.4 15.2 18.8 18.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>`,
    soundOff: `<path d="M4 9.5H8L13 5V19L8 14.5H4V9.5Z" fill="currentColor"/><path d="M16 9L21 15M21 9L16 15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
    rotate: `<rect x="7" y="3" width="10" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M18 15.5A7 7 0 0 1 6.5 19.2M6 8.5A7 7 0 0 1 17.5 4.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><polyline points="15.5,3 18,5 15.5,7" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    exit: `<path d="M14 5H6V19H14M10 12H20M16.5 8.5L20 12L16.5 15.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>`,
  };

  const span = document.createElement("span");
  span.className = className;
  span.setAttribute("aria-hidden", "true");
  span.innerHTML = `<svg viewBox="0 0 24 24" width="1em" height="1em">${paths[name] || ""}</svg>`;
  return span;
}
