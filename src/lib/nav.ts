/** Whether a menu entry is the page the visitor is on. Home matches only `/`; others match their whole section. */
export function isCurrent(href: string, pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
  return href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`);
}
