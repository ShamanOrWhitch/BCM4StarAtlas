/* Shared view-change coordinates and camera track. No scene or DOM at load. */
(function(root){
  "use strict";
  const duration=720,clamp=x=>Math.max(0,Math.min(1,x)),ease=x=>x*x*(3-2*x);
  const views=Object.freeze({
    // Owner 17.12: the deck seen from a corner, as the room sheets in art/трюм (Space Haven Textures 2): the camera
    // stands off to the side and behind (x and z), so two walls of a room and its floor read at once — not front-on.
    deck:Object.freeze({x:17,y:21,z:17,zoom:1.45}),
    room:Object.freeze({x:17,y:21,z:17,zoom:1.72}),
    side:Object.freeze({x:34,y:5,z:0,zoom:2.1}),
    cockpit:Object.freeze({x:0,y:4,z:34,zoom:1.6})
  });
  function point({id,from,to,label,crewId,position,arrival}){
    if(!id||!views[from]||!views[to]||!label||!position||!arrival)throw TypeError("Incomplete transition point");
    return Object.freeze({id,from,to,label,crewId,position:Object.freeze({...position}),arrival:Object.freeze({...arrival})});
  }
  // A frame can be late, but the transition always ends at exactly its target.
  // Input/scene ownership remains with the caller; tracks never open a view.
  function track(p,now,{reduced=false,initial=null}={}){
    const from=initial||views[p.from],to=views[p.to],ms=reduced?0:duration;
    return Object.freeze({point:p,from:{...from},to:{...to},start:now,duration:ms});
  }
  function sampleAt(t,linear){
    const u=ease(linear),lerp=k=>t.from[k]+(t.to[k]-t.from[k])*u;
    return {progress:linear,done:linear===1,x:lerp("x"),y:lerp("y"),z:lerp("z"),zoom:lerp("zoom")};
  }
  function sample(t,now){return sampleAt(t,t.duration?clamp((now-t.start)/t.duration):1);}
  // For a visible view change, paint the exact midpoint once even if a slow
  // frame skips over it. The elapsed clock still wins on the following frame.
  // Reduced motion must never acquire a new intermediate frame.
  function sampleRenderedTurn(t,now,previousProgress=0){
    const frame=sample(t,now);
    return t.duration>0&&previousProgress<.5&&frame.progress>=.5
      ?sampleAt(t,.5):frame;
  }
  function capture(canvas){
    if(!canvas?.width||!canvas.height||!root.document)return null;
    try{
      const copy=root.document.createElement("canvas"),scale=Math.min(1,1000/Math.max(canvas.width,canvas.height));
      copy.width=Math.max(1,Math.round(canvas.width*scale));copy.height=Math.max(1,Math.round(canvas.height*scale));
      copy.getContext("2d").drawImage(canvas,0,0,copy.width,copy.height);
      return copy;
    }catch(_){return null;}
  }
  function reveal(frame,label){
    if(!frame||!root.document?.body||root.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    const cover=root.document.createElement("div");cover.dataset.bcmSceneReveal="";
    cover.style.cssText="position:fixed;inset:0;z-index:2147482001;pointer-events:none;overflow:hidden;";
    frame.style.cssText="display:block;width:100%;height:100%;object-fit:cover;";
    const title=root.document.createElement("div");title.textContent=label;title.style.cssText="position:absolute;top:18%;left:50%;transform:translateX(-50%);padding:8px 18px;background:#07131cdd;color:#e0f5ff;font:700 18px Rajdhani,sans-serif;text-align:center;border-radius:8px;";
    cover.append(frame,title);root.document.body.append(cover);
    const animation=cover.animate?.([{opacity:1},{opacity:0}],{duration:240,easing:"ease-out",fill:"forwards"});
    if(animation)animation.finished.then(()=>cover.remove(),()=>cover.remove());else cover.remove();
  }
  // Retain the origin instead of cancelling/reopening its navigation.
  // The lease restores exactly the prior input/visibility state once.
  function claimOrigin(node,releasePause=()=>{}){
    const old=node?.inert,flag=node?.hasAttribute("data-bcm-deck-underlay");
    if(node){node.inert=true;node.setAttribute("data-bcm-deck-underlay","");}
    let active=true;
    return Object.freeze({release(){if(!active)return false;active=false;
      if(node){node.inert=old;if(!flag)node.removeAttribute("data-bcm-deck-underlay");}
      releasePause();return true;
    }});
  }
  function neutralPad(pad){return !pad?.buttons?.some(b=>b?.pressed||b?.value>.5);}
  function enterPanel(node,label){
    if(!node)return;
    if(label)node.setAttribute("aria-label",label);
    if(root.matchMedia?.("(prefers-reduced-motion: reduce)").matches)return;
    node.animate?.([{opacity:.45,transform:"scale(.985)"},{opacity:1,transform:"scale(1)"}],{duration:240,easing:"ease-out"});
  }
  root.BCMSceneTransition=Object.freeze({point,track,sample,sampleRenderedTurn,capture,reveal,claimOrigin,enterPanel,neutralPad,views,duration});
})(typeof window!=="undefined"?window:globalThis);
