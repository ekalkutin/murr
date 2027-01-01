const EDGE = 2;

/** Marks the sides where the list continues, CSS fades them out. */
export const markScrollFades = (list: HTMLElement) => {
  const rest = list.scrollHeight - list.scrollTop - list.clientHeight;
  list.toggleAttribute('data-fade-top', list.scrollTop > EDGE);
  list.toggleAttribute('data-fade-bottom', rest > EDGE);
};

/** Keeps the marks right while the list or its content changes size. */
export const watchScrollFades = (list: HTMLElement, content?: Element) => {
  const mark = () => markScrollFades(list);
  const observer = new ResizeObserver(mark);
  observer.observe(list);
  if (content) observer.observe(content);
  list.addEventListener('scroll', mark);
  return () => {
    observer.disconnect();
    list.removeEventListener('scroll', mark);
  };
};
