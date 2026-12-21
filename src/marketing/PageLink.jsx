import { PAGES } from "../lib/routes.mjs";

// A real link to one of the public pages, so it can be copied, opened in a new
// tab and followed by search engines. A plain click stays inside the app.
export function PageLink({ page, onOpen, children, ...props }) {
  const open = (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen();
  };
  return <a href={PAGES[page].path} onClick={open} {...props}>{children}</a>;
}
