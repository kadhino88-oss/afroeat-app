// Native root protects headerless scenes from system bars. The client tab
// navigator already handles its bottom inset; apply bottom here only to the
// dedicated auth stack, which has no navigator bar. Web retains its CSS layout.
function rootSafeAreaEdges(pathname) {
  const path = typeof pathname === 'string' ? pathname : '';
  return path === '/auth' || path.startsWith('/auth/')
    ? ['top', 'left', 'right', 'bottom']
    : ['top', 'left', 'right'];
}
module.exports = { rootSafeAreaEdges };
