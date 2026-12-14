// The ordinary flight draw must be profiled, never a tactical/custom pass.
export function instrumentOrdinaryDraw(source) {
  const tail = '\n    }\n    requestAnimationFrame(render);';
  const legacy = '      renderer.render(scene, camera);' + tail;
  const tactical = '      if(tactics.active && tacticalAvailable()) tacticalRender();\n      else renderer.render(scene, camera);' + tail;
  const matches = [legacy, tactical].filter(anchor => source.includes(anchor));
  if (matches.length !== 1 || source.split(matches[0]).length !== 2) throw Error('ordinary scene render anchor changed');
  const draw = matches[0] === tactical
    ? '      if(tactics.active && tacticalAvailable()) { tacticalRender(); __profile.skip("tactical-renderer"); }\n      else __profile.draw();'
    : '      __profile.draw();';
  return source.replace(matches[0], draw + '\n    } else { __profile.skip(deepSpaceCustomRendered ? "custom-renderer" : "underlying-hidden"); }\n    __profile.end();\n    requestAnimationFrame(render);');
}
