/** A neutral page to land on. `location.replace` keeps Mona out of the Back history. */
export const QUICK_EXIT_URL = 'https://www.google.com/search?q=weather+today'

/**
 * Plain script, inlined in <head>, so quick exit works the moment the page
 * appears, before React has loaded. Handles the button and Escape pressed twice.
 *
 * It blanks the screen, then signs her out on this device by removing the sign-in
 * cookies (no network wait), so nobody can open Mona again without her password.
 * From the home-screen app the phone shows the weather page on top of Mona, with an
 * X that would come straight back: if the app is ever shown again after a quick
 * exit, it goes to the sign-in page instead.
 */
export const quickExitScript = `(function(){
  var url=${JSON.stringify(QUICK_EXIT_URL)};
  var gone=false;
  function signOutHere(){
    try{
      var secure=location.protocol==='https:'?'; Secure':'';
      var cs=document.cookie.split(';');
      for(var i=0;i<cs.length;i++){var n=cs[i].split('=')[0].trim();if(n.indexOf('sb-')===0)document.cookie=n+'=; Path=/; Max-Age=0; SameSite=Lax'+secure}
    }catch(e){}
    try{for(var k=localStorage.length-1;k>=0;k--){var key=localStorage.key(k);if(key&&key.indexOf('sb-')===0)localStorage.removeItem(key)}}catch(e){}
    try{sessionStorage.clear()}catch(e){}
  }
  function toSignIn(){if(gone&&document.visibilityState!=='hidden')location.replace('/login')}
  function go(){
    if(gone)return;gone=true;
    var h=document.documentElement;h.setAttribute('data-exited','');h.style.display='none';document.title='';
    try{document.body&&(document.body.innerHTML='')}catch(e){}
    signOutHere();
    try{window.dispatchEvent(new Event('mona-quick-exit'))}catch(e){}
    // Home-screen app: when she (or anyone) closes the weather page, never show Mona again.
    setTimeout(function(){
      document.addEventListener('visibilitychange',toSignIn);
      window.addEventListener('focus',toSignIn);
      window.addEventListener('pageshow',toSignIn);
    },600);
    location.replace(url)
  }
  document.addEventListener('click',function(e){
    var t=e.target&&e.target.closest&&e.target.closest('[data-quick-exit]');
    if(t){e.preventDefault();go()}
  },true);
  var last=0;
  document.addEventListener('keydown',function(e){
    if(e.key!=='Escape')return;var now=Date.now();if(now-last<800)go();last=now;
  },true);
})();`

/**
 * Leaves the app instantly. Shown on every page. It does not wait for sign-out or
 * anything else on the network. Without scripts it is still an ordinary link.
 */
export function QuickExit() {
  return (
    <a
      href={QUICK_EXIT_URL}
      data-quick-exit=""
      rel="noreferrer"
      className="fixed top-[calc(10px+env(safe-area-inset-top))] right-3 z-[60] inline-flex min-h-11 items-center rounded-full border border-line bg-card px-4 text-sm font-semibold text-ink no-underline shadow-sm"
      title="Leave this site now (or press Esc twice)"
    >
      Quick exit
    </a>
  )
}
