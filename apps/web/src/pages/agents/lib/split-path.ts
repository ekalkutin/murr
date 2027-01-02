/** Paths come from the machine, so both kinds of slashes are possible. */
export const splitPath = (path: string): { name: string; parent: string } => {
  const [, parent = '', name = ''] =
    path.match(/^(.*[\\/])([^\\/]+)[\\/]*$/) ?? [];
  return name ? { name, parent } : { name: path, parent: '' };
};
