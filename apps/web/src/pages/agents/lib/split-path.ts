/** Paths come from the machine, so both kinds of slashes are possible. */
export const splitPath = (path: string): { name: string; parent: string } => {
  const [, parent = '', slash = '', name = ''] =
    path.match(/^(.*)([\\/])([^\\/]+)[\\/]*$/) ?? [];
  if (!name) return { name: path, parent: '' };

  const isRoot = parent === '' || parent.endsWith(':');
  return { name, parent: isRoot ? `${parent}${slash}` : parent };
};
