/* V9.1 production routing for store generation (guests and accounts).
   Existing callers keep this interface; stable fallback remains in workers and
   index.html. Personal wardrobe and replacement tasks are not routed here. */
(function(g){
 'use strict';
 let last=null;
 // Old beta invitations and saved preferences must not opt users out of production.
 try{
  const u=new URL(location.href);
  if(['v9','stable'].includes(u.searchParams.get('visual'))){
   u.searchParams.delete('visual');
   history.replaceState(history.state,'',u.pathname+u.search+u.hash);
  }
 }catch{}
 g.PCLOVisualBeta={
  enabled:()=>true,
  control:()=>null,
  note(value){last=value},
  updateBanner(){document.getElementById('pclo-visual-beta-banner')?.remove()}
 };
})(window);
